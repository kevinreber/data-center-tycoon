// The camera's way between two views, as plain data. A machine is the same size and shape as the one in its
// place, in the hall or inside a larger machine, so with both cameras in the same spot in front of it one view
// can fade into the other: everything around it disappears, and it stays where it is. A trip is made of legs,
// each 1 long: out of its place, across the hall, and into the next place.
import * as THREE from 'three'
import type { Row, Seat } from './fits'

export interface Shot { pos: THREE.Vector3; target: THREE.Vector3; fov: number }

interface Leg {
  at: (s: number) => Shot
  /** Legs per second at full speed */
  pace: number
}
/** all: fades as a whole. keep: its surroundings go first, and the middle last. open: the middle goes first */
export interface Fade { from: number; to: number; way: 'all' | 'keep' | 'open' }
export interface Trip {
  /** In the measures of the hall, or of the larger machine */
  at: (u: number) => Shot
  /** How long it is */
  end: number
  /** Where each view gives way to the next */
  fades: Fade[]
  pace: (u: number) => number
}

/** How much of the way out of its place shows both views, and how much of the next leg */
const FADE: [number, number] = [0.68, 0.08]
/** The same for one too small to see from the larger machine: that comes into view while this one shrinks away */
const DEEP: [number, number] = [0.38, -0.12]
const APART_PACE = 0.84
const FADE_PACE = 0.32
const FOV = 50
/** How far around the end of a row to walk */
const ROUND = 0.95
/** Half of an aisle with nothing on its other side */
const ASIDE = 0.9
/** Radians per second that are still easy on the eyes */
const TURN = 3.4
/** How much the turns on the way are evened out */
const SOFTEN = 90
/** Kept between the camera and the racks behind it */
const SPARE = 0.3

const { clamp, degToRad, lerp, radToDeg, smoothstep } = THREE.MathUtils
/** Sets off slowly and does not slow down at the other end, where the flight itself brakes */
const ease = (s: number) => s * s * (2 - s)
const smooth = (s: number) => s * s * (3 - 2 * s)

/** In front of a machine in its place, far enough back to see it */
export function portrait(seat: Seat, rows: Row[], room: Row | null, aspect: number, fov = FOV): Shot {
  const { middle, out, face } = seat
  const need = (Math.max(face[1], face[0] / aspect) * 1.3) / 2 / Math.tan(degToRad(fov / 2))
  let { far } = seat
  if (seat.hall && room) {
    // Up to the racks across the aisle, or the wall
    const sideways = Math.abs(out.x) > Math.abs(out.z)
    const way = Math.sign(sideways ? out.x : out.z)
    const from = sideways ? middle.x : middle.z
    const walls = [way > 0 ? (sideways ? room.maxX : room.maxZ) : sideways ? room.minX : room.minZ]
    for (const r of rows) {
      const [lo, hi, a, b, across] = sideways ? [r.minZ, r.maxZ, r.minX, r.maxX, middle.z] : [r.minX, r.maxX, r.minZ, r.maxZ, middle.x]
      if (across > lo - 0.5 && across < hi + 0.5) walls.push(way > 0 ? a : b)
    }
    for (const w of walls) if ((w - from) * way > 0.4) far = Math.min(far, ((w - from) * way - (sideways ? SPARE * 2 : SPARE)) / Math.abs(sideways ? out.x * 1.2 : out.z))
  }
  const away = Math.min(Math.max(need, seat.near), far)
  const pos = middle.clone().addScaledVector(out, away)
  // Below the roof of a closed aisle
  if (seat.hall) pos.y = Math.min(pos.y, 1.95)
  return { pos, target: middle.clone(), fov: seat.hall ? clamp(radToDeg(2 * Math.atan((need / away) * Math.tan(degToRad(fov / 2)))), fov, 74) : fov }
}

/** Around whatever both look at. 0 is `a`, 1 is `b` */
function orbit(a: Shot, b: Shot, e: (s: number) => number): Leg['at'] {
  const from = new THREE.Spherical().setFromVector3(a.pos.clone().sub(a.target))
  const to = new THREE.Spherical().setFromVector3(b.pos.clone().sub(b.target))
  // The short way round
  const turn = THREE.MathUtils.euclideanModulo(to.theta - from.theta + Math.PI, Math.PI * 2) - Math.PI
  return (s) => {
    const k = e(s)
    const target = a.target.clone().lerp(b.target, k)
    const pos = new THREE.Vector3().setFromSphericalCoords(from.radius * (to.radius / from.radius) ** k, lerp(from.phi, to.phi, k), from.theta + turn * k).add(target)
    return { pos, target, fov: lerp(a.fov, b.fov, k) }
  }
}

/** Corners to go by on foot: down the middle of an aisle and out through its door, and around the ends of any rows in between */
export function corners(a: THREE.Vector3, b: THREE.Vector3, rows: Row[]): THREE.Vector3[] {
  // High up, there is nothing in the way
  if (!rows.length || Math.max(a.y, b.y) > 2.2) return []
  const sorted = [...rows].sort((p, q) => p.minZ - q.minZ)
  /** The aisle someone is in, or would be if they stepped sideways */
  const aisle = (p: THREE.Vector3) => {
    const n = sorted.filter((r) => (r.minZ + r.maxZ) / 2 < p.z).length
    const sides = sorted.slice(Math.max(0, n - 1), n + 1)
    const [before, after] = [n ? sorted[n - 1].maxZ : sorted[0].minZ - 2 * ASIDE, n < sorted.length ? sorted[n].minZ : sorted[n - 1].maxZ + 2 * ASIDE]
    return { n, z: (before + after) / 2, west: Math.min(...sides.map((r) => r.minX)), east: Math.max(...sides.map((r) => r.maxX)) }
  }
  const [from, to] = [aisle(a), aisle(b)]
  /** -1 or 1 when already past the end of the aisle, 0 in between its racks */
  const past = (p: THREE.Vector3, { west, east }: typeof from) => (p.x < west - 0.1 ? -1 : p.x > east + 0.1 ? 1 : 0)
  const [sideA, sideB] = [past(a, from), past(b, to)]
  if (from.n === to.n && sideA === sideB) return []
  const between = sorted.slice(Math.min(from.n, to.n), Math.max(from.n, to.n))
  const lanes = between.length ? [Math.min(...between.map((r) => r.minX)) - ROUND, Math.max(...between.map((r) => r.maxX)) + ROUND] : []
  const cost = (lane: number) => Math.abs(a.x - lane) + Math.abs(b.x - lane)
  const side = sideA || sideB || (cost(lanes[0]) <= cost(lanes[1]) ? -1 : 1)
  const end = ({ west, east, z }: typeof from, s: number, out: number) => new THREE.Vector3((s < 0 ? west : east) + s * out, 1.62, z)
  /** From the racks out past the door */
  const leave = (p: THREE.Vector3, at: typeof from, s: number) => {
    const inner = end(at, s, -0.5)
    return (inner.x - p.x) * s > 0.25 ? [inner, end(at, s, 0.45)] : [end(at, s, 0.45)]
  }
  const list: THREE.Vector3[] = []
  // Only just past the door, when what comes next is right beside it
  if (from.n === to.n && !(sideA && sideB)) {
    const [inside, other] = sideA ? [b, a] : [a, b]
    const door = leave(inside, from, side)
    door[door.length - 1].x = side < 0 ? Math.max(door[door.length - 1].x, other.x + 0.1) : Math.min(door[door.length - 1].x, other.x - 0.1)
    return sideA ? door.reverse() : door
  }
  if (!sideA) list.push(...leave(a, from, side))
  const rest = between.map((r) => new THREE.Vector3(lanes[side < 0 ? 0 : 1], 1.62, (r.minZ + r.maxZ) / 2))
  list.push(...(from.n < to.n ? rest : rest.reverse()))
  if (!sideB) list.push(...leave(b, to, side).reverse())
  // All the way through to the other end
  else if (sideB !== side) list.push(end(to, side, 0.45), end(to, sideB, 0.45))
  return list
}

/** On foot through the hall, looking where you walk in between */
function walk(a: Shot, b: Shot, rows: Row[], e: (s: number) => number, brisk: boolean): Leg {
  const via = corners(a.pos, b.pos, rows)
  const end = a.pos.distanceTo(b.pos) < 0.01 ? b.pos.clone().add(new THREE.Vector3(0, 0.01, 0)) : b.pos.clone()
  const path = new THREE.CatmullRomCurve3([a.pos.clone(), ...via, end], false, 'centripetal')
  const length = path.getLength()
  const facing = (way: THREE.Vector3) => ({ yaw: Math.atan2(way.x, way.z), pitch: Math.atan2(way.y, Math.hypot(way.x, way.z)) })
  const gaze = (s: Shot) => ({ ...facing(s.target.clone().sub(s.pos)), far: Math.max(1, s.target.distanceTo(s.pos)) })
  const [from, to] = [gaze(a), gaze(b)]
  // Every turn is the short way round from the one before. Sampled once, so that no step depends on the last
  const near = (yaw: number, was: number) => was + THREE.MathUtils.euclideanModulo(yaw - was + Math.PI, Math.PI * 2) - Math.PI
  const N = 60
  const ahead = Array.from({ length: N + 1 }, (_, i) => facing(path.getTangentAt(i / N)).yaw)
  ahead[0] = near(ahead[0], from.yaw)
  for (let i = 1; i <= N; i++) ahead[i] = near(ahead[i], ahead[i - 1])
  // On a short way there is no time to look anywhere but at the next machine
  const onward = via.length > 0 && length > 4.5
  const last = near(to.yaw, onward ? ahead[N] : from.yaw)
  let turns = ahead.map((way, i) => (onward ? lerp(lerp(from.yaw, way, smoothstep(i / N, 0, 0.3)), last, smoothstep(i / N, 0.65, 1)) : lerp(from.yaw, last, i / N)))
  // Begins to turn before a corner and is done after it
  for (let pass = 0; onward && pass < SOFTEN; pass++) turns = turns.map((t, i) => (i && i < N ? (turns[i - 1] + 2 * t + turns[i + 1]) / 4 : t))
  const yaw = (k: number) => {
    const i = Math.min(N - 1, Math.floor(k * N))
    return lerp(turns[i], turns[i + 1], k * N - i)
  }
  let fastest = 0
  for (let i = 0; i < 200; i++) fastest = Math.max(fastest, Math.abs(yaw(e((i + 1) / 200)) - yaw(e(i / 200))) * 200)
  const pace = 1 / (brisk ? clamp(length / 2.2, 0.9, 2.6) : clamp(length / 1.8, 0.9, 2.8))
  return {
    at: (s) => {
      const k = e(s)
      const pos = path.getPointAt(k)
      const pitch = lerp(from.pitch, to.pitch, k)
      const way = new THREE.Vector3(Math.sin(yaw(k)) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw(k)) * Math.cos(pitch))
      return { pos, target: way.multiplyScalar(lerp(from.far, to.far, k)).add(pos), fov: lerp(a.fov, b.fov, k) }
    },
    pace: Math.min(pace, TURN / Math.max(0.1, fastest)),
  }
}

/** One end of a trip. `front` is the machine's portrait in its place, and `shot` the view of it taken apart */
export type End =
  | { kind: 'machine'; seat: Seat; front: Shot; shot: Shot }
  /** A spot in the hall or a view of the larger machine */
  | { kind: 'spot'; shot: Shot }
  /** Through the roof, from the map of the internet (dive.ts) */
  | { kind: 'sky'; dive: (near: Shot) => { at: (u: number) => Shot; fade: [number, number] } }

const SKY_PACE = 0.42
const flip = (leg: Leg): Leg => ({ at: (s) => leg.at(1 - s), pace: leg.pace })

export function planTrip(a: End, b: End, rows: Row[] | null): Trip {
  const legs: Leg[] = []
  const fades: Fade[] = []
  const stop = (e: End) => (e.kind === 'machine' ? e.front : e.kind === 'spot' ? e.shot : null)
  const out = (e: End & { kind: 'machine' }): Leg => {
    const back = orbit(e.front, moved(e.shot, e.seat.matrix), ease)
    return { at: (s) => back(1 - s), pace: APART_PACE }
  }
  const down = (sky: End & { kind: 'sky' }, near: End) => {
    const { at, fade } = sky.dive(stop(near)!)
    // With more to come it has to draw level by itself
    const onward = near.kind === 'machine'
    const e = (s: number) => (onward ? s + s * s - s ** 3 : s)
    const when = (x: number) => {
      let [lo, hi] = [0, 1]
      for (let i = 0; i < 30; i++) if (e((lo + hi) / 2) < x) lo = (lo + hi) / 2; else hi = (lo + hi) / 2
      return lo
    }
    return { leg: { at: (s: number) => at(e(s)), pace: SKY_PACE }, fade: [when(fade[0]), when(fade[1])] }
  }

  if (a.kind === 'machine') {
    legs.push(out(a))
    const [from, past] = a.seat.deep ? DEEP : FADE
    fades.push({ from, to: 1 + past, way: 'open' })
  }
  if (a.kind === 'sky') {
    const { leg, fade } = down(a, b)
    legs.push(leg)
    fades.push({ from: fade[0], to: fade[1], way: 'all' })
  } else if (b.kind === 'sky') {
    const { leg, fade } = down(b, a)
    legs.push(flip(leg))
    fades.push({ from: legs.length - fade[1], to: legs.length - fade[0], way: 'all' })
  } else {
    const [from, to] = [stop(a)!, stop(b)!]
    const e = a.kind === 'spot' ? (s: number) => 1 - ease(1 - s) : b.kind === 'spot' ? ease : smooth
    legs.push(rows ? walk(from, to, rows, e, a.kind === b.kind) : { at: orbit(from, to, e), pace: 1 })
  }
  if (b.kind === 'machine') {
    legs.push(flip(out(b)))
    const [from, past] = b.seat.deep ? DEEP : FADE
    fades.push({ from: legs.length - 1 - past, to: legs.length - from, way: 'keep' })
  }
  const end = legs.length
  const on = (u: number) => Math.min(end - 1, Math.max(0, Math.floor(u)))
  return {
    at: (u) => legs[on(u)].at(clamp(u - on(u), 0, 1)),
    end, fades,
    pace: (u) => (fades.some((f) => f.way !== 'all' && u > f.from && u < f.to) ? FADE_PACE : legs[on(u)].pace),
  }
}

/** The same shot in other measures */
export const moved = (s: Shot, m: THREE.Matrix4): Shot => ({ pos: s.pos.clone().applyMatrix4(m), target: s.target.clone().applyMatrix4(m), fov: s.fov })

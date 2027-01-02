// Where each of the lesson's machines belongs: in the hall, or inside another machine. This is what lets the
// camera take one out of its place and put it back without a cut (trip.ts). To give a new machine the same
// treatment, add it here; the skill in .claude/skills/learning-transitions explains how.
import * as THREE from 'three'
import type { Machine } from './content'
import { corners } from './trip'

type V = [number, number, number]
/** Something in the hall a lesson's machine can take the place of */
export interface Unit {
  kind: string
  /** Middle of its front */
  face: THREE.Vector3
  /** 0 when the front faces +z */
  yaw: number
}
export interface Row { minX: number; maxX: number; minZ: number; maxZ: number }
export interface HallPlan { units: Unit[]; /** Rows of racks that can't be walked through */ rows: Row[]; room: Row; /** What the hall's camera was last sent to look at */ focus?: THREE.Vector3 }

/** A machine in its place. Everything but `matrix` is in the measures of whatever it sits in */
export interface Seat {
  /** From the machine's own measures */
  matrix: THREE.Matrix4
  middle: THREE.Vector3
  /** Which way to step back from it */
  out: THREE.Vector3
  /** Width and height to fit in the picture */
  face: [number, number]
  /** How near the camera may come, and how far back there is to step */
  near: number
  far: number
  /** Stands among rows of racks, which may leave less room than that */
  hall: boolean
  /** Inside a machine that is itself inside, so it is too small to see from there */
  deep?: boolean
}

interface HallFit {
  /** What it is called in the hall, the likeliest first */
  kinds: string[]
  /** Meters per unit of the lesson's machine */
  size: number
  /** The point of the lesson's machine that goes on the middle of the front in the hall */
  front: V
  /** Meters */
  face: [number, number]
  /** Steps back this way instead of straight out from the front, looking at a point this far above it */
  out?: V
  rise?: number
  /** How far back, when it is not among the rows of racks */
  back?: number
}
const IN_HALL: Partial<Record<Machine, HallFit>> = {
  // At this size its cards, levers and power supplies cover the ones in the hall
  router: { kinds: ['router'], size: 0.1145, front: [0, 2.86, 3], face: [0.5, 0.54] },
  server: { kinds: ['gpu'], size: 0.1, front: [0, 1.78, 4.45], face: [0.5, 0.36] },
  node: { kinds: ['server', 'storage'], size: 0.1, front: [0, 0.44, 3.95], face: [0.5, 0.3] },
  switch: { kinds: ['leaf', 'spine'], size: 0.11, front: [0, 0.22, 2.85], face: [0.5, 0.3] },
  ib: { kinds: ['ib'], size: 0.11, front: [0, 0.22, 3.35], face: [0.5, 0.3] },
  rack: { kinds: ['rack'], size: 0.204, front: [0, 5.02, 2.6], face: [0.6, 2.05] },
  cdu: { kinds: ['cdu'], size: 0.2, front: [0, 5.02, 2.85], face: [0.6, 2.05], out: [-0.45, 0.15, 1] },
  crah: { kinds: ['crah'], size: 0.235, front: [0, 5.7, 1.85], face: [1.6, 2.1] },
  crac: { kinds: ['crac'], size: 0.235, front: [0, 5.7, 1.85], face: [1.6, 2.1] },
  chiller: { kinds: ['chiller'], size: 0.18, front: [0, 3.3, 1.9], face: [1.6, 1.4] },
  // The distribution panel at the end of the line is the one in the server room
  backup: { kinds: ['pdu'], size: 0.42, front: [9.75, 2.9, 0.89], face: [1.6, 2] },
  // Seen from the end of the cold aisle, past its doors
  aisle: { kinds: ['aisle'], size: 0.65, front: [0.45, 1, -1.85], face: [1.4, 2.2], out: [1, 0.12, 0.06], rise: 1.1, back: 2.9 },
}

interface InnerFit {
  /** The machine around it, the part of that it belongs to, and the spot on that part */
  outer: Machine
  part: string
  spot: V
  yaw: number
  /** Units of the outer machine per unit of its own */
  size: number
  front: V
  face: [number, number]
  /** Which way to step back from it */
  out: V
  /** Parts of the outer machine that would be in the way */
  clear: string[]
}
const INSIDE: Partial<Record<Machine, InnerFit>> = {
  // The third GPU on the left is also the one that breaks in the incident
  gpu: { outer: 'server', part: 'gpus', spot: [-1.05, 1.89, -0.05], yaw: 0, size: 0.125, front: [0, 0, 0], face: [1.75, 1], out: [0.5, 0.75, 0.75], clear: ['lid', 'coolant', 'fans'] },
  block: { outer: 'gpu', part: 'die', spot: [0.27, 0.46, 0.453], yaw: 0, size: 0.0138, front: [0, 0, 0], face: [0.18, 0.18], out: [0, 1.15, 1], clear: ['plate'] },
  switch: { outer: 'rack', part: 'leaf', spot: [0, 9.177, -2.11], yaw: Math.PI, size: 0.54, front: [0, 0.22, 2.85], face: [2.4, 1], out: [0.3, 0.3, -1], clear: [] },
  node: { outer: 'rack', part: 'server', spot: [0, 4.62, 2.52], yaw: 0, size: 0.54, front: [0, 0.44, 3.95], face: [2.4, 1], out: [0.4, 0.45, 1], clear: [] },
}

const place = (spot: THREE.Vector3, yaw: number, size: number, front: V) =>
  new THREE.Matrix4().makeTranslation(spot).multiply(new THREE.Matrix4().makeRotationY(yaw)).scale(new THREE.Vector3(size, size, size)).multiply(new THREE.Matrix4().makeTranslation(-front[0], -front[1], -front[2]))

/** The machines around this one, nearest first */
export function around(id: Machine): Machine[] {
  const outer = INSIDE[id]?.outer
  return outer ? [outer, ...around(outer)] : []
}
/** Parts of `outer` to put away while `inner` is taken out or put back */
export function inTheWay(inner: Machine, outer: Machine): string[] {
  for (let id = inner; INSIDE[id]; id = INSIDE[id]!.outer) if (INSIDE[id]!.outer === outer) return INSIDE[id]!.clear
  return []
}
/** The one that stands in the hall itself, when this one is a part inside it */
const standing = (id: Machine): Machine | undefined => (IN_HALL[id] ? id : around(id).find((x) => IN_HALL[x]))
export const inHall = (id: Machine) => !!standing(id)

/** `lift` says how far a part of the outer machine has been moved from its place */
export function seatInside(inner: Machine, outer: Machine, lift: (part: string) => THREE.Vector3): Seat {
  const fit = INSIDE[inner]!
  const direct = fit.outer === outer
  const spot = new THREE.Vector3(...fit.spot).add(direct ? lift(fit.part) : new THREE.Vector3())
  const seat: Seat = { matrix: place(spot, fit.yaw, fit.size, fit.front), middle: spot, out: new THREE.Vector3(...fit.out).normalize(), face: fit.face, near: 0.6, far: Infinity, hall: false }
  if (direct) return seat
  const { matrix } = seatInside(fit.outer, outer, lift)
  // It can't be seen in there, so stand back far enough for the closed machine it belongs to
  return { ...seat, matrix: matrix.clone().multiply(seat.matrix), middle: spot.applyMatrix4(matrix), face: INSIDE[fit.outer]!.face, deep: true }
}

/** `near` is where the other end of the trip is, if that is a spot in the hall: then it is the one looked at
 *  from there, or the shortest walk away. Otherwise it is one at chest height */
export function seatInHall(id: Machine, { units, rows, focus }: HallPlan, near?: THREE.Vector3): Seat {
  const base = standing(id)!
  const fit = IN_HALL[base]!
  const all = units.filter((u) => fit.kinds.includes(u.kind))
  const best = (list: Unit[], score: (u: Unit) => number) => list.reduce<Unit | undefined>((a, b) => (!a || score(b) < score(a) - 0.01 ? b : a), undefined)
  const way = (u: Unit) => {
    const stand = u.face.clone().add(new THREE.Vector3(Math.sin(u.yaw), 0, Math.cos(u.yaw)))
    const stops = [near!, ...corners(near!, stand, rows), stand]
    return stops.slice(1).reduce((sum, p, i) => sum + p.distanceTo(stops[i]), 0)
  }
  const looked = near && focus && best(all.filter((u) => u.face.distanceTo(focus) < 1), (u) => u.face.distanceTo(focus))
  const usual = fit.kinds.map((k) => all.filter((u) => u.kind === k)).find((list) => list.length)!
  const unit = looked ?? best(usual, near ? way : (u) => Math.abs(u.face.y - 1.25))!
  const matrix = place(unit.face, unit.yaw, fit.size, fit.front)
  for (const inner of [id, ...around(id)].slice(0, [id, ...around(id)].indexOf(base)).reverse()) {
    const { spot, yaw, size, front } = INSIDE[inner]!
    matrix.multiply(place(new THREE.Vector3(...spot), yaw, size, front))
  }
  return {
    matrix, face: fit.face, near: fit.back ?? 1, far: fit.back ?? Infinity, hall: !fit.back,
    middle: unit.face.clone().add(new THREE.Vector3(0, fit.rise ?? 0, 0)),
    // A little from the side and above, so that it has a shape
    out: new THREE.Vector3(...(fit.out ?? [0.28, 0.2, 1] as V)).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), unit.yaw),
  }
}

/** Two machines that are close to each other, for a trip from one to the other. The same two on the way back */
export function seatBeside(id: Machine, other: Machine, plan: HallPlan): Seat {
  const { middle, out } = seatInHall(other, plan)
  return seatInHall(id, { ...plan, focus: undefined }, middle.clone().add(out))
}

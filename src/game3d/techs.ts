// Where technicians walk in the 3D hall and what they do when they get there.
// Pure logic, no Three.js, so routes and jobs can be tested.
import type { StaffLook, StaffRole } from '@/stores/types'
import { ROUTER_ID } from '@/stores/constants'
import { DOOR_TARGET } from '@/stores/incidentCalls'
import type { IncidentCall } from '@/stores/incidentCalls'
import { DIM } from './layout'
import type { Model3D, WallKind } from './layout'
import { WALL_STYLE } from './machines'

export type FloorPoint = [number, number]
export type StopKind = 'rack' | 'spine' | 'wall' | 'cart' | 'door' | 'aisle' | 'talk'
export interface Stop {
  id: string
  at: FloorPoint
  /** Direction to face while working there */
  face: FloorPoint
  kind: StopKind
  wallKind?: WallKind
  /** Last step off the walkway, up to the machine; the way back out is through `at` */
  step?: FloorPoint
}
/** A place that is not equipment: the crash cart, or a door */
export interface Spot { kind: 'cart' | 'door'; at: FloorPoint; face: FloorPoint }
export interface TechInput { id: string; name: string; role: StaffRole; title?: string; look?: Partial<StaffLook> }

export type Pose = 'walking' | 'jogging' | 'reading' | 'working' | 'patching' | 'kneeling' | 'scanning' | 'typing' | 'radio' | 'talking'
export interface Job { pose: Pose; doing: string }

/** People keep at least this far apart, center to center */
export const PERSONAL_SPACE = 0.62
/** Sideways step to pass someone: enough to clear shoulders, not enough to reach a rack from the middle of an aisle */
export const PASS_STEP = 0.3
/** Distance between two people in a conversation */
export const TALK_GAP = 0.8

/** Side walkway between the row ends and the machines on the wall */
export function walkwayX(m: Model3D, side: 1 | -1): number {
  return side * (m.rowHalfW + 1.15)
}

/** Standing spot in front of a rack, spine or wall machine */
export function stopFor(m: Model3D, id: string): Stop | null {
  const rack = m.racks.get(id)
  const spine = id === ROUTER_ID ? m.routers[0] : m.spines.get(id)
  const pos = rack ?? spine
  if (pos) return { id, at: [pos.x, pos.z + pos.front * DIM.rowPitch * 0.95], face: [0, -pos.front], kind: rack ? 'rack' : 'spine' }
  const unit = m.wall.find((u) => u.id === id)
  if (!unit) return null
  const side = unit.side === 'A' ? -1 : 1
  const front = unit.x - side * WALL_STYLE[unit.kind].d / 2
  return { id, at: [walkwayX(m, side), unit.z], face: [side, 0], kind: 'wall', wallKind: unit.kind, step: [front - side * 0.5, unit.z] }
}

/** The rack closest to a tile of the floor plan */
export function nearestRack(m: Model3D, tile: { col: number; row: number }): string | null {
  const x = (tile.col - (m.grid.cols - 1) / 2) * DIM.colPitch
  const z = (tile.row - (m.grid.rows - 1) / 2) * DIM.rowPitch
  let best: string | null = null
  let dist = Infinity
  for (const [id, r] of m.racks) {
    const d = Math.hypot(r.x - x, r.z - z)
    if (d < dist) [best, dist] = [id, d]
  }
  return best
}

/** Standing spot for an incident: at the equipment, by the door, or at the rack nearest to that part of the floor */
export function stopForCall(m: Model3D, call: IncidentCall, spots: Spot[]): Stop | null {
  if (call.target === DOOR_TARGET) return patrolStops(m, spots).find((s) => s.kind === 'door') ?? null
  const own = stopFor(m, call.target)
  if (own || !call.tile) return own
  // Ceiling fans and burst pipes have no front to stand at
  const near = nearestRack(m, call.tile)
  const stop = near && stopFor(m, near)
  return stop ? { ...stop, id: call.target } : null
}

/** Security rounds: the doors, and the end of every aisle looking down it */
export function patrolStops(m: Model3D, spots: Spot[]): Stop[] {
  // Watching a door from just off the walkway in front of it
  const doors = spots.filter((s) => s.kind === 'door').map((s, i): Stop => ({
    // Facing into the room, back to the door
    id: `door-${i}`, at: s.at, face: [-s.face[0], -s.face[1]], kind: 'door', step: [s.at[0] + s.face[0] * 0.4, s.at[1] + s.face[1] * 0.4],
  }))
  const lanes = m.rows.map((r) => r.z + r.front * DIM.rowPitch * 0.95)
  // Just off the walkway towards the wall, so people going by are not blocked
  const ends = lanes.flatMap((z, i) => ([-1, 1] as const).map((side): Stop => ({
    id: `aisle-${i}-${side}`, at: [walkwayX(m, side), z], face: [-side, 0], kind: 'aisle', step: [walkwayX(m, side) + side * 0.45, z],
  })))
  return [...doors, ...ends]
}

/** Along the aisle, round the row ends by a side walkway, then down the next aisle: never through a rack */
export function walkPath(m: Model3D, from: FloorPoint, to: FloorPoint): FloorPoint[] {
  const left = walkwayX(m, -1)
  const right = walkwayX(m, 1)
  const cost = (x: number) => Math.abs(from[0] - x) + Math.abs(to[0] - x)
  const onWalkway = (p: FloorPoint) => [left, right].find((x) => Math.abs(p[0] - x) < 0.01)
  const start = onWalkway(from)
  const end = onWalkway(to)
  // Two spots in the same aisle, or the same walkway, have nothing between them
  if (start === undefined && end === undefined && Math.abs(from[1] - to[1]) < 0.15) return [to]
  if (start !== undefined && start === end) return [to]
  if (start !== undefined && end !== undefined) {
    // Wall to opposite wall: cross by whichever aisle is the shortest detour
    const detour = (z: number) => Math.abs(from[1] - z) + Math.abs(to[1] - z)
    const lanes = [...m.rows.map((r) => r.z + r.front * DIM.rowPitch * 0.95), m.networkZ + DIM.rowPitch * 0.95]
    const lane = lanes.reduce((a, b) => (detour(b) < detour(a) ? b : a))
    return [[start, lane], [end, lane], to]
  }
  // Someone at a wall machine can only leave or arrive by that side's walkway
  const side = start ?? end ?? (cost(left) <= cost(right) ? left : right)
  return [[side, from[1]], [side, to[1]], to]
}

/** Where someone actually stands at a stop */
export const standAt = (stop: Stop): FloorPoint => stop.step ?? stop.at

/** Next place to visit on rounds; most stops suit the person's role, and none is next to someone already there */
export function pickStop(m: Model3D, role: StaffRole, random: () => number, spots: Spot[] = [], taken: FloorPoint[] = []): Stop | null {
  const all = (ids: Iterable<string>) => [...ids].map((id) => stopFor(m, id)).filter((s): s is Stop => !!s)
  const racks = all(m.racks.keys())
  const carts = spots.filter((s) => s.kind === 'cart').map((s, i): Stop => ({ id: `cart-${i}`, at: s.at, face: s.face, kind: 'cart' }))
  const preferred: Record<StaffRole, Stop[]> = {
    network_engineer: [...all(m.spines.keys()), ...all([ROUTER_ID]), ...carts],
    electrician: all(m.wall.filter((u) => u.kind === 'pdu').map((u) => u.id)),
    cooling_specialist: all(m.wall.filter((u) => u.kind !== 'pdu').map((u) => u.id)),
    security_officer: patrolStops(m, spots),
  }
  const own = preferred[role]
  const keen = role === 'security_officer' ? 0.9 : 0.6
  const pool = own.length && (random() < keen || !racks.length) ? own : racks
  const free = pool.filter((s) => taken.every((p) => Math.hypot(p[0] - standAt(s)[0], p[1] - standAt(s)[1]) >= PERSONAL_SPACE + 0.1))
  const from = free.length ? free : pool
  return from.length ? from[Math.floor(random() * from.length)] : null
}

/** What someone does at a stop: each trade has its own work, and an incident always gets hands-on work */
export function jobFor(role: StaffRole, stop: Stop, urgent: boolean, random: () => number): Job {
  if (stop.kind === 'cart') return { pose: 'typing', doing: 'on the crash cart console' }
  if (stop.kind === 'talk') return { pose: 'reading', doing: 'catching up on messages' }
  if (urgent && stop.kind === 'door') return { pose: role === 'security_officer' ? 'radio' : 'working', doing: 'securing the door' }
  const roll = random()
  const handsOn = urgent || roll < 0.7
  switch (role) {
    case 'security_officer':
      if (urgent) return { pose: 'working', doing: 'securing the area' }
      return { pose: 'radio', doing: stop.kind === 'door' ? 'checking the door' : 'on patrol' }
    case 'network_engineer':
      if (stop.kind === 'wall' || !handsOn) return { pose: 'reading', doing: 'checking port status' }
      return { pose: 'patching', doing: stop.kind === 'spine' ? 'patching spine uplinks' : 'reseating cables' }
    case 'electrician':
      if (stop.kind === 'wall') return { pose: 'kneeling', doing: 'testing breakers' }
      return handsOn ? { pose: 'kneeling', doing: 'checking the power strip' } : { pose: 'reading', doing: 'logging power readings' }
    case 'cooling_specialist':
      if (stop.kind === 'wall' && roll < 0.3) return { pose: 'kneeling', doing: 'changing filters' }
      return handsOn ? { pose: 'scanning', doing: 'thermal scan' } : { pose: 'reading', doing: 'checking temperatures' }
  }
}

/** Where to stand to talk to someone at `them`: beside them along the aisle or walkway, on the side nearer `from` */
export function talkSpot(m: Model3D, them: FloorPoint, from: FloorPoint, taken: FloorPoint[]): FloorPoint | null {
  const onWalkway = [-1, 1].some((side) => Math.abs(them[0] - walkwayX(m, side as 1 | -1)) < 0.01)
  const axis = onWalkway ? 1 : 0
  const toward = Math.sign(from[axis] - them[axis]) || 1
  const options = [toward, -toward].map((s) => {
    const p: FloorPoint = [...them]
    p[axis] += s * TALK_GAP
    return p
  })
  const { minZ, maxZ } = m.room
  const inside = (p: FloorPoint) => Math.abs(p[0]) <= walkwayX(m, 1) + 0.01 && p[1] > minZ + 0.7 && p[1] < maxZ - 0.7
  const free = (p: FloorPoint) => taken.every((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) >= PERSONAL_SPACE)
  return options.find((p) => inside(p) && free(p)) ?? null
}

export interface Walker {
  pos: FloorPoint
  heading: FloorPoint
  walking: boolean
  speed?: number
  /** Which way someone standing at work faces */
  face?: FloorPoint
  /** Has right of way where two routes cross */
  first?: boolean
}

/**
 * How someone walking along `dir` makes room: `blocked` to wait behind a person going the same way,
 * otherwise `give`, a sideways step in meters to the right of travel, held until they are past.
 * Someone standing at work is passed behind their back, never between them and the rack.
 * `inTheWay` says someone standing is close ahead on the route, for when there is no room to step aside.
 * `meet` says someone is coming the other way close ahead, and `yields` that they have right of way.
 * `squeezed` says people close ahead need passing on opposite sides, so there is no way between them yet.
 */
export function steer(self: FloorPoint, dir: FloorPoint, dodge: number, others: Walker[], speed = 1.1): { blocked: boolean; give: number; inTheWay: boolean; meet: boolean; yields: boolean; squeezed: boolean } {
  const right: FloorPoint = [-dir[1], dir[0]]
  let blocked = false
  let give = 0
  let inTheWay = false
  let meet = false
  let yields = false
  // The nearest person decides the side; two close ahead wanting opposite sides leave no way through
  let nearest = Infinity
  const sides = new Set<number>()
  const want = (g: number, ahead: number, dist: number) => {
    if (ahead > -0.1 && ahead < 1) sides.add(g)
    if (dist < nearest) {
      nearest = dist
      give = g
    }
  }
  for (const o of others) {
    const rx = o.pos[0] - self[0]
    const rz = o.pos[1] - self[1]
    const ahead = rx * dir[0] + rz * dir[1]
    const side = rx * right[0] + rz * right[1]
    const along = o.heading[0] * dir[0] + o.heading[1] * dir[1]
    // Someone stopped on their way is in the way like anyone standing
    const moving = o.walking && (o.speed ?? 1.1) > 0.15
    // Routes crossing: whoever does not have right of way waits if they would meet
    if (moving && Math.abs(along) < 0.5) {
      const vx = o.heading[0] * (o.speed ?? 1.1) - dir[0] * speed
      const vz = o.heading[1] * (o.speed ?? 1.1) - dir[1] * speed
      const v2 = vx * vx + vz * vz
      const when = v2 > 1e-6 ? Math.max(0, -(rx * vx + rz * vz) / v2) : 0
      const miss = Math.hypot(rx + vx * when, rz + vz * when)
      if (o.first && when < 1.6 && miss < PERSONAL_SPACE && ahead > -0.2) blocked = true
      continue
    }
    if (ahead < -0.5 || ahead > 1.8) continue
    if (moving && along > 0.5) {
      if (ahead > 0 && ahead < PERSONAL_SPACE + 0.15 && Math.abs(side) < PERSONAL_SPACE) blocked = true
      continue
    }
    // Where they are relative to the route itself, so the step aside holds while passing
    const offRoute = side + dodge
    if (Math.abs(offRoute) >= PERSONAL_SPACE + 0.1) continue
    if (moving) {
      // Away from where they actually are; dead ahead, both keep to their own right
      want(Math.abs(offRoute) > 0.1 ? -Math.sign(offRoute) * PASS_STEP : Math.abs(dodge) > 0.05 ? Math.sign(dodge) * PASS_STEP : PASS_STEP, ahead, Math.hypot(rx, rz))
      if (ahead > 0 && ahead < 1.2) {
        meet = true
        if (o.first) yields = true
      }
    } else {
      if (ahead > 0 && ahead < 0.9 && Math.abs(offRoute) < PERSONAL_SPACE) inTheWay = true
      // Away from whichever side they stand on; someone right on the route is passed behind their back
      const behind = Math.abs(offRoute) > 0.12 || !o.face ? -offRoute : -(o.face[0] * right[0] + o.face[1] * right[1])
      want((behind >= 0 ? 1 : -1) * PASS_STEP, ahead, Math.hypot(rx, rz))
    }
  }
  return { blocked, give, inTheWay, meet, yields, squeezed: sides.size > 1 }
}

// Where technicians walk in the 3D hall. Pure logic, no Three.js, so routes can be tested.
import type { StaffLook, StaffRole } from '@/stores/types'
import { DIM } from './layout'
import type { Model3D } from './layout'

export type FloorPoint = [number, number]
export interface Stop { id: string; at: FloorPoint; /** Direction to face while working there */ face: FloorPoint }
export interface TechInput { id: string; name: string; role: StaffRole; title?: string; look?: Partial<StaffLook> }

/** Side walkway between the row ends and the machines on the wall */
export function walkwayX(m: Model3D, side: 1 | -1): number {
  return side * (m.rowHalfW + 1.15)
}

/** Standing spot in front of a rack, spine or wall machine */
export function stopFor(m: Model3D, id: string): Stop | null {
  const rack = m.racks.get(id) ?? m.spines.get(id)
  if (rack) return { id, at: [rack.x, rack.z + rack.front * DIM.rowPitch * 0.95], face: [0, -rack.front] }
  const unit = m.wall.find((u) => u.id === id)
  if (!unit) return null
  const side = unit.side === 'A' ? -1 : 1
  return { id, at: [walkwayX(m, side), unit.z], face: [side, 0] }
}

/** Along the aisle, round the row ends by a side walkway, then down the next aisle: never through a rack */
export function walkPath(m: Model3D, from: FloorPoint, to: FloorPoint): FloorPoint[] {
  const left = walkwayX(m, -1)
  const right = walkwayX(m, 1)
  const cost = (x: number) => Math.abs(from[0] - x) + Math.abs(to[0] - x)
  const onWalkway = (p: FloorPoint) => [left, right].find((x) => Math.abs(p[0] - x) < 0.01)
  const start = onWalkway(from)
  const end = onWalkway(to)
  // Two spots in the same aisle have nothing between them
  if (start === undefined && end === undefined && Math.abs(from[1] - to[1]) < 0.15) return [to]
  if (start !== undefined && end !== undefined && start !== end) {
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

/** Next place to visit on rounds; most stops suit the person's role */
export function pickStop(m: Model3D, role: StaffRole, random: () => number): Stop | null {
  const racks = [...m.racks.keys()]
  const cooling = m.wall.filter((u) => u.kind !== 'pdu').map((u) => u.id)
  const preferred: Record<StaffRole, string[]> = {
    network_engineer: [...m.spines.keys()],
    electrician: m.wall.filter((u) => u.kind === 'pdu').map((u) => u.id),
    cooling_specialist: cooling,
    security_officer: [],
  }
  const own = preferred[role]
  const pool = own.length && (random() < 0.6 || !racks.length) ? own : racks
  return pool.length ? stopFor(m, pool[Math.floor(random() * pool.length)]) : null
}

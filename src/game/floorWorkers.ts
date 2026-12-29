/**
 * Staff on the isometric floor as plain data, in grid coordinates (fractions allowed). They patrol the
 * corridors and aisles, and go round the racks to incidents. No Phaser here, so it can be tested.
 */
import type { IncidentCall } from '@/stores/incidentCalls'
import { DOOR_TARGET } from '@/stores/incidentCalls'
import type { StaffRole } from '@/stores/types'
import { dispatch } from './dispatch'

export interface GridPoint { col: number; row: number }

export interface FloorPlan {
  cols: number
  /** Rows people can walk along: corridors and aisles */
  walkRows: number[]
  /** Whether a rack stands on this tile */
  occupied: (col: number, row: number) => boolean
  /** Where a spine switch stands, off the grid */
  spine: (id: string) => GridPoint | null
}

export interface FloorWorkerInput { id: string; name: string; role: StaffRole; title?: string }
export interface FloorWorker extends FloorWorkerInput {
  at: GridPoint
  path: GridPoint[]
  patrolRow: number
  /** Which end of the patrol row they are walking towards */
  dir: 1 | -1
  /** Tiles per second */
  pace: number
  call: IncidentCall | null
  worked: number
}

/** Heading to an incident is a run */
const RUN = 2.2
/** Just past the row ends, clear of the racks */
const EDGE = 0.6

const nearestRow = (plan: FloorPlan, row: number) => plan.walkRows.reduce((a, b) => (Math.abs(b - row) < Math.abs(a - row) ? b : a))

/** Where to stand for a call: a spot on a walkway, then a last step up to the equipment */
export function standFor(plan: FloorPlan, call: IncidentCall): GridPoint[] | null {
  if (!plan.walkRows.length) return null
  const first = Math.min(...plan.walkRows)
  const last = Math.max(...plan.walkRows)
  if (call.target === DOOR_TARGET) return [{ col: (plan.cols - 1) / 2, row: last }]
  if (!call.tile) {
    const spine = plan.spine(call.target)
    return spine && [{ col: Math.max(0, Math.min(plan.cols - 1, spine.col)), row: first }, spine]
  }
  const { col, row } = call.tile
  // Machines in an aisle or corridor: beside them
  if (plan.walkRows.includes(row)) return [{ col: col + (col + 1 < plan.cols ? 0.65 : -0.65), row }]
  // Racks: on the side towards the viewer, so the rack does not hide the work
  if (plan.walkRows.includes(row + 1)) return [{ col, row: row + 1 }, { col, row: row + 0.6 }]
  return [{ col, row: nearestRow(plan, row) }]
}

/** Along the walkways, and between them by a gap in the racks or round the end of the row */
export function route(plan: FloorPlan, from: GridPoint, to: GridPoint): GridPoint[] {
  const start = nearestRow(plan, from.row)
  const out: GridPoint[] = from.row === start ? [] : [{ col: from.col, row: start }]
  if (start !== to.row) {
    const [a, b] = [Math.min(start, to.row), Math.max(start, to.row)]
    const between = Array.from({ length: Math.max(0, b - a - 1) }, (_, i) => a + 1 + i).filter((r) => !plan.walkRows.includes(r))
    const gaps = Array.from({ length: plan.cols }, (_, c) => c).filter((c) => between.every((r) => !plan.occupied(c, r)))
    const cost = (c: number) => Math.abs(from.col - c) + Math.abs(to.col - c)
    const cross = [-EDGE, plan.cols - 1 + EDGE, ...gaps].reduce((x, y) => (cost(y) < cost(x) ? y : x))
    out.push({ col: cross, row: start }, { col: cross, row: to.row })
  }
  out.push(to)
  return out
}

export class FloorWorkers {
  workers: FloorWorker[] = []
  calls: IncidentCall[] = []
  private attended = new Set<string>()
  private random: () => number

  constructor(random: () => number = Math.random) {
    this.random = random
  }

  sync(plan: FloorPlan, list: FloorWorkerInput[]) {
    this.workers = this.workers.filter((w) => list.some((s) => s.id === w.id))
    if (!plan.walkRows.length) return
    for (const s of list) {
      if (this.workers.some((w) => w.id === s.id)) continue
      const patrolRow = this.pickRow(plan)
      this.workers.push({
        id: s.id, name: s.name, role: s.role, title: s.title,
        at: { col: this.random() * (plan.cols - 1), row: patrolRow }, path: [], patrolRow,
        dir: this.random() > 0.5 ? 1 : -1, pace: 0.85 + this.random() * 0.55, call: null, worked: 0,
      })
    }
  }

  private pickRow(plan: FloorPlan) {
    return plan.walkRows[Math.floor(this.random() * plan.walkRows.length)]
  }

  step(plan: FloorPlan, dt: number) {
    if (!plan.walkRows.length || dt <= 0) return
    const stands = new Map(this.calls.map((c) => [c.id, standFor(plan, c)]))
    const reachable = this.calls.filter((c) => stands.get(c.id))
    const orders = dispatch(reachable, this.workers, this.attended, (w, c) => {
      const [stand] = stands.get(c.id)!
      return Math.abs(w.at.col - stand.col) + Math.abs(w.at.row - stand.row)
    })
    for (const [w, call] of orders) {
      w.call = call
      w.worked = 0
      if (call) {
        const [stand, ...step] = stands.get(call.id)!
        w.path = [...route(plan, w.at, stand), ...step]
      } else w.path = []
    }
    for (const w of this.workers) this.move(plan, w, dt)
  }

  private move(plan: FloorPlan, w: FloorWorker, dt: number) {
    if (!w.path.length) {
      if (w.call) {
        w.worked += dt
        return
      }
      // A new floor plan can take a patrol row away
      if (!plan.walkRows.includes(w.patrolRow)) w.patrolRow = this.pickRow(plan)
      const end = (dir: 1 | -1) => (dir > 0 ? plan.cols - 1 : 0)
      if (w.at.row === w.patrolRow && Math.abs(w.at.col - end(w.dir)) < 0.01) w.dir = w.dir > 0 ? -1 : 1
      w.path = route(plan, w.at, { col: end(w.dir), row: w.patrolRow })
    }
    let left = w.pace * (w.call ? RUN : 1) * dt
    while (left > 0 && w.path.length) {
      const [next] = w.path
      const [dc, dr] = [next.col - w.at.col, next.row - w.at.row]
      const dist = Math.hypot(dc, dr)
      if (dist <= left) {
        w.at = next
        w.path.shift()
        left -= dist
      } else {
        w.at = { col: w.at.col + (dc / dist) * left, row: w.at.row + (dr / dist) * left }
        left = 0
      }
    }
  }
}

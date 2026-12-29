import type { IncidentCall } from '@/stores/incidentCalls'
import type { StaffRole } from '@/stores/types'

/** Time someone spends at the scene before they can leave it, even if the incident ended on the way there */
export const WORK_SECONDS = 5
/** How much further away the right trade may be, in meters or tiles, and still go first: most of the biggest hall */
const TRADE_REACH = 30
/** Security covers equipment only when nobody else can */
const LAST_RESORT = 1000

export interface Responder {
  id: string
  role: StaffRole
  call: IncidentCall | null
  /** Seconds spent at the scene of the current call */
  worked: number
}

/**
 * Who goes where, shared by both views. Returns only the changes: a call to head to, or null to go
 * back to normal rounds. `attended` remembers the live calls someone has already worked on, and is
 * updated here: with more incidents than staff, people move on to one nobody has seen yet.
 */
export function dispatch<T extends Responder>(calls: IncidentCall[], people: T[], attended: Set<string>, distance: (person: T, call: IncidentCall) => number): Map<T, IncidentCall | null> {
  const orders = new Map<T, IncidentCall | null>()
  const live = new Map(calls.map((c) => [c.id, c]))
  for (const id of attended) if (!live.has(id)) attended.delete(id)
  for (const p of people) {
    if (!p.call || p.worked < WORK_SECONDS) continue
    const now = live.get(p.call.id)
    if (!now) orders.set(p, null)
    else {
      attended.add(now.id)
      // The trouble moved, such as a fire to a hotter rack
      if (now.target !== p.call.target) orders.set(p, now)
    }
  }
  const held = new Set(people.flatMap((p) => p.call?.id ?? []))
  const pending = calls.filter((c) => !held.has(c.id)).sort((a, b) => Number(attended.has(a.id)) - Number(attended.has(b.id)))
  for (const call of pending) {
    const open = people.filter((p) => !orders.get(p))
    const over = (p: T) => !!p.call && !live.has(p.call.id)
    // Someone still there from an earlier incident carries on with this one
    let free = open.filter((p) => over(p) && p.call?.target === call.target)
    if (!free.length) free = open.filter((p) => !p.call || orders.has(p))
    if (!free.length && !attended.has(call.id)) {
      free = open.filter(over)
      if (!free.length) free = open.filter((p) => p.worked >= WORK_SECONDS)
    }
    if (!free.length) continue
    const cost = (p: T) => distance(p, call)
      + (call.role && p.role !== call.role ? (p.role === 'security_officer' ? LAST_RESORT : TRADE_REACH) : 0)
    orders.set(free.reduce((a, b) => (cost(b) < cost(a) ? b : a)), call)
  }
  return orders
}

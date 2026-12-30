/**
 * Where on the floor each active incident needs someone, and which trade it suits. Both views send
 * their technicians to these calls, so an incident is attended in the same place whichever is open.
 */
import { burningCabinet } from './alerts'
import type {
  ActiveIncident, Cabinet, ChillerPlant, CoolingUnit, GPUPod, IBLink, IncidentSeverity, InRowCooling, PDU, SpineSwitch, StaffRole,
} from './types'

export interface IncidentCall {
  /** The incident's id, or `fire` */
  id: string
  /** Equipment id, `door`, or a floor tile as `tile:col,row`. One person covers every call at a target */
  target: string
  /** Floor tile of the target; spines and the door have a place of their own */
  tile: { col: number; row: number } | null
  /** Target in words, to follow "heading to" */
  place: string
  /** What is wrong there */
  what: string
  /** The trade that goes first; null when anyone will do */
  role: StaffRole | null
  /** The game says this is where the fault is, rather than somewhere sensible to deal with it from */
  exact: boolean
}

export interface CallWorld {
  activeIncidents: ActiveIncident[]
  fireActive: boolean
  cabinets: Cabinet[]
  spineSwitches: SpineSwitch[]
  pdus: PDU[]
  coolingUnits: CoolingUnit[]
  inRowCoolers: InRowCooling[]
  chillerPlants: ChillerPlant[]
  gpuPods: GPUPod[]
  ibLinks: IBLink[]
  activeSiteId: string | null
}

export const FIRE_CALL = 'fire'
export const DOOR_TARGET = 'door'

const SECURITY_TYPES = ['tailgating', 'social_engineering', 'break_in']
const SEVERITY_ORDER: Record<IncidentSeverity, number> = { critical: 0, major: 1, minor: 2 }

function roleFor({ def }: ActiveIncident): StaffRole {
  if (SECURITY_TYPES.includes(def.type)) return 'security_officer'
  switch (def.effect) {
    case 'power_surge': return 'electrician'
    case 'cooling_failure':
    case 'chiller_failure':
    case 'pipe_failure':
    case 'heat_spike': return 'cooling_specialist'
    case 'ai_cabinet': return def.type === 'thermal_runaway' ? 'cooling_specialist' : 'network_engineer'
    default: return 'network_engineer'
  }
}

function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  // Final mix, so ids that differ only in the last digit still spread out
  h = Math.imul(h ^ (h >>> 15), 2246822507)
  return (h ^ (h >>> 13)) >>> 0
}

/** Same pick for an incident every time, even as other equipment is added or removed around it */
function pickFor<T extends { id: string }>(incidentId: string, list: T[]): T | null {
  let best: T | null = null
  let top = -1
  for (const item of list) {
    const score = hash(`${incidentId}|${item.id}`)
    if (score > top) [best, top] = [item, score]
  }
  return best
}

type Place = Pick<IncidentCall, 'target' | 'tile' | 'place' | 'exact'>

function placeFor(i: ActiveIncident, w: CallWorld): Place | null {
  const onFloor = [...w.cabinets, ...w.coolingUnits, ...w.inRowCoolers, ...w.chillerPlants, ...w.pdus]
  const at = (item: { id: string; col?: number; row?: number } | null | undefined, exact: boolean): Place | null => item
    ? { target: item.id, tile: item.col === undefined || item.row === undefined ? null : { col: item.col, row: item.row }, place: item.id, exact }
    : null
  const find = (id: string | undefined) => onFloor.find((e) => e.id === id) ?? w.spineSwitches.find((e) => e.id === id)

  const regional = i.def.type.startsWith('regional_')
  // A disaster at another site is not for the people on this floor
  if (regional && i.affectedHardwareId !== w.activeSiteId) return null
  if (!regional) {
    const rackOfLink = i.affectedLinkKey?.split(':')[0] ?? w.ibLinks.find((l) => l.id === i.affectedIbLinkId)?.toSwitchId
    const known = at(find(i.affectedCabinetId) ?? find(i.affectedHardwareId) ?? find(rackOfLink), true)
    if (known) return known
    if (i.affectedTile) {
      const { col, row } = i.affectedTile
      return { target: `tile:${col},${row}`, tile: i.affectedTile, place: 'the burst pipe', exact: true }
    }
    if (i.affectedPodId) {
      const pod = w.gpuPods.find((p) => p.id === i.affectedPodId)
      return at(pickFor(i.id, w.cabinets.filter((c) => pod?.cabinetIds.includes(c.id))), false)
    }
    // The rack or switch at fault is not in this hall, such as after moving to another site
    if (i.affectedCabinetId || i.affectedLinkKey || i.def.effect === 'hardware_failure') return null
  }

  // The rest hit the whole facility, so someone goes to the equipment it is dealt with from
  if (!w.cabinets.length) return null
  if (SECURITY_TYPES.includes(i.def.type)) return { target: DOOR_TARGET, tile: null, place: 'the main door', exact: false }
  const role = roleFor(i)
  const plant: { id: string }[] = role === 'electrician' ? w.pdus
    : role === 'cooling_specialist' ? [...w.coolingUnits, ...w.inRowCoolers, ...w.chillerPlants]
      : w.spineSwitches
  return at(pickFor(i.id, plant.length ? plant : w.cabinets), false)
}

/** Everyone needed on this floor right now, most urgent first, with at most one call for each target */
export function incidentCalls(w: CallWorld): IncidentCall[] {
  const calls: IncidentCall[] = []
  const burning = w.fireActive ? burningCabinet(w.cabinets) : null
  if (burning) {
    calls.push({ id: FIRE_CALL, target: burning.id, tile: { col: burning.col, row: burning.row }, place: burning.id, what: 'Fire', role: null, exact: true })
  }
  const active = w.activeIncidents.filter((i) => !i.resolved)
    .sort((a, b) => SEVERITY_ORDER[a.def.severity] - SEVERITY_ORDER[b.def.severity])
  for (const i of active) {
    const place = placeFor(i, w)
    if (!place) continue
    const same = calls.find((c) => c.target === place.target)
    if (same) same.exact ||= place.exact
    else calls.push({ id: i.id, ...place, what: i.def.label, role: roleFor(i) })
  }
  return calls
}

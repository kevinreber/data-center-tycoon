// Why something can't be built right now, in words the player can act on. Each function returns null when it can be built.
import { MAX_SERVERS_PER_CABINET, RACK_COST } from './constants'
import { getSuiteLimits } from './calculations'
import { GPU_POD_CONFIG, LIQUID_COOLING_CONFIG } from './configs/equipment'
import { SUITE_TIERS, SUITE_TIER_ORDER } from './configs/infrastructure'
import type { Cabinet, DataCenterLayout, GPUPodSize, SpineSwitch, SuiteTier } from './types'

export interface CapacityState {
  cabinets: Cabinet[]
  spineSwitches: SpineSwitch[]
  suiteTier: SuiteTier
  customLayout: DataCenterLayout | null
  money: number
  sandboxMode: boolean
  unlockedTech: string[]
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
const noCash = (cost: number, money: number) => `Not enough cash: costs $${cost.toLocaleString()}, you have $${Math.floor(money).toLocaleString()}.`

/** What to do once the suite itself is the limit */
export function growSuite(tier: SuiteTier, limit: 'maxCabinets' | 'maxSpines'): string {
  const next = SUITE_TIER_ORDER[SUITE_TIER_ORDER.indexOf(tier) + 1]
  if (!next) return `This is the largest suite. ${limit === 'maxCabinets' ? 'Select a cabinet to remove it, or open' : 'To keep growing, open'} another site in Global Expansion.`
  const config = SUITE_TIERS[next]
  return `Upgrade to the ${config.label} in the Facility panel to fit ${config[limit]}.`
}

const layoutOf = (s: CapacityState) => s.customLayout ?? SUITE_TIERS[s.suiteTier].layout

/** First run of `needed` empty side-by-side positions in a cabinet row */
export function findOpenRun(s: CapacityState, needed: number): { col: number; row: number } | null {
  for (const row of layoutOf(s).cabinetRows) {
    const taken = new Set(s.cabinets.filter((c) => c.row === row.gridRow).map((c) => c.col))
    let run = 0
    for (let col = 0; col < row.slots; col++) {
      run = taken.has(col) ? 0 : run + 1
      if (run === needed) return { col: col - needed + 1, row: row.gridRow }
    }
  }
  return null
}

/** Space only, ignoring cash, so other messages can tell whether another cabinet is an option */
function cabinetSpaceBlock(s: CapacityState): string | null {
  const { maxCabinets } = getSuiteLimits(s.suiteTier)
  if (s.cabinets.length >= maxCabinets) return `No room for another cabinet: ${s.cabinets.length} of ${maxCabinets} used. ${growSuite(s.suiteTier, 'maxCabinets')}`
  if (!findOpenRun(s, 1)) return 'Every position in your rows is taken. Add or widen a row to make room.'
  return null
}

export function cabinetBlock(s: CapacityState): string | null {
  return cabinetSpaceBlock(s) ?? (s.money < RACK_COST.cabinet ? noCash(RACK_COST.cabinet, s.money) : null)
}

export function serverBlock(s: CapacityState): string | null {
  if (!s.cabinets.length) return 'Place a cabinet first. Servers go inside cabinets.'
  if (s.cabinets.every((c) => c.serverCount >= MAX_SERVERS_PER_CABINET)) {
    return `Every cabinet is full (${MAX_SERVERS_PER_CABINET} servers each)${cabinetSpaceBlock(s) ? ', and there is no room for another cabinet.' : '. Place another cabinet to add more.'}`
  }
  return s.money < RACK_COST.server ? noCash(RACK_COST.server, s.money) : null
}

export function leafBlock(s: CapacityState): string | null {
  if (!s.cabinets.length) return 'Place a cabinet first. Leaf switches go on top of cabinets.'
  if (s.cabinets.every((c) => c.hasLeafSwitch)) return 'Every cabinet already has its leaf switch.'
  return s.money < RACK_COST.leaf_switch ? noCash(RACK_COST.leaf_switch, s.money) : null
}

export function spineBlock(s: CapacityState): string | null {
  const { maxSpines } = getSuiteLimits(s.suiteTier)
  if (s.spineSwitches.length >= maxSpines) return `No room for another spine switch: ${s.spineSwitches.length} of ${maxSpines} used. ${growSuite(s.suiteTier, 'maxSpines')}`
  return s.money < RACK_COST.spine_switch ? noCash(RACK_COST.spine_switch, s.money) : null
}

export function podBlock(s: CapacityState, size: GPUPodSize): string | null {
  const pod = GPU_POD_CONFIG[size]
  const cooling = LIQUID_COOLING_CONFIG[pod.requiredLiquidCooling]
  if (cooling.requiresTech && !s.unlockedTech.includes(cooling.requiresTech)) return `Needs ${cooling.label} research first.`
  const { maxCabinets } = getSuiteLimits(s.suiteTier)
  const left = Math.max(0, maxCabinets - s.cabinets.length)
  if (left < pod.cabinetCount) {
    return `Needs room for ${plural(pod.cabinetCount, 'cabinet')}, but ${left ? `only ${left}` : 'none'} of ${maxCabinets} ${left === 1 ? 'is' : 'are'} left.`
  }
  if (!findOpenRun(s, pod.cabinetCount)) return `Needs ${pod.cabinetCount} empty positions side by side in one row, and no row has that.`
  if (!s.sandboxMode && s.money < pod.installCost) return noCash(pod.installCost, s.money)
  return null
}

/** For one cabinet with no server slots left */
export function fullCabinetNote(cabinet: Cabinet, s: CapacityState): string {
  const others = s.cabinets.filter((c) => c.serverCount < MAX_SERVERS_PER_CABINET).length
  const next = others ? `${plural(others, 'other cabinet')} still ${others === 1 ? 'has' : 'have'} room. Turn on Free slots to see ${others === 1 ? 'it' : 'them'}.` : cabinetSpaceBlock(s) ?? 'Place another cabinet to add more.'
  return `This ${cabinet.density === 'standard' ? 'cabinet' : 'GPU rack'} is full: ${cabinet.serverCount} of ${MAX_SERVERS_PER_CABINET} servers. ${next}`
}

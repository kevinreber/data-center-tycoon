/** What the floating alerts say about where trouble is and how to fix it, in player-facing words */
import type { Cabinet, Generator, SuppressionType } from './types'

/** The rack a fire is burning in: the store keeps one fire for the hall, in the hottest rack */
export function burningCabinet(cabinets: Cabinet[]): Cabinet | null {
  return cabinets.reduce<Cabinet | null>((a, b) => (!a || b.heatLevel > a.heatLevel ? b : a), null)
}

/** What to do about a grid outage, given the backup generators on hand */
export function outageFix(generators: Generator[], ticksLeft: number): string {
  if (generators.some((g) => g.status === 'running')) return `A generator is carrying the load; the grid is back in ${ticksLeft} ticks`
  if (!generators.length) return 'No backup power: buy a generator in Operations'
  if (generators.some((g) => g.status === 'standby' && g.fuelRemaining > 0)) return 'Start a backup generator in Operations'
  return 'Generators are cooling down or out of fuel: check them in Operations'
}

/** What to do about a fire, given the suppression installed */
export function fireFix(suppression: SuppressionType, rackId: string | null): string {
  if (suppression === 'none') return 'No fire suppression: install gas (no damage) or water in Operations'
  return `Suppression is on it. Cool ${rackId ?? 'the hottest rack'} so it does not reignite`
}

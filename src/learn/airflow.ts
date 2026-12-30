// A small mixing model of one hall, for the containment lesson. Illustrative, not a measurement:
// the leak shares are chosen to show why gaps matter, and the rest is simple bookkeeping of heat.

export type AisleMode = 'open' | 'cold' | 'hot'
/** The recommended range for air going into servers (ASHRAE) */
export const INTAKE_C = { min: 18, max: 27 }
/** How much warmer air is when it leaves a server */
export const SERVER_RISE_C = 12
/** Air sent out, as a share of what the servers breathe in */
export const AIR = { min: 0.6, max: 1.4, normal: 1 }
export const SUPPLY_C = { min: 14, max: 26, normal: 18 }
/** Share of the cold air that slips past the servers without cooling anything */
const LOST: Record<AisleMode, number> = { open: 0.35, cold: 0.05, hot: 0.05 }

export interface AirState {
  /** Air going into the servers */
  intakeC: number
  /** Where people stand: the hall outside the contained aisle */
  roomC: number
  /** Share of full fan power. It grows with the cube of the air moved */
  fanPower: number
  /** Share of what the servers breathe that is their own hot air again */
  reused: number
}

export function airState(mode: AisleMode, air: number, supplyC: number): AirState {
  const reused = Math.max(0, 1 - air * (1 - LOST[mode]))
  // Hot air is always one server's worth warmer than what went in, so reused heat piles up
  const intakeC = supplyC + (reused * SERVER_RISE_C) / (1 - reused)
  const returnC = supplyC + SERVER_RISE_C / air
  const roomC = mode === 'open' ? (supplyC + returnC) / 2 : mode === 'cold' ? returnC : intakeC
  return { intakeC, roomC, fanPower: (air / AIR.max) ** 3, reused }
}

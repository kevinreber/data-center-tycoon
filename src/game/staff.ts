import type { ShiftPattern, StaffMember, StaffRole } from '@/stores/types'

/** Role colors shared by the isometric worker markers and the 3D techs */
export const WORKER_ROLE_COLORS: Record<string, number> = {
  network_engineer: 0x00ff88,   // green
  electrician: 0xffcc00,        // yellow
  cooling_specialist: 0x00aaff, // blue
  security_officer: 0xff4444,   // red
}

/** Job titles that stand apart from the role they work as */
const TITLE_COLORS: Record<string, number> = {
  SRE: 0xa970ff, // purple
}

export function staffColor({ role, title }: { role: string; title?: string }): number {
  return TITLE_COLORS[title ?? ''] ?? WORKER_ROLE_COLORS[role] ?? 0xcccccc
}

export const ROLE_LABELS: Record<StaffRole, string> = {
  network_engineer: 'network engineer',
  electrician: 'electrician',
  cooling_specialist: 'cooling specialist',
  security_officer: 'security officer',
}

export function isOnFloor(s: StaffMember, gameHour: number, shiftPattern: ShiftPattern): boolean {
  const isNight = gameHour < 6 || gameHour >= 22
  const isDayNight = shiftPattern === 'day_night' || shiftPattern === 'round_the_clock'
  const isRoundClock = shiftPattern === 'round_the_clock'
  return isRoundClock || (isDayNight && !isNight) || (!isNight && shiftPattern === 'day_only') || s.fatigueLevel < 90
}

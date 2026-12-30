import { useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useGameStore } from '@/stores/gameStore'
import { incidentCalls } from '@/stores/incidentCalls'
import type { IncidentCall } from '@/stores/incidentCalls'

/** Where staff are needed right now; both views send people to the same places */
export function useIncidentCalls(): IncidentCall[] {
  const world = useGameStore(useShallow((s) => ({
    activeIncidents: s.activeIncidents, fireActive: s.fireActive, cabinets: s.cabinets, spineSwitches: s.spineSwitches,
    pdus: s.pdus, coolingUnits: s.coolingUnits, inRowCoolers: s.inRowCoolers, chillerPlants: s.chillerPlants,
    gpuPods: s.gpuPods, ibLinks: s.ibLinks, activeSiteId: s.activeSiteId,
  })))
  return useMemo(() => incidentCalls(world), [world])
}

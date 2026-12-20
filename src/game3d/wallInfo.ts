// Explains the machines along the walls using the same rules the simulation applies
import { getCabinetsInPDURange, getPDULoad, manhattanDist } from '@/stores/calculations'
import { getChillerConnection } from '@/stores/chiller'
import { CHILLER_PLANT_CONFIG, COOLING_UNIT_CONFIG } from '@/stores/configs/equipment'
import { INROW_COOLING_OPTIONS, PDU_OPTIONS } from '@/stores/configs/infrastructure'
import type { Cabinet, ChillerPlant, CoolingPipe, CoolingUnit, InRowCooling, PDU } from '@/stores/types'

export interface WallState {
  cabinets: Cabinet[]
  coolingUnits: CoolingUnit[]
  inRowCoolers: InRowCooling[]
  pdus: PDU[]
  chillerPlants: ChillerPlant[]
  coolingPipes: CoolingPipe[]
}
export interface WallInfo { title: string; does: string; status: string; problem: boolean; servedIds: string[] }

const ROLE_TEXT: Record<string, string> = {
  crac: 'Pulls warm room air in, cools it with its own refrigerant, and blows it back to the racks.',
  crah: 'Pulls warm room air across a coil of chilled water and blows it back to the racks. The overhead pipes feed it.',
  immersion_pod: 'Cools one rack’s worth of hardware by submerging it in a non-conductive liquid.',
}

export function describeWallUnit(s: WallState, id: string): WallInfo | null {
  const within = (u: { col: number; row: number }, range: number) =>
    s.cabinets.filter((c) => manhattanDist(u.col, u.row, c.col, c.row) <= range).map((c) => c.id)

  const unit = s.coolingUnits.find((u) => u.id === id)
  if (unit) {
    const config = COOLING_UNIT_CONFIG.find((c) => c.type === unit.type)
    if (!config) return null
    const servedIds = within(unit, config.range)
    const powered = s.cabinets.filter((c) => c.powerStatus && servedIds.includes(c.id)).length
    const stretched = powered > config.maxCabinets
    const chiller = unit.type !== 'crah' || !s.chillerPlants.length ? ''
      : getChillerConnection(unit, s.chillerPlants, s.coolingPipes).connected ? ' Boosted by a chiller plant.' : ' Not piped to a chiller, so it runs below its rating.'
    return {
      title: config.label,
      does: ROLE_TEXT[unit.type] ?? config.description,
      status: !unit.operational ? 'Failed: it is not cooling anything right now.'
        : `Cooling ${powered} racks; full strength covers ${config.maxCabinets}.${stretched ? ' It is stretched thin.' : ''}${chiller}`,
      problem: !unit.operational || stretched,
      servedIds,
    }
  }

  const inRow = s.inRowCoolers.find((u) => u.id === id)
  if (inRow) {
    const range = INROW_COOLING_OPTIONS.find((o) => o.label === inRow.label)?.range ?? 1
    const servedIds = within(inRow, range)
    return {
      title: inRow.label,
      does: 'Cools a short stretch of racks at close range, catching hot exhaust before it mixes into the room.',
      status: `Cooling ${servedIds.length} racks nearby.`,
      problem: false,
      servedIds,
    }
  }

  const pdu = s.pdus.find((u) => u.id === id)
  if (pdu) {
    const config = PDU_OPTIONS.find((o) => o.label === pdu.label)
    if (!config) return null
    const load = getPDULoad(pdu, s.cabinets, config)
    const over = load > pdu.maxCapacityKW
    return {
      title: `${pdu.label} (power distribution unit)`,
      does: 'Takes the building’s power feed and splits it into protected circuits for the racks.',
      status: `Carrying ${load.toFixed(1)} of ${pdu.maxCapacityKW} kW.${over ? ' Overloaded: the racks it feeds run hotter and earn less.' : ''}`,
      problem: over,
      servedIds: getCabinetsInPDURange(pdu, s.cabinets, config).map((c) => c.id),
    }
  }

  const plant = s.chillerPlants.find((u) => u.id === id)
  if (plant) {
    const config = CHILLER_PLANT_CONFIG.find((c) => c.tier === plant.tier)
    if (!config) return null
    const fed = s.coolingUnits.filter((u) => u.type === 'crah' && getChillerConnection(u, [plant], s.coolingPipes).connected).length
    return {
      title: config.label,
      does: 'Makes the chilled water that the CRAH units use. It cools the machines that cool the racks.',
      status: !plant.operational ? 'Failed: the units it feeds have lost their boost.' : `Feeding ${fed} CRAH unit${fed === 1 ? '' : 's'}, each ${Math.round(config.efficiencyBonus * 100)}% stronger.`,
      problem: !plant.operational,
      servedIds: [],
    }
  }
  return null
}

// The Learning Hall's own data center: one of everything, so it looks the same
// whatever the player has built, and never touches their game.
import { FLOOR_PLAN_CONFIG, generateLayout } from '@/stores/configs/infrastructure'
import type { Cabinet, IBLink, IBSwitch } from '@/stores/types'
import type { Input3D } from '@/game3d/layout'

const COLS = 6
/** Grid rows from generateLayout(3): servers face the GPU racks across the first cold aisle */
const SERVER_ROW = 1
const GPU_ROW = 3
const BACK_ROW = 5
const POD = 'learn-pod'
const RAILS = 4

function rack(id: string, col: number, row: number, extra: Partial<Cabinet> = {}): Cabinet {
  return {
    id, col, row, environment: 'production', customerType: 'general', serverCount: 4, hasLeafSwitch: true, powerStatus: true,
    heatLevel: 32, serverAge: 0, facing: row === GPU_ROW ? 'north' : 'south', density: 'standard', gpuCount: 0,
    liquidCooling: 'none', podId: null, ...extra,
  }
}

export function learningHall(): Input3D {
  const cols = Array.from({ length: COLS }, (_, i) => i)
  const gpuRacks = cols.slice(1, 5).map((col) => rack(`GPU-${col}`, col, GPU_ROW, {
    density: 'high_density', gpuCount: 8, liquidCooling: 'direct_to_chip', podId: POD, customerType: 'ai_lab',
  }))
  const cabinets = [
    ...cols.map((col) => rack(`SRV-${col + 1}`, col, SERVER_ROW)),
    ...gpuRacks,
    ...cols.map((col) => rack(col === 0 ? 'MGMT-1' : `SRV-${col + COLS}`, col, BACK_ROW, col === 0 ? { environment: 'management' } : {})),
  ]
  const ibSwitches: IBSwitch[] = []
  const ibLinks: IBLink[] = []
  for (let rail = 0; rail < RAILS; rail++) {
    const [leaf, spine] = (['ib_leaf', 'ib_spine'] as const).map((type): IBSwitch => ({
      id: `${type}-${rail}`, type, podId: POD, rail, portsTotal: type === 'ib_leaf' ? 32 : 64, portsUsed: 1, errorRate: 0, operational: true,
    }))
    ibSwitches.push(leaf, spine)
    for (const to of [...gpuRacks.map((c) => c.id), spine.id]) {
      ibLinks.push({
        id: `${leaf.id}>${to}`, fromSwitchId: leaf.id, toSwitchId: to, fabricId: 'learn-fabric', rail, bandwidthGbps: 400,
        utilizationPct: 60, errorCount: 0, status: 'healthy', lastErrorTick: -1,
      })
    }
  }
  return {
    cabinets, layout: generateLayout(3, COLS), cols: COLS, maxRows: FLOOR_PLAN_CONFIG.standard.maxCabinetRows,
    spineSwitches: ['SPINE-1', 'SPINE-2'].map((id) => ({ id, powerStatus: true })),
    ibSwitches, ibLinks,
    coolingUnits: [
      { id: 'CRAH-1', type: 'crah', col: 0, row: SERVER_ROW, operational: true },
      { id: 'CRAC-1', type: 'crac', col: COLS - 1, row: BACK_ROW, operational: true },
    ],
    chillerPlants: [{ id: 'CHILLER-1', col: 0, row: BACK_ROW, tier: 'basic', operational: true }],
    pdus: [{ id: 'PDU-1', col: COLS - 1, row: SERVER_ROW, maxCapacityKW: 80, label: 'Intelligent PDU' }],
    cableTrays: [], busways: [], crossConnects: [], inRowCoolers: [],
    // The aisle the servers breathe in from is closed; the hot one behind the GPU racks is left open to compare
    aisleContainments: [0],
    coolingType: 'water', powerRedundancy: '2N', raisedFloorTier: 'basic', suppression: 'none',
  }
}

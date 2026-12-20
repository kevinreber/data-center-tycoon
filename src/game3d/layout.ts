// Pure geometry for the realistic 3D view: turns game state into real-world
// positions (meters) and cable routes. No Three.js here so it can be unit tested.
import type {
  Busway, Cabinet, CableTray, ChillerPlant, CoolingType, CoolingUnit, CrossConnect, DataCenterLayout,
  IBLink, IBSwitch, InRowCooling, PDU, PowerRedundancy, RaisedFloorTier, SpineSwitch, SuppressionType,
} from '@/stores/types'

import { MAX_SERVERS_PER_CABINET } from '@/stores/constants'

export type Vec3 = [number, number, number]

/** Standard 600 mm wide, 1.1 m deep, 42U rack on a 1.2 m aisle pitch */
export const DIM = {
  colPitch: 0.62,
  rowPitch: 1.2,
  rackW: 0.6,
  rackD: 1.1,
  rackH: 2.05,
  leafY: 1.93,
  /** Overhead layers, lowest first */
  fiberY: 2.55,
  /** Above the fiber trunks and busway B, which it crosses */
  ladderY: 2.9,
  busAY: 2.5,
  busBY: 2.78,
  ibY: 3.0,
  /** Player-placed trays cross every row, so they get a level of their own */
  crossTrayY: 3.2,
  pipeY: 3.4,
  ceilingY: 4,
  racewayW: 0.3,
  /** Offsets from the rack centre towards its front */
  fiberOffset: 0.34,
  ladderOffset: -0.04,
  busOffset: -0.4,
} as const

export interface Input3D {
  cabinets: Cabinet[]
  spineSwitches: SpineSwitch[]
  layout: DataCenterLayout
  cols: number
  /** Most cabinet rows this suite tier allows */
  maxRows: number
  cableTrays: CableTray[]
  busways: Busway[]
  crossConnects: CrossConnect[]
  pdus: PDU[]
  coolingUnits: CoolingUnit[]
  inRowCoolers: InRowCooling[]
  chillerPlants: ChillerPlant[]
  aisleContainments: number[]
  ibSwitches: IBSwitch[]
  ibLinks: IBLink[]
  coolingType: CoolingType
  powerRedundancy: PowerRedundancy
  raisedFloorTier: RaisedFloorTier
  /** Fire suppression: sprinklers, gas nozzles or neither */
  suppression?: SuppressionType
}

export interface RackPos { x: number; z: number; /** +1 when the front faces +z (south), -1 when it faces north */ front: 1 | -1 }
export type TrunkSide = 'A' | 'B'

export interface FiberRoute {
  id: string
  cabinetId: string
  spineId: string
  trunk: TrunkSide
  points: Vec3[]
  length: number
}
export interface IBRoute { id: string; cabinetId: string; podId: string; points: Vec3[]; length: number }
export interface CopperRoute { id: string; cabinetId: string; points: Vec3[]; length: number }

export interface RowInfo { gridRow: number; z: number; front: 1 | -1; hasFiber: boolean; hasIB: boolean; cabinetIds: string[] }

export type WallKind = 'crac' | 'crah' | 'immersion_pod' | 'in_row' | 'pdu' | 'chiller'
export interface WallUnit { id: string; kind: WallKind; side: TrunkSide; x: number; z: number; /** Length available along the wall */ width: number; operational: boolean }

export interface Model3D {
  room: { minX: number; maxX: number; minZ: number; maxZ: number }
  rowHalfW: number
  trunkX: Record<TrunkSide, number>
  ladderTrunkX: number
  ibTrunkX: number
  networkZ: number
  racks: Map<string, RackPos>
  spines: Map<string, RackPos>
  ibRacks: Map<string, RackPos>
  rows: RowInfo[]
  fiber: FiberRoute[]
  ib: IBRoute[]
  copper: CopperRoute[]
  /** Where management copper terminates: a management cabinet, the spine row, or nowhere */
  copperTarget: string | null
  feeds: TrunkSide[]
  wall: WallUnit[]
}

export function pathLength(points: Vec3[]): number {
  let sum = 0
  for (let i = 1; i < points.length; i++) {
    sum += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1], points[i][2] - points[i - 1][2])
  }
  return sum
}

/** Spreads cable n over a tray cross-section: [offset across the tray, height above its base] */
function lane(n: number, width: number, perLayer: number): [number, number] {
  const i = n % perLayer
  return [((i + 0.5) / perLayer - 0.5) * width, 0.012 + (Math.floor(n / perLayer) % 7) * 0.012]
}

/** Spines alternate between the two trunks, so losing one trunk never isolates a rack */
export function trunkForSpine(index: number): TrunkSide {
  return index % 2 === 0 ? 'A' : 'B'
}

export function buildModel(s: Input3D): Model3D {
  const colX = (col: number) => (col - (s.cols - 1) / 2) * DIM.colPitch
  const rowZ = (row: number) => (row - (s.layout.totalGridRows - 1) / 2) * DIM.rowPitch

  const racks = new Map<string, RackPos>()
  for (const c of s.cabinets) racks.set(c.id, { x: colX(c.col), z: rowZ(c.row), front: c.facing === 'north' ? -1 : 1 })

  // Network row behind the top corridor: spine racks, then one InfiniBand rack per GPU pod
  const networkZ = rowZ(0) - DIM.rowPitch * 1.2
  const podIds = [...new Set(s.ibSwitches.map((sw) => sw.podId))]
  const networkCount = s.spineSwitches.length + podIds.length
  const networkX = (i: number) => (i - (networkCount - 1) / 2) * DIM.colPitch
  const spines = new Map<string, RackPos>()
  s.spineSwitches.forEach((sp, i) => spines.set(sp.id, { x: networkX(i), z: networkZ, front: 1 }))
  const ibRacks = new Map<string, RackPos>()
  podIds.forEach((id, i) => ibRacks.set(id, { x: networkX(s.spineSwitches.length + i), z: networkZ, front: 1 }))

  const rowHalfW = (Math.max(s.cols, networkCount) * DIM.colPitch) / 2
  const trunkX: Record<TrunkSide, number> = { A: -(rowHalfW + 0.4), B: rowHalfW + 0.4 }
  const ladderTrunkX = trunkX.A - 0.45
  const ibTrunkX = trunkX.B
  const room = {
    minX: -(rowHalfW + 3),
    maxX: rowHalfW + 3,
    minZ: networkZ - 1.6,
    maxZ: rowZ(s.layout.totalGridRows - 1) + 1,
  }

  const ibCabinets = new Set(s.ibLinks.map((l) => l.toSwitchId))
  const byRow = new Map<number, Cabinet[]>()
  for (const c of s.cabinets) byRow.set(c.row, [...(byRow.get(c.row) ?? []), c])
  const rows: RowInfo[] = [...byRow.entries()].sort((a, b) => a[0] - b[0]).map(([gridRow, cabs]) => ({
    gridRow,
    z: rowZ(gridRow),
    front: cabs[0].facing === 'north' ? -1 : 1,
    hasFiber: spines.size > 0 && cabs.some((c) => c.hasLeafSwitch),
    hasIB: cabs.some((c) => ibCabinets.has(c.id)),
    cabinetIds: cabs.map((c) => c.id),
  }))

  // Rack front → up and over the raceway lip → along the row → trunk → network row → down into the far switch
  const overheadRoute = (from: RackPos, fromY: number, to: RackPos, toY: number, trunk: number, level: number, n: number, dx: number, toDx: number): Vec3[] => {
    const [rowLane, rowH] = lane(n, DIM.racewayW - 0.05, 16)
    const [trunkLane, trunkH] = lane(n, DIM.racewayW - 0.05, 20)
    const face = from.z + from.front * (DIM.rackD / 2 + 0.02)
    const toFace = to.z + to.front * (DIM.rackD / 2 + 0.02)
    const rowLaneZ = from.z + from.front * DIM.fiberOffset + rowLane
    const netLaneZ = to.z + to.front * DIM.fiberOffset + rowLane
    const x0 = from.x + dx
    const x1 = to.x + toDx
    const lip = level + 0.14
    const points: Vec3[] = [
      [x0, fromY, face - from.front * 0.03], [x0, fromY, face + from.front * 0.03],
      [x0, lip, face + from.front * 0.03], [x0, lip, rowLaneZ], [x0, level + rowH, rowLaneZ],
      [trunk + trunkLane, level + rowH, rowLaneZ], [trunk + trunkLane, level + trunkH, netLaneZ],
      [x1, level + trunkH, netLaneZ], [x1, lip, netLaneZ], [x1, lip, toFace + to.front * 0.03],
      [x1, toY, toFace + to.front * 0.03], [x1, toY, toFace - to.front * 0.03],
    ]
    return points
  }

  const fiber: FiberRoute[] = []
  const leafCabs = s.cabinets.filter((c) => c.hasLeafSwitch)
  leafCabs.forEach((cab, ci) => {
    s.spineSwitches.forEach((sp, si) => {
      const trunk = trunkForSpine(si)
      const points = overheadRoute(
        racks.get(cab.id)!, DIM.leafY, spines.get(sp.id)!, 1.75 - (ci % 5) * 0.14, trunkX[trunk], DIM.fiberY,
        ci * s.spineSwitches.length + si,
        0.06 + si * 0.022, ((ci % 16) / 16 - 0.47) * 0.42,
      )
      fiber.push({ id: `${cab.id}|${sp.id}`, cabinetId: cab.id, spineId: sp.id, trunk, points, length: pathLength(points) })
    })
  })

  const ibSwitchById = new Map(s.ibSwitches.map((sw) => [sw.id, sw]))
  const ib: IBRoute[] = []
  for (const link of s.ibLinks) {
    const rack = racks.get(link.toSwitchId)
    const sw = ibSwitchById.get(link.fromSwitchId)
    const target = sw && ibRacks.get(sw.podId)
    // Leaf-to-spine jumpers stay inside the InfiniBand rack, so only cabinet downlinks go overhead
    if (!rack || !sw || !target) continue
    const n = ib.length
    const points = overheadRoute(rack, 1.8, target, 1.8 - link.rail * 0.12, ibTrunkX, DIM.ibY, n, -0.06 - link.rail * 0.022, ((n % 16) / 16 - 0.47) * 0.42)
    ib.push({ id: link.id, cabinetId: link.toSwitchId, podId: sw.podId, points, length: pathLength(points) })
  }

  // Out-of-band management copper: one run per rack on the ladder rack
  const mgmt = s.cabinets.find((c) => c.environment === 'management')
  const copperTarget = mgmt?.id ?? s.spineSwitches[0]?.id ?? null
  const targetPos = copperTarget ? racks.get(copperTarget) ?? spines.get(copperTarget) : undefined
  const copper: CopperRoute[] = []
  if (targetPos && copperTarget) {
    s.cabinets.forEach((cab, i) => {
      if (cab.id === copperTarget) return
      const p = racks.get(cab.id)!
      const [off, h] = lane(i, 0.24, 12)
      // Lying on the rungs, above the side rails it crosses where it leaves the ladder
      const y = DIM.ladderY + h + 0.035
      const z0 = p.z + p.front * DIM.ladderOffset + off
      const z1 = targetPos.z + targetPos.front * DIM.ladderOffset + off
      const x1 = targetPos.x + off * 0.5
      const points: Vec3[] = p.z === targetPos.z
        ? [[p.x, DIM.rackH - 0.05, z0], [p.x, y, z0], [x1, y, z0], [x1, DIM.rackH - 0.05, z0]]
        : [
            [p.x, DIM.rackH - 0.05, z0], [p.x, y, z0], [ladderTrunkX + off, y, z0],
            [ladderTrunkX + off, y, z1], [x1, y, z1], [x1, DIM.rackH - 0.05, z1],
          ]
      copper.push({ id: `cu-${cab.id}`, cabinetId: cab.id, points, length: pathLength(points) })
    })
  }

  // Floor-standing plant lines the side walls (as in a real hall) instead of standing in the aisles
  const items: { id: string; kind: WallKind; col: number; row: number; operational: boolean }[] = [
    ...s.coolingUnits.flatMap((u) => (u.type === 'fan_tray' ? [] : [{ id: u.id, kind: u.type, col: u.col, row: u.row, operational: u.operational }])),
    ...s.inRowCoolers.map((u) => ({ id: u.id, kind: 'in_row' as const, col: u.col, row: u.row, operational: true })),
    ...s.pdus.map((u) => ({ id: u.id, kind: 'pdu' as const, col: u.col, row: u.row, operational: true })),
    ...s.chillerPlants.map((u) => ({ id: u.id, kind: 'chiller' as const, col: u.col, row: u.row, operational: u.operational })),
  ]
  const wall: WallUnit[] = []
  for (const side of ['A', 'B'] as const) {
    const list = items.filter((u) => (u.col < s.cols / 2) === (side === 'A')).sort((a, b) => a.row - b.row || a.col - b.col)
    const span = room.maxZ - room.minZ - 1.2
    const pitch = Math.min(1.9, span / Math.max(1, list.length))
    list.forEach((u, i) => wall.push({
      id: u.id, kind: u.kind, side, operational: u.operational,
      x: side === 'A' ? room.minX + 0.5 : room.maxX - 0.5,
      z: (room.minZ + room.maxZ) / 2 + (i - (list.length - 1) / 2) * pitch,
      width: pitch * 0.85,
    }))
  }

  return {
    room, rowHalfW, trunkX, ladderTrunkX, ibTrunkX, networkZ, racks, spines, ibRacks, rows, fiber, ib, copper, copperTarget,
    feeds: s.powerRedundancy === 'N' ? ['A'] : ['A', 'B'],
    wall,
  }
}

export interface TraceSummary {
  title: string
  runs: number
  trunkRuns: Record<TrunkSide, number>
  minLength: number
  maxLength: number
  ibRuns: number
  hops: string[]
}

/** Plain-language description of the cables that belong to one rack or spine */
export function describeTrace(model: Model3D, target: { cabinetId?: string | null; spineId?: string | null }): TraceSummary | null {
  const { cabinetId, spineId } = target
  if (!cabinetId && !spineId) return null
  const runs = model.fiber.filter((f) => (cabinetId ? f.cabinetId === cabinetId : f.spineId === spineId))
  const trunkRuns = { A: runs.filter((r) => r.trunk === 'A').length, B: runs.filter((r) => r.trunk === 'B').length }
  const lengths = runs.map((r) => r.length)
  const ibRuns = cabinetId ? model.ib.filter((r) => r.cabinetId === cabinetId).length : 0
  const used = (['A', 'B'] as const).filter((t) => trunkRuns[t] > 0).join(' and ')
  const trunkText = trunkRuns.A && trunkRuns.B ? `trunks ${used}` : `trunk ${used}`
  const hops: string[] = []
  if (cabinetId) {
    const rowIndex = model.rows.findIndex((r) => r.cabinetIds.includes(cabinetId))
    if (runs.length > 0) {
      hops.push('Leaf switch at the top of this rack', `Row ${rowIndex + 1} fiber raceway`, `Overhead ${trunkText}`, `${runs.length} spine switch${runs.length === 1 ? '' : 'es'}`)
    }
  } else if (runs.length > 0) {
    hops.push(`${runs.length} leaf switches`, 'Row raceways', `Overhead ${trunkText}`, 'This spine switch')
  }
  return {
    title: (cabinetId ?? spineId)!,
    runs: runs.length,
    trunkRuns,
    minLength: lengths.length ? Math.min(...lengths) : 0,
    maxLength: lengths.length ? Math.max(...lengths) : 0,
    ibRuns,
    hops,
  }
}

/** Empty server positions per rack, leaving out racks that are full */
export function freeSlots(cabinets: { id: string; serverCount: number }[]): Map<string, number> {
  return new Map(cabinets.filter((c) => c.serverCount < MAX_SERVERS_PER_CABINET).map((c) => [c.id, MAX_SERVERS_PER_CABINET - c.serverCount]))
}

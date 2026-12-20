// Aisle containment: the glass enclosure that keeps hot and cold air apart.
// Pure geometry, no Three.js, so its fit around the racks can be tested.
import type { AisleType } from '@/stores/types'
import { DIM } from './layout'
import type { Input3D, Vec3 } from './layout'
import type { MachineShape } from './machines'

/** A run of empty rack positions, closed off so air can't leak through the gap */
export interface Filler { x0: number; x1: number; z: number; /** Direction from the panel into the aisle */ inward: 1 | -1 }
export interface Enclosure {
  id: number
  type: AisleType
  name: string
  x0: number
  x1: number
  z: number
  /** Clear width between the two rows of racks */
  width: number
  /** Width of one door leaf; each doorway has a pair */
  leaf: number
  fillers: Filler[]
}

export type EnclosureKey = 'frame' | 'steel' | 'light' | 'glassHot' | 'glassCold' | 'floorHot' | 'floorCold'
export type PutEnclosure = (key: EnclosureKey, shape: MachineShape, pos: Vec3, size: Vec3, opts?: { color?: string; rot?: Vec3; shadow?: boolean }) => void

export const ENCLOSURE = { roofY: DIM.rackH + 0.12, doorH: 2.06, signY: 2.25, signH: 0.24, /** Doors slide past the rack ends on this plane */ doorOut: 0.07 } as const
export const AISLE_COLORS: Record<AisleType, string> = { hot: '#ff6a3d', cold: '#35a8ff', neutral: '#9fb0ba' }
const BAR = 0.05

/** Contained aisles, sized to the racks that are really there */
export function enclosures(s: Input3D): Enclosure[] {
  const rowZ = (row: number) => (row - (s.layout.totalGridRows - 1) / 2) * DIM.rowPitch
  const edge = (col: number) => (col - s.cols / 2) * DIM.colPitch
  return s.aisleContainments.flatMap((id) => {
    const aisle = s.layout.aisles.find((a) => a.id === id)
    const rows = aisle?.betweenRows.map((r) => s.layout.cabinetRows.find((row) => row.id === r))
    if (!aisle || !rows?.[0] || !rows[1]) return []
    const sides = (rows as { gridRow: number }[]).sort((a, b) => a.gridRow - b.gridRow).map((row, i) => ({
      inward: (i === 0 ? 1 : -1) as 1 | -1,
      z: rowZ(row.gridRow) + (i === 0 ? 1 : -1) * (DIM.rackD / 2),
      cols: new Set(s.cabinets.filter((c) => c.row === row.gridRow).map((c) => c.col)),
    }))
    const used = sides.flatMap((side) => [...side.cols])
    const first = used.length ? Math.min(...used) : 0
    const last = used.length ? Math.max(...used) : s.cols - 1
    const fillers: Filler[] = []
    for (const side of sides) {
      for (let col = first; col <= last; col++) {
        if (side.cols.has(col)) continue
        const start = col
        while (col < last && !side.cols.has(col + 1)) col++
        fillers.push({ x0: edge(start), x1: edge(col + 1), z: side.z, inward: side.inward })
      }
    }
    const width = sides[1].z - sides[0].z
    return [{
      id, type: aisle.type, name: `${aisle.type === 'neutral' ? '' : `${aisle.type === 'hot' ? 'Hot' : 'Cold'} `}aisle ${id + 1}`.replace(/^a/, 'A'),
      x0: edge(first), x1: edge(last + 1), z: (sides[0].z + sides[1].z) / 2, width,
      // Open leaves park against the rack ends, so they can't be wider than a rack is deep
      leaf: Math.min((width - 0.26) / 2, DIM.rackD - 0.05), fillers,
    }]
  })
}

const glassOf = (e: Enclosure) => (e.type === 'hot' ? 'glassHot' : 'glassCold')

/** Splits a length into bays about two racks wide */
function bays(x0: number, x1: number): number[] {
  const n = Math.max(1, Math.round((x1 - x0) / (DIM.colPitch * 2)))
  return Array.from({ length: n + 1 }, (_, i) => x0 + ((x1 - x0) * i) / n)
}

/** Everything that stays put: roof, door frames, gap panels and the floor tint */
export function buildEnclosure(e: Enclosure, put: PutEnclosure) {
  const { roofY, doorH, signY, signH, doorOut } = ENCLOSURE
  const color = AISLE_COLORS[e.type]
  const len = e.x1 - e.x0
  const mid = (e.x0 + e.x1) / 2
  const glass = glassOf(e)
  put(e.type === 'hot' ? 'floorHot' : 'floorCold', 'box', [mid, 0.005, e.z], [len, 0.002, e.width], { shadow: false })

  // Roof: rails stand just clear of the cables that rise up the rack fronts
  const railZ = e.width / 2 - 0.09
  for (const side of [-1, 1]) {
    put('frame', 'box', [mid, roofY, e.z + side * railZ], [len, 0.06, BAR])
    put('light', 'box', [mid, roofY - 0.04, e.z + side * (railZ - 0.005)], [len, 0.014, 0.022], { color, shadow: false })
  }
  const ribs = bays(e.x0, e.x1)
  ribs.forEach((x, i) => {
    put('frame', 'box', [x, roofY, e.z], [0.035, 0.045, railZ * 2])
    if (i) put(glass, 'box', [(ribs[i - 1] + x) / 2, roofY + 0.01, e.z], [x - ribs[i - 1] - 0.035, 0.012, railZ * 2 - BAR], { shadow: false })
  })

  for (const f of e.fillers) {
    const z = f.z + f.inward * 0.03
    const posts = bays(f.x0, f.x1)
    for (const [y, h] of [[0.07, 0.14], [1.05, 0.04], [roofY - 0.02, 0.06]]) put('frame', 'box', [(f.x0 + f.x1) / 2, y, z], [f.x1 - f.x0, h, 0.04])
    posts.forEach((x, i) => {
      put('frame', 'box', [x, roofY / 2, z], [0.04, roofY, 0.045])
      if (i) put(glass, 'box', [(posts[i - 1] + x) / 2, roofY / 2 + 0.05, z], [x - posts[i - 1] - 0.04, roofY - 0.16, 0.012], { shadow: false })
    })
  }

  for (const side of [-1, 1]) {
    const x = (side === 1 ? e.x1 : e.x0) + side * 0.025
    for (const zSide of [-1, 1]) {
      // Solid jamb from the rack to the edge of the doorway
      const jamb = e.width / 2 - e.leaf
      put('frame', 'box', [x, roofY / 2, e.z + zSide * (e.leaf + jamb / 2)], [BAR, roofY, jamb])
    }
    put('frame', 'box', [x, signY, e.z], [0.07, signH + 0.06, e.width])
    put('frame', 'box', [x + side * doorOut, doorH + 0.035, e.z], [0.06, 0.07, e.leaf * 4])
    put('light', 'box', [x + side * 0.04, signY - signH / 2 - 0.012, e.z], [0.016, 0.016, e.width - 0.04], { color, shadow: false })
    put('light', 'box', [x + side * 0.06, 0.006, e.z], [0.1, 0.003, e.leaf * 2], { color, shadow: false })
  }
}

/** One glass door leaf, centred on its own origin across the aisle */
export function buildDoorLeaf(e: Enclosure, hinge: 1 | -1, put: PutEnclosure) {
  const h = ENCLOSURE.doorH
  const w = e.leaf - 0.01
  for (const side of [-1, 1]) put('frame', 'box', [0, h / 2, side * (w / 2 - 0.025)], [0.035, h - 0.03, 0.05], { shadow: false })
  for (const [y, tall] of [[0.1, 0.17], [h - 0.04, 0.06]]) put('frame', 'box', [0, y, 0], [0.033, tall, w], { shadow: false })
  put(glassOf(e), 'box', [0, h / 2 + 0.05, 0], [0.012, h - 0.26, w - 0.1], { shadow: false })
  // Pull handles on both faces, at the edge where the pair meets
  for (const face of [-1, 1]) {
    put('steel', 'cyl', [face * 0.05, 1.08, -hinge * (w / 2 - 0.075)], [0.022, 0.5, 0.022], { shadow: false })
    for (const y of [0.88, 1.28]) put('steel', 'box', [face * 0.033, y, -hinge * (w / 2 - 0.075)], [0.035, 0.014, 0.014], { shadow: false })
  }
}

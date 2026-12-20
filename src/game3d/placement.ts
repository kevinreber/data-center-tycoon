// Floor guidance while building in 3D: which tiles are open and what each one means.
// Pure logic, matching the colors and rules of the isometric placement overlay.
import type { Cabinet, CabinetFacing, DataCenterLayout } from '@/stores/types'
import { getCabinetRowAtGrid } from '@/stores/calculations'
import { DIM } from './layout'

export type Placement3D = { kind: 'cabinet' } | { kind: 'row'; facing: CabinetFacing } | { kind: 'server' } | { kind: 'leaf' }
export interface Tile { col: number; row: number }
export interface Floor {
  layout: DataCenterLayout
  cols: number
  /** Most cabinet rows this suite tier allows */
  maxRows: number
  cabinets: Cabinet[]
}
export interface GuideTile extends Tile {
  color: string
  label?: string
  /** Airflow direction along z, drawn as an arrow on the floor */
  flow?: 1 | -1
  faint?: boolean
}
export interface Guide { ok: boolean; status: string; color: string; front: 1 | -1; tiles: GuideTile[] }

export const GUIDE_COLORS = {
  open: '#00ff88', crowded: '#ffaa00', dense: '#ff6600', blocked: '#ff4444', walkway: '#8294a6', cold: '#3d9bff', hot: '#ff7a30', access: '#ffcc00',
}

export function tileAt(f: Floor, x: number, z: number): Tile | null {
  // Adding 0 turns the -0 that Math.round can return into 0
  const col = Math.round(x / DIM.colPitch + (f.cols - 1) / 2) + 0
  const row = Math.round(z / DIM.rowPitch + (f.layout.totalGridRows - 1) / 2) + 0
  return col >= 0 && col < f.cols && row >= 0 && row < f.layout.totalGridRows ? { col, row } : null
}

export function tileCenter(f: Floor, { col, row }: Tile): { x: number; z: number } {
  return { x: (col - (f.cols - 1) / 2) * DIM.colPitch, z: (row - (f.layout.totalGridRows - 1) / 2) * DIM.rowPitch }
}

const occupied = (f: Floor, col: number, row: number) => f.cabinets.some((c) => c.col === col && c.row === row)
const dirOf = (facing: CabinetFacing): 1 | -1 => (facing === 'north' ? -1 : 1)

/** Every empty rack position */
export function openSlots(f: Floor): Tile[] {
  return f.layout.cabinetRows.flatMap((r) => Array.from({ length: Math.min(r.slots, f.cols) }, (_, col) => ({ col, row: r.gridRow })))
    .filter((t) => !occupied(f, t.col, t.row))
}

export function cabinetGuide(f: Floor, { col, row }: Tile): Guide {
  const def = getCabinetRowAtGrid(row, f.layout)
  const refuse = (status: string, color: string): Guide => ({ ok: false, status, color, front: def ? dirOf(def.facing) : 1, tiles: [{ col, row, color }] })
  if (!def) return refuse('Walkway: racks cannot go here', GUIDE_COLORS.walkway)
  if (col >= def.slots) return refuse('Past the end of this row', GUIDE_COLORS.walkway)
  if (occupied(f, col, row)) return refuse('Already occupied', GUIDE_COLORS.blocked)

  const front = dirOf(def.facing)
  const neighbors = [[0, 1], [0, -1], [1, 0], [-1, 0]].filter(([dc, dr]) => occupied(f, col + dc, row + dr)).length
  const color = neighbors >= 3 ? GUIDE_COLORS.dense : neighbors >= 2 ? GUIDE_COLORS.crowded : GUIDE_COLORS.open
  const tiles: GuideTile[] = [{ col, row, color }]
  const inRoom = (c: number, r: number) => c >= 0 && c < f.cols && r >= 0 && r < f.layout.totalGridRows
  // Cold air comes in at the front and leaves hot at the rear, so both arrows point the same way
  const flow = -front as 1 | -1
  for (const [r, tint, label, blockedLabel] of [
    [row + front, GUIDE_COLORS.cold, 'Cold air in', 'Intake blocked'],
    [row - front, GUIDE_COLORS.hot, 'Hot air out', 'Exhaust blocked'],
  ] as const) {
    if (!inRoom(col, r)) continue
    tiles.push(occupied(f, col, r) ? { col, row: r, color: GUIDE_COLORS.blocked, label: blockedLabel } : { col, row: r, color: tint, label, flow })
  }
  for (const c of [col - 1, col + 1]) {
    if (inRoom(c, row) && !occupied(f, c, row)) tiles.push({ col: c, row, color: GUIDE_COLORS.access })
  }
  // Airflow of the racks beside it
  for (const cab of f.cabinets) {
    if (cab.row !== row || Math.abs(cab.col - col) > 2) continue
    const dir = dirOf(cab.facing)
    for (const [r, tint] of [[row + dir, GUIDE_COLORS.cold], [row - dir, GUIDE_COLORS.hot]] as const) {
      if (inRoom(cab.col, r) && !occupied(f, cab.col, r)) tiles.push({ col: cab.col, row: r, color: tint, flow: -dir as 1 | -1, faint: true })
    }
  }
  return { ok: true, status: `Row ${def.id + 1}, position ${col + 1}`, color, front, tiles }
}

export function rowGuide(f: Floor, row: number, facing: CabinetFacing): Guide {
  const { cabinetRows, totalGridRows } = f.layout
  let status = 'Place a row here'
  let color = GUIDE_COLORS.open
  if (row <= 0 || row >= totalGridRows - 1) [status, color] = ['Corridor: must stay clear', GUIDE_COLORS.walkway]
  else if (cabinetRows.some((r) => r.gridRow === row)) [status, color] = ['There is already a row here', GUIDE_COLORS.crowded]
  else if (cabinetRows.length >= f.maxRows) [status, color] = [`This suite allows ${f.maxRows} rows`, GUIDE_COLORS.blocked]
  else if (cabinetRows.some((r) => Math.abs(r.gridRow - row) < 2)) [status, color] = ['Too close: leave a walkway between rows', GUIDE_COLORS.blocked]
  const ok = color === GUIDE_COLORS.open
  return { ok, status, color, front: dirOf(facing), tiles: Array.from({ length: f.cols }, (_, col) => ({ col, row, color })) }
}

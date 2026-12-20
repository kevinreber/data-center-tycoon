// Which racks a contained aisle wraps. Shared by the isometric and 3D views, so
// both draw the same enclosure. Pure grid math: no Phaser or Three.js.
import type { AisleType, DataCenterLayout } from '@/stores/types'

/** Empty rack positions, from the first to the last column */
export interface Gap { row: 'north' | 'south'; from: number; to: number }
export interface ContainedAisle {
  id: number
  type: AisleType
  name: string
  /** Grid rows of the cabinets on each side */
  north: number
  south: number
  /** First and last column the enclosure covers */
  from: number
  to: number
  gaps: Gap[]
}

/** Contained aisles, sized to the racks that are really there */
export function containedAisles(layout: DataCenterLayout, cols: number, cabinets: Iterable<{ col: number; row: number }>, ids: Iterable<number>): ContainedAisle[] {
  const taken = new Map<number, Set<number>>()
  for (const { col, row } of cabinets) taken.set(row, (taken.get(row) ?? new Set()).add(col))
  return [...ids].flatMap((id) => {
    const aisle = layout.aisles.find((a) => a.id === id)
    const rows = aisle?.betweenRows.map((r) => layout.cabinetRows.find((row) => row.id === r)?.gridRow)
    if (!aisle || rows?.[0] === undefined || rows[1] === undefined) return []
    const north = Math.min(rows[0], rows[1])
    const south = Math.max(rows[0], rows[1])
    const used = [...(taken.get(north) ?? []), ...(taken.get(south) ?? [])]
    const from = used.length ? Math.min(...used) : 0
    const to = used.length ? Math.max(...used) : cols - 1
    const gaps: Gap[] = []
    for (const [row, gridRow] of [['north', north], ['south', south]] as const) {
      const filled = taken.get(gridRow)
      for (let col = from; col <= to; col++) {
        if (filled?.has(col)) continue
        const start = col
        while (col < to && !filled?.has(col + 1)) col++
        gaps.push({ row, from: start, to: col })
      }
    }
    const kind = aisle.type === 'hot' ? 'Hot aisle' : aisle.type === 'cold' ? 'Cold aisle' : 'Aisle'
    return [{ id, type: aisle.type, name: `${kind} ${id + 1}`, north, south, from, to, gaps }]
  })
}

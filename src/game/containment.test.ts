import { describe, expect, it } from 'vitest'
import { generateLayout } from '@/stores/configs/infrastructure'
import { containedAisles } from './containment'

const layout = generateLayout(3, 8)
const at = (row: number, ...cols: number[]) => cols.map((col) => ({ col, row }))

describe('contained aisles', () => {
  it('covers the racks on both sides and lists the empty positions between them', () => {
    const [aisle] = containedAisles(layout, 8, [...at(1, 1, 2, 5), ...at(3, 2, 3, 4)], [0])
    expect(aisle).toEqual({
      id: 0, type: 'cold', name: 'Cold aisle 1', north: 1, south: 3, from: 1, to: 5,
      gaps: [{ row: 'north', from: 3, to: 4 }, { row: 'south', from: 1, to: 1 }, { row: 'south', from: 5, to: 5 }],
    })
  })

  it('ignores racks in other rows', () => {
    const [aisle] = containedAisles(layout, 8, [...at(1, 2), ...at(5, 0, 7)], [0])
    expect([aisle.from, aisle.to]).toEqual([2, 2])
  })

  it('spans the whole row before any rack is placed', () => {
    const [aisle] = containedAisles(layout, 8, [], [1])
    expect([aisle.name, aisle.from, aisle.to, aisle.gaps.length]).toEqual(['Hot aisle 2', 0, 7, 2])
  })

  it('skips an aisle the layout no longer has', () => {
    expect(containedAisles(layout, 8, [], [9])).toEqual([])
  })
})

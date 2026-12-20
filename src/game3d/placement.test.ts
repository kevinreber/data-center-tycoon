import { beforeEach, describe, expect, it } from 'vitest'
import { FLOOR_PLAN_CONFIG, getSuiteLimits, useGameStore } from '@/stores/gameStore'
import { cabinetGuide, GUIDE_COLORS, openSlots, rowGuide, tileAt, tileCenter } from './placement'
import type { Floor } from './placement'
import { loft } from './person'

const state = () => useGameStore.getState()
const floor = (): Floor => {
  const limits = getSuiteLimits(state().suiteTier)
  return { layout: state().customLayout ?? limits.layout, cols: limits.cols, maxRows: FLOOR_PLAN_CONFIG[state().suiteTier].maxCabinetRows, cabinets: state().cabinets }
}
const everyTile = (f: Floor) => Array.from({ length: f.layout.totalGridRows * f.cols }, (_, i) => ({ col: i % f.cols, row: Math.floor(i / f.cols) }))

describe('building guidance', () => {
  beforeEach(() => {
    state().resetGame()
    useGameStore.setState({ money: 1e9, suiteTier: 'standard' })
    state().addCabinet(2, 1, 'production')
    state().addCabinet(4, 1, 'production')
  })

  it('finds the tile under a point and rejects points off the grid', () => {
    const f = floor()
    for (const t of everyTile(f)) {
      const { x, z } = tileCenter(f, t)
      expect(tileAt(f, x + 0.2, z - 0.4)).toEqual(t)
    }
    expect(tileAt(f, 99, 0)).toBeNull()
  })

  it('agrees with the store about where a cabinet can go', () => {
    const start = state()
    const f = floor()
    const allowed = everyTile(f).filter((t) => {
      useGameStore.setState({ cabinets: start.cabinets, money: 1e9 })
      state().addCabinet(t.col, t.row, 'production')
      const built = state().cabinets.length > start.cabinets.length
      expect(cabinetGuide(f, t).ok, `${t.col},${t.row}`).toBe(built)
      return built
    })
    expect(openSlots(f)).toHaveLength(allowed.length)
  })

  it.each([true, false])('agrees with the store about where a row can go (a row free to add: %s)', (free) => {
    state().resetGame()
    useGameStore.setState({ money: 1e9, suiteTier: 'standard' })
    state().toggleCustomRowMode()
    if (free) state().removeCustomRow(state().customLayout!.cabinetRows[1].gridRow)
    const layout = state().customLayout!
    const f = floor()
    const results = Array.from({ length: layout.totalGridRows }, (_, row) => {
      useGameStore.setState({ customLayout: layout })
      state().placeCustomRow(row, 'south')
      const built = state().customLayout!.cabinetRows.length > layout.cabinetRows.length
      expect(rowGuide(f, row, 'south').ok, `row ${row}`).toBe(built)
      return built
    })
    expect(results.includes(true)).toBe(free)
    expect(results).toContain(false)
  })

  it('shows air entering the front the row really faces, and warns when crowded', () => {
    const f = floor()
    const guide = cabinetGuide(f, { col: 3, row: 1 })
    const front = f.layout.cabinetRows[0].facing === 'north' ? -1 : 1
    expect(guide.tiles.find((t) => t.label === 'Cold air in')).toMatchObject({ row: 1 + front, flow: -front })
    expect(guide.tiles.find((t) => t.label === 'Hot air out')).toMatchObject({ row: 1 - front, flow: -front })
    expect(guide.color).toBe(GUIDE_COLORS.crowded)
  })
})

it('builds body shapes whose surface faces outward', () => {
  const g = loft([[0, 0.1, 0.1], [0.5, 0.2, 0.2], [1, 0.1, 0.1]])
  const p = g.getAttribute('position')
  const n = g.getAttribute('normal')
  for (let i = 21; i < 42; i++) expect(p.getX(i) * n.getX(i) + p.getZ(i) * n.getZ(i)).toBeGreaterThan(0)
})

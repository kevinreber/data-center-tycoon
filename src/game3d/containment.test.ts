import { beforeEach, describe, expect, it } from 'vitest'
import { getSuiteLimits, useGameStore } from '@/stores/gameStore'
import { buildDoorLeaf, buildEnclosure, enclosures } from './containment'
import { buildModel, DIM } from './layout'
import type { Input3D } from './layout'
import { stopFor } from './techs'

const state = () => useGameStore.getState()
const input = (): Input3D => {
  const limits = getSuiteLimits(state().suiteTier)
  return { ...state(), layout: limits.layout, cols: limits.cols, maxRows: 5 }
}

describe('aisle containment', () => {
  beforeEach(() => {
    state().resetGame()
    state().loadDemoState()
  })

  it('wraps the racks on both sides instead of the whole room', () => {
    const s = { ...input(), aisleContainments: [0, 1, 2, 3] }
    const racks = buildModel(s).racks
    for (const e of enclosures(s)) {
      const beside = [...racks.values()].filter((r) => Math.abs(Math.abs(r.z - e.z) - (e.width + DIM.rackD) / 2) < 0.01)
      expect(e.x0).toBeCloseTo(Math.min(...beside.map((r) => r.x)) - DIM.colPitch / 2)
      expect(e.x1).toBeCloseTo(Math.max(...beside.map((r) => r.x)) + DIM.colPitch / 2)
    }
  })

  it('closes every empty position between the doors, and only those', () => {
    const s = { ...input(), aisleContainments: [0, 1, 2, 3] }
    const racks = [...buildModel(s).racks.values()]
    for (const e of enclosures(s)) {
      for (const inward of [1, -1]) {
        const faceZ = e.z - inward * (e.width / 2)
        const row = racks.filter((r) => Math.abs(r.z + inward * (DIM.rackD / 2) - faceZ) < 0.01)
        const closed = e.fillers.filter((f) => f.inward === inward)
        for (let x = e.x0 + DIM.colPitch / 2; x < e.x1; x += DIM.colPitch) {
          const rack = row.some((r) => Math.abs(r.x - x) < 0.01)
          const panel = closed.some((f) => x > f.x0 && x < f.x1)
          expect(rack !== panel).toBe(true)
        }
      }
    }
  })

  it('leaves the doorway clear of the route staff take down the aisle', () => {
    const s = { ...input(), aisleContainments: [0, 1, 2, 3] }
    const m = buildModel(s)
    for (const e of enclosures(s)) {
      for (const id of m.racks.keys()) {
        const z = stopFor(m, id)!.at[1]
        if (Math.abs(z - e.z) < e.width / 2) expect(Math.abs(z - e.z) + 0.25).toBeLessThan(e.leaf)
      }
    }
  })

  it('still builds around an aisle with no racks, and skips one that no longer exists', () => {
    const s = { ...input(), cabinets: [], aisleContainments: [1, 99] }
    const all = enclosures(s)
    expect(all.map((e) => e.name)).toEqual(['Hot aisle 2'])
    expect(all[0].x1 - all[0].x0).toBeCloseTo(s.cols * DIM.colPitch)
    const sizes: number[] = []
    buildEnclosure(all[0], (_k, _s, _p, size) => sizes.push(...size))
    buildDoorLeaf(all[0], 1, (_k, _s, _p, size) => sizes.push(...size))
    expect(Math.min(...sizes)).toBeGreaterThan(0)
  })

  it('runs a hot aisle up to the ceiling with return grilles, and roofs a cold aisle at rack height', () => {
    const s = { ...input(), aisleContainments: [0, 1] }
    for (const e of enclosures(s)) {
      const low: string[] = []
      const flat: string[] = []
      const high: { key: string; top: number }[] = []
      buildEnclosure(e, (k, _s, _p, size) => { low.push(k); if (size[1] < 0.02 && size[2] > 0.5) flat.push(k) }, (k, _s, p, size) => high.push({ key: k, top: p[1] + size[1] / 2 }))
      if (e.type === 'hot') {
        expect(high.some((h) => h.key === 'chimney' && Math.abs(h.top - (DIM.ceilingY - 0.03)) < 0.05)).toBe(true)
        expect(high.filter((h) => h.key === 'grille').length).toBeGreaterThan(0)
        expect(flat).not.toContain('glassHot')
      } else {
        expect(high).toEqual([])
        expect(flat).toContain('glassCold')
      }
    }
  })
})

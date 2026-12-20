import { beforeEach, describe, expect, it } from 'vitest'
import { getSuiteLimits, useGameStore } from '@/stores/gameStore'
import { buildModel, DIM } from './layout'
import { buildMachine, WALL_STYLE } from './machines'
import type { WallKind } from './layout'
import { pickStop, stopFor, walkPath } from './techs'
import type { FloorPoint } from './techs'
import { describeWallUnit } from './wallInfo'

const state = () => useGameStore.getState()
const model = () => {
  const limits = getSuiteLimits(state().suiteTier)
  return buildModel({ ...state(), layout: limits.layout, cols: limits.cols, maxRows: 5 })
}

describe('technician routes', () => {
  beforeEach(() => {
    state().resetGame()
    state().loadDemoState()
  })

  it('never walks through a rack', () => {
    const m = model()
    const ids = [...m.racks.keys(), ...m.spines.keys(), ...m.wall.map((u) => u.id)]
    const solid = [...m.racks.values(), ...m.spines.values()]
    for (const a of ids) {
      for (const b of ids) {
        let from: FloorPoint = stopFor(m, a)!.at
        for (const to of walkPath(m, from, stopFor(m, b)!.at)) {
          const [x0, x1] = [Math.min(from[0], to[0]), Math.max(from[0], to[0])]
          const [z0, z1] = [Math.min(from[1], to[1]), Math.max(from[1], to[1])]
          const hit = solid.some((r) => x1 > r.x - DIM.rackW / 2 && x0 < r.x + DIM.rackW / 2 && z1 > r.z - DIM.rackD / 2 && z0 < r.z + DIM.rackD / 2)
          if (hit) throw new Error(`route ${a} to ${b} crosses a rack`)
          from = to
        }
        expect(from).toEqual(stopFor(m, b)!.at)
      }
    }
  })

  it('has nowhere to send anyone in an empty hall', () => {
    state().resetGame()
    expect(pickStop(model(), 'electrician', () => 0.1)).toBeNull()
  })
})

describe('wall machines', () => {
  it.each(Object.keys(WALL_STYLE) as WallKind[])('keeps every %s part within its footprint', (kind) => {
    for (const side of ['A', 'B'] as const) {
      const unit = { id: 'u', kind, side, x: 0, z: 0, width: 1.6, operational: true }
      let parts = 0
      buildMachine((_key, _shape, [x, , z]) => {
        parts++
        expect(Math.abs(x)).toBeLessThanOrEqual(WALL_STYLE[kind].d / 2 + 0.05)
        expect(Math.abs(z)).toBeLessThanOrEqual(unit.width / 2 + 0.01)
      }, unit)
      expect(parts).toBeGreaterThan(10)
    }
  })
})

describe('wall machine explanations', () => {
  beforeEach(() => {
    state().resetGame()
    state().loadDemoState()
  })

  it('describes every machine on the wall', () => {
    for (const u of model().wall) {
      const info = describeWallUnit(state(), u.id)
      expect(info?.does, u.id).toBeTruthy()
      expect(info?.status, u.id).toBeTruthy()
    }
    expect(describeWallUnit(state(), 'missing')).toBeNull()
  })

  it('flags a failed cooling unit and an overloaded PDU', () => {
    const s = state()
    const failed = { ...s, coolingUnits: s.coolingUnits.map((u) => ({ ...u, operational: false })) }
    expect(describeWallUnit(failed, 'cu-demo-1')).toMatchObject({ problem: true })
    const tiny = { ...s, pdus: s.pdus.map((p) => ({ ...p, maxCapacityKW: 0.1 })) }
    expect(describeWallUnit(tiny, 'pdu-1')?.status).toContain('Overloaded')
  })
})

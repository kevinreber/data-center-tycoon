import { beforeEach, describe, expect, it } from 'vitest'
import { getSuiteLimits, useGameStore } from '@/stores/gameStore'
import { buildModel, DIM } from './layout'
import type { Input3D, Vec3 } from './layout'
import { buildFixtures, SAFETY } from './fixtures'
import type { Part } from './fixtures'

function demoModel() {
  const s = useGameStore.getState()
  const limits = getSuiteLimits(s.suiteTier)
  const input: Input3D = { ...s, layout: limits.layout, cols: limits.cols, maxRows: 5 }
  return buildModel(input)
}

const anywhere = () => true
// A cylinder turned on its side reaches up by its radius, not half its length
const top = (p: Part) => p.pos[1] + (p.rot && (p.rot[0] || p.rot[2]) ? Math.max(p.size[0], p.size[2]) : p.size[1]) / 2

describe('fire protection and room fixtures', () => {
  beforeEach(() => {
    useGameStore.getState().resetGame()
    useGameStore.getState().loadDemoState()
  })

  it('runs no sprinklers without suppression, but always samples the air for smoke', () => {
    const fx = buildFixtures(demoModel(), { suppression: 'none', raisedFloor: true }, anywhere)
    expect(fx.heads).toHaveLength(0)
    expect(fx.overhead.some((p) => Math.abs(p.pos[1] - SAFETY.vesdaY) < 1e-6)).toBe(true)
    expect(fx.signs.some((s) => s.kind === 'vesda')).toBe(true)
  })

  it('puts sprinkler heads over every row for water, and gas nozzles plus cylinders for gas', () => {
    const m = demoModel()
    const water = buildFixtures(m, { suppression: 'water_suppression', raisedFloor: true }, anywhere)
    const gas = buildFixtures(m, { suppression: 'gas_suppression', raisedFloor: true }, anywhere)
    for (const row of m.rows) expect(water.heads.some((h) => Math.abs(h[2] - row.z) < 0.01)).toBe(true)
    expect(gas.heads.length).toBe(water.heads.length)
    expect(gas.signs.some((s) => s.kind === 'agent')).toBe(true)
    expect(water.signs.some((s) => s.kind === 'valve')).toBe(true)
    expect(water.signs.some((s) => s.kind === 'agent')).toBe(false)
  })

  it('moves a branch line aside when the space over a row is taken', () => {
    const m = demoModel()
    const row = m.rows[0]
    // Something already hangs over the middle of the first row
    const clear = (min: Vec3, max: Vec3) => !(min[2] < row.z + 0.03 && max[2] > row.z - 0.03)
    const fx = buildFixtures(m, { suppression: 'water_suppression', raisedFloor: true }, clear)
    const near = fx.heads.filter((h) => Math.abs(h[2] - row.z) < 0.3)
    expect(near.length).toBeGreaterThan(0)
    for (const h of near) expect(Math.abs(h[2] - row.z)).toBeGreaterThan(0.03)
  })

  it('keeps everything inside the room, under the ceiling and above the floor', () => {
    const m = demoModel()
    const fx = buildFixtures(m, { suppression: 'gas_suppression', raisedFloor: true }, anywhere)
    for (const p of [...fx.overhead, ...fx.room]) {
      // Half the width across the room: a pipe laid along x reaches by half its length
      const reach = p.rot?.[2] ? p.size[1] / 2 : p.rot?.[1] ? Math.max(p.size[0], p.size[2]) / 2 : p.size[0] / 2
      expect(p.pos[0] - reach).toBeGreaterThanOrEqual(m.room.minX - 1e-6)
      expect(p.pos[0] + reach).toBeLessThanOrEqual(m.room.maxX + 1e-6)
      expect(p.pos[2]).toBeGreaterThanOrEqual(m.room.minZ - 1e-6)
      expect(p.pos[2]).toBeLessThanOrEqual(m.room.maxZ + 1e-6)
      expect(top(p)).toBeLessThanOrEqual(DIM.ceilingY + 0.03)
      expect(p.pos[1]).toBeGreaterThan(0)
    }
  })

  it('stands floor gear against the main-door wall, clear of the doorway', () => {
    const m = demoModel()
    const fx = buildFixtures(m, { suppression: 'gas_suppression', raisedFloor: true }, anywhere)
    const exit = fx.signs.filter((s) => s.kind === 'exit')
    expect(exit).toHaveLength(2)
    // Shelves, the cart and the cage stay out of the main doorway in the middle of the far wall
    const standing = fx.room.filter((p) => p.pos[2] > m.room.maxZ - 0.7 && p.pos[2] < m.room.maxZ - 0.12 && p.pos[1] - p.size[1] / 2 < 0.2 && p.size[1] > 0.3)
    for (const p of standing) expect(Math.abs(p.pos[0])).toBeGreaterThan(0.85)
  })

  it('only offers a floor-tile lifter when there is a raised floor', () => {
    const m = demoModel()
    const count = (raisedFloor: boolean) => buildFixtures(m, { suppression: 'none', raisedFloor }, anywhere).room.length
    expect(count(true)).toBeGreaterThan(count(false))
  })
})

import { describe, expect, it } from 'vitest'
import { DIM } from './layout'
import { cduParts, immersionTank, rackLiquid, RDHX_DEPTH, TANK_H } from './liquid'
import { REAR } from './rear'
import type { RearDevice } from './rear'

const gpus: RearDevice[] = [
  ...[0, 1, 2, 3].map((i): RearDevice => ({ kind: 'server', y: 0.12 + i * 0.4, height: 0.36 })),
  { kind: 'switch', y: DIM.leafY - 0.025, height: 0.055 },
]

describe('liquid cooling at the rack', () => {
  it('adds nothing to air-cooled racks', () => {
    const out = rackLiquid({ x: 0, z: 0, front: 1 }, 'none', gpus)
    expect(out.parts).toHaveLength(0)
    expect(out.hoses).toHaveLength(0)
  })

  for (const front of [1, -1] as const) {
    it(`hangs a rear-door heat exchanger behind the rack, plumbed into the floor (front ${front})`, () => {
      const p = { x: 2, z: 3, front }
      const { parts, hoses } = rackLiquid(p, 'rear_door_hx', gpus)
      const door = parts[0]
      const depth = (p.z - door.pos[2]) * front
      expect(depth).toBeGreaterThan(DIM.rackD / 2)
      expect(depth).toBeLessThan(DIM.rackD / 2 + RDHX_DEPTH + 0.01)
      expect(hoses.filter((h) => h.supply)).toHaveLength(1)
      expect(hoses.filter((h) => !h.supply)).toHaveLength(1)
      for (const h of hoses) expect(h.points[h.points.length - 1][1]).toBe(0)
    })

    it(`runs a supply and a return hose to every GPU system, inside the rack (front ${front})`, () => {
      const p = { x: -1, z: 1.5, front }
      const { hoses } = rackLiquid(p, 'direct_to_chip', gpus)
      const servers = gpus.filter((d) => d.kind === 'server').length
      // Each manifold also drops into the floor
      expect(hoses.filter((h) => h.supply)).toHaveLength(servers + 1)
      expect(hoses.filter((h) => !h.supply)).toHaveLength(servers + 1)
      for (const [x, y, z] of hoses.flatMap((h) => h.points)) {
        expect(Math.abs(x - p.x)).toBeLessThan(DIM.rackW / 2)
        expect(y).toBeGreaterThanOrEqual(0)
        expect(y).toBeLessThan(REAR.switchY)
        const depth = (p.z - z) * front
        expect(depth).toBeGreaterThanOrEqual(REAR.deviceZ - 1e-9)
        expect(depth).toBeLessThan(DIM.rackD / 2)
      }
    })
  }

  it('keeps immersion tanks within the rack footprint and shows a board per node', () => {
    const p = { x: 0, z: 0, front: 1 as const }
    const parts = immersionTank(p, 3)
    for (const part of parts) {
      expect(Math.abs(part.pos[0] - p.x) + part.size[0] / 2).toBeLessThanOrEqual(DIM.rackW / 2 + 1e-6)
      expect(part.pos[1] + part.size[1] / 2).toBeLessThanOrEqual(DIM.rackH + 1e-6)
    }
    const handles = parts.filter((q) => q.key === 'steel' && Math.abs(q.pos[1] - (TANK_H - 0.012)) < 1e-6)
    expect(handles).toHaveLength(12)
  })

  it('pipes the coolant distribution unit into the floor behind it', () => {
    const { parts, hoses } = cduParts(5, 0, 1)
    expect(parts.some((p) => p.key === 'cduFront')).toBe(true)
    expect(hoses).toHaveLength(2)
    for (const h of hoses) expect(h.points[h.points.length - 1][2]).toBeLessThan(-DIM.rackD / 2)
  })
})

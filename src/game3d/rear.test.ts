import { describe, expect, it } from 'vitest'
import { DIM } from './layout'
import { REAR, feedSide, rearCabling } from './rear'
import type { RearDevice } from './rear'

const devices: RearDevice[] = [
  ...Array.from({ length: 16 }, (_, i): RearDevice => ({ kind: 'server', y: 0.12 + Math.floor(i / 4) * 0.4 + (i % 4) * 0.095, height: 0.092 })),
  { kind: 'switch', y: DIM.leafY - 0.025, height: 0.055 },
]

describe('rear cabling', () => {
  for (const front of [1, -1] as const) {
    it(`stays inside the back of the rack (front ${front})`, () => {
      const p = { x: 3, z: -2, front }
      const { cords, leads } = rearCabling(p, devices, ['A', 'B'])
      for (const [x, y, z] of [...cords.flatMap((c) => c.points), ...leads.flat()]) {
        expect(Math.abs(x - p.x)).toBeLessThan(DIM.rackW / 2)
        expect(y).toBeGreaterThan(0.08)
        expect(y).toBeLessThan(DIM.rackH)
        const depth = (p.z - z) * front
        expect(depth).toBeGreaterThanOrEqual(REAR.deviceZ - 1e-9)
        expect(depth).toBeLessThan(DIM.rackD / 2)
      }
    })
  }

  it('gives each device one cord per feed, each on its own side', () => {
    const p = { x: 0, z: 0, front: 1 as const }
    expect(rearCabling(p, devices, ['A']).cords).toHaveLength(devices.length)
    const { cords } = rearCabling(p, devices, ['A', 'B'])
    expect(cords).toHaveLength(devices.length * 2)
    for (const c of cords) for (const [x] of c.points) expect(Math.sign(x)).toBe(feedSide(c.feed))
  })

  it('runs a management lead to every server, but not to switches', () => {
    expect(rearCabling({ x: 0, z: 0, front: 1 }, devices, ['A']).leads).toHaveLength(16)
  })
})

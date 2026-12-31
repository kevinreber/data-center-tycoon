import { beforeEach, describe, expect, it } from 'vitest'
import { getSuiteLimits, useGameStore } from '@/stores/gameStore'
import { buildModel, DIM } from './layout'
import type { Input3D, Model3D, Vec3 } from './layout'
import { coilSpot, hang, MAX_DROOP, serviceLoop } from './slack'

/** A standard hall with a GPU pod, two plain racks with leaf switches and two spines */
function podHall(): Model3D {
  const store = useGameStore.getState()
  store.resetGame()
  useGameStore.setState({ money: 1_000_000, sandboxMode: true, suiteTier: 'standard', unlockedTech: ['ai_infrastructure'] })
  const act = useGameStore.getState()
  act.createGPUPod('small', 0, 1)
  const limits = getSuiteLimits('standard')
  const row = limits.layout.cabinetRows[limits.layout.cabinetRows.length - 1].gridRow
  act.addCabinet(0, row, 'production')
  act.addCabinet(1, row, 'production')
  act.addLeafToNextCabinet()
  act.addLeafToNextCabinet()
  act.addSpineSwitch()
  act.addSpineSwitch()
  const input: Input3D = { ...useGameStore.getState(), layout: limits.layout, cols: limits.cols, maxRows: 5 }
  return buildModel(input)
}

/** Every rack body in the hall, as boxes on the floor */
function rackBoxes(m: Model3D) {
  return [...m.racks.values(), ...m.routers, ...m.spines.values(), ...m.ibRacks.values()]
}

const inside = (p: Vec3, r: { x: number; z: number }, margin: number) =>
  Math.abs(p[0] - r.x) < DIM.rackW / 2 + margin && Math.abs(p[2] - r.z) < DIM.rackD / 2 + margin && p[1] < DIM.rackH + margin

function distToSegment(p: Vec3, a: Vec3, b: Vec3) {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const len2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2
  const t = len2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1] + (p[2] - a[2]) * ab[2]) / len2)) : 0
  return Math.hypot(p[0] - a[0] - ab[0] * t, p[1] - a[1] - ab[1] * t, p[2] - a[2] - ab[2] * t)
}

describe('cable slack', () => {
  let m: Model3D
  beforeEach(() => {
    m = podHall()
  })

  it('keeps every route point and its ends, adding bends only on the free spans', () => {
    for (const r of [...m.fiber, ...m.ib]) {
      const { points, added } = hang(r.points, r.slack, r.id)
      expect(points.filter((_, i) => !added.has(i))).toEqual(r.points)
      expect(added.size).toBeGreaterThan(0)
    }
    expect(hang(m.copper[0].points, undefined, 'x').points).toBe(m.copper[0].points)
  })

  it('never hangs a cable into a rack, and still crosses the room above them', () => {
    expect(m.ib.length).toBeGreaterThan(0)
    expect(m.fiber.some((f) => !m.ib.some((r) => r.cabinetId === f.cabinetId))).toBe(true)
    const racks = rackBoxes(m)
    for (const r of [...m.fiber, ...m.ib]) {
      const { points, added } = hang(r.points, r.slack, r.id)
      for (const i of added) for (const rack of racks) expect(inside(points[i], rack, 0.01)).toBe(false)
      for (let i = 1; i < points.length; i++) {
        const [a, b] = [points[i - 1], points[i]]
        if (Math.hypot(a[0] - b[0], a[2] - b[2]) > 0.5) expect(Math.min(a[1], b[1])).toBeGreaterThan(DIM.rackH)
      }
    }
  })

  it('droops over a raceway lip no lower than the lip wall', () => {
    // Lip spans run 14 cm above the tray base and its walls stand 9.5 cm, so the thickest cable clears them
    expect(0.14 - MAX_DROOP - 0.008).toBeGreaterThan(0.095)
    for (const r of [...m.fiber, ...m.ib]) {
      const { points, added } = hang(r.points, r.slack, r.id)
      let prev = points[0]
      for (let i = 1; i < points.length; i++) {
        if (!added.has(i)) {
          prev = points[i]
          continue
        }
        let j = i
        while (added.has(j)) j++
        const next = points[j]
        // Never lower than the span's ends by more than the droop, never above the higher end
        expect(points[i][1]).toBeGreaterThanOrEqual(Math.min(prev[1], next[1]) - MAX_DROOP - 1e-9)
        expect(points[i][1]).toBeLessThanOrEqual(Math.max(prev[1], next[1]) + 1e-9)
      }
    }
  })

  it('lays each spare coil on its own roof, clear of the cables crossing it', () => {
    const ibRacks = new Set(m.ib.map((r) => r.cabinetId))
    for (const [id, rack] of m.racks) {
      const coil = serviceLoop(rack, id, 0.008)
      const spot = coilSpot(rack)
      for (const p of coil) {
        expect(Math.abs(p[0] - rack.x)).toBeLessThan(DIM.rackW / 2 - 0.02)
        expect(Math.abs(p[2] - rack.z)).toBeLessThan(DIM.rackD / 2 - 0.02)
        expect(p[1]).toBeLessThan(DIM.rackH + 0.06)
      }
      expect(Math.hypot(coil[2][0] - spot.x, coil[2][2] - spot.z)).toBeLessThan(spot.r * 1.2)
      const crossing = [...m.ib.filter((r) => r.cabinetId === id), ...m.copper.filter((r) => r.cabinetId === id)]
      for (const r of crossing) {
        for (let i = 1; i < r.points.length; i++) {
          const [a, b] = [r.points[i - 1], r.points[i]]
          // Only what runs over or through the roof can touch the coil
          if (Math.max(a[1], b[1]) < DIM.rackH - 0.1 || Math.min(a[1], b[1]) > DIM.rackH + 0.15) continue
          for (const p of coil) expect(distToSegment(p, a, b)).toBeGreaterThan(0.02)
        }
      }
      if (ibRacks.has(id)) expect(crossing.length).toBeGreaterThan(0)
    }
  })
})

import { beforeEach, describe, expect, it } from 'vitest'
import { getSuiteLimits, useGameStore } from '@/stores/gameStore'
import { buildModel, describeTrace, DIM, freeSlots } from './layout'
import type { Input3D } from './layout'
import { buildTubes, roundCorners } from './tubes'

function demoInput(overrides: Partial<Input3D> = {}): Input3D {
  const s = useGameStore.getState()
  const limits = getSuiteLimits(s.suiteTier)
  return { ...s, layout: limits.layout, cols: limits.cols, maxRows: 5, ...overrides }
}

describe('realistic 3D layout', () => {
  beforeEach(() => {
    useGameStore.getState().resetGame()
    useGameStore.getState().loadDemoState()
  })

  it('counts free server slots and skips full racks', () => {
    const racks = [{ id: 'a', serverCount: 4 }, { id: 'b', serverCount: 3 }, { id: 'c', serverCount: 0 }]
    expect([...freeSlots(racks)]).toEqual([['b', 1], ['c', 4]])
  })

  it('routes one fiber from every leaf to every spine', () => {
    const input = demoInput()
    const m = buildModel(input)
    const leaves = input.cabinets.filter((c) => c.hasLeafSwitch).length
    expect(m.fiber).toHaveLength(leaves * input.spineSwitches.length)
    expect(new Set(m.fiber.map((f) => f.id)).size).toBe(m.fiber.length)
  })

  it('joins four routers in two racks to every spine, and takes their fiber out of the building', () => {
    const input = demoInput()
    const m = buildModel(input)
    expect(m.uplinks).toHaveLength(input.spineSwitches.length * 4)
    // Any one router rack can go dark and every spine still has a way out
    for (const rack of m.routers) expect(new Set(m.uplinks.filter((u) => Math.abs(u.points[0][0] - rack.x) > DIM.rackW / 2).map((u) => u.spineId)).size).toBe(input.spineSwitches.length)
    for (const u of m.uplinks) {
      const last = u.points[u.points.length - 1]
      expect(m.routers.some((r) => Math.abs(u.points[0][0] - r.x) < DIM.rackW / 2)).toBe(true)
      expect(Math.abs(last[0] - m.spines.get(u.spineId)!.x)).toBeLessThan(DIM.rackW / 2)
    }
    for (const out of m.outside) expect(out[out.length - 1][2]).toBeLessThan(m.room.minZ)
    // Racks of their own, beside the others rather than in one of them
    const row = [...m.routers, ...m.spines.values(), ...m.ibRacks.values()].map((p) => p.x)
    row.forEach((x, i) => row.slice(i + 1).forEach((o) => expect(Math.abs(x - o)).toBeGreaterThan(DIM.rackW)))
  })

  it('has routers before anything else is built', () => {
    const m = buildModel(demoInput({ cabinets: [], spineSwitches: [], ibSwitches: [], ibLinks: [] }))
    expect(m.uplinks).toHaveLength(0)
    expect(m.outside).toHaveLength(4)
  })

  it('starts each run at its rack front, ends at its spine, and crosses the room overhead', () => {
    const m = buildModel(demoInput())
    for (const f of m.fiber) {
      const rack = m.racks.get(f.cabinetId)!
      const spine = m.spines.get(f.spineId)!
      const first = f.points[0]
      const last = f.points[f.points.length - 1]
      expect(Math.abs(first[0] - rack.x)).toBeLessThan(DIM.rackW / 2)
      expect((first[2] - rack.z) * rack.front).toBeGreaterThan(0)
      expect(Math.abs(last[0] - spine.x)).toBeLessThan(DIM.rackW / 2)
      // Any long horizontal move happens above the racks
      for (let i = 1; i < f.points.length; i++) {
        const [a, b] = [f.points[i - 1], f.points[i]]
        if (Math.hypot(a[0] - b[0], a[2] - b[2]) > 0.5) expect(Math.min(a[1], b[1])).toBeGreaterThan(DIM.rackH)
      }
    }
  })

  it('lands InfiniBand on the back of every GPU system, on its rail\'s ports, then climbs over the roof', () => {
    const store = useGameStore.getState()
    store.resetGame()
    useGameStore.setState({ money: 1_000_000, suiteTier: 'standard', unlockedTech: ['ai_infrastructure'] })
    useGameStore.getState().createGPUPod('small', 0, 1)
    const input = demoInput()
    const m = buildModel(input)
    expect(input.ibLinks.length).toBeGreaterThan(0)
    for (const r of m.ib) {
      const rack = m.racks.get(r.cabinetId)!
      const [port] = r.points
      expect((port[2] - rack.z) * rack.front).toBeLessThan(-0.3)
      expect(port[1]).toBeLessThan(DIM.rackH)
      for (let i = 1; i < r.points.length; i++) {
        const [a, b] = [r.points[i - 1], r.points[i]]
        if (Math.hypot(a[0] - b[0], a[2] - b[2]) > 0.5) expect(Math.min(a[1], b[1])).toBeGreaterThan(DIM.rackH)
      }
    }
    const cab = input.cabinets.find((c) => input.ibLinks.some((l) => l.toSwitchId === c.id))!
    const links = input.ibLinks.filter((l) => l.toSwitchId === cab.id)
    const cables = m.ib.filter((r) => r.cabinetId === cab.id)
    expect(cab.serverCount).toBeGreaterThan(0)
    // Eight ports per system, shared out between the rails, none used twice
    expect(cables).toHaveLength(cab.serverCount * 8)
    expect(new Set(cables.map((r) => r.points[0].join())).size).toBe(cables.length)
    expect(describeTrace(m, { cabinetId: cab.id })!.ibRuns).toBe(links.length)
  })

  it('splits spines across two trunks and reports the path', () => {
    const m = buildModel(demoInput())
    const trace = describeTrace(m, { cabinetId: 'cab-1' })!
    expect(trace.runs).toBe(7)
    expect(trace.trunkRuns).toEqual({ A: 4, B: 3 })
    expect(trace.minLength).toBeGreaterThan(1)
    expect(trace.hops).toHaveLength(4)
    expect(describeTrace(m, {})).toBeNull()
  })

  it('adds a second power feed only with redundant power', () => {
    expect(buildModel(demoInput({ powerRedundancy: 'N' })).feeds).toEqual(['A'])
    expect(buildModel(demoInput({ powerRedundancy: '2N' })).feeds).toEqual(['A', 'B'])
  })

  it('keeps wall plant inside the room without overlaps', () => {
    const m = buildModel(demoInput())
    for (const side of ['A', 'B'] as const) {
      const units = m.wall.filter((u) => u.side === side)
      units.forEach((u, i) => {
        expect(u.z - u.width / 2).toBeGreaterThan(m.room.minZ)
        expect(u.z + u.width / 2).toBeLessThan(m.room.maxZ)
        if (i > 0) expect(u.z - units[i - 1].z).toBeGreaterThanOrEqual((u.width + units[i - 1].width) / 2)
      })
    }
  })

  it('handles an empty room', () => {
    useGameStore.getState().resetGame()
    const m = buildModel(demoInput())
    expect(m.fiber).toEqual([])
    expect(m.rows).toEqual([])
    expect(m.copperTarget).toBeNull()
  })

  it('builds finite tube geometry with one range per cable', () => {
    const m = buildModel(demoInput())
    const { geometry, ranges } = buildTubes(m.fiber.slice(0, 10).map((f) => roundCorners(f.points, 0.07)), 0.005)
    expect(ranges).toHaveLength(10)
    expect(Array.from(geometry.getAttribute('position').array).every(Number.isFinite)).toBe(true)
    expect(Array.from(geometry.getAttribute('normal').array).every(Number.isFinite)).toBe(true)
  })
})

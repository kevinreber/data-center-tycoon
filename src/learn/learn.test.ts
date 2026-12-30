import { describe, expect, it } from 'vitest'
import { buildModel } from '@/game3d/layout'
import { GPU_PARTS, GPU_STEPS, SERVER_PARTS, STATIONS, TOPICS } from './content'
import { BLOCKS, buildGpu, buildServer, isSpare } from './exhibits'
import { learningHall } from './hall'
import { COOLANT_IN_C, FLOW, gpuState, THROTTLE_C } from './thermal'

describe('learning hall', () => {
  it('holds everything the lessons talk about, all of it connected', () => {
    const hall = learningHall()
    const m = buildModel(hall)
    const leaves = hall.cabinets.filter((c) => c.hasLeafSwitch).length
    expect(m.fiber).toHaveLength(leaves * hall.spineSwitches.length)
    expect(m.ib.length).toBeGreaterThan(0)
    const kinds = new Set<string>([...m.wall.map((u) => u.kind), 'gpu', 'server', 'leaf', 'spine', 'ib', 'cdu'])
    for (const s of STATIONS) {
      expect(kinds).toContain(s.id)
      expect(TOPICS[s.id]).toBeDefined()
    }
    for (const u of m.wall) expect(TOPICS[u.kind]).toBeDefined()
    // No two racks share a floor position
    expect(new Set(hall.cabinets.map((c) => `${c.col},${c.row}`)).size).toBe(hall.cabinets.length)
  })
})

describe('exhibits', () => {
  it('has a description for every part and a part for every description', () => {
    expect(buildServer().parts.map((p) => p.id).sort()).toEqual(SERVER_PARTS.map((p) => p.id).sort())
    expect(buildGpu().parts.map((p) => p.id).sort()).toEqual(GPU_PARTS.map((p) => p.id).sort())
  })

  it('points each GPU step at a view, part and flow that exist', () => {
    const gpu = buildGpu()
    for (const s of GPU_STEPS) {
      expect(gpu.views).toHaveProperty(s.view)
      if (s.part) expect(gpu.parts.map((p) => p.id)).toContain(s.part)
      for (const f of s.flows) expect(gpu.flows.map((x) => x.flow)).toContain(f)
    }
  })

  it('switches on 132 of 144 blocks, as the lesson says', () => {
    expect(Array.from({ length: BLOCKS }, (_, i) => i).filter((i) => !isSpare(i))).toHaveLength(132)
  })
})

describe('GPU heat model', () => {
  it('stays cool at full load with normal flow', () => {
    const s = gpuState(1, FLOW.normal)
    expect(s.watts).toBe(700)
    expect(s.throttled).toBe(false)
    expect(s.chipC).toBeGreaterThan(50)
    expect(s.chipC).toBeLessThan(70)
  })

  it('slows itself to hold the limit when the coolant is turned down', () => {
    const s = gpuState(1, FLOW.min)
    expect(s.throttled).toBe(true)
    expect(s.chipC).toBeCloseTo(THROTTLE_C)
    expect(s.speed).toBeLessThan(1)
    expect(s.speed).toBeGreaterThan(0)
  })

  it('gets hotter with more load and less flow, and never below the coolant', () => {
    for (const flow of [0.2, 0.5, 1, 2]) {
      expect(gpuState(0, flow).chipC).toBeGreaterThan(COOLANT_IN_C)
      expect(gpuState(0.8, flow).chipC).toBeGreaterThanOrEqual(gpuState(0.4, flow).chipC)
    }
    expect(gpuState(0.5, 0.5).chipC).toBeGreaterThan(gpuState(0.5, 2).chipC)
  })
})

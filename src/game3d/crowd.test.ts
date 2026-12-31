import { beforeEach, describe, expect, it } from 'vitest'
import { getSuiteLimits, useGameStore } from '@/stores/gameStore'
import type { StaffRole } from '@/stores/types'
import { buildModel } from './layout'
import type { Input3D, Model3D } from './layout'
import { buildFixtures } from './fixtures'
import { Crowd } from './crowd'
import type { Member } from './crowd'
import type { TechInput } from './techs'
import { INCIDENT_CATALOG } from '@/stores/gameStore'
import { incidentCalls } from '@/stores/incidentCalls'
import type { IncidentCall } from '@/stores/incidentCalls'

function demoModel() {
  const s = useGameStore.getState()
  const limits = getSuiteLimits(s.suiteTier)
  const input: Input3D = { ...s, layout: limits.layout, cols: limits.cols, maxRows: 5 }
  return buildModel(input)
}

/** Repeatable random numbers, so a failure can be run again exactly */
function seeded(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const FRAME = 1 / 30

const rackCall = (id: string): IncidentCall => ({ id: `inc-${id}`, target: id, tile: null, place: id, what: 'Leaf Switch Failure', role: 'network_engineer', exact: true })

interface Run {
  /** Closest two people came, with at least one of them walking and not talking together */
  closest: number
  /** Nearest a walker's middle came to a rack's footprint; negative is inside it */
  rackGap: number
  /** Longest anyone stood still partway along a route, in seconds */
  longestHold: number
  /** Furthest anyone moved in one frame */
  biggestStep: number
  arrivals: Map<Member, number>
  talked: boolean
}

function simulate(model: Model3D, crowd: Crowd, seconds: number, each?: (frame: number) => void): Run {
  const racks = [...model.racks.values(), ...model.routers, ...model.spines.values()]
  const run: Run = { closest: Infinity, rackGap: Infinity, longestHold: 0, biggestStep: 0, arrivals: new Map(), talked: false }
  const held = new Map<Member, number>()
  for (let f = 0; f < seconds / FRAME; f++) {
    each?.(f)
    const before = new Map(crowd.members.map((m) => [m, [...m.pos] as const]))
    const moving = new Map(crowd.members.map((m) => [m, m.path.length > 0]))
    crowd.step(FRAME)
    const people = crowd.members
    for (const m of people) {
      const [x0, z0] = before.get(m) ?? m.pos
      run.biggestStep = Math.max(run.biggestStep, Math.hypot(m.pos[0] - x0, m.pos[1] - z0))
      if (moving.get(m) && !m.path.length) run.arrivals.set(m, (run.arrivals.get(m) ?? 0) + 1)
      const stuck = m.path.length && m.speed < 0.05 ? (held.get(m) ?? 0) + FRAME : 0
      held.set(m, stuck)
      run.longestHold = Math.max(run.longestHold, stuck)
      if (!m.path.length) continue
      for (const r of racks) {
        const gap = Math.max(Math.abs(m.pos[0] - r.x) - 0.3, Math.abs(m.pos[1] - r.z) - 0.55)
        run.rackGap = Math.min(run.rackGap, gap)
      }
    }
    for (let a = 0; a < people.length; a++) {
      for (let b = a + 1; b < people.length; b++) {
        const [p, q] = [people[a], people[b]]
        if ((p.huddle && p.huddle === q.huddle) || (!p.path.length && !q.path.length)) continue
        run.closest = Math.min(run.closest, Math.hypot(p.pos[0] - q.pos[0], p.pos[1] - q.pos[1]))
      }
    }
    if (crowd.huddles.some((h) => h.active)) run.talked = true
  }
  return run
}

function staffed(model: Model3D, seed: number, extra = 0) {
  const crowd = new Crowd(seeded(seed))
  const fx = buildFixtures(model, { suppression: 'gas_suppression', raisedFloor: true }, () => true)
  crowd.setHall(model, fx.spots, true)
  const people: TechInput[] = useGameStore.getState().staff.map(({ id, name, role, title, look }) => ({ id, name, role, title, look }))
  const roles: StaffRole[] = ['network_engineer', 'electrician', 'cooling_specialist', 'security_officer']
  for (let i = 0; i < extra; i++) people.push({ id: `extra-${i}`, name: `Extra ${i}`, role: roles[i % 4] })
  for (const p of people) crowd.add(p)
  return crowd
}

describe('the crowd on the hall floor', () => {
  beforeEach(() => {
    useGameStore.getState().resetGame()
    useGameStore.getState().loadDemoState()
  })

  it('keeps the demo staff out of the racks and out of each other for minutes on end', () => {
    const model = demoModel()
    for (const seed of [1, 2, 3]) {
      const crowd = staffed(model, seed)
      expect(crowd.members.length).toBeGreaterThan(3)
      const run = simulate(model, crowd, 240)
      // A body is about 0.2 m from its middle to the shoulder
      expect(run.rackGap, `seed ${seed}`).toBeGreaterThan(0.15)
      expect(run.closest, `seed ${seed}`).toBeGreaterThan(0.3)
      expect(run.longestHold, `seed ${seed}`).toBeLessThan(4)
      // No faster than a jog in any one frame
      expect(run.biggestStep, `seed ${seed}`).toBeLessThan(0.075)
      expect(run.talked, `seed ${seed}`).toBe(true)
      for (const m of crowd.members) expect(run.arrivals.get(m) ?? 0, `${m.input.name}, seed ${seed}`).toBeGreaterThan(2)
    }
  })

  it('never locks up, even with a crowded floor', () => {
    const model = demoModel()
    const crowd = staffed(model, 7, 8)
    const run = simulate(model, crowd, 180)
    expect(run.rackGap).toBeGreaterThan(0.15)
    expect(run.closest).toBeGreaterThan(0.25)
    expect(run.longestHold).toBeLessThan(5)
    for (const m of crowd.members) expect(run.arrivals.get(m) ?? 0, m.input.name).toBeGreaterThan(1)
  })

  it('sends the nearest free hands-on tech jogging to an incident, and lets them go after', () => {
    const model = demoModel()
    const crowd = staffed(model, 4)
    const rack = [...model.racks.keys()][0]
    simulate(model, crowd, 5)
    crowd.setIncidents([rackCall(rack)])
    let jogged = false
    simulate(model, crowd, 30, () => {
      if (crowd.members.some((m) => m.call?.target === rack && m.pose === 'jogging')) jogged = true
    })
    const responder = crowd.members.find((m) => m.call?.target === rack)!
    expect(responder.input.role).not.toBe('security_officer')
    expect(jogged).toBe(true)
    expect(responder.path.length).toBe(0)
    expect(responder.stop?.id).toBe(rack)
    crowd.setIncidents([])
    simulate(model, crowd, 1)
    expect(responder.call).toBeNull()
  })

  it('still turns up and does some work when the incident ends on the way', () => {
    const model = demoModel()
    const crowd = staffed(model, 4)
    const rack = [...model.racks.keys()][20]
    crowd.setIncidents([rackCall(rack)])
    simulate(model, crowd, 0.5)
    const responder = crowd.members.find((m) => m.call)!
    crowd.setIncidents([])
    let worked = 0
    simulate(model, crowd, 40, () => { if (responder.call && !responder.path.length) worked += FRAME })
    expect(worked).toBeGreaterThan(4)
    expect(responder.call).toBeNull()
  })

  it('sends someone to every kind of incident, without anyone entering a rack', () => {
    const model = demoModel()
    const crowd = staffed(model, 9)
    const state = useGameStore.getState()
    for (const def of INCIDENT_CATALOG) {
      // Faults with no recorded place stand in for ones whose rack is chosen when they start
      const inc = { id: `inc-${def.type}`, def, ticksRemaining: 9, resolved: false, affectedHardwareId: def.effect === 'hardware_failure' ? (def.hardwareTarget === 'spine' ? state.spineSwitches[0].id : state.cabinets[3].id) : undefined, affectedCabinetId: def.effect === 'ai_cabinet' || def.effect === 'ai_fabric' ? state.cabinets[9].id : undefined, affectedLinkKey: def.effect === 'link_flap' ? `${state.cabinets[5].id}:${state.spineSwitches[0].id}` : undefined, affectedTile: def.effect === 'pipe_failure' ? { col: 4, row: 2 } : undefined }
      const [call] = incidentCalls({ ...state, activeIncidents: [inc] })
      expect(call, def.type).toBeTruthy()
      crowd.setIncidents([call])
      let attended = false
      const run = simulate(model, crowd, 40, () => { attended ||= crowd.members.some((m) => m.call?.id === call.id && !m.path.length && m.worked > 1) })
      expect(attended, def.type).toBe(true)
      expect(run.rackGap, def.type).toBeGreaterThan(0.15)
    }
  })

  it('steps aside for someone squeezing past', () => {
    const model = demoModel()
    const crowd = staffed(model, 5)
    let stoodAside = false
    simulate(model, crowd, 240, () => {
      if (crowd.members.some((m) => !m.path.length && Math.hypot(m.aside[0], m.aside[1]) > 0.1)) stoodAside = true
    })
    expect(stoodAside).toBe(true)
  })
})

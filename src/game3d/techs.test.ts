import { beforeEach, describe, expect, it } from 'vitest'
import { getSuiteLimits, useGameStore } from '@/stores/gameStore'
import type { StaffRole } from '@/stores/types'
import { buildModel } from './layout'
import type { Input3D } from './layout'
import { jobFor, PASS_STEP, patrolStops, pickStop, PERSONAL_SPACE, standAt, steer, stopFor, talkSpot, walkPath, walkwayX } from './techs'
import type { FloorPoint, Spot } from './techs'

function demoModel() {
  const s = useGameStore.getState()
  const limits = getSuiteLimits(s.suiteTier)
  const input: Input3D = { ...s, layout: limits.layout, cols: limits.cols, maxRows: 5 }
  return buildModel(input)
}

const always = (n: number) => () => n
const spots: Spot[] = [{ kind: 'cart', at: [-2, 5], face: [0, 1] }, { kind: 'door', at: [0, 5], face: [0, 1] }]

describe('technician rounds', () => {
  beforeEach(() => {
    useGameStore.getState().resetGame()
    useGameStore.getState().loadDemoState()
  })

  it('walks up to a wall machine from the walkway and back out the same way', () => {
    const m = demoModel()
    const unit = m.wall[0]
    const stop = stopFor(m, unit.id)!
    expect(stop.kind).toBe('wall')
    expect(stop.step).toBeDefined()
    // The step is between the walkway and the machine
    expect(Math.abs(stop.step![0] - unit.x)).toBeLessThan(Math.abs(stop.at[0] - unit.x))
    expect(standAt(stop)).toEqual(stop.step)
  })

  it('gives every trade its own work', () => {
    const m = demoModel()
    const rack = stopFor(m, [...m.racks.keys()][0])!
    const pdu = m.wall.find((u) => u.kind === 'pdu')
    const roles: StaffRole[] = ['network_engineer', 'electrician', 'cooling_specialist', 'security_officer']
    const poses = roles.map((r) => jobFor(r, rack, true, always(0.5)).pose)
    expect(new Set(poses).size).toBe(4)
    if (pdu) expect(jobFor('electrician', stopFor(m, pdu.id)!, false, always(0.9)).pose).toBe('kneeling')
    expect(jobFor('network_engineer', { id: 'cart-0', at: [0, 0], face: [0, 1], kind: 'cart' }, false, always(0.5)).pose).toBe('typing')
  })

  it('sends security round the doors and aisle ends, not to equipment', () => {
    const m = demoModel()
    const patrol = new Set(patrolStops(m, spots).map((s) => s.id))
    for (let i = 0; i < 20; i++) {
      const stop = pickStop(m, 'security_officer', always(i / 25), spots)!
      expect(patrol.has(stop.id)).toBe(true)
    }
  })

  it('does not send two people to the same spot', () => {
    const m = demoModel()
    const first = pickStop(m, 'network_engineer', always(0.99), spots)!
    const seen = new Set<string>()
    for (let i = 0; i < 20; i++) seen.add(pickStop(m, 'network_engineer', always(i / 20), spots, [standAt(first)])!.id)
    expect(seen.has(first.id)).toBe(false)
  })

  it('stands someone beside a colleague to talk, on the free side, never inside a rack row', () => {
    const m = demoModel()
    const rack = stopFor(m, [...m.racks.keys()][0])!
    const spot = talkSpot(m, rack.at, [rack.at[0] + 3, rack.at[1]], [])!
    expect(spot[1]).toBeCloseTo(rack.at[1])
    expect(spot[0]).toBeGreaterThan(rack.at[0])
    const other = talkSpot(m, rack.at, [rack.at[0] + 3, rack.at[1]], [spot])!
    expect(Math.hypot(other[0] - spot[0], other[1] - spot[1])).toBeGreaterThan(PERSONAL_SPACE)
    expect(Math.abs(other[0])).toBeLessThanOrEqual(walkwayX(m, 1) + 0.01)
    // Getting there is an ordinary route along the aisle
    expect(walkPath(m, rack.at, spot)).toEqual([spot])
    // With both sides taken there is no room to join
    expect(talkSpot(m, rack.at, [rack.at[0] + 3, rack.at[1]], [spot, other])).toBeNull()
  })
})

describe('making room in the aisles', () => {
  /** Two people walking at each other down one aisle, stepping as the hall does each frame */
  function pass(other: { start: FloorPoint; dir: FloorPoint; walking: boolean }) {
    const dt = 1 / 60
    const people = [
      { base: [-3, 0] as FloorPoint, dir: [1, 0] as FloorPoint, dodge: 0, walking: true },
      { base: other.start, dir: other.dir, dodge: 0, walking: other.walking },
    ]
    const pos = (p: (typeof people)[0]): FloorPoint => [p.base[0] - p.dir[1] * p.dodge, p.base[1] + p.dir[0] * p.dodge]
    let closest = Infinity
    for (let f = 0; f < 600; f++) {
      for (const p of people) {
        if (!p.walking) continue
        const o = people.find((q) => q !== p)!
        const { blocked, give } = steer(pos(p), p.dir, p.dodge, [{ pos: pos(o), heading: o.dir, walking: o.walking, face: o.walking ? undefined : o.dir }])
        p.dodge += (give - p.dodge) * Math.min(1, dt * 5)
        if (!blocked) p.base = [p.base[0] + p.dir[0] * 1.1 * dt, p.base[1] + p.dir[1] * 1.1 * dt]
      }
      const [a, b] = people.map(pos)
      closest = Math.min(closest, Math.hypot(a[0] - b[0], a[1] - b[1]))
    }
    return { closest, people }
  }

  it('lets two people coming the other way pass side by side instead of through each other', () => {
    const { closest, people } = pass({ start: [3, 0], dir: [-1, 0], walking: true })
    expect(closest).toBeGreaterThan(0.5)
    expect(people[0].base[0]).toBeGreaterThan(3)
  })

  it('steps round someone standing at a rack, behind their back', () => {
    // They face +z, so passing behind them is towards -z; in the hall they also lean in towards their rack
    const { closest, people } = pass({ start: [0, 0], dir: [0, 1], walking: false })
    expect(closest).toBeGreaterThan(PASS_STEP - 0.03)
    expect(people[0].dodge).toBeLessThanOrEqual(0)
    expect(people[0].base[0]).toBeGreaterThan(2)
  })

  it('never steps further aside than an aisle allows', () => {
    const r = steer([0, 0], [1, 0], 0, [{ pos: [0.8, 0], heading: [-1, 0], walking: true }])
    expect(Math.abs(r.give)).toBeLessThanOrEqual(PASS_STEP)
  })

  it('waits for whoever has right of way where two routes cross', () => {
    // Someone coming up a walkway from the side will reach the same point in about a second
    const crossing = { pos: [1, -1.1] as FloorPoint, heading: [0, 1] as FloorPoint, walking: true, speed: 1.1 }
    expect(steer([0, 0], [1, 0], 0, [{ ...crossing, first: true }]).blocked).toBe(true)
    expect(steer([0, 0], [1, 0], 0, [{ ...crossing, first: false }]).blocked).toBe(false)
  })

  it('steps away from someone standing beside the route, whichever way they face', () => {
    // Standing just to the left of travel (+x when walking +z), facing the route
    const standing = { pos: [0.4, 1] as FloorPoint, heading: [0, 1] as FloorPoint, walking: false, face: [-1, 0] as FloorPoint }
    expect(steer([0, 0], [0, 1], 0, [standing]).give).toBeGreaterThan(0)
    expect(steer([0, 0], [0, 1], 0, [{ ...standing, pos: [-0.4, 1] as FloorPoint, face: [1, 0] as FloorPoint }]).give).toBeLessThan(0)
  })

  it('keeps security off the walkway while watching an aisle or a door', () => {
    const m = demoModel()
    for (const stop of patrolStops(m, spots).filter((s) => s.kind === 'aisle')) {
      expect(Math.abs(standAt(stop)[0] - stop.at[0])).toBeGreaterThan(0.4)
    }
    for (const stop of patrolStops(m, spots).filter((s) => s.kind === 'door')) {
      expect(Math.hypot(standAt(stop)[0] - stop.at[0], standAt(stop)[1] - stop.at[1])).toBeGreaterThan(0.35)
    }
  })

  it('falls in behind someone slower going the same way', () => {
    const r = steer([0, 0], [1, 0], 0, [{ pos: [0.5, 0], heading: [1, 0], walking: true }])
    expect(r.blocked).toBe(true)
  })
})

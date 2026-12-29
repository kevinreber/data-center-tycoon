import { describe, expect, it } from 'vitest'
import type { IncidentCall } from '@/stores/incidentCalls'
import { DOOR_TARGET } from '@/stores/incidentCalls'
import type { StaffRole } from '@/stores/types'
import { FloorWorkers } from './floorWorkers'
import type { FloorPlan, GridPoint } from './floorWorkers'

// Two full rows of racks (1 and 3) between corridors and an aisle
const plan: FloorPlan = {
  cols: 6, walkRows: [0, 2, 4],
  occupied: (_, row) => row === 1 || row === 3,
  spine: (id) => (id === 'spine-1' ? { col: -3, row: -3 } : null),
}
const call = (id: string, target: string, tile: IncidentCall['tile'], role: StaffRole | null = null): IncidentCall => ({ id, target, tile, place: target, what: 'Fault', role, exact: true })
const crew = (...roles: StaffRole[]) => {
  let n = 0
  const c = new FloorWorkers(() => (n = (n + 0.37) % 1))
  c.sync(plan, roles.map((role, i) => ({ id: `s${i}`, name: `Staff ${i}`, role })))
  return c
}
const run = (c: FloorWorkers, seconds: number, each?: () => void) => {
  for (let t = 0; t < seconds; t += 1 / 30) {
    c.step(plan, 1 / 30)
    each?.()
  }
}
/** Inside a rack's own footprint: on a rack tile, nearer its middle than the walkways */
const inRack = ({ col, row }: GridPoint) => [1, 3].some((r) => Math.abs(row - r) < 0.55) && col > -0.4 && col < 5.4

describe('staff on the isometric floor', () => {
  it('walk round the racks to an incident and stay until it is fixed', () => {
    const c = crew('electrician')
    c.calls = [call('i1', 'cab-1', { col: 2, row: 3 })]
    run(c, 25, () => expect(inRack(c.workers[0].at)).toBe(false))
    const [w] = c.workers
    expect(w.at).toEqual({ col: 2, row: 3.6 })
    expect(w.worked).toBeGreaterThan(5)
    c.calls = []
    run(c, 0.1)
    expect(w.call).toBeNull()
    run(c, 30, () => expect(inRack(w.at)).toBe(false))
    expect(w.at.row).toBe(w.patrolRow)
  })

  it('take the gap where a rack is missing', () => {
    const c = crew('electrician')
    const gap: FloorPlan = { ...plan, occupied: (col, row) => (row === 1 || row === 3) && col !== 3 }
    c.workers[0].at = { col: 3, row: 0 }
    c.calls = [call('i1', 'cab-1', { col: 2, row: 3 })]
    c.step(gap, 1 / 30)
    expect(c.workers[0].path.some((p) => p.col === 3 && p.row === 4)).toBe(true)
  })

  it('reach spines, aisle machines and the door', () => {
    const c = crew('electrician')
    for (const [target, tile] of [['spine-1', null], ['pdu-1', { col: 5, row: 2 }], [DOOR_TARGET, null]] as const) {
      c.calls = [call(target, target, tile)]
      let there = false
      run(c, 40, () => { there ||= c.workers[0].call?.target === target && c.workers[0].worked > 1 })
      expect(there, target).toBe(true)
    }
  })

  it('send one person each, the right trade first and security last', () => {
    const c = crew('security_officer', 'cooling_specialist', 'electrician')
    c.calls = [call('i1', 'cab-1', { col: 2, row: 3 }, 'electrician')]
    run(c, 1)
    expect(c.workers.map((w) => w.call?.id)).toEqual([undefined, undefined, 'i1'])
    c.calls = [...c.calls, call('i2', 'cab-2', { col: 4, row: 1 }, 'network_engineer')]
    run(c, 20)
    expect(c.workers.map((w) => w.call?.id)).toEqual([undefined, 'i2', 'i1'])
  })

  it('get to every incident even when there are more incidents than staff', () => {
    const c = crew('electrician')
    c.calls = [call('i1', 'cab-1', { col: 0, row: 1 }), call('i2', 'cab-2', { col: 5, row: 3 }), call('i3', 'cab-3', { col: 2, row: 1 })]
    const seen = new Set<string>()
    run(c, 90, () => { if (c.workers[0].worked > 4) seen.add(c.workers[0].call!.id) })
    expect([...seen].sort()).toEqual(['i1', 'i2', 'i3'])
  })

  it('finish the trip when the incident ends on the way', () => {
    const c = crew('electrician')
    c.calls = [call('i1', 'cab-1', { col: 2, row: 3 })]
    run(c, 0.1)
    c.calls = []
    let worked = 0
    run(c, 30, () => { worked = Math.max(worked, c.workers[0].worked) })
    expect(worked).toBeGreaterThan(4.5)
    expect(c.workers[0].call).toBeNull()
  })
})

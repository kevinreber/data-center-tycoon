import { beforeEach, describe, expect, it } from 'vitest'
import { INCIDENT_CATALOG, useGameStore } from './gameStore'
import { DOOR_TARGET, FIRE_CALL, incidentCalls } from './incidentCalls'
import type { ActiveIncident } from './types'

const incident = (type: string, extra: Partial<ActiveIncident> = {}): ActiveIncident =>
  ({ id: `inc-${type}`, def: INCIDENT_CATALOG.find((d) => d.type === type)!, ticksRemaining: 10, resolved: false, ...extra })
const calls = (activeIncidents: ActiveIncident[], extra = {}) => incidentCalls({ ...useGameStore.getState(), fireActive: false, activeIncidents, ...extra })

describe('where incidents need someone', () => {
  beforeEach(() => {
    useGameStore.getState().resetGame()
    useGameStore.getState().loadDemoState()
  })

  it('goes to the rack, switch or machine at fault', () => {
    const { cabinets, spineSwitches, coolingUnits, ibLinks } = useGameStore.getState()
    const [cab, spine] = [cabinets[4], spineSwitches[1]]
    expect(calls([incident('leaf_failure', { affectedHardwareId: cab.id })])[0]).toMatchObject({ target: cab.id, exact: true, role: 'network_engineer' })
    expect(calls([incident('spine_failure', { affectedHardwareId: spine.id })])[0]).toMatchObject({ target: spine.id, tile: null })
    expect(calls([incident('link_flap', { affectedLinkKey: `${cab.id}:${spine.id}` })])[0].target).toBe(cab.id)
    expect(calls([incident('thermal_runaway', { affectedCabinetId: cab.id })])[0]).toMatchObject({ target: cab.id, role: 'cooling_specialist' })
    expect(calls([incident('compressor_failure', { affectedHardwareId: coolingUnits[0].id })])[0].target).toBe(coolingUnits[0].id)
    expect(calls([incident('pipe_burst', { affectedTile: { col: 3, row: 2 } })])[0].tile).toEqual({ col: 3, row: 2 })
    const down = ibLinks.find((l) => cabinets.some((c) => c.id === l.toSwitchId))
    if (down) expect(calls([incident('optic_failure', { affectedIbLinkId: down.id })])[0].target).toBe(down.toSwitchId)
  })

  it('finds a sensible place for incidents that hit the whole facility, and keeps to it', () => {
    const { pdus, spineSwitches } = useGameStore.getState()
    expect(calls([incident('break_in')])[0]).toMatchObject({ target: DOOR_TARGET, role: 'security_officer' })
    const surge = calls([incident('power_surge')])[0]
    expect(pdus.map((p) => p.id)).toContain(surge.target)
    expect(calls([incident('power_surge')])[0].target).toBe(surge.target)
    expect(spineSwitches.map((s) => s.id)).toContain(calls([incident('ddos')])[0].target)
    // With no such equipment, a rack will do
    expect(calls([incident('power_surge')], { pdus: [] })[0].target).toMatch(/^cab-/)
  })

  it('leaves out resolved incidents, empty halls and disasters elsewhere', () => {
    expect(calls([{ ...incident('ddos'), resolved: true }])).toEqual([])
    expect(calls([incident('ddos')], { cabinets: [] })).toEqual([])
    const quake = { ...incident('power_surge'), def: { ...incident('power_surge').def, type: 'regional_earthquake' }, affectedHardwareId: 'site-9' }
    expect(calls([quake])).toEqual([])
    expect(calls([quake], { activeSiteId: 'site-9' })).toHaveLength(1)
    expect(calls([incident('leaf_failure', { affectedHardwareId: 'cab-elsewhere' })])).toEqual([])
  })

  it('puts fire and critical incidents first, and sends one person per place', () => {
    const { cabinets } = useGameStore.getState()
    const hot = cabinets.map((c, i) => ({ ...c, heatLevel: i === 2 ? 99 : 40 }))
    const list = calls([incident('ddos'), incident('break_in'), incident('leaf_failure', { affectedHardwareId: hot[2].id })], { cabinets: hot, fireActive: true })
    expect(list.map((c) => c.target)).toEqual([hot[2].id, DOOR_TARGET, expect.any(String)])
    expect(list[0].id).toBe(FIRE_CALL)
  })
})

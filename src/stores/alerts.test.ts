import { beforeEach, describe, expect, it } from 'vitest'
import { useGameStore } from './gameStore'
import { burningCabinet, fireFix, outageFix } from './alerts'
import type { Generator } from './types'

const generator = (status: Generator['status'], fuelRemaining = 100): Generator =>
  ({ id: 'gen-1', status, fuelRemaining, ticksUntilReady: 0, config: {} as Generator['config'] })

describe('alert advice', () => {
  beforeEach(() => {
    useGameStore.getState().resetGame()
    useGameStore.getState().loadDemoState()
  })

  it('puts a fire in the hottest rack', () => {
    const cabinets = useGameStore.getState().cabinets.map((c, i) => ({ ...c, heatLevel: i === 2 ? 99 : 40 }))
    expect(burningCabinet(cabinets)?.id).toBe(cabinets[2].id)
    expect(burningCabinet([])).toBeNull()
  })

  it('says what to do about an outage for the generators on hand', () => {
    expect(outageFix([], 12)).toMatch(/buy a generator/i)
    expect(outageFix([generator('standby')], 12)).toMatch(/start a backup generator/i)
    expect(outageFix([generator('running')], 12)).toMatch(/back in 12 ticks/)
    expect(outageFix([generator('standby', 0)], 12)).toMatch(/out of fuel/)
  })

  it('says what to do about a fire for the suppression installed', () => {
    expect(fireFix('none', 'cab-3')).toMatch(/install gas/i)
    expect(fireFix('gas_suppression', 'cab-3')).toMatch(/cool cab-3/i)
  })
})

describe('taking the player to an alert', () => {
  beforeEach(() => useGameStore.getState().resetGame())

  it('asks the sidebar to open a panel', () => {
    useGameStore.getState().openPanel('operations')
    expect(useGameStore.getState().pendingPanelOpen).toBe('operations')
  })

  it('asks the views to bring equipment into view, even the same piece twice', () => {
    const { focusEquipment } = useGameStore.getState()
    focusEquipment('cab-1')
    const first = useGameStore.getState().focusRequest
    focusEquipment('cab-1')
    const second = useGameStore.getState().focusRequest
    expect(first?.id).toBe('cab-1')
    expect(second?.id).toBe('cab-1')
    // A new request each time, so a second click still moves the camera
    expect(second).not.toBe(first)
    useGameStore.getState().resetGame()
    expect(useGameStore.getState().focusRequest).toBeNull()
  })
})

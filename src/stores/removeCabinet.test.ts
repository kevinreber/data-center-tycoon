import { beforeEach, describe, expect, it } from 'vitest'
import { SUITE_TIERS, useGameStore } from './gameStore'

const state = () => useGameStore.getState()
const row = SUITE_TIERS.standard.layout.cabinetRows[0].gridRow

describe('removing cabinets', () => {
  beforeEach(() => {
    state().resetGame()
    useGameStore.setState({ suiteTier: 'standard', money: 5_000_000, cabinets: [], unlockedTech: ['ai_infrastructure'], activeIncidents: [], eWasteStockpile: 0 })
    for (const col of [0, 1]) state().addCabinet(col, row, 'production')
    state().addSpineSwitch()
    for (const c of state().cabinets) state().addLeafToCabinet(c.id)
  })

  it('frees the position and updates power, traffic and e-waste without a refund', () => {
    const [first, second] = state().cabinets
    state().addServerToCabinet(first.id)
    state().toggleCabinetPower(second.id)
    state().toggleCabinetPower(second.id)
    const { money, totalPower } = state()
    expect(state().trafficStats.links.some((l) => l.leafCabinetId === first.id)).toBe(true)
    state().removeCabinet(first.id)
    expect(state().cabinets.map((c) => c.id)).toEqual([second.id])
    expect(state().money).toBe(money)
    expect(state().eWasteStockpile).toBe(2)
    expect(state().totalPower).toBeLessThan(totalPower)
    expect(state().trafficStats.links.some((l) => l.leafCabinetId === first.id)).toBe(false)
    state().addCabinet(0, row, 'lab')
    expect(state().cabinets.at(-1)).toMatchObject({ col: 0, row, environment: 'lab' })
  })

  it('leaves nothing pointing at the removed cabinet', () => {
    const [first, second] = state().cabinets
    const def = { type: 't', label: 't', severity: 'minor', description: '', durationTicks: 9, resolveCost: 0, effect: 'heat_spike', effectMagnitude: 1 } as const
    const incident = { def, ticksRemaining: 9, resolved: false }
    const workload = { type: 'rendering', serversRequired: 1, ticksTotal: 9, ticksRemaining: 9, status: 'running', heatMultiplier: 1, payoutOnComplete: 1, startedAtTick: 0 } as const
    const window = { targetType: 'cabinet', scheduledTick: 0, durationTicks: 5, cost: 0, status: 'scheduled', benefitApplied: false } as const
    useGameStore.setState({
      selectedCabinetId: first.id,
      switchDetailTarget: { type: 'leaf', id: first.id },
      activeWorkloads: [{ ...workload, id: 'a', cabinetId: first.id }, { ...workload, id: 'b', cabinetId: second.id }],
      maintenanceWindows: [{ ...window, id: 'a', targetId: first.id }, { ...window, id: 'b', targetId: second.id }],
      activeIncidents: [
        { ...incident, id: 'a', affectedHardwareId: first.id }, { ...incident, id: 'b', affectedLinkKey: `${first.id}:spine-1` },
        { ...incident, id: 'c', affectedCabinetId: first.id }, { ...incident, id: 'd', affectedHardwareId: second.id }, { ...incident, id: 'e' },
      ],
    })
    state().installRackEquipment(first.id, 1, '1u_server')
    const failed = state().failedWorkloads
    state().removeCabinet(first.id)
    const s = state()
    expect([s.selectedCabinetId, s.switchDetailTarget]).toEqual([null, null])
    expect(s.activeWorkloads.map((w) => w.id)).toEqual(['b'])
    expect(s.failedWorkloads).toBe(failed + 1)
    expect(s.maintenanceWindows.map((m) => m.id)).toEqual(['b'])
    expect(s.activeIncidents.map((i) => i.id)).toEqual(['d', 'e'])
    expect(s.rackDetails[first.id]).toBeUndefined()
    expect(() => { for (let i = 0; i < 20; i++) state().tick() }).not.toThrow()
  })

  it('can remove the last cabinet', () => {
    for (const c of state().cabinets) state().removeCabinet(c.id)
    expect(state().cabinets).toHaveLength(0)
    expect(() => state().tick()).not.toThrow()
  })

  it('removes pod racks only as a whole pod, and ends the pod\'s training job', () => {
    state().createGPUPod('small', 2, row)
    const pod = state().gpuPods[0]
    const rack = state().cabinets.find((c) => c.podId === pod.id)!
    state().removeCabinet(rack.id)
    expect(state().cabinets.filter((c) => c.podId === pod.id)).toHaveLength(4)
    useGameStore.setState({ trainingJobOffers: [{ id: 'o', jobType: 'fine_tuning', customerName: 'x', durationTicks: 50, basePayout: 10, slaRequirements: { maxRestarts: 1, minThroughputPct: 1, maxIncidents: 1 }, expiresAtTick: 999 }], reputationScore: 50 })
    state().acceptTrainingContract('o', pod.id)
    expect(state().trainingJobs[0].status).toBe('running')
    state().removeGPUPod(pod.id)
    expect(state().cabinets).toHaveLength(2)
    expect(state().trainingJobs[0].status).toBe('failed')
    expect(state().reputationScore).toBe(42)
  })
})

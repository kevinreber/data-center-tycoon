import { beforeEach, describe, expect, it } from 'vitest'
import { cabinetBlock, findOpenRun, fullCabinetNote, leafBlock, podBlock, serverBlock, spineBlock } from './capacity'
import { SUITE_TIERS, useGameStore } from './gameStore'
import type { Cabinet, SuiteTier } from './gameStore'

const state = () => useGameStore.getState()
/** Fill the first `count` floor positions of a suite */
function fill(tier: SuiteTier, count: number, patch: Partial<Cabinet> = {}) {
  useGameStore.setState({ suiteTier: tier, money: 10_000_000, cabinets: [] })
  const { cabinetRows } = SUITE_TIERS[tier].layout
  state().addCabinet(0, cabinetRows[0].gridRow, 'production')
  const base = state().cabinets[0]
  const spots = cabinetRows.flatMap((r) => Array.from({ length: r.slots }, (_, col) => ({ col, row: r.gridRow })))
  useGameStore.setState({ cabinets: spots.slice(0, count).map((s, i) => ({ ...base, ...s, id: `c${i}`, ...patch })) })
}

describe('reasons something cannot be built', () => {
  beforeEach(() => {
    state().resetGame()
    useGameStore.setState({ unlockedTech: ['ai_infrastructure'] })
  })

  it('says nothing when there is room and cash', () => {
    fill('standard', 2)
    for (const reason of [cabinetBlock(state()), serverBlock(state()), leafBlock(state()), spineBlock(state()), podBlock(state(), 'small')]) expect(reason).toBeNull()
  })

  it('points to the next suite, or to another site from the largest one', () => {
    fill('starter', 8)
    expect(cabinetBlock(state())).toMatch(/8 of 8 used.*Standard Suite.*fit 18/)
    fill('enterprise', 50)
    expect(cabinetBlock(state())).toMatch(/50 of 50 used.*largest suite.*Global Expansion/)
  })

  it('explains the cabinet limit for GPU pods, and agrees with the game about it', () => {
    for (const [count, size, fits] of [[44, 'small', true], [44, 'medium', false], [46, 'small', true], [47, 'small', false], [42, 'medium', true]] as const) {
      fill('enterprise', count)
      const reason = podBlock(state(), size)
      const spot = findOpenRun(state(), size === 'small' ? 4 : 8)!
      state().createGPUPod(size, spot.col, spot.row)
      expect(state().gpuPods.length > 0).toBe(fits)
      expect(reason === null).toBe(fits)
      if (!fits) expect(reason).toContain(`only ${50 - count} of 50`)
      useGameStore.setState({ gpuPods: [] })
    }
  })

  it('explains a pod that fits the limit but has no run of empty positions', () => {
    fill('enterprise', 0)
    const { cabinetRows } = SUITE_TIERS.enterprise.layout
    const base = { ...state().cabinets[0] }
    state().addCabinet(0, cabinetRows[0].gridRow, 'production')
    const cab = state().cabinets[0] ?? base
    useGameStore.setState({ cabinets: cabinetRows.flatMap((r) => [3, 7, 11].map((col) => ({ ...cab, id: `${r.gridRow}-${col}`, col, row: r.gridRow }))) })
    expect(podBlock(state(), 'small')).toMatch(/4 empty positions side by side/)
  })

  it('tells full cabinets apart from a full suite', () => {
    fill('starter', 3, { serverCount: 4 })
    expect(serverBlock(state())).toMatch(/Every cabinet is full.*Place another cabinet/)
    expect(fullCabinetNote(state().cabinets[0], state())).toMatch(/This cabinet is full: 4 of 4.*Place another/)
    fill('starter', 8, { serverCount: 4, hasLeafSwitch: true })
    expect(serverBlock(state())).toMatch(/Every cabinet is full.*no room for another cabinet/)
    expect(leafBlock(state())).toMatch(/already has/)
    useGameStore.setState({ cabinets: state().cabinets.map((c, i) => (i ? c : { ...c, serverCount: 1 })) })
    expect(fullCabinetNote({ ...state().cabinets[1], density: 'high_density' }, state())).toMatch(/This GPU rack is full.*1 other cabinet still has room/)
  })

  it('reports missing cash and missing cabinets', () => {
    useGameStore.setState({ cabinets: [], money: 500 })
    expect(serverBlock(state())).toMatch(/Place a cabinet first/)
    expect(cabinetBlock(state())).toMatch(/costs \$2,000, you have \$500/)
  })
})

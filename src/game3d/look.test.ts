import { describe, expect, it } from 'vitest'
import { useGameStore } from '@/stores/gameStore'
import { staffColor } from '@/game/staff'
import { lookFor } from './look'

describe('technician looks', () => {
  it('gives the same person the same look every time', () => {
    expect(lookFor('staff-9', 'electrician')).toEqual(lookFor('staff-9', 'electrician'))
  })

  it('does not give people hired one after another the same shape', () => {
    const shapes = Array.from({ length: 12 }, (_, i) => {
      const { figure, build, hair, beard, headwear, glasses, longSleeves } = lookFor(`staff-${i + 1}`, 'network_engineer')
      return [figure, build, hair, beard, headwear, glasses, longSleeves].join()
    })
    expect(new Set(shapes).size).toBe(shapes.length)
  })

  it('tells the demo team apart by more than skin and hair color', () => {
    useGameStore.getState().loadDemoState()
    const { staff } = useGameStore.getState()
    const looks = staff.map((s) => lookFor(s.id, s.role, s.look))
    for (const [i, a] of looks.entries()) {
      for (const b of looks.slice(i + 1)) {
        const differ = (['figure', 'build', 'face', 'hair', 'beard', 'headwear', 'glasses', 'longSleeves', 'trousers'] as const).filter((k) => a[k] !== b[k])
        expect(differ.length).toBeGreaterThanOrEqual(4)
      }
    }
    expect(looks[staff.findIndex((s) => s.name === 'Diana Sarbakysh')].figure).toBe('feminine')
  })

  it('gives an SRE a color no role uses', () => {
    const roles = (['network_engineer', 'electrician', 'cooling_specialist', 'security_officer'] as const).map((role) => staffColor({ role }))
    expect(roles).not.toContain(staffColor({ role: 'network_engineer', title: 'SRE' }))
    expect(staffColor({ role: 'network_engineer', title: 'NRE' })).toBe(roles[0])
  })
})

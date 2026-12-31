import { describe, expect, it } from 'vitest'
import { drawDue, mirrorDue } from './pace'
import type { Stir } from './pace'

/** Draws in one second of display frames that each ask to draw */
function draws(hz: number, stir: Stir, focused = true): number {
  let last = -Infinity
  let n = 0
  for (let i = 0; i < hz; i++) {
    // Real frames arrive up to a millisecond off
    const t = (i * 1000) / hz + (i % 3) * 0.4
    if (!drawDue(stir, t - last, focused)) continue
    last = t
    n++
  }
  return n
}

describe('3D redraw pace', () => {
  it('moves the camera at 60 a second on 60 and 120 Hz displays', () => {
    expect(draws(60, 'view')).toBe(60)
    expect(draws(120, 'view')).toBe(60)
  })

  it('draws staff and lights at 30 a second, and 15 in a window in the background', () => {
    for (const hz of [60, 120]) {
      expect(draws(hz, 'life')).toBe(30)
      expect(draws(hz, 'life', false)).toBe(15)
    }
  })

  it('keeps camera moves smooth in a background window too', () => {
    expect(draws(60, 'view', false)).toBe(60)
  })

  it('refreshes the floor reflection with every camera move, and otherwise ten times a second', () => {
    expect(mirrorDue('view', 0)).toBe(true)
    expect(mirrorDue('life', 33)).toBe(false)
    expect(mirrorDue('life', 100)).toBe(true)
  })
})

// How often the 3D view may redraw. Every draw costs the graphics card the same whether much or
// little changed, so the rate is most of what decides how much power the view uses.

/** Why the view wants to redraw: the camera or the hall changed, or only the everyday life in it did */
export type Stir = 'view' | 'life'

/** Draws a second: camera moves stay smooth, walking staff and fades need less, and a window someone isn't using less still */
export const DRAW_RATE = { view: 60, life: 30, background: 15 } as const

/** Frames never land exactly on time, so one that comes this much early (ms) still counts */
const EARLY = 4

/** Whether enough time has passed since the last draw to draw again */
export function drawDue(stir: Stir, sinceMs: number, focused: boolean): boolean {
  const rate = stir === 'view' ? DRAW_RATE.view : focused ? DRAW_RATE.life : DRAW_RATE.background
  return sinceMs >= 1000 / rate - EARLY
}

/** The floor's blurred reflection may lag this long (ms) behind staff and lights while the camera is still */
const MIRROR_LAG = 100

/** Whether to draw the floor's reflection again. A camera move always does, or it would slide over the floor */
export function mirrorDue(stir: Stir, sinceMs: number): boolean {
  return stir === 'view' || sinceMs >= MIRROR_LAG - EARLY
}

// One round of training, as plain numbers: what each GPU in the team holds at any moment.
// team.ts draws it. The timing is slowed down and made up; the order of events is the real one.
import type { Flow } from './content'

export const SERVERS = 4
export const PER_SERVER = 8
/** The one that holds everyone up: GPU 6 in server 2 */
export const SLOW = 1 * PER_SERVER + 5

export type Stage = 'rest' | 'deal' | 'learn' | 'nvlink' | 'rails' | 'apply' | 'wait'
/** What each stage looks like as moving dots, in the order they happen */
export const STAGES = ['deal', 'learn', 'nvlink', 'rails', 'apply', 'wait'] as const satisfies readonly Flow[]
export const stageOf = (flows: Flow[]): Stage => STAGES.find((s) => flows.includes(s)) ?? 'rest'

export interface GpuNow {
  /** 0 to 1: how much of its examples has arrived */
  examples: number
  /** 0 to 1: how much of its corrections is worked out */
  corrections: number
  /** 0: its own. 1: added up with its server. 2: added up with everyone */
  shared: number
  /** Which version of the model it holds; whole numbers are finished versions */
  version: number
  waiting: boolean
}

const clamp = (n: number) => Math.min(1, Math.max(0, n))
const ease = (n: number) => { const t = clamp(n); return t * t * (3 - 2 * t) }
/** Goes up after `from` seconds, holds, and returns just before the stage starts over */
const upAndBack = (t: number, from: number, seconds: number) => ease((t - from) / seconds) * (1 - ease((t - LOOP_S + 0.6) / 0.6))
const LOOP_S = 8
/** Seconds in one whole round of the last stage */
export const ROUND_S = 10
/** Everyone finishes at a slightly different time */
const finish = (gpu: number) => 1.6 + ((gpu * 7) % 11) / 9
/** A moment that shows what each stage is about, for people who asked for less motion */
export const STILL: Record<Stage, number> = { rest: 0, deal: 5, learn: 5, nvlink: 5, rails: 5, apply: 5, wait: 4 }

export function gpuNow(stage: Stage, seconds: number, gpu: number): GpuNow {
  const now: GpuNow = { examples: 1, corrections: 0, shared: 0, version: 0, waiting: false }
  const t = seconds % LOOP_S
  if (stage === 'rest') return { ...now, examples: 0 }
  if (stage === 'deal') return { ...now, examples: ease(seconds - 0.6 - (gpu % PER_SERVER) * 0.12) }
  if (stage === 'learn') {
    const corrections = clamp(seconds / finish(gpu))
    return { ...now, corrections, waiting: corrections === 1 }
  }
  if (stage === 'nvlink') return { ...now, corrections: 1, shared: upAndBack(t, 1, 2.4) }
  if (stage === 'rails') return { ...now, corrections: 1, shared: 1 + upAndBack(t, 1, 2.4) }
  if (stage === 'apply') {
    const done = upAndBack(t, 1, 2.2)
    return { ...now, corrections: 1 - done, shared: 2, version: done }
  }
  // Whole rounds, one after another: work, wait for the last one, add up, change the model
  const round = Math.floor(seconds / ROUND_S)
  const r = seconds % ROUND_S
  const corrections = clamp(r / (gpu === SLOW ? 5.4 : finish(gpu)))
  const applied = ease((r - 7.4) / 1.2)
  return { examples: 1, corrections: corrections * (1 - applied), shared: 2 * ease((r - 5.6) / 1.4), version: round + applied, waiting: corrections === 1 && r < 5.4 }
}

/** Every GPU's own color, far from its neighbors' */
export const ownColor = (gpu: number) => `hsl(${Math.round((gpu * 137.5) % 360)}, 85%, 58%)`
export const SERVER_COLORS = ['#ff7d4d', '#ffd23f', '#3fc4ff', '#c07dff']
export const EVERYONE = '#4dff9f'
export const MODEL = '#3d7dd8'
export const SLOW_COLOR = '#ff4d4d'
const strip = (colors: string[]) => `linear-gradient(90deg, ${colors.map((c, i) => `${c} ${(i / colors.length) * 100}% ${((i + 1) / colors.length) * 100}%`).join(', ')})`
/** What the colors mean, to show beside each step */
export const KEY = {
  model: [MODEL, 'The model, the same in every GPU'],
  examples: ['#e9e4d6', 'Its share of the examples'],
  own: [strip([0, 1, 2, 3].map(ownColor)), 'Corrections, different in every GPU'],
  server: [strip(SERVER_COLORS), 'Added up: one total per server'],
  everyone: [EVERYONE, 'Added up: one total for everyone'],
  slow: [SLOW_COLOR, 'The slowest GPU'],
} satisfies Record<string, [string, string]>

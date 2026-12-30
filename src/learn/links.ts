// A web address for every place in the Learning Hall, so it can be shared, bookmarked or reloaded:
//   #learn                          the hall
//   #learn/hall/cdu                 standing in front of something in the hall
//   #learn/gpu, #learn/gpu/die      a machine, and one of its parts
//   #learn/gpu/step-3               a step of the tour of the GPU or the core block
//   #learn/walkthrough/ask/5        a step of a walkthrough
// People keep these links, so renaming an id breaks them. Anything unknown opens the nearest place that exists.
import { BLOCK_STEPS, GPU_STEPS, MACHINES, TOPICS } from './content'
import type { Machine } from './content'
import { isLearnLink } from './isLink'
import { journey } from './journeys'

export type Level = 'hall' | Machine
export interface At {
  level: Level
  /** The part a machine opens on, or what to stand in front of in the hall */
  start: string | null
  journey?: { id: string; step: number }
  /** Tells two visits to the same place apart, when the browser's own buttons lead there */
  visit?: number
}

/** Where a step of a walkthrough takes place */
export function sceneAt(id: string, step: number): At {
  const [level, start] = journey(id)!.scenes[step].at.split(':') as [Level, string?]
  return { level, start: start ?? null, journey: { id, step } }
}

export function linkTo({ level, start, journey: j }: At): string {
  if (j) return `#learn/walkthrough/${j.id}/${j.step + 1}`
  if (level === 'hall' && !start) return '#learn'
  return `#learn/${level}${start ? `/${start}` : ''}`
}

const TOURS: Partial<Record<Level, number>> = { gpu: GPU_STEPS.length, block: BLOCK_STEPS.length }
/** The step a tour starts on, counted from 0, when `start` names one */
export function tourStep(level: Level, start: string | null): number | null {
  const n = Number(start?.match(/^step-(\d+)$/)?.[1])
  return n >= 1 && n <= (TOURS[level] ?? 0) ? n - 1 : null
}

/** The place an address leads to, or null when it is not about the Learning Hall */
export function readLink(hash: string): At | null {
  if (!isLearnLink(hash)) return null
  const [, level = 'hall', spot = '', step = ''] = hash.split('/')
  if (level === 'walkthrough') {
    const found = journey(spot)
    if (!found) return { level: 'hall', start: null }
    const n = Math.trunc(Number(step)) || 1
    return sceneAt(spot, Math.min(Math.max(n, 1), found.scenes.length) - 1)
  }
  if (level === 'hall') return { level, start: Object.hasOwn(TOPICS, spot) ? spot : null }
  if (!Object.hasOwn(MACHINES, level)) return { level: 'hall', start: null }
  const machine = level as Machine
  const known = MACHINES[machine].parts.some((p) => p.id === spot) || tourStep(machine, spot) !== null
  return { level: machine, start: known ? spot : null }
}

/** Puts a place in the address bar. `trail` is kept with it, so the hall's own Back button survives the browser's */
export function writeLink(at: At, trail: At[], replace: boolean) {
  history[replace ? 'replaceState' : 'pushState']({ trail }, '', `${location.pathname}${searchWithoutLearn()}${linkTo(at)}`)
}
/** Notes what is being looked at within a place, such as a part of a machine */
export function writeSpot(level: Level, start: string | null) {
  if (isLearnLink(location.hash)) history.replaceState(history.state, '', linkTo({ level, start }))
}
/** Leaves an address that opens the game again */
export function clearLink() {
  history.replaceState(null, '', `${location.pathname}${searchWithoutLearn()}`)
}
/** The address to hand to someone else */
export const shareUrl = () => `${location.origin}${location.pathname}${location.hash}`

function searchWithoutLearn() {
  const params = new URLSearchParams(location.search)
  // `?learn` is the older way in. The address after # says more
  params.delete('learn')
  return params.size ? `?${params}` : ''
}

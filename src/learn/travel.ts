// Moving between two views in the Learning Hall without a cut. A still picture of the view being left
// covers the change, moves in the direction of travel, and gives way once the next view has drawn.
// Between the hall and the internet or a router there is no picture: the camera itself makes the trip (dive.ts).
import type { Machine } from './content'
import { Dive } from './dive'
import type { Flyer, Model } from './dive'

type Level = 'hall' | Machine
/** in: into something we were looking at. out: back out of it. next and back: along to a neighbor.
 *  same: the same machine in another setting. hop: another spot in the hall */
export type Move = 'in' | 'out' | 'next' | 'back' | 'same' | 'hop'

/** The way in to each level, outermost first */
export const PATH: Record<Level, Level[]> = { hall: ['hall'], internet: ['hall', 'internet'], team: ['hall', 'team'], server: ['hall', 'server'], gpu: ['hall', 'server', 'gpu'], block: ['hall', 'server', 'gpu', 'block'], rack: ['hall', 'rack'], node: ['hall', 'rack', 'node'], switch: ['hall', 'rack', 'switch'], ib: ['hall', 'ib'], router: ['hall', 'router'], aisle: ['hall', 'aisle'], crah: ['hall', 'crah'], crac: ['hall', 'crac'], cdu: ['hall', 'cdu'], chiller: ['hall', 'chiller'], backup: ['hall', 'backup'] }
/** Where you go in: the part of the machine around it */
export const DOOR: Partial<Record<Level, string>> = { gpu: 'gpus', block: 'die', node: 'servers', switch: 'leaf' }

/** What the camera can fly to and from between the hall and another view */
export const flies = (to: Level): to is Model => to === 'internet' || to === 'router'

/** Seen from the internet, everything else is inside this building */
export const BUILDING = 'datacenter'

export function moveBetween(from: Level, to: Level, backwards = false): Move {
  if (from === to) return 'same'
  if (from === 'internet') return 'in'
  if (to === 'internet') return 'out'
  if (PATH[to].includes(from)) return 'in'
  if (PATH[from].includes(to)) return 'out'
  return backwards ? 'back' : 'next'
}

export interface Pose { pos: [number, number, number]; target: [number, number, number]; explode: number; hidden: string[] }
/** A view that can be left and arrived at */
export interface Stop {
  host: HTMLElement
  /** Draws the view once more and copies it */
  snapshot: () => HTMLCanvasElement
  /** Done once the view has something to show */
  ready: Promise<unknown>
  /** Called when the visitor has had a moment to see what this is */
  open?: () => void
  pose?: () => Pose
  /** Where a part is on screen, 0 to 1 from the top left */
  spot?: (part: string) => [number, number] | null
  /** Only views the camera can fly between */
  flyer?: Flyer
}

const LEAVE_MS = 420
const ARRIVE_MS = 560
/** How long a machine stays closed, so it can be recognized before it comes apart */
const HOLD_MS = 550
const EASE_IN = 'cubic-bezier(.5,0,.8,.5)'
const EASE_OUT = 'cubic-bezier(.2,.6,.2,1)'
const LEAVING: Record<Move, string | null> = { in: 'scale(1.9)', out: 'scale(.75)', next: 'translateX(-22%)', back: 'translateX(22%)', same: null, hop: null }
const ARRIVING: Record<Move, string | null> = { in: 'scale(.72)', out: 'scale(1.5)', next: 'translateX(22%)', back: 'translateX(-22%)', same: null, hop: 'scale(.97)' }

const origin = (at: [number, number] | null | undefined) => (at ? `${at[0] * 100}% ${at[1] * 100}%` : '50% 50%')

/** Copies a canvas that was drawn a moment ago. Half-size is plenty for a picture that is on its way out */
export function still(canvas: HTMLCanvasElement): HTMLCanvasElement {
  const copy = document.createElement('canvas')
  const scale = Math.min(1, 1600 / Math.max(canvas.width, 1))
  copy.width = Math.max(1, Math.round(canvas.width * scale))
  copy.height = Math.max(1, Math.round(canvas.height * scale))
  copy.getContext('2d')?.drawImage(canvas, 0, 0, copy.width, copy.height)
  return copy
}

const twoFrames = () => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())))

class Travel {
  /** How the next view is being entered, or null when nothing is changing */
  move: Move | null = null
  /** Where the last view stood, when the next one shows the same machine */
  pose: Pose | null = null
  private live: Stop | null = null
  private picture: HTMLElement | null = null
  private door: string | undefined
  private turn = 0
  private dive: Dive | null = null
  private timer = 0

  get calm() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  }

  /** In the middle of a flight into or out of the hall */
  get diving() { return !!this.dive }
  /** About to fly in, to wherever the hall's camera is sent next */
  get aiming() { return !!this.dive?.down && !this.dive.moving }

  /** Call before changing what is shown. `frame` is the element both views sit in. `fly` allows a flight
   *  into or out of the hall, which needs both views to have the same size */
  leave(frame: HTMLElement | null, move: Move, from: Level, to: Level, fly = false) {
    const last = this.live
    // Changing course halfway: the picture already up still covers the view that never got shown
    const waiting = this.move !== null && this.picture
    // Cut short, a flight leaves behind what could be seen of it
    const midair = this.dive && still(this.dive.redraw())
    this.endDive()
    this.turn++
    clearTimeout(this.timer)
    this.move = move
    this.door = move === 'out' ? (to === 'internet' ? BUILDING : DOOR[from]) : undefined
    this.pose = move === 'same' && !waiting && last?.pose ? last.pose() : null
    this.timer = window.setTimeout(() => this.clear(), 8000)
    if (waiting) return
    this.picture?.remove()
    this.picture = null
    if (!frame || !last?.host.isConnected) return
    const outer = frame.getBoundingClientRect()
    const box = last.host.getBoundingClientRect()
    const cover = document.createElement('div')
    cover.setAttribute('aria-hidden', 'true')
    cover.dataset.testid = 'travel'
    cover.style.cssText = `position:absolute;overflow:hidden;pointer-events:none;z-index:5;left:${box.left - outer.left}px;top:${box.top - outer.top}px;width:${box.width}px;height:${box.height}px`
    const model = from === 'hall' ? to : to === 'hall' ? from : null
    if (fly && last.flyer && !midair && !this.calm && model && flies(model)) {
      frame.append(cover)
      this.dive = new Dive(model, last.flyer, cover, () => this.landed())
      return
    }
    const image = midair ?? last.snapshot()
    const way = move !== 'in' ? undefined : from === 'internet' ? BUILDING : DOOR[to]
    image.style.cssText = `position:absolute;inset:0;width:100%;height:100%;transform-origin:${origin(way ? last.spot?.(way) : null)}`
    cover.append(image)
    frame.append(cover)
    this.picture = cover
    const shift = LEAVING[move]
    if (shift && !this.calm) image.animate([{ transform: 'none', opacity: 1 }, { transform: shift, opacity: move === 'out' ? 0.15 : 0.3 }], { duration: LEAVE_MS, easing: EASE_IN, fill: 'forwards' })
  }

  /** Lets the picture start moving before the browser gets busy building the next view */
  begun(): Promise<unknown> {
    return this.dive ? this.dive.hover : this.move ? twoFrames() : Promise.resolve()
  }

  /** The next view exists. It is shown once it is ready */
  arrive(stop: Stop) {
    this.live = stop
    if (!this.move) return
    if (this.dive && stop.flyer) {
      clearTimeout(this.timer)
      this.timer = window.setTimeout(() => this.clear(), 12000)
      this.dive.meet(stop.flyer, stop.ready)
      return
    }
    const turn = this.turn
    if (this.picture) stop.host.style.opacity = '0'
    void stop.ready.then(twoFrames).then(() => { if (turn === this.turn && this.live === stop) this.reveal(stop) })
  }

  /** The next view can't be drawn, so nothing should cover its message */
  clear() {
    this.endDive()
    clearTimeout(this.timer)
    this.move = null
    this.pose = null
    this.picture?.remove()
    this.picture = null
    if (this.live) {
      this.live.host.style.opacity = ''
      this.live.open?.()
    }
  }

  private endDive() {
    this.dive?.stop()
    this.dive = null
  }

  private landed() {
    clearTimeout(this.timer)
    this.dive = null
    this.move = null
    this.live?.open?.()
  }

  private reveal(stop: Stop) {
    const { move, picture } = this
    clearTimeout(this.timer)
    this.move = null
    this.pose = null
    stop.host.style.opacity = ''
    const shift = move && ARRIVING[move]
    if (shift && !this.calm) {
      stop.host.style.transformOrigin = origin(this.door ? stop.spot?.(this.door) : null)
      stop.host.animate([{ transform: shift, opacity: 0 }, { opacity: 1, offset: 0.6 }, { transform: 'none', opacity: 1 }], { duration: ARRIVE_MS, easing: EASE_OUT })
    }
    if (picture) picture.animate([{ opacity: 1 }, { opacity: 0 }], { duration: this.calm ? 150 : 320, fill: 'forwards' }).finished.then(() => {
      picture.remove()
      if (this.picture === picture) this.picture = null
    }, () => {})
    if (stop.open) this.timer = window.setTimeout(stop.open, shift ? ARRIVE_MS + HOLD_MS : 0)
  }
}

/** One for the whole screen, since only one view shows at a time */
export const travel = new Travel()

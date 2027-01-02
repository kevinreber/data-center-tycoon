// One camera flight between two views, without a cut. Both views fly the same path, each in its own measures,
// so while one fades into the other everything they share stays in place. The way between the internet model
// and the hall inside its data center is here: the hall sits exactly where the building stands and the roof
// seems to clear. The way in and out of every other machine is in trip.ts, and where each belongs in fits.ts.
import * as THREE from 'three'
import type { Machine } from './content'
import { around, inHall, inTheWay, seatBeside, seatInHall, seatInside } from './fits'
import type { HallPlan, Row, Seat } from './fits'
import { DC_SIZE, DC_SPOT, WHOLE } from './internet'
import { moved, planTrip, portrait } from './trip'
import type { End, Shot, Trip } from './trip'

export type Room = Row
/** guest: taken out of its place, or put back. host: has another machine inside it. far: seen from above */
export type Role = 'guest' | 'host' | 'far'
/** A view whose camera can be flown from outside */
export interface Flyer {
  canvas: HTMLCanvasElement
  /** Draws once more and hands over the canvas, to be copied right away */
  redraw: () => HTMLCanvasElement
  /** Takes the camera over and puts names and markers away, and any parts that would be in the way */
  takeOff: (role: Role, clear: string[]) => void
  /** Where the camera stands, or is on its way to */
  shot: () => Shot
  /** Null while nobody can see it, so it stops drawing */
  fly: (shot: Shot | null) => void
  /** Gives the camera back where it is headed, and the canvas if it was lent */
  land: () => void
  /** Only the hall has one */
  plan?: () => HallPlan
  /** How far a part has been moved from its place */
  lift?: (part: string) => THREE.Vector3
  /** Lets a machine come apart while the camera is still on its way */
  unfold?: () => void
}
export type Level = 'hall' | Machine

/** How the camera gets from one view to another: inside one machine, through the hall, or not at all */
export function wayBetween(a: Level, b: Level): 'inside' | 'hall' | null {
  if (a === b) return null
  if (a !== 'hall' && b !== 'hall' && (around(a).includes(b) || around(b).includes(a))) return 'inside'
  const reaches = (x: Level) => x === 'hall' || x === 'internet' || inHall(x)
  return reaches(a) && reaches(b) ? 'hall' : null
}

const { clamp, lerp, smoothstep } = THREE.MathUtils
/** Steep enough on the way down to come in between two rows, clear of the trays above the racks */
const STEEP = 0.5
/** How far ahead the camera looks at its last stop */
const AHEAD = 1
/** How soon it slows for a stop */
const BRAKE = 4.5
const ARRIVED = 0.003
/** Width of the soft edge when a view fades inward, in percent of the way to a corner */
const SOFT = 45

/** From the model's measures to the hall's: the room fits inside the building's walls */
export function scaleTo(room: Room) {
  const size = Math.max((room.maxX - room.minX) / DC_SIZE[0], (room.maxZ - room.minZ) / DC_SIZE[2])
  const model = new THREE.Vector3(DC_SPOT[0], 0.06, DC_SPOT[1])
  const hall = new THREE.Vector3((room.minX + room.maxX) / 2, 0, (room.minZ + room.maxZ) / 2)
  const into = (v: THREE.Vector3) => v.clone().sub(model).multiplyScalar(size).add(hall)
  const out = (v: THREE.Vector3) => v.clone().sub(hall).divideScalar(size).add(model)
  return {
    toHall: (s: Shot): Shot => ({ pos: into(s.pos), target: into(s.target), fov: s.fov }),
    toModel: (s: Shot): Shot => ({ pos: out(s.pos), target: out(s.target), fov: s.fov }),
  }
}

/** The path between a shot of the whole landscape (0) and one inside the hall (1), in the hall's measures */
export function divePath(far: Shot, near: Shot, room: Room, aspect: number) {
  const look = near.target.clone().sub(near.pos).setLength(AHEAD)
  const end = near.pos.clone().add(look)
  const a = new THREE.Spherical().setFromVector3(far.pos.clone().sub(far.target))
  const b = new THREE.Spherical().setFromVector3(look.negate())
  // The short way round
  const turn = THREE.MathUtils.euclideanModulo(b.theta - a.theta + Math.PI, Math.PI * 2) - Math.PI
  const deep = Math.log(b.radius / a.radius)
  const when = (radius: number) => clamp(Math.log(radius / a.radius) / deep, 0, 1)
  // From where the room fills the picture
  const full = Math.max((room.maxX - room.minX) / aspect, room.maxZ - room.minZ) / 2 / Math.tan(THREE.MathUtils.degToRad(far.fov / 2))
  const fade: [number, number] = [when(full * 1.9), when(full * 0.85)]
  const middle = new THREE.Vector3((room.minX + room.maxX) / 2, 0, (room.minZ + room.maxZ) / 2)
  const slide = far.target.clone().sub(middle)
  const at = (u: number): Shot => {
    const radius = a.radius * Math.exp(deep * u)
    const phi = lerp(lerp(a.phi, STEEP, smoothstep(u, 0.3, 0.8)), b.phi, smoothstep(u, 0.86, 1))
    // The building comes to the middle first, and the spot inside it only once the roof is off
    const wide = ((radius - b.radius) / (a.radius - b.radius)) ** 2
    const target = end.clone().lerp(middle, 1 - smoothstep(u, fade[0], 0.84)).addScaledVector(slide, wide)
    const pos = new THREE.Vector3().setFromSphericalCoords(radius, phi, a.theta + turn * smoothstep(u, 0.5, 1)).add(target)
    return { pos, target, fov: lerp(far.fov, near.fov, smoothstep(u, fade[1], 1)) }
  }
  return { at, fade }
}

/** The landscape as a fresh model shows it */
export function wholeShot(aspect: number, fov: number): Shot {
  const target = new THREE.Vector3(...WHOLE.target)
  // A tall, narrow screen stands further back, as in Exhibit3D
  return { pos: new THREE.Vector3(...WHOLE.pos).sub(target).multiplyScalar(Math.max(1, 1.15 / aspect)).add(target), target, fov }
}

const MODEL_FOV = 38

interface View {
  id: Level
  flyer: Flyer | null
  /** Has something to show */
  ready: boolean
  /** From the trip's measures to its own */
  own: (s: Shot) => Shot
}

/** Flies from one view to another. `cover` lies over the next view and holds the canvases of the others */
export class Dive {
  /** Settles once the trip has got as far as it can without the next view */
  readonly hover: Promise<void>
  /** Into the hall, to stay there */
  readonly landsInHall: boolean
  private hovering!: () => void
  private views: View[]
  private way: 'inside' | 'hall'
  private cover: HTMLElement
  private done: () => void
  private frame = 0
  private last = 0
  private u = 0
  private speed = 0
  private path: Trip | null = null

  /** `hall` is for passing through on the way from one machine to another */
  constructor(from: Level, to: Level, flyer: Flyer, hall: { flyer: Flyer; ready: Promise<unknown> } | null, cover: HTMLElement, done: () => void) {
    const view = (id: Level, f: Flyer | null, ready = false): View => ({ id, flyer: f, ready, own: (s) => s })
    this.cover = cover
    this.done = done
    this.way = wayBetween(from, to)!
    this.landsInHall = to === 'hall'
    this.views = [view(from, flyer, true), view(to, null)]
    this.hover = new Promise((settle) => { this.hovering = settle })
    if (this.way === 'hall' && from !== 'hall' && to !== 'hall' && hall) {
      const middle = view('hall', hall.flyer)
      void hall.ready.then(() => { middle.ready = true })
      this.views.splice(1, 0, middle)
      this.takeOff(middle)
      // Remembers where the camera was
      hall.flyer.shot()
      cover.append(hall.flyer.canvas)
    }
    this.takeOff(this.views[0])
    cover.append(flyer.canvas)
    // Where in the hall to go is only known once it has been told
    if (this.landsInHall) this.hovering()
    else this.frame = requestAnimationFrame(this.tick)
  }

  /** The next view exists. The fade waits for `ready` */
  meet(to: Flyer, ready: Promise<unknown>) {
    const last = this.views[this.views.length - 1]
    last.flyer = to
    this.takeOff(last)
    void ready.then(() => { last.ready = true })
    // The stand-in for its opening shot gives way to the real one
    this.path = null
    if (this.landsInHall) this.frame = requestAnimationFrame(this.tick)
  }

  /** True once there is a path to follow */
  get moving() { return this.last > 0 }
  /** Draws whichever view can be seen most of right now */
  redraw() {
    const fades = this.path?.fades ?? []
    const at = fades.filter((f) => this.u > (f.from + f.to) / 2).length
    return (this.views[at].flyer ?? this.views[0].flyer!).redraw()
  }

  stop() {
    cancelAnimationFrame(this.frame)
    this.hovering()
    for (const { flyer } of this.views) {
      if (!flyer) continue
      flyer.canvas.style.maskImage = flyer.canvas.style.opacity = ''
      flyer.land()
    }
    this.cover.remove()
  }

  private takeOff({ id, flyer }: View) {
    const other = this.views.find((v) => v.id !== id)!.id
    const host = this.way === 'inside' && id !== 'hall' && other !== 'hall' && around(other).includes(id)
    flyer!.takeOff(host ? 'host' : id === 'internet' ? 'far' : 'guest', host ? inTheWay(other as Machine, id as Machine) : [])
  }

  private plan(): Trip {
    const { clientWidth, clientHeight } = this.cover
    const aspect = clientWidth / Math.max(1, clientHeight)
    const [first, last] = [this.views[0], this.views[this.views.length - 1]]
    const hall = this.views.find((v) => v.id === 'hall')
    const world = hall?.flyer?.plan?.()
    const near = hall === first || hall === last ? hall.flyer!.shot().pos : undefined
    /** `other` is at the far end of the trip */
    const seatOf = (v: View, other: View): Seat => {
      if (world) return near || other.id === 'internet' ? seatInHall(v.id as Machine, world, near) : seatBeside(v.id as Machine, other.id as Machine, world)
      return seatInside(v.id as Machine, other.id as Machine, other.flyer?.lift ?? (() => new THREE.Vector3()))
    }
    const end = (v: View, other: View): End => {
      const shot = v.flyer?.shot()
      if (v === hall || (!world && around(other.id as Machine).includes(v.id as Machine))) return { kind: 'spot', shot: shot ?? wholeShot(aspect, MODEL_FOV) }
      if (v.id === 'internet') {
        const { toHall, toModel } = scaleTo(world!.room)
        v.own = toModel
        return { kind: 'sky', dive: (to) => divePath(toHall(shot ?? wholeShot(aspect, MODEL_FOV)), to, world!.room, aspect) }
      }
      const seat = seatOf(v, other)
      const back = seat.matrix.clone().invert()
      v.own = (s) => moved(s, back)
      const front = portrait(seat, world?.rows ?? [], world?.room ?? null, aspect, world ? undefined : MODEL_FOV)
      // Until it has been built, its opening shot only has to be something further back
      return { kind: 'machine', seat, front, shot: shot ?? v.own({ ...front, pos: front.target.clone().lerp(front.pos, 3), fov: MODEL_FOV }) }
    }
    return planTrip(end(first, last), end(last, first), world?.rows ?? null)
  }

  private tick = (time: number) => {
    const path = this.path ??= this.plan()
    const dt = this.last ? Math.min(0.05, (time - this.last) / 1000) : 0
    this.last = time
    const closed = path.fades.findIndex((_, i) => !this.views[i + 1].ready)
    const gate = closed < 0 ? path.end : path.fades[closed].from
    const left = Math.max(0, gate - this.u)
    // Gathers speed gently, and is already slowing down when it has to stop
    this.speed = Math.min(THREE.MathUtils.damp(this.speed, path.pace(this.u), 5, dt), left * BRAKE)
    this.u += Math.min(left, this.speed * dt)
    // Building the next view holds everything up for a moment, so that waits until the camera rests
    if (closed === path.fades.length - 1 && left < 0.02) this.hovering()
    if (closed < 0 && left < ARRIVED) {
      this.stop()
      this.done()
      return
    }
    this.frame = requestAnimationFrame(this.tick)
    const shot = path.at(this.u)
    /** How much of each fade is done */
    const gone = path.fades.map((f) => smoothstep(this.u, f.from, f.to))
    this.views.forEach(({ flyer, own }, i) => {
      const [came, went] = [i ? gone[i - 1] : 1, gone[i] ?? 0]
      flyer?.fly(came > 0 && went < 1 ? own(shot) : null)
      if (came === 1 && i) flyer?.unfold?.()
      if (i === gone.length) return
      const { style } = flyer!.canvas
      const { way } = path.fades[i]
      if (way === 'all' || went === 1 || went === 0) {
        style.maskImage = ''
        style.opacity = String(1 - went)
        return
      }
      // What the two views share is in the middle, so the rest comes and goes around it
      const edge = way === 'open' ? lerp(-SOFT, 100, went) : lerp(100, -SOFT, went)
      const [inner, outer] = way === 'open' ? ['transparent', '#000'] : ['#000', 'transparent']
      style.opacity = ''
      style.maskImage = `radial-gradient(circle, ${inner} ${edge}%, ${outer} ${edge + SOFT}%)`
    })
  }
}

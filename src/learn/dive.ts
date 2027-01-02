// One camera flight between two views, without a cut. Both views fly the same path, each in its own measures,
// so while one fades into the other everything they share stays in place. The way between the internet model
// and the hall inside its data center is here: the hall sits exactly where the building stands and the roof
// seems to clear. The way between the hall and a router taken out of its rack is in pullOut.ts.
import * as THREE from 'three'
import { DC_SIZE, DC_SPOT, WHOLE } from './internet'
import { pullOutPath, routerShot } from './pullOut'
import type { Bay } from './pullOut'

export interface Shot { pos: THREE.Vector3; target: THREE.Vector3; fov: number }
export interface Room { minX: number; maxX: number; minZ: number; maxZ: number }
/** A view whose camera can be flown from outside */
export interface Flyer {
  canvas: HTMLCanvasElement
  /** Draws once more and hands over the canvas, to be copied right away */
  redraw: () => HTMLCanvasElement
  /** Takes the camera over and puts names and markers away */
  takeOff: () => void
  /** Where the camera stands, or is on its way to */
  shot: () => Shot
  /** Null while nobody can see it, so it stops drawing */
  fly: (shot: Shot | null) => void
  /** Gives the camera back where it is headed, and the canvas if it was lent */
  land: () => void
  /** Only the hall has one */
  room?: Room
  bay?: Bay
  /** Lets a machine come apart while the camera is still on its way */
  unfold?: () => void
}
/** The views the hall can be flown to and from */
export type Model = 'internet' | 'router'

/** One path in the hall's measures: 0 is the model, 1 is the hall */
interface Route {
  at: (u: number) => Shot
  /** Where one view gives way to the other */
  fade: [number, number]
  toModel: (s: Shot) => Shot
  /** Share of the trip per second at full speed */
  pace: (u: number) => number
  /** Fades from the edges of the picture towards its middle, instead of all at once */
  inward?: boolean
}

const { clamp, lerp, smoothstep } = THREE.MathUtils
/** Steep enough on the way down to come in between two rows, clear of the trays above the racks */
const STEEP = 0.5
/** How far ahead the camera looks at its last stop */
const AHEAD = 1
/** Share of the trip per second at full speed, and how soon it slows for a stop */
const SPEED = 0.42
const BRAKE = 4.5
const ARRIVED = 0.0015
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

/** Flies from one view to the other. `cover` lies over the next view and holds the canvas of the one being left */
export class Dive {
  /** Down into the hall, or back up out of it */
  readonly down: boolean
  /** Settles once the trip has got as far as it can without the next view */
  readonly hover: Promise<void>
  private hovering!: () => void
  private model: Model
  private from: Flyer
  private to: Flyer | null = null
  private cover: HTMLElement
  private done: () => void
  private frame = 0
  private last = 0
  private u: number
  private speed = 0
  private ready = false
  /** How much of the view being left has faded */
  private gone = 0
  private path: Route | null = null

  constructor(model: Model, from: Flyer, cover: HTMLElement, done: () => void) {
    this.model = model
    this.from = from
    this.cover = cover
    this.done = done
    this.down = !from.room
    this.u = this.down ? 0 : 1
    this.hover = new Promise((settle) => { this.hovering = settle })
    from.takeOff()
    cover.append(from.canvas)
    if (!this.down) this.frame = requestAnimationFrame(this.tick)
  }

  /** The next view exists. The fade waits for `ready` */
  meet(to: Flyer, ready: Promise<unknown>) {
    this.to = to
    to.takeOff()
    void ready.then(() => { this.ready = true })
    if (this.down) this.frame = requestAnimationFrame(this.tick)
    // The stand-in for its opening shot gives way to the real one
    else this.path = null
  }

  /** True once there is a path to follow */
  get moving() { return this.last > 0 }
  /** Draws whichever view can be seen most of right now */
  redraw() { return (this.to && this.gone > 0.5 ? this.to : this.from).redraw() }

  stop() {
    cancelAnimationFrame(this.frame)
    this.hovering()
    this.from.land()
    this.to?.land()
    this.cover.remove()
  }

  private plan(): Route {
    const hall = this.down ? this.to! : this.from
    const model = this.down ? this.from : this.to
    const { clientWidth, clientHeight } = this.cover
    const aspect = clientWidth / Math.max(1, clientHeight)
    if (this.model === 'router') return pullOutPath(model?.shot() ?? routerShot(aspect, MODEL_FOV), hall.shot(), hall.bay!, aspect)
    const { toHall, toModel } = scaleTo(hall.room!)
    return { ...divePath(toHall(model?.shot() ?? wholeShot(aspect, MODEL_FOV)), hall.shot(), hall.room!, aspect), toModel, pace: () => SPEED }
  }

  private tick = (time: number) => {
    this.path ??= this.plan()
    const { at, fade, toModel, pace, inward } = this.path
    const dt = this.last ? Math.min(0.05, (time - this.last) / 1000) : 0
    this.last = time
    const end = this.down ? 1 : 0
    const gate = this.ready ? end : this.down ? fade[0] : fade[1]
    const left = Math.abs(gate - this.u)
    // Gathers speed gently, and is already slowing down when it has to stop
    this.speed = Math.min(THREE.MathUtils.damp(this.speed, pace(this.u), 5, dt), left * BRAKE)
    this.u += Math.sign(gate - this.u) * Math.min(left, this.speed * dt)
    if (!this.ready && left < 0.01) this.hovering()
    if (this.ready && left < ARRIVED) {
      this.stop()
      this.done()
      return
    }
    this.frame = requestAnimationFrame(this.tick)
    const shot = at(this.u)
    const small = toModel(shot)
    const inside = smoothstep(this.u, ...fade)
    const gone = this.down ? inside : 1 - inside
    this.from.fly(gone < 1 ? (this.down ? small : shot) : null)
    this.to?.fly(gone > 0 ? (this.down ? shot : small) : null)
    if (gone === 1) this.to?.unfold?.()
    this.gone = gone
    if (inward && gone < 1) {
      // What the two views share is in the middle, so the hall comes and goes around it
      const edge = lerp(100, -SOFT, 1 - inside)
      const [near, far] = this.down ? ['transparent', '#000'] : ['#000', 'transparent']
      this.cover.style.maskImage = `radial-gradient(circle, ${near} ${edge}%, ${far} ${edge + SOFT}%)`
    } else this.cover.style.opacity = String(1 - gone)
  }
}

// One camera trip between the hall and a router taken out of its rack. The lesson's router is the same size
// and shape as the one in the hall, so with both cameras in the same spot in front of it, one view can fade
// into the other: the rack and the room disappear around a router that stays where it is.
import * as THREE from 'three'
import type { Shot } from './dive'

/** Where the router sits in the hall, and the first row of racks across the aisle from it */
export interface Bay {
  /** Middle of the bottom edge of its front */
  face: THREE.Vector3
  row: { minX: number; maxX: number; /** The side facing the routers */ back: number }
}

/** Meters per unit of the lesson's router. At this size its cards, levers and power supplies cover the hall's */
const SIZE = 0.1145
/** From the front edge of the hall's router to the origin of the lesson's, which has a taller frame under its cards */
const ORIGIN = new THREE.Vector3(0, -0.0575, -3 * SIZE)
const FOV = 50
/** Where the router's own view takes over from the hall */
const FADE: [number, number] = [0.34, 0.54]
/** Half of the trip lies on each side of the stop in front of the router */
const HALF = 0.5
const MIDDLE = 0.27
/** How far around the end of a row to walk */
const ROUND = 0.95

const { lerp } = THREE.MathUtils
/** Sets off slowly from the router and does not slow down at the other end, where the flight itself brakes */
const ease = (s: number) => s * s * (2 - s)

/** What the lesson's router looks like on arrival, as in router.ts */
export const ROUTER_WHOLE = { pos: [10, 8.2, 14.4], target: [-0.5, 2.2, 1.6] } as const

export function pullOutPath(model: Shot, hall: Shot, bay: Bay, aspect: number) {
  const { row } = bay
  const spot = bay.face.clone().add(ORIGIN)
  const into = (v: THREE.Vector3) => v.clone().multiplyScalar(SIZE).add(spot)
  const out = (v: THREE.Vector3) => v.clone().sub(spot).divideScalar(SIZE)
  const toModel = (s: Shot): Shot => ({ pos: out(s.pos), target: out(s.target), fov: s.fov })
  const apart: Shot = { pos: into(model.pos), target: into(model.target), fov: model.fov }

  // Squarely in front of it, far enough back to see all of it, and still inside the aisle
  const middle = bay.face.clone().add(new THREE.Vector3(0, MIDDLE, 0))
  const away = THREE.MathUtils.clamp(0.72 / aspect, 1, 1.25)
  const front = middle.clone().add(new THREE.Vector3(0.28, 0.2, 1).setLength(away))

  // Around the end of the row when the other end of the trip is in another aisle
  const look = hall.target.clone().sub(hall.pos).setLength(1).add(hall.pos)
  const stops = [front]
  if (hall.pos.z > row.back && hall.pos.y < 2.2) {
    const west = hall.pos.x <= (row.minX + row.maxX) / 2
    const [edge, s] = west ? [row.minX, -1] : [row.maxX, 1]
    stops.push(
      new THREE.Vector3(edge + s * ROUND * 0.6, 1.6, row.back - 0.22),
      new THREE.Vector3(edge + s * ROUND, 1.62, row.back + 0.55),
      new THREE.Vector3(edge + s * ROUND * 0.6, 1.64, hall.pos.z - 0.12),
    )
  }
  stops.push(hall.pos.clone())
  const walk = new THREE.CatmullRomCurve3(stops, false, 'centripetal')
  const around = stops.length > 2
  // The walk takes as long as it needs; the router's own half always the same
  const pace = HALF / THREE.MathUtils.clamp(walk.getLength() / 1.5, 0.9, 3.4)

  const a = new THREE.Spherical().setFromVector3(front.clone().sub(middle))
  const b = new THREE.Spherical().setFromVector3(apart.pos.clone().sub(apart.target))
  const turn = THREE.MathUtils.euclideanModulo(b.theta - a.theta + Math.PI, Math.PI * 2) - Math.PI

  /** 0 is the lesson, 1 is the hall, both in the hall's measures */
  const at = (u: number): Shot => {
    if (u < HALF) {
      const e = ease(1 - u / HALF)
      const target = middle.clone().lerp(apart.target, e)
      const pos = new THREE.Vector3().setFromSphericalCoords(a.radius * (b.radius / a.radius) ** e, lerp(a.phi, b.phi, e), a.theta + turn * e).add(target)
      return { pos, target, fov: lerp(FOV, apart.fov, e) }
    }
    const e = ease((u - HALF) / HALF)
    // On the way around, the eyes stay on the routers until the next aisle opens up
    const turned = around ? THREE.MathUtils.smoothstep(e, 0.25, 0.9) : e
    return { pos: walk.getPointAt(e), target: middle.clone().lerp(look, turned), fov: lerp(FOV, hall.fov, e) }
  }
  const fading = (u: number) => u > FADE[0] && u < FADE[1]
  return { at, fade: FADE, toModel, pace: (u: number) => (fading(u) ? 0.16 : u < HALF ? 0.42 : pace), inward: true }
}

/** The lesson's router as a fresh view shows it */
export function routerShot(aspect: number, fov: number): Shot {
  const target = new THREE.Vector3(...ROUTER_WHOLE.target)
  return { pos: new THREE.Vector3(...ROUTER_WHOLE.pos).sub(target).multiplyScalar(Math.max(1, 1.15 / aspect)).add(target), target, fov }
}

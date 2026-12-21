// Life safety and working gear in the hall: fire protection overhead, the doors and what hangs
// beside them, and the carts and cages techs use. Pure geometry, so it can be unit tested.
import type { SuppressionType } from '@/stores/types'
import { DIM } from './layout'
import type { Model3D, Vec3 } from './layout'
import type { MachineShape } from './machines'

export type FixtureKey = 'painted' | 'steel' | 'light' | 'mesh' | 'console'
export interface Part { key: FixtureKey; shape: MachineShape; pos: Vec3; size: Vec3; color?: string; rot?: Vec3; shadow?: boolean }
export type SignKind = 'exit' | 'extinguisher' | 'epo' | 'agent' | 'valve' | 'vesda' | 'spares'
/** A drawn notice; size is width and height in meters, facing the room */
export interface Sign { kind: SignKind; pos: Vec3; rotY: number; size: [number, number] }
export interface Fixtures {
  /** Hung from the ceiling, so hidden with it */
  overhead: Part[]
  /** On the floor and walls */
  room: Part[]
  signs: Sign[]
  /** Where a discharge comes from: sprinkler heads, or gas nozzles */
  heads: Vec3[]
  strobes: { pos: Vec3; rotY: number }[]
  /** Places staff go to that are not equipment: the crash cart and the doors */
  spots: { kind: 'cart' | 'door'; at: [number, number]; face: [number, number] }[]
}

export const SAFETY = { pipeY: 3.78, vesdaY: 3.9, branchR: 0.03, mainR: 0.05, vesdaR: 0.0125, headPitch: 2.4 } as const
const RED = '#b3261e'
const VESDA_RED = '#d4432f'
const DOOR_W = 1.7

/** Is this box free of everything already hung in the hall? */
export type Clear = (min: Vec3, max: Vec3) => boolean

export function buildFixtures(m: Model3D, opts: { suppression: SuppressionType; raisedFloor: boolean }, clear: Clear): Fixtures {
  const out: Fixtures = { overhead: [], room: [], signs: [], heads: [], strobes: [], spots: [] }
  const { minX, maxX, minZ, maxZ } = m.room
  const gas = opts.suppression === 'gas_suppression'
  const hasSuppression = opts.suppression !== 'none'
  const P = SAFETY.pipeY
  const top = DIM.ceilingY
  const up = (part: Part) => out.overhead.push(part)
  const along = (x0: number, x1: number, y: number, z: number, r: number, color: string) => {
    if (x1 - x0 > 0.01) up({ key: 'painted', shape: 'cyl', pos: [(x0 + x1) / 2, y, z], size: [r * 2, x1 - x0, r * 2], rot: [0, 0, Math.PI / 2], color })
  }
  const acrossZ = (z0: number, z1: number, y: number, x: number, r: number, color: string) => {
    if (z1 - z0 > 0.01) up({ key: 'painted', shape: 'cyl', pos: [x, y, (z0 + z1) / 2], size: [r * 2, z1 - z0, r * 2], rot: [Math.PI / 2, 0, 0], color })
  }
  /** Collar of a fitting where a pipe turns or ends, sleeved over the pipe along its axis */
  const fit = (into: Part[], at: Vec3, axis: 'x' | 'y' | 'z', r: number, color: string) => into.push({
    key: 'painted', shape: 'cyl', pos: at, size: [r * 2.5, r * 2.6, r * 2.5], color,
    rot: axis === 'x' ? [0, 0, Math.PI / 2] : axis === 'z' ? [Math.PI / 2, 0, 0] : undefined,
  })
  /** A 90-degree elbow: both runs meet at the corner, each with a collar beside it */
  const elbow = (into: Part[], corner: Vec3, a: [axis: 'x' | 'y' | 'z', dir: number], b: [axis: 'x' | 'y' | 'z', dir: number], r: number, color: string) => {
    for (const [axis, dir] of [a, b]) {
      const at: Vec3 = [...corner]
      at['xyz'.indexOf(axis)] += dir * r * 1.3
      fit(into, at, axis, r, color)
    }
  }
  const rod = (x: number, z: number, from: number) => up({ key: 'steel', shape: 'cyl', pos: [x, (from + top) / 2, z], size: [0.01, top - from, 0.01] })

  // Branch lines run over every row of racks; each takes the first line clear of rods and risers
  // Mains hug the wall, outside the first light of each line
  const mainX = minX + 0.32
  const x1 = maxX - 0.8
  const lineZ = (z: number, offsets: number[], y: number, below: number) =>
    offsets.map((d) => z + d).find((cz) => clear([mainX + 0.1, y - below, cz - 0.04], [x1, top, cz + 0.04]))
  const rowLines = [...m.rows.map((r) => r.z), m.networkZ]
  const branches = rowLines.flatMap((z) => {
    const at = lineZ(z, [0, 0.07, -0.07, 0.12, -0.12, 0.18, -0.18], P, 0.14)
    return at === undefined ? [] : [{ row: z, z: at }]
  })
  if (hasSuppression && branches.length) {
    for (const b of branches) {
      along(mainX, x1, P, b.z, SAFETY.branchR, RED)
      for (let x = mainX + 0.6; x < x1; x += SAFETY.headPitch) {
        rod(x, b.z, P + SAFETY.branchR)
        up({ key: 'steel', shape: 'box', pos: [x, P + SAFETY.branchR, b.z], size: [0.02, 0.012, 0.07] })
      }
      for (let x = mainX + 1.8; x < x1 - 0.2; x += SAFETY.headPitch) {
        const y = P - SAFETY.branchR
        if (gas) {
          // Discharge nozzle: a short drop ending in a drilled cap
          up({ key: 'painted', shape: 'cyl', pos: [x, y - 0.04, b.z], size: [0.03, 0.08, 0.03], color: RED })
          up({ key: 'steel', shape: 'drum', pos: [x, y - 0.088, b.z], size: [0.05, 0.018, 0.05] })
          out.heads.push([x, y - 0.1, b.z])
        } else {
          // Pendant sprinkler: drop nipple, glass bulb and deflector
          up({ key: 'painted', shape: 'cyl', pos: [x, y - 0.03, b.z], size: [0.024, 0.06, 0.024], color: RED })
          up({ key: 'steel', shape: 'box', pos: [x, y - 0.07, b.z], size: [0.016, 0.026, 0.016] })
          up({ key: 'painted', shape: 'box', pos: [x, y - 0.074, b.z], size: [0.006, 0.016, 0.006], color: '#e0301e' })
          up({ key: 'steel', shape: 'drum', pos: [x, y - 0.088, b.z], size: [0.055, 0.006, 0.055] })
          out.heads.push([x, y - 0.09, b.z])
        }
      }
    }
    // Cross main along the A-side wall, fed by a riser in the corner by the main door
    const riserZ = maxZ - 0.15
    const zs = branches.map((b) => b.z)
    acrossZ(Math.min(...zs) - 0.05, riserZ, P, mainX, SAFETY.mainR, RED)
    // Capped at the far end, with a tee where each branch leaves
    up({ key: 'painted', shape: 'cyl', pos: [mainX, P, Math.min(...zs) - 0.05], size: [SAFETY.mainR * 2.5, 0.03, SAFETY.mainR * 2.5], rot: [Math.PI / 2, 0, 0], color: RED })
    for (const z of zs) {
      fit(out.overhead, [mainX, P, z], 'z', SAFETY.mainR, RED)
      fit(out.overhead, [mainX + SAFETY.mainR * 1.4, P, z], 'x', SAFETY.branchR, RED)
    }
    elbow(out.overhead, [mainX, P, riserZ], ['z', -1], ['y', -1], SAFETY.mainR, RED)
    for (let z = Math.min(...zs) + 1.2; z < riserZ; z += SAFETY.headPitch) rod(mainX, z, P + SAFETY.mainR)
    const riserFrom = gas ? 1.75 : 0.05
    up({ key: 'painted', shape: 'cyl', pos: [mainX, (riserFrom + P) / 2, riserZ], size: [0.1, P - riserFrom, 0.1], color: RED })
    // Riser clamps to the wall at intervals
    for (let y = riserFrom + 0.6; y < P - 0.3; y += 0.9) out.room.push({ key: 'steel', shape: 'box', pos: [mainX, y, (riserZ + maxZ) / 2], size: [0.13, 0.03, maxZ - riserZ + 0.05] })
  }

  // Air-sampling smoke detection runs whatever the suppression, beside each sprinkler line
  const vesdaX = minX + 0.18
  const vesdaZs = rowLines.flatMap((z) => {
    const sprinkler = branches.find((b) => b.row === z)?.z ?? z
    const at = lineZ(sprinkler, [-0.15, 0.15, -0.21, 0.21, -0.27, 0.27], SAFETY.vesdaY, 0.03)
    return at === undefined ? [] : [at]
  })
  if (vesdaZs.length) {
    for (const z of vesdaZs) {
      along(vesdaX, x1, SAFETY.vesdaY, z, SAFETY.vesdaR, VESDA_RED)
      for (let x = vesdaX + 1.4; x < x1; x += 2) {
        up({ key: 'painted', shape: 'drum', pos: [x, SAFETY.vesdaY, z], size: [0.034, 0.014, 0.034], rot: [0, 0, Math.PI / 2], color: '#f2f2f2' })
      }
      for (let x = vesdaX + 0.4; x < x1; x += SAFETY.headPitch) rod(x, z, SAFETY.vesdaY)
    }
    // Header along the wall to the detector, which hangs clear of the riser and the gas manifold
    const vz = maxZ - 0.07
    const unitX = minX + 0.85
    const unitTop = 2.45
    const R = SAFETY.vesdaR
    acrossZ(Math.min(...vesdaZs) - 0.02, vz, SAFETY.vesdaY, vesdaX, R, VESDA_RED)
    for (const z of vesdaZs) fit(out.overhead, [vesdaX, SAFETY.vesdaY, z], 'z', R, VESDA_RED)
    elbow(out.overhead, [vesdaX, SAFETY.vesdaY, vz], ['z', -1], ['x', 1], R, VESDA_RED)
    along(vesdaX, unitX, SAFETY.vesdaY, vz, R, VESDA_RED)
    elbow(out.overhead, [unitX, SAFETY.vesdaY, vz], ['x', -1], ['y', -1], R, VESDA_RED)
    out.room.push({ key: 'painted', shape: 'cyl', pos: [unitX, (unitTop + SAFETY.vesdaY) / 2, vz], size: [R * 2, SAFETY.vesdaY - unitTop, R * 2], color: VESDA_RED })
    out.room.push({ key: 'painted', shape: 'box', pos: [unitX, unitTop - 0.2, maxZ - 0.07], size: [0.26, 0.4, 0.13], color: '#e9ecee' })
    out.room.push({ key: 'light', shape: 'box', pos: [unitX, unitTop - 0.12, maxZ - 0.137], size: [0.14, 0.03, 0.004], color: '#5ff0c0', shadow: false })
    out.signs.push({ kind: 'vesda', pos: [unitX, unitTop - 0.28, maxZ - 0.137], rotY: Math.PI, size: [0.2, 0.088] })
  }

  // Main door in the middle of the far end wall, emergency exit at the corner of the near one
  door(out, 0, maxZ, -1, DOOR_W)
  const exitX = m.rowHalfW + 1.6
  door(out, exitX, minZ, 1, 1)
  out.spots.push({ kind: 'door', at: [0, maxZ - 0.9], face: [0, 1] }, { kind: 'door', at: [exitX, minZ + 0.8], face: [0, -1] })
  extinguisher(out, exitX - 0.85, minZ, 1)

  // Along the main-door wall: left of the door, then right of it
  const wallZ = maxZ
  const room = (p: Part) => out.room.push(p)
  const onWall = (x: number, y: number, depth: number): Vec3 => [x, y, wallZ - depth]
  // Card reader and door release on the left, power-off button on the right
  room({ key: 'painted', shape: 'box', pos: onWall(-DOOR_W / 2 - 0.2, 1.15, 0.015), size: [0.08, 0.13, 0.026], color: '#16191c' })
  room({ key: 'light', shape: 'box', pos: onWall(-DOOR_W / 2 - 0.2, 1.2, 0.03), size: [0.014, 0.014, 0.004], color: '#2fe08a', shadow: false })
  room({ key: 'painted', shape: 'box', pos: onWall(DOOR_W / 2 + 0.3, 1.4, 0.03), size: [0.17, 0.21, 0.05], color: '#f2c200' })
  room({ key: 'painted', shape: 'drum', pos: onWall(DOOR_W / 2 + 0.3, 1.4, 0.07), size: [0.075, 0.035, 0.075], rot: [Math.PI / 2, 0, 0], color: '#d1221a' })
  out.signs.push({ kind: 'epo', pos: onWall(DOOR_W / 2 + 0.3, 1.64, 0.006), rotY: Math.PI, size: [0.26, 0.11] })
  extinguisher(out, DOOR_W / 2 + 0.75, wallZ, -1)

  let left = -DOOR_W / 2 - 0.45
  let right = DOOR_W / 2 + 1.05
  let leftEnd = minX + 1.35
  const rightEnd = maxX - 1.05
  // Something standing against the wall, taking width from the left or right run if it fits
  const take = (side: -1 | 1, width: number, min = width): [number, number] | null => {
    const room = side === -1 ? left - leftEnd : rightEnd - right
    const w = Math.min(width, room)
    if (w < min) return null
    if (side === -1) { left -= w + 0.15; return [left + 0.15 + w / 2, w] }
    right += w + 0.15
    return [right - 0.15 - w / 2, w]
  }

  // Suppression plant in the corner by the riser
  if (gas) {
    const n = Math.min(8, 3 + Math.floor(m.racks.size / 10))
    const x0 = leftEnd
    const usable = Math.max(1, Math.min(n, Math.floor((left - x0 - 0.1) / 0.32)))
    const xs = Array.from({ length: usable }, (_, i) => x0 + 0.17 + i * 0.32)
    for (const x of xs) {
      // Seamless cylinder: foot ring, printed label band, domed shoulder and a neck under the valve
      room({ key: 'painted', shape: 'drum', pos: onWall(x, 0.03, 0.2), size: [0.25, 0.06, 0.25], color: '#2b2f33' })
      room({ key: 'painted', shape: 'drum', pos: onWall(x, 0.73, 0.2), size: [0.27, 1.36, 0.27], color: '#c0221b' })
      room({ key: 'painted', shape: 'drum', pos: onWall(x, 0.92, 0.2), size: [0.274, 0.24, 0.274], color: '#ece9e1' })
      room({ key: 'painted', shape: 'drum', pos: onWall(x, 0.99, 0.2), size: [0.276, 0.03, 0.276], color: '#2f6fb5' })
      room({ key: 'painted', shape: 'ball', pos: onWall(x, 1.41, 0.2), size: [0.27, 0.17, 0.27], color: '#c0221b' })
      room({ key: 'steel', shape: 'drum', pos: onWall(x, 1.5, 0.2), size: [0.07, 0.06, 0.07] })
      room({ key: 'steel', shape: 'drum', pos: onWall(x, 1.55, 0.2), size: [0.12, 0.1, 0.12] })
      // Wall strap round the shoulder
      room({ key: 'steel', shape: 'drum', pos: onWall(x, 1.1, 0.2), size: [0.282, 0.035, 0.282] })
      // Pressure gauge seated on the front of the valve, and the discharge hose up into the manifold
      room({ key: 'steel', shape: 'drum', pos: onWall(x, 1.55, 0.265), size: [0.056, 0.012, 0.056], rot: [Math.PI / 2, 0, 0] })
      room({ key: 'painted', shape: 'drum', pos: onWall(x, 1.55, 0.2715), size: [0.046, 0.002, 0.046], rot: [Math.PI / 2, 0, 0], color: '#f4f4f4' })
      room({ key: 'painted', shape: 'box', pos: onWall(x + 0.007, 1.555, 0.2735), size: [0.018, 0.003, 0.002], color: '#1d1f21' })
      room({ key: 'painted', shape: 'cyl', pos: onWall(x, 1.65, 0.15), size: [0.025, 0.1, 0.025], color: '#1d1f21' })
      room({ key: 'painted', shape: 'box', pos: onWall(x, 1.1, 0.06), size: [0.3, 0.05, 0.12], color: '#2b3034' })
    }
    const last = xs[xs.length - 1]
    // Manifold into the foot of the riser, the same pipe size, turning up through an elbow
    const mr = SAFETY.mainR
    room({ key: 'painted', shape: 'cyl', pos: onWall((mainX + last + 0.06) / 2, 1.75, 0.15), size: [mr * 2, last + 0.06 - mainX, mr * 2], rot: [0, 0, Math.PI / 2], color: RED })
    room({ key: 'painted', shape: 'cyl', pos: onWall(last + 0.06, 1.75, 0.15), size: [mr * 2.5, 0.03, mr * 2.5], rot: [0, 0, Math.PI / 2], color: RED })
    elbow(out.room, onWall(mainX, 1.75, 0.15), ['x', 1], ['y', 1], mr, RED)
    out.signs.push({ kind: 'agent', pos: onWall((xs[0] + last) / 2, 2.05, 0.006), rotY: Math.PI, size: [0.42, 0.18] })
    leftEnd = last + 0.32
  } else if (opts.suppression === 'water_suppression') {
    // Pre-action valve on the riser, with its gauges and a label
    room({ key: 'painted', shape: 'box', pos: onWall(mainX, 1.15, 0.15), size: [0.22, 0.34, 0.22], color: RED })
    for (const y of [1.45, 0.85]) room({ key: 'painted', shape: 'drum', pos: onWall(mainX + 0.06, y, 0.27), size: [0.07, 0.02, 0.07], rot: [Math.PI / 2, 0, 0], color: '#f4f4f4' })
    room({ key: 'painted', shape: 'cyl', pos: onWall(mainX + 0.16, 0.6, 0.15), size: [0.04, 0.3, 0.04], rot: [0, 0, Math.PI / 2], color: RED })
    out.signs.push({ kind: 'valve', pos: onWall(mainX + 0.5, 1.6, 0.006), rotY: Math.PI, size: [0.34, 0.15] })
    leftEnd = mainX + 0.85
  }

  const cart = take(-1, 0.56)
  if (cart) {
    crashCart(out, cart[0], wallZ)
    out.spots.push({ kind: 'cart', at: [cart[0], wallZ - 0.9], face: [0, 1] })
  }
  const ladder = take(1, 0.5)
  if (ladder) stepLadder(out, ladder[0], wallZ)
  if (opts.raisedFloor) {
    const lifter = take(1, 0.3)
    if (lifter) tileLifter(out, lifter[0], wallZ)
  }
  const cage = take(1, 1.6, 1)
  if (cage) sparesCage(out, cage[0], cage[1], wallZ)

  // Strobes and emergency lights on both end walls
  for (const [z, rotY, inward] of [[maxZ, Math.PI, -1], [minZ, 0, 1]] as const) {
    const doorX = z === maxZ ? 0 : exitX
    for (const x of [doorX + (z === maxZ ? 0.55 : 0.45), -m.rowHalfW * 0.6, m.rowHalfW * 0.6].filter((x, i) => i === 0 || Math.abs(x - doorX) > 1.2)) {
      room({ key: 'painted', shape: 'box', pos: [x, 2.75, z + inward * 0.03], size: [0.12, 0.16, 0.05], color: '#c62f24' })
      out.strobes.push({ pos: [x, 2.79, z + inward * 0.058], rotY })
    }
    for (const x of [doorX - (z === maxZ ? 0.55 : 0.45)]) {
      room({ key: 'painted', shape: 'box', pos: [x, 2.72, z + inward * 0.04], size: [0.3, 0.1, 0.07], color: '#eceeef' })
      for (const s of [-1, 1]) room({ key: 'light', shape: 'box', pos: [x + s * 0.1, 2.66, z + inward * 0.09], size: [0.06, 0.04, 0.04], color: '#fff6dd', shadow: false })
    }
  }
  return out
}

/** Steel door set in the wall, its frame, a lit exit sign above and push bars */
function door(out: Fixtures, x: number, wallZ: number, inward: 1 | -1, width: number) {
  const z = (d: number) => wallZ + inward * d
  const leaves = width > 1.2 ? 2 : 1
  const room = (p: Part) => out.room.push(p)
  for (const s of [-1, 1]) room({ key: 'painted', shape: 'box', pos: [x + s * (width / 2 + 0.04), 1.12, z(0.05)], size: [0.08, 2.24, 0.1], color: '#4a5258' })
  room({ key: 'painted', shape: 'box', pos: [x, 2.25, z(0.05)], size: [width + 0.16, 0.08, 0.1], color: '#4a5258' })
  const leaf = width / leaves
  for (let i = 0; i < leaves; i++) {
    const cx = x - width / 2 + leaf * (i + 0.5)
    room({ key: 'painted', shape: 'box', pos: [cx, 1.1, z(0.03)], size: [leaf - 0.01, 2.18, 0.05], color: '#8e979d' })
    room({ key: 'painted', shape: 'box', pos: [cx, 1.55, z(0.057)], size: [0.16, 0.46, 0.006], color: '#1d262c' })
    room({ key: 'steel', shape: 'box', pos: [cx, 1.0, z(0.085)], size: [leaf - 0.2, 0.035, 0.035] })
    room({ key: 'steel', shape: 'box', pos: [cx, 0.13, z(0.057)], size: [leaf - 0.06, 0.22, 0.004] })
  }
  room({ key: 'painted', shape: 'box', pos: [x, 2.45, z(0.03)], size: [0.36, 0.16, 0.06], color: '#eceeef' })
  out.signs.push({ kind: 'exit', pos: [x, 2.45, z(0.062)], rotY: inward === 1 ? 0 : Math.PI, size: [0.33, 0.124] })
}

function extinguisher(out: Fixtures, x: number, wallZ: number, inward: 1 | -1) {
  const z = (d: number) => wallZ + inward * d
  const room = (p: Part) => out.room.push(p)
  room({ key: 'steel', shape: 'box', pos: [x, 0.62, z(0.02)], size: [0.1, 0.3, 0.04] })
  room({ key: 'painted', shape: 'cyl', pos: [x, 0.55, z(0.12)], size: [0.16, 0.5, 0.16], color: '#c8211a' })
  room({ key: 'painted', shape: 'box', pos: [x, 0.86, z(0.12)], size: [0.06, 0.1, 0.05], color: '#1b1d1f' })
  room({ key: 'painted', shape: 'box', pos: [x + 0.09, 0.6, z(0.12)], size: [0.016, 0.45, 0.016], color: '#1b1d1f' })
  out.signs.push({ kind: 'extinguisher', pos: [x, 1.25, z(0.006)], rotY: inward === 1 ? 0 : Math.PI, size: [0.24, 0.105] })
}

/** Crash cart: two lipped trays on posts and casters, a KVM monitor and keyboard, cable and labels below */
function crashCart(out: Fixtures, x: number, wallZ: number) {
  const z = wallZ - 0.32
  const room = (p: Part) => out.room.push(p)
  const tray = '#2b3136'
  for (const y of [0.3, 0.82]) {
    room({ key: 'painted', shape: 'box', pos: [x, y, z], size: [0.56, 0.02, 0.42], color: tray })
    for (const s of [-1, 1]) {
      room({ key: 'painted', shape: 'box', pos: [x, y + 0.018, z + s * 0.203], size: [0.56, 0.036, 0.014], color: tray })
      room({ key: 'painted', shape: 'box', pos: [x + s * 0.273, y + 0.018, z], size: [0.014, 0.036, 0.42], color: tray })
    }
  }
  for (const dx of [-0.26, 0.26]) for (const dz of [-0.19, 0.19]) {
    room({ key: 'steel', shape: 'drum', pos: [x + dx, 0.475, z + dz], size: [0.024, 0.76, 0.024] })
    room({ key: 'painted', shape: 'drum', pos: [x + dx, 0.862, z + dz], size: [0.036, 0.024, 0.036], color: '#141618' })
    // Swivel caster: plate, fork, wheel and hub
    room({ key: 'steel', shape: 'box', pos: [x + dx, 0.091, z + dz], size: [0.05, 0.008, 0.05] })
    for (const s of [-1, 1]) room({ key: 'painted', shape: 'box', pos: [x + dx + s * 0.017, 0.062, z + dz], size: [0.005, 0.05, 0.03], color: '#3a3f44' })
    room({ key: 'painted', shape: 'drum', pos: [x + dx, 0.034, z + dz], size: [0.066, 0.024, 0.066], rot: [0, 0, Math.PI / 2], color: '#141618' })
    room({ key: 'steel', shape: 'drum', pos: [x + dx, 0.034, z + dz], size: [0.024, 0.03, 0.024], rot: [0, 0, Math.PI / 2] })
  }
  // Push handle on one end
  for (const dz of [-0.15, 0.15]) room({ key: 'steel', shape: 'box', pos: [x + 0.3, 0.8, z + dz], size: [0.06, 0.02, 0.02] })
  room({ key: 'painted', shape: 'drum', pos: [x + 0.335, 0.8, z], size: [0.028, 0.34, 0.028], rot: [Math.PI / 2, 0, 0], color: '#1d2023' })
  // Monitor on a pole and arm, screen towards the room
  room({ key: 'steel', shape: 'drum', pos: [x, 0.96, z + 0.15], size: [0.032, 0.26, 0.032] })
  room({ key: 'steel', shape: 'box', pos: [x, 1.1, z + 0.1], size: [0.04, 0.035, 0.11] })
  room({ key: 'painted', shape: 'box', pos: [x, 1.24, z + 0.05], size: [0.34, 0.2, 0.035], color: '#1f2326' })
  room({ key: 'painted', shape: 'box', pos: [x, 1.24, z + 0.024], size: [0.44, 0.28, 0.018], color: '#141618' })
  room({ key: 'console', shape: 'plane', pos: [x, 1.245, z + 0.0145], size: [0.41, 0.24, 1], rot: [0, Math.PI, 0], shadow: false })
  room({ key: 'light', shape: 'box', pos: [x + 0.19, 1.108, z + 0.014], size: [0.008, 0.005, 0.002], color: '#2fe08a', shadow: false })
  // Keyboard with its keys, and a mouse
  const kz = z - 0.08
  room({ key: 'painted', shape: 'box', pos: [x - 0.03, 0.839, kz], size: [0.38, 0.016, 0.13], color: '#1a1c1e' })
  for (let r = 0; r < 4; r++) for (let k = 0; k < 14; k++) {
    room({ key: 'painted', shape: 'box', pos: [x - 0.03 - 0.156 + k * 0.024, 0.85, kz + 0.04 - r * 0.026], size: [0.019, 0.007, 0.019], color: '#2e3236', shadow: false })
  }
  room({ key: 'painted', shape: 'box', pos: [x - 0.03, 0.85, kz + 0.04 - 4 * 0.026], size: [0.14, 0.007, 0.019], color: '#2e3236', shadow: false })
  room({ key: 'painted', shape: 'ball', pos: [x + 0.21, 0.842, kz], size: [0.036, 0.024, 0.06], color: '#1d2023' })
  // Lower tray: a reel of patch cord and a label printer beside a bin of optics
  for (const s of [-1, 1]) room({ key: 'painted', shape: 'drum', pos: [x - 0.12 + s * 0.04, 0.4, z], size: [0.17, 0.012, 0.17], rot: [0, 0, Math.PI / 2], color: '#3a3f44' })
  room({ key: 'painted', shape: 'drum', pos: [x - 0.12, 0.4, z], size: [0.13, 0.07, 0.13], rot: [0, 0, Math.PI / 2], color: '#e7c22e' })
  room({ key: 'painted', shape: 'box', pos: [x + 0.13, 0.35, z + 0.06], size: [0.12, 0.07, 0.18], color: '#d9dcde' })
  room({ key: 'painted', shape: 'box', pos: [x + 0.13, 0.388, z + 0.08], size: [0.1, 0.008, 0.1], color: '#3b4044' })
  room({ key: 'painted', shape: 'box', pos: [x + 0.13, 0.36, z - 0.031], size: [0.05, 0.006, 0.004], color: '#f2c200', shadow: false })
  room({ key: 'painted', shape: 'box', pos: [x + 0.13, 0.34, z - 0.12], size: [0.16, 0.06, 0.1], color: '#2f6fb5' })
}

function stepLadder(out: Fixtures, x: number, wallZ: number) {
  const lean = Math.atan(0.26 / 1.6)
  const zAt = (y: number) => wallZ - 0.03 - 0.26 * (1 - y / 1.6)
  const room = (p: Part) => out.room.push(p)
  for (const s of [-1, 1]) room({ key: 'painted', shape: 'box', pos: [x + s * 0.21, 0.8, zAt(0.8)], size: [0.045, 1.62, 0.03], rot: [lean, 0, 0], color: '#c7ccd0' })
  for (let y = 0.3; y < 1.55; y += 0.3) room({ key: 'painted', shape: 'box', pos: [x, y, zAt(y) - 0.03], size: [0.42, 0.024, 0.09], color: '#aeb4b8' })
  room({ key: 'painted', shape: 'box', pos: [x, 1.55, zAt(1.55) - 0.04], size: [0.46, 0.05, 0.14], color: '#d7641e' })
}

/** Suction-cup floor tile lifter on a wall hook */
function tileLifter(out: Fixtures, x: number, wallZ: number) {
  const room = (p: Part) => out.room.push(p)
  room({ key: 'steel', shape: 'box', pos: [x, 1.42, wallZ - 0.03], size: [0.03, 0.03, 0.06] })
  room({ key: 'painted', shape: 'box', pos: [x, 1.3, wallZ - 0.06], size: [0.2, 0.03, 0.03], color: '#d7641e' })
  for (const s of [-1, 1]) room({ key: 'painted', shape: 'drum', pos: [x + s * 0.08, 1.22, wallZ - 0.06], size: [0.11, 0.03, 0.11], rot: [Math.PI / 2, 0, 0], color: '#18191b' })
}

/** Locked wire cage holding spare drives, optics and power supplies */
function sparesCage(out: Fixtures, x: number, width: number, wallZ: number) {
  const depth = 0.62
  const h = 2.1
  const front = wallZ - depth
  const room = (p: Part) => out.room.push(p)
  for (const dx of [-width / 2, width / 2]) for (const z of [front, wallZ - 0.02]) room({ key: 'steel', shape: 'box', pos: [x + dx, h / 2, z], size: [0.035, h, 0.035] })
  room({ key: 'steel', shape: 'box', pos: [x, h, front], size: [width, 0.035, 0.035] })
  for (const dx of [-width / 2, width / 2]) room({ key: 'steel', shape: 'box', pos: [x + dx, h, wallZ - depth / 2], size: [0.035, 0.035, depth] })
  room({ key: 'mesh', shape: 'plane', pos: [x, h / 2, front], size: [width - 0.02, h - 0.02, 1], rot: [0, Math.PI, 0], shadow: false })
  for (const s of [-1, 1]) room({ key: 'mesh', shape: 'plane', pos: [x + s * width / 2, h / 2, wallZ - depth / 2], size: [depth - 0.02, h - 0.02, 1], rot: [0, s * Math.PI / 2, 0], shadow: false })
  room({ key: 'mesh', shape: 'plane', pos: [x, h, wallZ - depth / 2], size: [width - 0.02, depth - 0.02, 1], rot: [-Math.PI / 2, 0, 0], shadow: false })
  // Door frame, padlock and a label
  room({ key: 'steel', shape: 'box', pos: [x + 0.1, h / 2, front - 0.01], size: [0.025, h - 0.1, 0.025] })
  room({ key: 'painted', shape: 'box', pos: [x + 0.14, 1.1, front - 0.03], size: [0.04, 0.06, 0.02], color: '#c9a227' })
  out.signs.push({ kind: 'spares', pos: [x - width / 4, 1.7, front - 0.012], rotY: Math.PI, size: [0.3, 0.13] })
  const tints = ['#b08a5a', '#a37c4e', '#3f6fb5', '#c4c9cd', '#b08a5a']
  for (const [i, y] of [0.45, 0.95, 1.45].entries()) {
    room({ key: 'steel', shape: 'box', pos: [x, y, wallZ - depth / 2], size: [width - 0.08, 0.02, depth - 0.08] })
    let cx = x - width / 2 + 0.08
    let n = i
    while (cx < x + width / 2 - 0.25) {
      const bw = 0.18 + ((n * 37) % 5) * 0.04
      const bh = 0.12 + ((n * 23) % 4) * 0.05
      room({ key: 'painted', shape: 'box', pos: [cx + bw / 2, y + 0.01 + bh / 2, wallZ - depth / 2], size: [bw, bh, 0.32], color: tints[n % tints.length] })
      cx += bw + 0.05
      n++
    }
  }
}

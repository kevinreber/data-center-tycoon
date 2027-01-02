// The building blocks the Learning Hall's exhibits are made from: parts that lift apart, materials
// that glow on their own, and small canvas textures for circuit boards, vents and labels.
import * as THREE from 'three'
import { DRAW_RATE } from '@/game3d/pace'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { handheld } from '@/game3d/quality'
import type { Flow } from './content'

export interface Part {
  id: string
  group: THREE.Group
  /** Where the part moves when the exhibit is fully pulled apart */
  lift: THREE.Vector3
  /** Point its number marker sits on, relative to the group */
  anchor: THREE.Vector3
  materials: THREE.MeshStandardMaterial[]
}
export interface FlowPath {
  flow: Flow
  /** Ends are read every frame, so a path follows its parts as they move */
  points: () => THREE.Vector3[]
  color: [string, string]
  count: number
  size: number
  /** Its dots only show while this is true, for a link that comes and goes */
  on?: () => boolean
}
/** Something that can break: where to mark it, and what the mark says. Models read `Frame.faults` to act it out */
export interface Fault {
  label: string
  /** Middle of the marked box, read every frame like a flow's ends */
  at: () => THREE.Vector3
  size: V
}
export interface Frame {
  /** 0 to 1: how far apart it is */
  explode: number
  /** 0 to 1: how hard it works */
  speed: number
  /** Seconds passed, 0 with reduced motion */
  dt: number
  flows: Flow[]
  /** What is broken right now, by its name in `Exhibit.faults` */
  faults: string[]
}
export interface Exhibit {
  root: THREE.Group
  parts: Part[]
  flows: FlowPath[]
  faults?: Record<string, Fault>
  /** Called every frame */
  update: (frame: Frame) => void
  views: Record<string, { pos: V; target: V }>
}

export type V = [number, number, number]
export interface Item { pos: V; size: V; rot?: V }
export const box = new THREE.BoxGeometry(1, 1, 1)
export const cylinder = new THREE.CylinderGeometry(0.5, 0.5, 1, 20)
export const hexagon = new THREE.CylinderGeometry(0.5, 0.5, 1, 6)
export const ball = new THREE.SphereGeometry(0.5, 8, 6)
export const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
export const range = (n: number) => Array.from({ length: n }, (_, i) => i)
export const COPPER = '#b8662f'
export const GOLD = '#d2a544'
export const BLUE = '#2f80ed'
export const RED = '#f0603c'

/** Repeatable random numbers, so an exhibit looks the same every time */
export function dice(seed: number) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return s / 2147483647
  }
}

// ── Textures ─────────────────────────────────────────────────────

/** Draws a texture once. Returns null where there is no 2D canvas (tests), and the plain color is used */
export function paint(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture | null {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const g = canvas.getContext('2d')
  if (!g) return null
  draw(g)
  const t = new THREE.CanvasTexture(canvas)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

/** A circuit board seen from above: bundles of traces that turn at 45°, vias, pads and white print */
export function boardTexture(w: number, d: number, base: string, trace: string, seed: number, labels: [string, number, number][] = []) {
  // The drawing below is laid out for 1024 pixels, then scaled up so close-ups stay sharp
  const px = 1024 / Math.max(w, d)
  const sharp = handheld() ? 1 : 2
  return paint(Math.round(w * px) * sharp, Math.round(d * px) * sharp, (g) => {
    const W = g.canvas.width / sharp
    const H = g.canvas.height / sharp
    g.scale(sharp, sharp)
    const r = dice(seed)
    g.fillStyle = base
    g.fillRect(0, 0, W, H)
    g.strokeStyle = trace
    g.lineWidth = 1.6
    for (let n = 0; n < 46; n++) {
      const lanes = 3 + Math.floor(r() * 7)
      const x = r() * W
      const y = r() * H
      const a = 40 + r() * W * 0.25
      const b = (r() < 0.5 ? -1 : 1) * (20 + r() * H * 0.16)
      const c = 40 + r() * W * 0.22
      const flip = r() < 0.4
      for (let i = 0; i < lanes; i++) {
        const o = i * 5
        const pts = [[x, y + o], [x + a, y + o], [x + a + Math.abs(b), y + o + b], [x + a + Math.abs(b) + c, y + o + b]]
        g.beginPath()
        pts.forEach(([px2, py], k) => (k ? g.lineTo : g.moveTo).call(g, flip ? py : px2, flip ? px2 : py))
        g.stroke()
        g.fillStyle = trace
        for (const [px2, py] of [pts[0], pts[3]]) {
          g.beginPath()
          g.arc(flip ? py : px2, flip ? px2 : py, 2.6, 0, 7)
          g.fill()
        }
      }
    }
    g.fillStyle = '#b89a56'
    for (let n = 0; n < 420; n++) {
      g.beginPath()
      g.arc(r() * W, r() * H, 1.7, 0, 7)
      g.fill()
    }
    g.strokeStyle = 'rgba(235,240,240,.5)'
    g.fillStyle = 'rgba(235,240,240,.75)'
    g.lineWidth = 1.5
    g.strokeRect(9, 9, W - 18, H - 18)
    g.font = 'bold 20px monospace'
    for (const [text, x, y] of labels) g.fillText(text, x * W, y * H)
  })
}

/** Rows of round holes in sheet metal */
export const ventTexture = (cols: number, rows: number, metal = '#7c868e') => paint(cols * 16, rows * 16, (g) => {
  g.fillStyle = metal
  g.fillRect(0, 0, g.canvas.width, g.canvas.height)
  g.fillStyle = '#0b0e11'
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    g.beginPath()
    g.arc(x * 16 + (y % 2 ? 12 : 4), y * 16 + 8, 5.6, 0, 7)
    g.fill()
  }
})

/** Print on a chip, sticker or panel */
export const labelTexture = (lines: string[], background: string, ink: string, w = 256, h = 128, size = 26) => paint(w, h, (g) => {
  g.fillStyle = background
  g.fillRect(0, 0, w, h)
  g.fillStyle = ink
  g.font = `bold ${size}px monospace`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  lines.forEach((l, i) => g.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * size * 1.3, w - 12))
})

/** Fine wear that breaks up highlights: brushed streaks for metal, a molded grain for everything else.
 *  Shared by all exhibits, so it is made once and never thrown away */
const surfaces = new Map<string, THREE.Texture | null>()
function surface(kind: 'brushed' | 'grain') {
  if (!surfaces.has(kind)) {
    const t = paint(256, 256, (g) => {
      const r = dice(kind === 'brushed' ? 3 : 9)
      g.fillStyle = '#d8d8d8'
      g.fillRect(0, 0, 256, 256)
      for (let i = 0; i < (kind === 'brushed' ? 900 : 9000); i++) {
        const l = Math.floor(150 + r() * 105)
        g.fillStyle = `rgba(${l},${l},${l},.45)`
        if (kind === 'brushed') g.fillRect(r() * 256 - 60, r() * 256, 60 + r() * 200, 1)
        else g.fillRect(r() * 256, r() * 256, 1.6, 1.6)
      }
    })
    if (t) {
      t.colorSpace = THREE.NoColorSpace
      t.wrapS = t.wrapT = THREE.RepeatWrapping
    }
    surfaces.set(kind, t)
  }
  return surfaces.get(kind)!
}

/** A round tube through some points, with bent corners */
function tube(points: V[], radius: number, bend: number, around = 12, along = 14) {
  const pts = points.map((p) => v(...p))
  const path = new THREE.CurvePath<THREE.Vector3>()
  let from = pts[0]
  for (let i = 1; i < pts.length - 1; i++) {
    const r = Math.min(bend, pts[i].distanceTo(pts[i - 1]) / 2, pts[i].distanceTo(pts[i + 1]) / 2)
    const a = pts[i].clone().add(pts[i - 1].clone().sub(pts[i]).setLength(r))
    const b = pts[i].clone().add(pts[i + 1].clone().sub(pts[i]).setLength(r))
    path.add(new THREE.LineCurve3(from, a))
    path.add(new THREE.QuadraticBezierCurve3(a, pts[i], b))
    from = b
  }
  path.add(new THREE.LineCurve3(from, pts[pts.length - 1]))
  return new THREE.TubeGeometry(path as unknown as THREE.Curve<THREE.Vector3>, points.length * along, radius, around)
}

// ── Parts ────────────────────────────────────────────────────────

export function maker(root: THREE.Group, parts: Part[]) {
  return (id: string, lift: V, anchor: V) => {
    const group = new THREE.Group()
    group.userData.part = id
    root.add(group)
    const cache = new Map<string, THREE.MeshStandardMaterial>()
    const part: Part = { id, group, lift: v(...lift), anchor: v(...anchor), materials: [] }
    parts.push(part)
    // Materials belong to one part, so a selected part can glow on its own
    const mat = (color: string, metal = 0, rough = 0.6, opacity = 1) => {
      const key = `${color}|${metal}|${rough}|${opacity}`
      let m = cache.get(key)
      if (!m) {
        const wear = surface(metal > 0.5 ? 'brushed' : 'grain')
        m = new THREE.MeshStandardMaterial({
          color, metalness: metal, roughness: rough, transparent: opacity < 1, opacity, depthWrite: opacity === 1,
          roughnessMap: wear, bumpMap: wear, bumpScale: metal > 0.5 ? 0.25 : 0.4,
        })
        cache.set(key, m)
        part.materials.push(m)
      }
      return m
    }
    /** A material with a picture on it; `fallback` is its color where pictures can't be drawn */
    const skin = (map: THREE.Texture | null, fallback: string, metal = 0, rough = 0.6) => {
      const m = new THREE.MeshStandardMaterial({ color: map ? '#ffffff' : fallback, map, emissiveMap: map, metalness: metal, roughness: rough })
      part.materials.push(m)
      return m
    }
    /** A circuit board: the traces stand up a little under a glossy lacquer */
    const lacquer = (map: THREE.Texture | null, fallback: string) => {
      const m = new THREE.MeshPhysicalMaterial({ color: map ? '#ffffff' : fallback, map, emissiveMap: map, bumpMap: map, bumpScale: 1.2, metalness: 0.1, roughness: 0.6, clearcoat: 0.7, clearcoatRoughness: 0.28 })
      part.materials.push(m)
      return m
    }
    const place = <T extends THREE.Mesh>(mesh: T, m: THREE.Material) => {
      mesh.castShadow = mesh.receiveShadow = !m.transparent
      group.add(mesh)
      return mesh
    }
    const add = (m: THREE.Material, pos: V, size: V, geometry: THREE.BufferGeometry = box, rot?: V) => {
      const mesh = new THREE.Mesh(geometry, m)
      mesh.position.set(...pos)
      mesh.scale.set(...size)
      if (rot) mesh.rotation.set(...rot)
      return place(mesh, m)
    }
    /** A box with softened edges, which catch the light like machined or molded parts do */
    const soft = (m: THREE.Material, pos: V, size: V, radius = 0.04) => {
      const mesh = new THREE.Mesh(new RoundedBoxGeometry(...size, 2, Math.min(radius, Math.min(...size) * 0.45)), m)
      mesh.position.set(...pos)
      return place(mesh, m)
    }
    const instances = (geometry: THREE.BufferGeometry, m: THREE.Material, items: Item[], scale: boolean) => {
      const mesh = new THREE.InstancedMesh(geometry, m, items.length)
      const matrix = new THREE.Matrix4()
      const q = new THREE.Quaternion()
      const one = v(1, 1, 1)
      items.forEach(({ pos, size, rot }, i) => {
        q.setFromEuler(new THREE.Euler(...(rot ?? [0, 0, 0])))
        mesh.setMatrixAt(i, matrix.compose(v(...pos), q, scale ? v(...size) : one))
      })
      return place(mesh, m)
    }
    /** Many copies of one shape in a single draw */
    const many = (m: THREE.Material, items: Item[], geometry: THREE.BufferGeometry = box) => instances(geometry, m, items, true)
    /** Many copies of one soft-edged box */
    const manySoft = (m: THREE.Material, size: V, at: V[], radius = 0.04) =>
      instances(new RoundedBoxGeometry(...size, 2, Math.min(radius, Math.min(...size) * 0.45)), m, at.map((pos) => ({ pos, size })), false)
    /** A flat picture lying on top of something */
    const face = (m: THREE.Material, pos: V, w: number, d: number, rot: V = [-Math.PI / 2, 0, 0]) => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m)
      mesh.position.set(...pos)
      mesh.rotation.set(...rot)
      mesh.receiveShadow = true
      group.add(mesh)
      return mesh
    }
    /** Round pipe with bent corners */
    const pipe = (m: THREE.Material, points: V[], radius: number, bend = radius * 2) => place(new THREE.Mesh(tube(points, radius, bend), m), m)
    /** Many pipes or cables of one material in a single draw */
    const pipes = (m: THREE.Material, runs: V[][], radius: number, bend = radius * 2) => {
      const each = runs.map((r) => tube(r, radius, bend, 7, 6))
      const mesh = new THREE.Mesh(mergeGeometries(each), m)
      for (const g of each) g.dispose()
      return place(mesh, m)
    }
    /** Hex-socket screws, heads up */
    const screws = (at: V[], size = 0.2) => {
      many(mat('#c3cacf', 0.9, 0.3), at.map((pos) => ({ pos, size: [size, size * 0.45, size] })), cylinder)
      many(mat('#14181b', 0.2, 0.8), at.map(([x, y, z]) => ({ pos: [x, y + size * 0.21, z], size: [size * 0.5, size * 0.08, size * 0.5] })), hexagon)
    }
    return { group, mat, skin, lacquer, add, soft, many, manySoft, face, pipe, pipes, screws }
  }
}
export type PartKit = ReturnType<ReturnType<typeof maker>>

/** Tiny resistors and capacitors sprinkled over a board, except where `blocked` says something else sits */
export function sprinkle(p: PartKit, count: number, w: number, d: number, y: number, seed: number, blocked: (x: number, z: number) => boolean, unit = 0.12) {
  const r = dice(seed)
  const caps: Item[] = []
  const resistors: Item[] = []
  const ends: Item[] = []
  for (let tries = 0; caps.length + resistors.length < count && tries < count * 12; tries++) {
    // On a grid and square to the board, as a placement machine would leave them
    const x = Math.round(((r() - 0.5) * w) / unit) * unit
    const z = Math.round(((r() - 0.5) * d) / unit) * unit
    if (blocked(x, z)) continue
    const turned = r() < 0.5
    const long = unit * 0.95
    const wide = unit * 0.5
    ;(r() < 0.6 ? caps : resistors).push({ pos: [x, y + wide / 2, z], size: turned ? [wide, wide, long * 0.6] : [long * 0.6, wide, wide] })
    ends.push({ pos: [x, y + wide / 2, z], size: turned ? [wide * 0.96, wide * 0.92, long] : [long, wide * 0.92, wide * 0.96] })
  }
  p.many(p.mat('#a08257', 0.1, 0.5), caps)
  p.many(p.mat('#17191b', 0.1, 0.5), resistors)
  p.many(p.mat('#cfd4d7', 0.85, 0.35), ends)
}

/** Turns a small light off, or to another color. Called every frame, because painting the parts resets their colors */
export function lamp(m: THREE.MeshStandardMaterial, color: string | null) {
  m.color.set(color ?? '#0b0e10')
  m.emissive.copy(m.color)
  m.emissiveIntensity = color ? 0.6 : 0
}

/** A point that rides along with a part, and a route through several of them */
export const at = (p: { group: THREE.Group }, x: number, y: number, z: number) => () => v(x, y, z).add(p.group.position)
export const path = (...pts: (() => THREE.Vector3)[]) => () => pts.map((f) => f())

/** A rotor's axis, and the fastest it can turn (radians a second) without seeming to turn backwards at 30 draws a second */
export interface Spin { axis: 'y' | 'z'; most: number }
const spins = (rotor: THREE.Group, axis: Spin['axis'], blades: number) => {
  rotor.userData.spin = { axis, most: 0.4 * ((Math.PI * 2) / blades) * DRAW_RATE.life } satisfies Spin
  return rotor
}
/** Eases a turn off towards the fastest the eye can follow, so that busier still looks faster */
export const easeSpin = (turn: number, dt: number, most: number) => (dt > 0 ? most * dt * (1 - Math.exp(-turn / (most * dt))) : 0)

/** A fan facing front or back: an open square frame, blades and a finger guard. Returns the rotor, to spin round z */
export function fan(p: PartKit, [x, y, z]: V, size: number, depth: number, color = '#5c6871'): THREE.Group {
  const k = size / 1.35
  const frame = p.mat('#262c31', 0.3, 0.6)
  const wire = p.mat('#c3cacf', 0.9, 0.3)
  const blade = p.mat(color, 0.3, 0.45)
  blade.side = THREE.DoubleSide
  for (const s of [-1, 1]) {
    p.add(frame, [x + s * 0.65 * k, y, z], [0.05 * k, size, depth])
    p.add(frame, [x, y + s * 0.65 * k, z], [size, 0.05 * k, depth])
  }
  const rotor = new THREE.Group()
  rotor.position.set(x, y, z)
  rotor.scale.setScalar(k)
  const hub = new THREE.Mesh(cylinder, blade)
  hub.scale.set(0.42, 0.34, 0.42)
  hub.rotation.x = Math.PI / 2
  rotor.add(hub)
  const wing = new THREE.CylinderGeometry(0.42, 0.42, 0.3, 8, 1, true, 0, 0.62).rotateX(Math.PI / 2)
  for (const i of range(9)) {
    const arm = new THREE.Group()
    arm.rotation.z = (i / 9) * Math.PI * 2
    const b = new THREE.Mesh(wing, blade)
    b.position.set(-0.3, 0.38, 0)
    b.rotation.set(0.25, 0.75, 0.2)
    b.scale.set(0.8, 0.95, 0.8)
    arm.add(b)
    rotor.add(arm)
  }
  p.group.add(rotor)
  const front = z + Math.sign(z || 1) * (depth / 2 + 0.01)
  for (const r of [0.16, 0.29, 0.42, 0.55]) p.add(wire, [x, y, front], [1, 1, 1], new THREE.TorusGeometry(r * k, 0.01, 6, 36))
  for (const a of [0.785, 2.356]) p.add(wire, [x, y, front], [1.2 * k, 0.02, 0.02], box, [0, 0, a])
  p.many(wire, [-1, 1].flatMap((a) => [-1, 1].map((b) => ({ pos: [x + a * 0.6 * k, y + b * 0.6 * k, front] as V, size: [0.09 * k, 0.03, 0.09 * k] as V, rot: [Math.PI / 2, 0, 0] as V }))), cylinder)
  return spins(rotor, 'z', 9)
}

/** A flat fan that blows straight up, in a round opening with a guard. Spin the returned rotor round y */
export function propeller(p: PartKit, [x, y, z]: V, size: number, color = '#2b3238'): THREE.Group {
  const blade = p.mat(color, 0.3, 0.5)
  blade.side = THREE.DoubleSide
  const wire = p.mat('#aab3ba', 0.85, 0.35)
  p.add(p.mat('#59636b', 0.6, 0.45), [x, y, z], [1, 1, 1], new THREE.CylinderGeometry(size / 2, size / 2, size * 0.16, 40, 1, true)).material = blade
  for (const r of [0.14, 0.24, 0.34, 0.44, 0.5]) p.add(wire, [x, y + size * 0.09, z], [1, 1, 1], new THREE.TorusGeometry(r * size, size * 0.007, 6, 40), [Math.PI / 2, 0, 0])
  for (const a of range(4)) p.add(wire, [x, y + size * 0.09, z], [size, size * 0.012, size * 0.012], box, [0, (a * Math.PI) / 4, 0])
  const rotor = new THREE.Group()
  rotor.position.set(x, y, z)
  const hub = new THREE.Mesh(cylinder, blade)
  hub.scale.set(size * 0.24, size * 0.12, size * 0.24)
  rotor.add(hub)
  for (const i of range(5)) {
    const arm = new THREE.Group()
    arm.rotation.y = (i / 5) * Math.PI * 2
    const b = new THREE.Mesh(box, blade)
    b.scale.set(size * 0.34, size * 0.012, size * 0.2)
    b.position.x = size * 0.29
    b.rotation.x = 0.45
    arm.add(b)
    rotor.add(arm)
  }
  p.group.add(rotor)
  return spins(rotor, 'y', 5)
}

/** A wheel that draws air in from above and throws it out sideways. Spin the returned rotor round y */
export function blower(p: PartKit, [x, y, z]: V, size: number): THREE.Group {
  const blade = p.mat('#3a78a8', 0.2, 0.45)
  blade.side = THREE.DoubleSide
  const rotor = new THREE.Group()
  rotor.position.set(x, y, z)
  const disc = new THREE.Mesh(cylinder, blade)
  disc.scale.set(size, size * 0.03, size)
  disc.position.y = -size * 0.2
  const ring = new THREE.Mesh(new THREE.TorusGeometry(size * 0.42, size * 0.05, 8, 40), blade)
  ring.rotation.x = Math.PI / 2
  ring.position.y = size * 0.2
  rotor.add(disc, ring)
  for (const i of range(7)) {
    const arm = new THREE.Group()
    arm.rotation.y = (i / 7) * Math.PI * 2
    const b = new THREE.Mesh(box, blade)
    b.scale.set(size * 0.34, size * 0.4, size * 0.02)
    b.position.x = size * 0.32
    b.rotation.y = 0.7
    arm.add(b)
    rotor.add(arm)
  }
  for (const m of rotor.children) if (m instanceof THREE.Mesh) m.castShadow = true
  p.group.add(rotor)
  p.add(p.mat('#22282d', 0.4, 0.5), [x, y - size * 0.05, z], [size * 0.3, size * 0.3, size * 0.3], cylinder)
  return spins(rotor, 'y', 7)
}

// The building blocks the Learning Hall's exhibits are made from: parts that lift apart, materials
// that glow on their own, and small canvas textures for circuit boards, vents and labels.
import * as THREE from 'three'
import { DRAW_RATE } from '@/game3d/pace'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { buildMachine } from '@/game3d/machines'
import type { MachineKey } from '@/game3d/machines'
import type { WallUnit } from '@/game3d/layout'
import { handheld } from '@/game3d/quality'
import { controllerScreen, hazardSticker, machineLabel } from '@/game3d/textures'
import type { FaceMaps } from '@/game3d/textures'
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
  /** 0 to 1: how much of its cover has come off. See `Exhibit.unbox` */
  unboxed: number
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
  /** Seconds to take its cover off when it opens. It starts to come apart halfway, and hidden parts go last */
  unbox?: number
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
export const COPPER = '#c08566'
export const GOLD = '#d2a544'
export const BLUE = '#2f80ed'
export const RED = '#f0603c'

/** Colors kept for small status lights, which shine on their own */
const LIGHTS = ['#6ee7a8', '#6ee7a9']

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

/** A circuit board seen from above: bundles of fine traces that turn at 45°, footprints with pads and white print, and vias */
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
    // Copper left standing under the lacquer, in large patches
    g.fillStyle = trace
    g.globalAlpha = 0.16
    for (let n = 0; n < 16; n++) g.fillRect(r() * W, r() * H, 60 + r() * W * 0.3, 50 + r() * H * 0.2)
    g.globalAlpha = 0.75
    g.strokeStyle = trace
    g.lineWidth = 1
    const dots: [number, number][] = []
    for (let n = 0; n < 88; n++) {
      const lanes = 4 + Math.floor(r() * 12)
      const x = r() * W
      const y = r() * H
      const a = 24 + r() * W * 0.16
      const b = (r() < 0.5 ? -1 : 1) * (12 + r() * H * 0.1)
      const c = 24 + r() * W * 0.14
      const flip = r() < 0.45
      for (let i = 0; i < lanes; i++) {
        const o = i * 3
        const turn = a + (b < 0 ? i : lanes - i) * 1.25
        const pts = [[x, y + o], [x + turn, y + o], [x + turn + Math.abs(b), y + o + b], [x + turn + Math.abs(b) + c, y + o + b]]
        g.beginPath()
        pts.forEach(([px2, py], k) => (k ? g.lineTo : g.moveTo).call(g, flip ? py : px2, flip ? px2 : py))
        g.stroke()
        // Ends are staggered, as real fan-outs are
        if (i % 2 === 0) for (const [px2, py] of [pts[0], pts[3]]) dots.push(flip ? [py, px2] : [px2, py])
      }
    }
    g.globalAlpha = 1
    for (let n = 0; n < 520; n++) dots.push([r() * W, r() * H])
    for (const [x, y] of dots) {
      g.fillStyle = '#a98f56'
      g.beginPath()
      g.arc(x, y, 1.5, 0, 7)
      g.fill()
      g.fillStyle = '#11161a'
      g.fillRect(x - 0.5, y - 0.5, 1, 1)
    }
    // Footprints: an outline in white print, pads down both sides and a part number
    for (let n = 0; n < 26; n++) {
      const [pw, ph] = [16 + Math.floor(r() * 4) * 8, 12 + Math.floor(r() * 3) * 7]
      const [x, y] = [20 + r() * (W - pw - 40), 20 + r() * (H - ph - 40)]
      g.fillStyle = base
      g.fillRect(x - 5, y - 5, pw + 10, ph + 10)
      g.fillStyle = '#c9a95f'
      for (let k = 2; k < pw - 2; k += 4) for (const e of [y - 4, y + ph]) g.fillRect(x + k, e, 2.2, 4)
      g.fillStyle = '#15191c'
      g.fillRect(x, y + 1, pw, ph - 2)
      g.fillStyle = 'rgba(235,240,240,.6)'
      g.font = '6px monospace'
      g.fillText(`${'UQLR'[Math.floor(r() * 4)]}${Math.floor(r() * 900 + 100)}`, x, y + ph + 11)
    }
    g.strokeStyle = 'rgba(235,240,240,.5)'
    g.fillStyle = 'rgba(235,240,240,.75)'
    g.lineWidth = 1.2
    g.strokeRect(9, 9, W - 18, H - 18)
    g.font = 'bold 18px monospace'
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

/** The same sheet with its holes cut right through, for `cutout` */
export const perforated = (cols: number, rows: number, metal: string) => paint(cols * 16, rows * 16, (g) => {
  g.fillStyle = metal
  g.fillRect(0, 0, g.canvas.width, g.canvas.height)
  g.globalCompositeOperation = 'destination-out'
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    g.beginPath()
    g.arc(x * 16 + (y % 2 ? 12 : 4), y * 16 + 8, 5.4, 0, 7)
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

/** Fine wear that breaks up highlights: a faint grain along metal, a molded one on everything else.
 *  Shared by all exhibits, so it is made once and never thrown away */
const surfaces = new Map<string, THREE.Texture | null>()
function surface(kind: 'rolled' | 'grain') {
  if (!surfaces.has(kind)) {
    const t = paint(512, 512, (g) => {
      const r = dice(kind === 'rolled' ? 3 : 9)
      g.fillStyle = '#d2d2d2'
      g.fillRect(0, 0, 512, 512)
      // Soft patches first: hands, dust and uneven paint. Drawn past the edges too, so the picture repeats without a seam
      for (let i = 0; i < 46; i++) {
        const [x, y, size, l] = [r() * 512, r() * 512, 30 + r() * 90, Math.floor(150 + r() * 105)]
        for (const dx of [-512, 0, 512]) for (const dy of [-512, 0, 512]) {
          const spot = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, size)
          spot.addColorStop(0, `rgba(${l},${l},${l},.22)`)
          spot.addColorStop(1, `rgba(${l},${l},${l},0)`)
          g.fillStyle = spot
          g.fillRect(x + dx - size, y + dy - size, size * 2, size * 2)
        }
      }
      for (let i = 0; i < (kind === 'rolled' ? 2600 : 26000); i++) {
        const l = Math.floor(170 + r() * 85)
        g.fillStyle = `rgba(${l},${l},${l},${kind === 'rolled' ? 0.16 : 0.4})`
        const [x, y] = [r() * 512, Math.floor(r() * 512)]
        if (kind === 'grain') g.fillRect(x, y, 1.4, 1.4)
        else for (const dx of [0, -512]) g.fillRect(x + dx, y, 90 + r() * 300, 1)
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

/** Lays the wear on by position instead of by each shape's own coordinates, so its grain is the same size on a screw and on a lid */
export function weather(shader: { vertexShader: string; fragmentShader: string }, scale = 1) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vWearAt;\nvarying vec3 vWearOut;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 wearAt = vec4(transformed, 1.0);
      vWearOut = normal;
      #ifdef USE_INSTANCING
        wearAt = instanceMatrix * wearAt;
        vWearOut = mat3(instanceMatrix) * normal;
      #endif
      vWearAt = wearAt.xyz * vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));`)
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <uv_pars_fragment>', `#include <uv_pars_fragment>
      varying vec3 vWearAt;
      varying vec3 vWearOut;
      vec2 wearUv;
      #define vRoughnessMapUv wearUv
      #define vBumpMapUv wearUv`)
    .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      vec3 wearFace = abs(vWearOut);
      wearUv = ${(0.45 * scale).toFixed(3)} * (wearFace.y > max(wearFace.x, wearFace.z) ? vWearAt.xz : wearFace.x > wearFace.z ? vWearAt.zy : vWearAt.xy);`)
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
        const wear = surface(metal > 0.5 ? 'rolled' : 'grain')
        m = new THREE.MeshStandardMaterial({
          color, metalness: metal, roughness: rough, transparent: opacity < 1, opacity, depthWrite: opacity === 1,
          roughnessMap: wear, bumpMap: wear, bumpScale: metal > 0.5 ? 0.12 : 0.3,
        })
        m.userData.worn = !!wear
        if (LIGHTS.includes(color)) m.userData.shines = 1.5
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
    /** The face of a real machine from the game's 3D view: its picture, its relief, and lights that shine */
    const device = ({ map, emissiveMap, normal }: FaceMaps, shines = 1.6, rough = 0.5) => {
      const m = new THREE.MeshStandardMaterial({ map, emissiveMap, normalMap: normal ?? null, emissive: '#ffffff', emissiveIntensity: shines, metalness: 0.35, roughness: rough })
      m.userData.shines = shines
      part.materials.push(m)
      return m
    }
    /** A sheet with see-through holes, drawn by `perforated` */
    const cutout = (map: THREE.Texture | null, fallback: string) => {
      const m = skin(map, fallback, 0.6, 0.42)
      m.alphaTest = 0.5
      m.side = THREE.DoubleSide
      return m
    }
    /** A circuit board: the traces stand up a little under a glossy lacquer */
    const lacquer = (map: THREE.Texture | null, fallback: string) => {
      const m = new THREE.MeshPhysicalMaterial({ color: map ? '#ffffff' : fallback, map, emissiveMap: map, bumpMap: map, bumpScale: 1, metalness: 0.1, roughness: 0.62, clearcoat: 0.35, clearcoatRoughness: 0.35 })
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
    return { group, mat, skin, device, cutout, lacquer, add, soft, many, manySoft, face, pipe, pipes, screws }
  }
}
export type PartKit = ReturnType<ReturnType<typeof maker>>

/** Copies of a whole machine inside a bigger one, each of its shapes in a single draw. `size` is its scale there.
 *  Shapes marked `inside`, and hidden ones, are left out */
export function stamp(into: Part, machine: Part[], spots: V[], size: number) {
  const seats = spots.map((s) => new THREE.Matrix4().makeScale(size, size, size).setPosition(...s))
  const own = new THREE.Matrix4()
  const m = new THREE.Matrix4()
  for (const { group, materials } of machine) {
    group.updateWorldMatrix(true, true)
    const used = new Set<THREE.Material>()
    group.traverseVisible((o) => {
      if (!(o instanceof THREE.Mesh) || o.userData.inside) return
      const each = o instanceof THREE.InstancedMesh ? o.count : 1
      const copies = new THREE.InstancedMesh(o.geometry, o.material, each * seats.length)
      for (let i = 0; i < each; i++) {
        if (o instanceof THREE.InstancedMesh) o.getMatrixAt(i, own)
        else own.identity()
        own.premultiply(o.matrixWorld)
        seats.forEach((seat, n) => copies.setMatrixAt(n * each + i, m.multiplyMatrices(seat, own)))
      }
      copies.castShadow = o.castShadow
      copies.receiveShadow = o.receiveShadow
      into.group.add(copies)
      used.add(o.material)
    })
    for (const mat of materials) {
      if (!used.has(mat)) continue
      // Wear and relief shrink with it, so it looks the same up close as on its own
      mat.userData.wear = 1 / size
      mat.bumpScale *= size
      mat.transparent = false
      into.materials.push(mat)
    }
  }
}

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
  // The lights in a machine's picture only go on and off
  if (m.emissiveMap) {
    if (!color) m.emissiveIntensity = 0
    return
  }
  m.color.set(color ?? '#0b0e10')
  m.emissive.copy(m.color)
  m.emissiveIntensity = color ? 1.5 : 0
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

/** A flat shape showing one piece of a picture: `x`, `y`, `w`, `h` out of `W` by `H` pixels, from its top left */
export function crop(x: number, y: number, w: number, h: number, W: number, H: number): THREE.PlaneGeometry {
  const g = new THREE.PlaneGeometry(1, 1)
  const uv = g.attributes.uv
  for (const i of range(4)) uv.setXY(i, (x + uv.getX(i) * w) / W, 1 - (y + (1 - uv.getY(i)) * h) / H)
  return g
}

/** Curved, twisted fan blades round the z axis, as one shape. Radii are from the middle of the hub */
function blades(count: number, inner: number, outer: number, depth: number, sweep: number): THREE.BufferGeometry {
  const [ALONG, ACROSS] = [6, 5]
  const pos: number[] = []
  const index: number[] = []
  for (const n of range(count)) {
    const first = pos.length / 3
    for (const i of range(ALONG + 1)) for (const k of range(ACROSS + 1)) {
      const [out, over] = [i / ALONG, k / ACROSS]
      const radius = inner + (outer - inner) * out
      // Each blade leans forward towards its tip, flattens out, and is cupped from edge to edge
      const a = (n / count) * Math.PI * 2 + out * out * 0.35 + (over - 0.5) * sweep * (1 - out * 0.12)
      const z = (over - 0.5) * depth * (1 - out * 0.35) + Math.sin(over * Math.PI) * depth * 0.16
      pos.push(Math.cos(a) * radius, Math.sin(a) * radius, z)
      if (i < ALONG && k < ACROSS) {
        const q = first + i * (ACROSS + 1) + k
        index.push(q, q + 1, q + ACROSS + 1, q + 1, q + ACROSS + 2, q + ACROSS + 1)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

/** A fan facing front or back: a molded frame with a round opening, blades and a finger guard. Returns the rotor, to spin round z */
export function fan(p: PartKit, [x, y, z]: V, size: number, depth: number, color = '#454e55'): THREE.Group {
  const k = size / 1.35
  const frame = p.mat('#262c31', 0.15, 0.55)
  const wire = p.mat('#c3cacf', 0.9, 0.3)
  const blade = p.mat(color, 0.1, 0.42)
  blade.side = THREE.DoubleSide
  const square = new THREE.Shape()
  const [e, c] = [0.672, 0.09]
  square.moveTo(-e + c, -e).lineTo(e - c, -e).quadraticCurveTo(e, -e, e, -e + c).lineTo(e, e - c).quadraticCurveTo(e, e, e - c, e)
    .lineTo(-e + c, e).quadraticCurveTo(-e, e, -e, e - c).lineTo(-e, -e + c).quadraticCurveTo(-e, -e, -e + c, -e)
  square.holes.push(new THREE.Path().absarc(0, 0, 0.625, 0, Math.PI * 2, true))
  const shell = new THREE.ExtrudeGeometry(square, { depth: depth / k, bevelEnabled: false, curveSegments: 24 }).translate(0, 0, -depth / k / 2)
  p.add(frame, [x, y, z], [k, k, k], shell)
  const rotor = new THREE.Group()
  rotor.position.set(x, y, z)
  rotor.scale.setScalar(k)
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.235, 0.25, 0.36, 28).rotateX(Math.PI / 2), blade)
  const wings = new THREE.Mesh(blades(9, 0.22, 0.6, 0.34, 0.62), blade)
  hub.castShadow = wings.castShadow = wings.receiveShadow = true
  rotor.add(hub, wings)
  p.group.add(rotor)
  const side = Math.sign(z || 1)
  const front = z + side * (depth / 2 + 0.01)
  p.add(p.mat('#dfe3e5', 0.1, 0.5), [x, y, z + side * 0.183 * k], [0.3 * k, 0.006 * k, 0.3 * k], cylinder, [Math.PI / 2, 0, 0])
  const guard = [0.16, 0.27, 0.38, 0.49, 0.6].map((r) => new THREE.TorusGeometry(r, 0.0095, 6, 40))
  const spokes = [0.785, 2.356].map((a) => new THREE.BoxGeometry(1.24, 0.02, 0.02).rotateZ(a))
  const cage = mergeGeometries([...guard, ...spokes])
  for (const g of [...guard, ...spokes]) g.dispose()
  p.add(wire, [x, y, front], [k, k, k], cage)
  p.many(wire, [-1, 1].flatMap((a) => [-1, 1].map((b) => ({ pos: [x + a * 0.58 * k, y + b * 0.58 * k, front] as V, size: [0.09 * k, 0.03, 0.09 * k] as V, rot: [Math.PI / 2, 0, 0] as V }))), cylinder)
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
  const wings = new THREE.Mesh(blades(5, size * 0.11, size * 0.47, size * 0.13, 0.95).rotateX(-Math.PI / 2), blade)
  wings.castShadow = wings.receiveShadow = true
  rotor.add(wings)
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
  // Blades are curved sheets, as on a real plug fan
  const sheet = new THREE.CylinderGeometry(0.35, 0.35, 1, 8, 1, true, -0.5, 1).translate(0, 0, -0.34)
  for (const i of range(7)) {
    const arm = new THREE.Group()
    arm.rotation.y = (i / 7) * Math.PI * 2
    const b = new THREE.Mesh(sheet, blade)
    b.scale.set(size, size * 0.4, size)
    b.castShadow = true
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

/** One of the machines along the walls of the game's hall, built by the same code, so a lesson shows the same machine.
 *  It faces +x. `meter` is the length of a meter in the exhibit's units, and `pos` the middle of its foot */
export function hallMachine(p: PartKit, kind: WallUnit['kind'], width: number, meter: number, pos: V) {
  const label = { crah: 'CRAH', crac: 'CRAC' } as Partial<Record<WallUnit['kind'], string>>
  const flat = (map: THREE.Texture) => {
    const m = p.skin(map, '#39434a', 0, 0.5)
    m.transparent = true
    m.depthWrite = false
    return m
  }
  const made = new Map<string, THREE.Material>()
  const material = (key: MachineKey, color?: string) => {
    const id = `${key}|${color}`
    if (!made.has(id)) {
      made.set(id, key === 'steel' ? p.mat('#b9c0c5', 0.85, 0.36) : key === 'screen' ? p.device(controllerScreen(), 0.85, 0.2)
        : key === 'hazard' ? flat(hazardSticker()) : key === 'polycarbonate' ? p.mat('#cfe8f2', 0, 0.15, 0.1)
          : key.endsWith('Label') ? flat(machineLabel(label[kind] ?? kind.toUpperCase(), 3.2, '#39434a')) : p.mat(key === 'light' ? '#6ee7a8' : color ?? '#d5dade', 0.15, 0.6))
    }
    return made.get(id)!
  }
  const shapes = { box, plane: new THREE.PlaneGeometry(1, 1), cyl: cylinder, drum: new THREE.CylinderGeometry(0.5, 0.5, 1, 32), ball: new THREE.SphereGeometry(0.5, 20, 12) }
  const groups = new Map<string, { m: THREE.Material; g: THREE.BufferGeometry; items: Item[] }>()
  buildMachine((key, shape, [x, y, z], [w, h, d], opts) => {
    const m = material(key, opts?.color)
    const id = `${m.uuid}|${shape}`
    if (!groups.has(id)) groups.set(id, { m, g: shapes[shape], items: [] })
    groups.get(id)!.items.push({ pos: [pos[0] + x * meter, pos[1] + y * meter, pos[2] + z * meter], size: [w * meter, h * meter, d * meter], rot: opts?.rot })
  }, { kind, side: 'A', width, x: 0, z: 0, operational: true } as WallUnit)
  for (const { m, g, items } of groups.values()) p.many(m, items, g)
}

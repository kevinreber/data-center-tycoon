// Procedural technicians: smooth, human-proportioned bodies with jointed knees and elbows.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { StaffLook, StaffRole } from '@/stores/types'
import { lookFor } from './look'
import { textureDetail } from './textures'
import type { Pose, TechInput } from './techs'

/** Height, half-width, half-depth and forward offset of one body cross-section, in meters */
type Ring = [y: number, rx: number, rz: number, dz?: number]
export type Activity = Pose

const SIDE_COUNT = 20

/** Extra rings on a smooth curve between the given ones, so outlines are not faceted */
function smooth(rings: Ring[], steps = 3): Ring[] {
  const out: Ring[] = []
  for (let i = 0; i < rings.length - 1; i++) {
    const [a, b, c, d] = [rings[Math.max(0, i - 1)], rings[i], rings[i + 1], rings[Math.min(rings.length - 1, i + 2)]]
    for (let s = 0; s < steps; s++) {
      const t = s / steps
      const curve = (k: 1 | 2 | 3) => {
        const [p, q, u, v] = [a[k] ?? 0, b[k] ?? 0, c[k] ?? 0, d[k] ?? 0]
        return 0.5 * (2 * q + (u - p) * t + (2 * p - 5 * q + 4 * u - v) * t * t + (3 * q - p - 3 * u + v) * t * t * t)
      }
      out.push([b[0] + (c[0] - b[0]) * t, Math.max(0.004, curve(1)), Math.max(0.004, curve(2)), curve(3)])
    }
  }
  return [...out, rings[rings.length - 1]]
}

/** Moves a vertex of a lofted shape, to carve detail rings alone cannot describe */
type Sculpt = (v: THREE.Vector3) => void

/** Smooth closed shape through stacked elliptical rings, bottom to top. UV u starts at the front. */
export function loft(sections: Ring[], SIDES = SIDE_COUNT, steps = 3, shape?: Sculpt): THREE.BufferGeometry {
  const rings = smooth(sections, steps)
  const v = new THREE.Vector3()
  const position: number[] = []
  const uv: number[] = []
  const index: number[] = []
  const bottom = rings[0][0]
  const span = rings[rings.length - 1][0] - bottom
  rings.forEach(([y, rx, rz, dz = 0], r) => {
    for (let i = 0; i <= SIDES; i++) {
      const a = (i / SIDES) * Math.PI * 2
      v.set(Math.sin(a) * rx, y, Math.cos(a) * rz + dz)
      shape?.(v)
      position.push(v.x, v.y, v.z)
      uv.push(i / SIDES, (y - bottom) / span)
      if (r === 0 || i === SIDES) continue
      const at = r * (SIDES + 1) + i
      const below = at - SIDES - 1
      index.push(below, below + 1, at, below + 1, at + 1, at)
    }
  })
  for (const [r, flip] of [[0, true], [rings.length - 1, false]] as const) {
    const [y, , , dz = 0] = rings[r]
    const center = position.length / 3
    v.set(0, y, dz)
    shape?.(v)
    position.push(v.x, v.y, v.z)
    uv.push(0.5, flip ? 0 : 1)
    const start = r * (SIDES + 1)
    for (let i = 0; i < SIDES; i++) index.push(center, start + i + (flip ? 1 : 0), start + i + (flip ? 0 : 1))
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  // Average the normals where the ring closes, or a crease shows down the front
  const n = g.getAttribute('normal')
  for (let r = 0; r < rings.length; r++) {
    const a = r * (SIDES + 1)
    const b = a + SIDES
    const sum = new THREE.Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize()
    n.setXYZ(a, sum.x, sum.y, sum.z)
    n.setXYZ(b, sum.x, sum.y, sum.z)
  }
  return g
}

const TORSO_FEMININE: Ring[] = [[1, 0.15, 0.106], [1.08, 0.132, 0.094, 0.002], [1.17, 0.137, 0.099, 0.004], [1.265, 0.152, 0.126, 0.014], [1.33, 0.158, 0.114, 0.008], [1.39, 0.162, 0.1], [1.44, 0.142, 0.084, -0.006], [1.475, 0.092, 0.068, -0.008], [1.495, 0.056, 0.06, -0.004]]
const TORSO_HEAVY: Ring[] = [[1, 0.178, 0.135, 0.012], [1.08, 0.188, 0.152, 0.024], [1.2, 0.188, 0.15, 0.022], [1.31, 0.188, 0.134, 0.01], [1.39, 0.19, 0.118], [1.44, 0.168, 0.096, -0.006], [1.475, 0.108, 0.076, -0.008], [1.495, 0.066, 0.068, -0.004]]
const TORSO_MUSCULAR: Ring[] = [[1, 0.158, 0.11], [1.08, 0.16, 0.11, 0.004], [1.2, 0.187, 0.13, 0.01], [1.31, 0.212, 0.15, 0.014], [1.38, 0.214, 0.138, 0.006], [1.43, 0.188, 0.108, -0.006], [1.475, 0.122, 0.084, -0.01], [1.505, 0.074, 0.072, -0.006]]
/** A vest worn over a torso: the same sections, slightly larger, open at the collar */
const vestOver = (torso: Ring[]): Ring[] => torso.slice(0, -1).map(([y, rx, rz, dz = 0]) => [y, rx + 0.013, rz + 0.015, dz])

/** Head shapes, before the face is sculpted into them */
const HEAD_RINGS: Record<StaffLook['face'], Ring[]> = {
  soft: [[1.532, 0.016, 0.016, 0.052], [1.545, 0.034, 0.039, 0.039], [1.568, 0.049, 0.064, 0.023], [1.6, 0.061, 0.081, 0.014], [1.64, 0.07, 0.091, 0.008], [1.68, 0.075, 0.096, 0.003], [1.715, 0.071, 0.092, -0.001], [1.742, 0.056, 0.074, -0.004], [1.758, 0.032, 0.044, -0.006], [1.763, 0.008, 0.01, -0.007]],
  square: [[1.522, 0.028, 0.024, 0.05], [1.536, 0.051, 0.048, 0.037], [1.565, 0.064, 0.068, 0.022], [1.6, 0.07, 0.083, 0.014], [1.64, 0.073, 0.091, 0.008], [1.68, 0.076, 0.096, 0.003], [1.715, 0.072, 0.092, -0.001], [1.742, 0.056, 0.074, -0.004], [1.758, 0.032, 0.044, -0.006], [1.763, 0.008, 0.01, -0.007]],
  oval: [[1.528, 0.02, 0.02, 0.05], [1.54, 0.04, 0.042, 0.038], [1.565, 0.054, 0.066, 0.022], [1.6, 0.064, 0.082, 0.014], [1.64, 0.071, 0.091, 0.008], [1.68, 0.075, 0.096, 0.003], [1.715, 0.071, 0.092, -0.001], [1.742, 0.056, 0.074, -0.004], [1.758, 0.032, 0.044, -0.006], [1.763, 0.008, 0.01, -0.007]],
}

const SHAPES = {
  torsoFeminine: TORSO_FEMININE,
  vestFeminine: vestOver(TORSO_FEMININE),
  // One continuous seat, fuller behind, rather than a separate cheek on each leg
  pelvisFeminine: [[0.82, 0.05, 0.062, -0.014], [0.86, 0.116, 0.1, -0.018], [0.91, 0.17, 0.12, -0.018], [0.96, 0.17, 0.12, -0.014], [1.03, 0.146, 0.102]],
  torsoHeavy: TORSO_HEAVY,
  vestHeavy: vestOver(TORSO_HEAVY),
  torsoMuscular: TORSO_MUSCULAR,
  vestMuscular: vestOver(TORSO_MUSCULAR),
  hairBuzz: [[1.6, 0.045, 0.03, -0.062], [1.64, 0.0745, 0.07, -0.029], [1.68, 0.0778, 0.087, -0.0135], [1.72, 0.0737, 0.0905, -0.0035], [1.745, 0.058, 0.076, -0.0045], [1.764, 0.034, 0.046, -0.006], [1.769, 0.008, 0.01, -0.007]],
  hairLong: [[1.385, 0.03, 0.01, -0.128], [1.42, 0.075, 0.026, -0.122], [1.49, 0.088, 0.044, -0.092], [1.57, 0.089, 0.058, -0.058], [1.64, 0.088, 0.077, -0.03], [1.69, 0.085, 0.09, -0.014], [1.73, 0.077, 0.091, -0.007], [1.757, 0.06, 0.078, -0.005], [1.777, 0.035, 0.047, -0.006], [1.783, 0.008, 0.01, -0.007]],
  ponytail: [[1.37, 0.006, 0.006, -0.15], [1.42, 0.02, 0.02, -0.154], [1.52, 0.028, 0.026, -0.152], [1.62, 0.029, 0.028, -0.144], [1.68, 0.021, 0.024, -0.122], [1.695, 0.01, 0.012, -0.108]],
  quiff: [[1.725, 0.058, 0.05, 0.04], [1.755, 0.069, 0.078, 0.016], [1.785, 0.06, 0.07, 0.016], [1.802, 0.034, 0.042, 0.022], [1.807, 0.008, 0.01, 0.024]],
  hardhat: [[1.694, 0.1, 0.128, 0.008], [1.7, 0.103, 0.132, 0.01], [1.706, 0.09, 0.112, 0.002], [1.75, 0.086, 0.106, -0.003], [1.79, 0.066, 0.082, -0.006], [1.812, 0.032, 0.04, -0.007], [1.816, 0.008, 0.01, -0.007]],
  pelvis: [[0.82, 0.05, 0.06, -0.01], [0.86, 0.11, 0.094, -0.012], [0.91, 0.158, 0.11, -0.01], [0.96, 0.162, 0.114, -0.007], [1.03, 0.15, 0.104]],
  belt: [[0.995, 0.159, 0.114, -0.003], [1.03, 0.157, 0.111, -0.001]],
  torso: [[1, 0.152, 0.106], [1.08, 0.148, 0.103, 0.002], [1.2, 0.162, 0.113, 0.006], [1.31, 0.178, 0.12, 0.006], [1.39, 0.185, 0.112], [1.44, 0.165, 0.092, -0.006], [1.475, 0.105, 0.074, -0.008], [1.495, 0.062, 0.064, -0.004]],
  vest: [[1.01, 0.168, 0.122], [1.08, 0.163, 0.119, 0.002], [1.2, 0.174, 0.126, 0.006], [1.31, 0.189, 0.132, 0.006], [1.39, 0.196, 0.124], [1.44, 0.178, 0.106, -0.006], [1.478, 0.12, 0.088, -0.008]],
  // Leans forward up into the skull, and stays inside the back of the head, so no collar shows where they meet
  neck: [[1.43, 0.068, 0.064, -0.014], [1.47, 0.055, 0.053, -0.006], [1.51, 0.049, 0.048, 0.002], [1.55, 0.047, 0.046, 0.008], [1.6, 0.046, 0.046, 0.014], [1.64, 0.04, 0.04, 0.016]],
  nose: [[1.611, 0.007, 0.006, 0.096], [1.618, 0.015, 0.012, 0.101], [1.628, 0.0125, 0.014, 0.1], [1.645, 0.008, 0.011, 0.095], [1.668, 0.006, 0.008, 0.088]],
  hairShort: [[1.585, 0.05, 0.04, -0.056], [1.63, 0.074, 0.07, -0.032], [1.68, 0.08, 0.086, -0.016], [1.72, 0.077, 0.09, -0.009], [1.75, 0.062, 0.079, -0.005], [1.77, 0.036, 0.048, -0.006], [1.776, 0.008, 0.01, -0.007]],
  cap: [[1.695, 0.082, 0.104], [1.73, 0.081, 0.102, -0.002], [1.765, 0.066, 0.083, -0.005], [1.785, 0.036, 0.044, -0.006], [1.79, 0.01, 0.01, -0.007]],
  brim: [[1.694, 0.062, 0.062, 0.1], [1.7, 0.066, 0.068, 0.1], [1.705, 0.062, 0.06, 0.098]],
  // Limbs hang down from their joint at y = 0
  // Fuller at the front above the knee, rounding off at the top inside the hips so a swinging leg never shows an edge
  thigh: [[-0.47, 0.052, 0.058, 0.004], [-0.4, 0.058, 0.065, 0.006], [-0.28, 0.068, 0.08, 0.008], [-0.14, 0.079, 0.096, 0.004], [-0.02, 0.085, 0.104, -0.004], [0.04, 0.08, 0.098, -0.008], [0.08, 0.06, 0.075, -0.008], [0.1, 0.03, 0.04, -0.006]],
  // The calf swells behind, below the knee
  shin: [[-0.4, 0.044, 0.05, -0.004], [-0.34, 0.046, 0.054, -0.008], [-0.22, 0.052, 0.064, -0.016], [-0.12, 0.058, 0.072, -0.018], [-0.04, 0.057, 0.066, -0.01], [0.02, 0.054, 0.06, -0.002], [0.05, 0.04, 0.046]],
  shoe: [[-0.462, 0.043, 0.132, 0.044], [-0.45, 0.047, 0.137, 0.044], [-0.43, 0.047, 0.13, 0.04], [-0.405, 0.042, 0.092, 0.016], [-0.375, 0.04, 0.052, -0.004]],
  upperArm: [[-0.28, 0.041, 0.043], [-0.2, 0.044, 0.047], [-0.08, 0.05, 0.055], [-0.01, 0.053, 0.06], [0.025, 0.044, 0.053], [0.045, 0.026, 0.034], [0.052, 0.008, 0.01]],
  forearm: [[-0.25, 0.025, 0.027], [-0.18, 0.03, 0.032], [-0.07, 0.038, 0.039], [0, 0.037, 0.038], [0.03, 0.028, 0.03]],
} satisfies Record<string, Ring[]>

/** Muted workwear versions of the role colors */
const VEST: Record<StaffRole, string> = {
  network_engineer: '#2f8f5b', electrician: '#d9a11e', cooling_specialist: '#2b78b0', security_officer: '#a83434',
}
/** Job titles with a vest of their own */
const TITLE_VEST: Record<string, string> = { SRE: '#6f48b8' }
const BACK_TEXT: Record<StaffRole, string> = {
  network_engineer: 'NETWORK', electrician: 'ELECTRICAL', cooling_specialist: 'COOLING', security_officer: 'SECURITY',
}

/** Drawn in w by h units; scale shrinks the canvas, as phones do for cloth */
function canvas(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, scale = 1) {
  const el = document.createElement('canvas')
  el.width = Math.round(w * scale)
  el.height = Math.round(h * scale)
  const c = el.getContext('2d')
  if (c && scale !== 1) c.scale(scale, scale)
  if (c) draw(c)
  const tex = new THREE.CanvasTexture(el)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

/** What the floor's devices can show: the state of the hall, kept up to date by the scene */
export interface ScreenData {
  racks: { id: string; col: number; row: number; heat: number; kw: number; on: boolean }[]
  spines: { id: string; up: boolean }[]
  downLinks: number
  flapping: number
  fire: string | null
}

export const NO_SCREEN: ScreenData = { racks: [], spines: [], downLinks: 0, flapping: 0, fire: null }

const HEAT_RAMP = ['#2b59c3', '#2fa7c9', '#39e07f', '#e7d23a', '#f08a2e', '#e2382c']
/** Rack inlet temperature, as a place on the ramp from cool to throttling */
const heatShade = (heat: number) => HEAT_RAMP[Math.max(0, Math.min(5, Math.floor((heat - 22) / 12)))]

/**
 * What each trade keeps open: rack power, a thermal map of the floor, camera feeds, or a terminal on a
 * laptop. Someone on an incident has it up in red at the top, with the faulty equipment picked out.
 */
function drawScreen(c: CanvasRenderingContext2D, w: number, h: number, kind: StaffRole | 'laptop', data: ScreenData, duty: string | null) {
  c.fillStyle = '#0d1b26'
  c.fillRect(0, 0, w, h)
  const header = (title: string, color: string) => {
    c.fillStyle = duty ? '#b3261e' : color
    c.fillRect(0, 0, w, 24)
    c.fillStyle = '#ffffff'
    c.font = 'bold 13px sans-serif'
    c.fillText(duty ? `FAULT  ${duty.toUpperCase()}` : title, 8, 16)
  }
  if (kind === 'laptop') {
    c.fillStyle = duty ? '#5a1814' : '#1f3440'
    c.fillRect(0, 0, w, 18)
    c.fillStyle = '#cfe3ee'
    c.font = 'bold 11px monospace'
    c.fillText(duty ? `ssh ${duty}   tmux 0:triage` : 'ssh spine-01   tmux 0:bgp', 6, 13)
    const spines = data.spines.slice(0, 5)
    const down = data.spines.find((sp) => !sp.up)
    const lines: [string, string][] = [
      ['#8fd18f', '$ show bgp summary'], ['#cfd8dc', 'Neighbor     State    Pfx'],
      ...spines.map((sp): [string, string] => [sp.up ? '#cfd8dc' : '#ffcf6a', `${sp.id.padEnd(12)} ${sp.up ? 'Estab   412' : 'Active    0'}`]),
      ['#8fd18f', `$ ping ${down?.id ?? spines[0]?.id ?? 'spine-1'} -c 3`],
      down ? ['#ff8a80', 'Request timeout'] : ['#cfd8dc', '3 packets, 0% loss'],
    ]
    if (data.downLinks || data.flapping) lines.push(['#ffcf6a', `IB: ${data.downLinks} down, ${data.flapping} flapping`])
    lines.push(['#8fd18f', '$ \u2588'])
    c.font = '12px monospace'
    lines.slice(0, 10).forEach(([color, text], i) => { c.fillStyle = color; c.fillText(text, 6, 36 + i * 17) })
    return
  }
  if (kind === 'electrician') {
    header('POWER  TOP RACKS', '#9a6a00')
    const busiest = [...data.racks].sort((a, b) => (b.id === duty ? 1 : 0) - (a.id === duty ? 1 : 0) || b.kw - a.kw).slice(0, 8)
    const most = Math.max(1.8, ...busiest.map((r) => r.kw))
    busiest.forEach((r, i) => {
      const y = 40 + i * 26
      const load = r.on ? r.kw / most : 0
      c.fillStyle = r.id === duty ? '#ff8a80' : '#8fb9d3'
      c.font = '10px sans-serif'
      c.fillText(r.id.replace('cab-', 'C'), 6, y + 11)
      c.fillStyle = '#1d2f3b'
      c.fillRect(42, y, w - 92, 14)
      c.fillStyle = !r.on ? '#55606a' : load > 0.85 ? '#ff6a5a' : load > 0.7 ? '#ffc04a' : '#39e07f'
      c.fillRect(42, y, (w - 92) * Math.max(0.03, load), 14)
      c.fillStyle = '#d6efff'
      c.fillText(r.on ? `${r.kw.toFixed(1)}kW` : 'OFF', w - 46, y + 11)
    })
    if (!busiest.length) { c.fillStyle = '#8fb9d3'; c.fillText('No racks on this floor', 10, 50) }
    return
  }
  if (kind === 'cooling_specialist') {
    header('THERMAL  FLOOR', '#1f6f80')
    const cols = Math.max(1, ...data.racks.map((r) => r.col + 1))
    const rows = Math.max(1, ...data.racks.map((r) => r.row + 1))
    const cell = Math.min((w - 16) / cols, (h - 70) / rows)
    for (const r of data.racks) {
      const [x, y] = [8 + r.col * cell, 32 + r.row * cell]
      c.fillStyle = r.on ? heatShade(r.heat) : '#3a4148'
      c.fillRect(x, y, cell - 2, cell - 2)
      if (r.id === duty || r.id === data.fire) {
        c.strokeStyle = '#ffffff'
        c.lineWidth = 2
        c.strokeRect(x + 1, y + 1, cell - 4, cell - 4)
      }
    }
    const g = c.createLinearGradient(10, 0, w - 10, 0)
    HEAT_RAMP.forEach((color, i) => g.addColorStop(i / 5, color))
    c.fillStyle = g
    c.fillRect(10, h - 26, w - 20, 10)
    const hottest = Math.max(0, ...data.racks.map((r) => r.heat))
    c.fillStyle = '#d6efff'
    c.font = '10px sans-serif'
    c.fillText(`max ${Math.round(hottest)}\u00b0C`, 10, h - 32)
    return
  }
  if (kind === 'security_officer') {
    header(data.fire ? `ALARM  FIRE ${data.fire.toUpperCase()}` : 'CCTV  4 CAMERAS', data.fire ? '#b3261e' : '#7a2323')
    for (let i = 0; i < 4; i++) {
      const [x, y] = [8 + (i % 2) * 90, 32 + Math.floor(i / 2) * 112]
      c.fillStyle = data.fire && i === 0 ? '#4a2a20' : '#2a3238'
      c.fillRect(x, y, 86, 104)
      // A corridor in perspective: floor, walls and a far doorway
      c.strokeStyle = '#5d6a72'
      c.lineWidth = 2
      c.beginPath()
      for (const [x0, y0, x1, y1] of [[0, 104, 30, 50], [86, 104, 56, 50], [30, 50, 56, 50], [30, 50, 30, 12], [56, 50, 56, 12]]) { c.moveTo(x + x0, y + y0); c.lineTo(x + x1, y + y1) }
      c.stroke()
      c.fillStyle = '#e2382c'
      c.beginPath()
      c.arc(x + 76, y + 9, 4, 0, 7)
      c.fill()
      c.fillStyle = '#c9d3d8'
      c.font = '10px monospace'
      c.fillText(`CAM ${i + 1}`, x + 4, y + 12)
    }
    return
  }
  header('PORTS  SPINES', '#2d62a8')
  const ports = Math.max(8, data.spines.length * 8)
  for (let i = 0; i < Math.min(96, ports); i++) {
    const spine = data.spines[Math.floor(i / 8)]
    const [r, k] = [Math.floor(i / 8), i % 8]
    c.fillStyle = spine && !spine.up ? '#ff6a5a' : (i * 7) % 23 === 5 && data.flapping ? '#ffc04a' : '#39e07f'
    c.fillRect(12 + k * 22, 36 + r * 18, 16, 12)
  }
}

/** Work vest unrolled: the zip is at both edges, the back is in the middle */
function vestTexture(color: string, backText: string) {
  return canvas(1024, 512, (c) => {
    c.fillStyle = color
    c.fillRect(0, 0, 1024, 512)
    for (let i = 0; i < 2600; i++) {
      c.fillStyle = i % 2 ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.025)'
      c.fillRect((i * 397) % 1024, (i * 211) % 512, 3, 1)
    }
    c.fillStyle = '#cfd4d6'
    for (const y of [300, 410]) c.fillRect(0, y, 1024, 34)
    for (const x of [110, 880, 370, 620]) c.fillRect(x, 0, 34, 300)
    c.fillStyle = 'rgba(0,0,0,0.28)'
    for (const x of [100, 840]) c.fillRect(x, 190, 90, 4)
    c.fillStyle = '#23282c'
    c.fillRect(0, 0, 7, 512)
    c.fillRect(1017, 0, 7, 512)
    c.fillStyle = '#f2f4f5'
    c.font = 'bold 40px sans-serif'
    c.textAlign = 'center'
    c.fillText(backText, 512, 230, 200)
  }, textureDetail())
}

/** Upper edge of a beard by angle from the front: below the lips, around the mouth, over the cheek, up to the ear */
const bump = (dx: number, dy: number, size: number) => Math.exp(-(dx * dx + dy * dy) / (2 * size * size))
const clamp01 = (x: number) => Math.min(1, Math.max(0, x))

/** Eye sockets under a brow, cheekbones, a jaw narrowing to the chin, temples and the back of the skull */
function faceSculpt(face: StaffLook['face']): Sculpt {
  const jawTaper = face === 'square' ? 0.03 : face === 'soft' ? 0.06 : 0.08
  return (v) => {
    const front = clamp01(v.z / 0.075)
    const back = clamp01(-v.z / 0.075)
    let dx = 0
    let dz = 0
    for (const s of [-1, 1]) {
      dz -= 0.0035 * front * bump(v.x - s * 0.03, v.y - 1.656, 0.0125)
      const side = clamp01((s * v.x) / 0.05)
      dx += s * 0.0035 * side * bump(v.x - s * 0.054, v.y - 1.63, 0.015)
      dx -= s * 0.0015 * side * bump(v.x - s * 0.056, v.y - 1.596, 0.012)
      dx -= s * 0.002 * bump(v.x - s * 0.071, v.y - 1.684, 0.014)
    }
    // The brow carries across above the eyes; the bridge of the nose stays proud between them
    dz += 0.0028 * front * Math.exp(-(((v.y - 1.677) / 0.0075) ** 2)) * clamp01(1 - Math.abs(v.x) / 0.06)
    dz += 0.0025 * front * bump(v.x, v.y - 1.655, 0.007)
    dz += 0.0035 * front * bump(v.x, v.y - 1.55, 0.011)
    dz -= 0.003 * back * Math.exp(-(((v.y - 1.7) / 0.03) ** 2))
    // Below the cheekbones the face narrows towards the chin, at the front more than the back
    const low = clamp01((1.625 - v.y) / 0.075)
    v.x = v.x * (1 - jawTaper * low * front) + dx
    v.z += dz
  }
}

/** Points along a smooth curve through the given ones */
function curve(points: THREE.Vector3[], count: number) {
  return new THREE.CatmullRomCurve3(points).getPoints(count - 1)
}

/** A rounded tube along a path, thinning to the radii given, with domed ends */
function sweep(path: THREE.Vector3[], radius: (t: number) => number, sides = 10): THREE.BufferGeometry {
  const position: number[] = []
  const index: number[] = []
  const tangent = new THREE.Vector3()
  const n1 = new THREE.Vector3()
  const n2 = new THREE.Vector3()
  const p = new THREE.Vector3()
  path.forEach((c, i) => {
    tangent.copy(path[Math.min(i + 1, path.length - 1)]).sub(path[Math.max(i - 1, 0)]).normalize()
    if (i === 0) n1.set(1, 0, 0)
    n1.addScaledVector(tangent, -n1.dot(tangent)).normalize()
    n2.crossVectors(tangent, n1)
    const r = radius(i / (path.length - 1))
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2
      p.copy(c).addScaledVector(n1, Math.cos(a) * r).addScaledVector(n2, Math.sin(a) * r)
      position.push(p.x, p.y, p.z)
      if (i === 0) continue
      const at = i * sides + k
      const next = i * sides + ((k + 1) % sides)
      index.push(at - sides, next - sides, at, next - sides, next, at)
    }
  })
  for (const end of [0, path.length - 1]) {
    const dir = path[end === 0 ? 0 : end].clone().sub(path[end === 0 ? 1 : end - 1]).normalize()
    const tip = path[end].clone().addScaledVector(dir, radius(end ? 1 : 0) * 0.8)
    const center = position.length / 3
    position.push(tip.x, tip.y, tip.z)
    for (let k = 0; k < sides; k++) {
      const [a, b] = [end * sides + k, end * sides + ((k + 1) % sides)]
      index.push(...(end ? [a, b, center] : [b, a, center]))
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((position.length / 3) * 2).fill(0), 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

/** A relaxed hand hanging from the wrist at y = -0.24: palm, four fingers curling a little towards `palm` (+1 or -1 in x), and a thumb in front */
function handFor(palm: 1 | -1): THREE.BufferGeometry {
  const V = (x: number, y: number, z: number) => new THREE.Vector3(palm * x, y, z)
  const parts = [loft([[-0.335, 0.013, 0.036, 0.002], [-0.31, 0.016, 0.04, 0.002], [-0.28, 0.017, 0.037], [-0.255, 0.019, 0.031], [-0.235, 0.022, 0.026]], 16, 3)]
  // Index to little finger, front to back: each a little shorter and closer to the next
  ;[[0.026, 0.074], [0.009, 0.082], [-0.008, 0.078], [-0.025, 0.064]].forEach(([z, len], i) => {
    const r = 0.0088 - i * 0.0006
    const knuckle = -0.322
    const path = curve([V(0.001, knuckle, z), V(0.005, knuckle - len * 0.4, z * 1.02), V(0.012, knuckle - len * 0.75, z * 1.03), V(0.022, knuckle - len, z)], 9)
    parts.push(sweep(path, (t) => r * (1 - t * 0.28), 8))
  })
  const thumb = curve([V(0.004, -0.255, 0.024), V(0.011, -0.288, 0.043), V(0.019, -0.322, 0.05), V(0.025, -0.346, 0.046)], 9)
  parts.push(sweep(thumb, (t) => 0.0125 - t * 0.005, 8))
  const merged = mergeGeometries(parts)
  for (const g of parts) g.dispose()
  return merged
}

const BEARD_EDGE = [[0, 1.576], [0.2, 1.577], [0.42, 1.604], [0.6, 1.602], [0.9, 1.596], [1.2, 1.618], [1.45, 1.66], [1.75, 1.665]]

const between = (points: readonly (readonly (number | undefined)[])[], at: number, column: number) => {
  const i = Math.max(1, points.findIndex((q) => (q[0] ?? 0) >= at))
  const [a, b] = [points[i - 1], points[i]]
  const [from, to] = [a[0] ?? 0, b[0] ?? 0]
  const t = Math.min(1, Math.max(0, (at - from) / (to - from)))
  return (a[column] ?? 0) + ((b[column] ?? 0) - (a[column] ?? 0)) * t
}

/** A beard that hugs the given head and thins out at its edge; `drop` grows it below the chin */
function beardFor(sections: Ring[], drop = 0, shape?: Sculpt): THREE.BufferGeometry {
  const head = smooth(sections)
  const [across, up] = [44, drop ? 14 : 10]
  const jaw = head[0][0]
  const chin = jaw - 0.008 - drop
  const position: number[] = []
  const uv: number[] = []
  const index: number[] = []
  for (let j = 0; j <= up; j++) {
    for (let i = 0; i <= across; i++) {
      const a = (i / across - 0.5) * 3.5
      const t = j / up
      const y = chin + (between(BEARD_EDGE, Math.abs(a), 1) - chin) * t
      const at = Math.max(head[0][0], y)
      const grow = (drop ? 0.012 : 0.009) * Math.sqrt(1 - t) * Math.min(1, (1.75 - Math.abs(a)) * 4) + 0.0006
      // Below the jaw it narrows to a rounded point and hangs forward, clear of the neck
      const hang = drop ? Math.max(0, (jaw - y) / (jaw - chin)) : 0
      // The first row gathers under the chin to close the shape
      const size = j === 0 ? 0.3 : 1
      const narrow = 1 - hang * 0.45
      const v = new THREE.Vector3(Math.sin(a) * (between(head, at, 1) + grow) * size * narrow, y, Math.cos(a) * (between(head, at, 2) + grow) * size + between(head, at, 3) + hang * 0.014)
      // Shaped as the face under it is, so it still hugs the jaw and chin
      shape?.(v)
      position.push(v.x, v.y, v.z)
      uv.push(i / across, t)
      if (j === 0 || i === across) continue
      const n = j * (across + 1) + i
      const below = n - across - 1
      index.push(below, below + 1, n, below + 1, n + 1, n)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

/** Tight curls all over the scalp, leaving the face clear */
function curls(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const count = 130
  for (let i = 0; i < count; i++) {
    const y = 1 - (2 * (i + 0.5)) / count
    const a = i * 2.39996
    const r = Math.sqrt(1 - y * y)
    const z = Math.sin(a) * r
    if (y < -0.55 || (z > 0.15 && y < 0.42) || (z > -0.15 && y < -0.1)) continue
    const curl = new THREE.SphereGeometry(0.019 + (i % 3) * 0.003, 7, 5)
    curl.translate(Math.cos(a) * r * 0.079, 1.69 + y * 0.094, -0.012 + z * 0.094)
    parts.push(curl)
  }
  const merged = mergeGeometries(parts)
  for (const p of parts) p.dispose()
  return merged
}

/** Width and depth of the body and limbs for each build, as multiples */
const BUILDS: Record<StaffLook['build'], { trunk: number; arm: number; leg: number }> = {
  slim: { trunk: 0.9, arm: 0.86, leg: 0.88 },
  average: { trunk: 1, arm: 1, leg: 1 },
  broad: { trunk: 1.1, arm: 1.16, leg: 1.06 },
  muscular: { trunk: 1, arm: 1.36, leg: 1.12 },
  heavy: { trunk: 1.02, arm: 1.16, leg: 1.12 },
}

export interface Person {
  group: THREE.Group
  /** Advances the pose. `stride` is the walk phase in radians. */
  pose: (dt: number, activity: Activity, stride: number, speed?: number) => void
  /** Redraws the tablet or laptop screen; `duty` is the equipment they are called out to, if any */
  screen: (data: ScreenData, duty: string | null) => void
  /** The joints, for a pose of one's own */
  rig: { waist: THREE.Object3D; head: THREE.Object3D; legs: { hip: THREE.Object3D; knee: THREE.Object3D }[]; arms: { shoulder: THREE.Object3D; elbow: THREE.Object3D; hand: THREE.Object3D }[] }
  /** Frees this person's own screen */
  dispose: () => void
}

/** Geometry and materials shared by everyone in one scene */
export class PersonKit {
  private shapes = Object.fromEntries(Object.entries(SHAPES).map(([k, rings]) => [k, loft(rings)])) as Record<keyof typeof SHAPES, THREE.BufferGeometry>
  private ball = new THREE.SphereGeometry(0.5, 16, 12)
  private box = new THREE.BoxGeometry(1, 1, 1)
  private plane = new THREE.PlaneGeometry(1, 1)
  private curly = curls()
  // Heads have twice the sides and more rings than the body, for the detail of a face
  private heads = this.perFace((face) => loft(HEAD_RINGS[face], 40, 5, faceSculpt(face)))
  private beards = this.perFace((face) => beardFor(HEAD_RINGS[face], 0, faceSculpt(face)))
  private longBeards = this.perFace((face) => beardFor(HEAD_RINGS[face], 0.045, faceSculpt(face)))
  private hands = { left: handFor(1), right: handFor(-1) }
  private band = new THREE.TorusGeometry(0.086, 0.005, 8, 28, Math.PI)
  private materials = new Map<string, THREE.Material>()
  private textures: THREE.Texture[] = []

  private perFace(make: (face: StaffLook['face']) => THREE.BufferGeometry) {
    return { soft: make('soft'), oval: make('oval'), square: make('square') }
  }
  /** With reduced motion asked for, bodies bob and sway far less */
  calm = false

  dispose() {
    for (const g of [...Object.values(this.shapes), this.ball, this.box, this.plane, this.curly, this.band, ...Object.values(this.heads), ...Object.values(this.hands), ...Object.values(this.beards), ...Object.values(this.longBeards)]) g.dispose()
    for (const m of this.materials.values()) m.dispose()
    for (const t of this.textures) t.dispose()
  }

  private material(key: string, make: () => THREE.Material): THREE.Material {
    const known = this.materials.get(key)
    if (known) return known
    const made = make()
    this.materials.set(key, made)
    return made
  }

  private cloth(color: string, roughness = 0.9) {
    return this.material(`${color}:${roughness}`, () => new THREE.MeshStandardMaterial({ color, roughness }))
  }

  private texture(tex: THREE.Texture) {
    this.textures.push(tex)
    return tex
  }

  /** Hair with fine strands running along it */
  private strands(color: string) {
    return this.material(`hair:${color}`, () => new THREE.MeshStandardMaterial({
      color, roughness: 0.72, map: this.texture(canvas(256, 64, (c) => {
        c.fillStyle = '#fff'
        c.fillRect(0, 0, 256, 64)
        for (let i = 0; i < 256; i++) {
          c.fillStyle = `rgba(0,0,0,${((i * 73) % 17) / 45})`
          c.fillRect((i * 37) % 256, 0, 1, 64)
        }
      })),
    }))
  }

  /** Someone off duty at a desk, facing +z with their hands on a keyboard. `type` moves the hands; the origin is where a standing person's feet would be */
  atDesk(id: string, given: Partial<StaffLook>): { group: THREE.Group; type: (seconds: number) => void } {
    const { group, rig } = this.create({ id, role: 'network_engineer', look: { headwear: 'none', ...given } } as TechInput, true)
    rig.waist.rotation.x = 0.1
    rig.head.rotation.x = 0.2
    for (const { hip, knee } of rig.legs) {
      hip.rotation.x = -1.4
      knee.rotation.x = 1.36
    }
    rig.legs[1].knee.rotation.x = 1.62
    rig.arms.forEach(({ shoulder, elbow, hand }, i) => {
      const s = i ? 1 : -1
      shoulder.rotation.order = 'YXZ'
      shoulder.rotation.set(-0.42, -s * 0.34, s * 0.1)
      elbow.rotation.x = -1.12
      // Palms down
      hand.rotation.y = -s * 1.45
    })
    return {
      group,
      type: (seconds) => rig.arms.forEach(({ elbow, hand }, i) => {
        elbow.rotation.x = -1.12 + Math.sin(seconds * 9 + i * 2.1) * 0.012
        hand.rotation.x = Math.sin(seconds * 13 + i * 1.7) * 0.03
      }),
    }
  }

  /** The same person always gets the same appearance. `offDuty` leaves off the vest, badge, radio and tools */
  create({ id, role, title, look: given }: TechInput, offDuty = false): Person {
    const look = lookFor(id, role, given)
    const feminine = look.figure === 'feminine'
    const build = BUILDS[look.build]
    const trunk = build.trunk
    const arm = build.arm * (feminine ? 0.86 : 1)
    const backText = title?.toUpperCase() ?? BACK_TEXT[role]
    const vestColor = TITLE_VEST[title ?? ''] ?? VEST[role]
    const skin = this.cloth(look.skin, 0.62)
    const hair = this.strands(look.hairColor)
    const shirt = this.cloth(look.shirt)
    const trousers = this.cloth(look.trousers)
    const shoes = this.cloth(look.shoes, 0.6)
    const black = this.cloth('#15171a', 0.6)
    const vest = offDuty ? shirt : this.material(`vest:${vestColor}:${backText}`, () => new THREE.MeshStandardMaterial({ map: this.texture(vestTexture(vestColor, backText)), roughness: 0.78 }))
    const contact = this.material('contact', () => new THREE.MeshBasicMaterial({
      transparent: true, depthWrite: false, map: this.texture(canvas(128, 128, (c) => {
        const g = c.createRadialGradient(64, 64, 6, 64, 64, 62)
        g.addColorStop(0, 'rgba(0,0,0,0.5)')
        g.addColorStop(1, 'rgba(0,0,0,0)')
        c.fillStyle = g
        c.fillRect(0, 0, 128, 128)
      })),
    }))

    const group = new THREE.Group()
    const body = new THREE.Group()
    // The upper body bends at the waist
    const waist = new THREE.Group()
    waist.position.y = 1
    const upper = new THREE.Group()
    upper.position.y = -1
    const head = new THREE.Group()
    // The head nods about the base of the skull
    head.position.y = 1.54
    group.add(body)
    body.add(waist)
    waist.add(upper)
    upper.add(head)
    const add = (parent: THREE.Object3D, geometry: THREE.BufferGeometry, mat: THREE.Material, pos = [0, 0, 0], size = [1, 1, 1]) => {
      const mesh = new THREE.Mesh(geometry, mat)
      mesh.position.set(pos[0], pos[1], pos[2])
      mesh.scale.set(size[0], size[1], size[2])
      parent.add(mesh)
      return mesh
    }
    const S = this.shapes
    const onHead = (g: THREE.BufferGeometry, mat: THREE.Material, pos = [0, 0, 0], size = [1, 1, 1]) => add(head, g, mat, [pos[0], pos[1] - 1.54, pos[2]], size)

    const heavy = look.build === 'heavy' && !feminine
    const muscular = look.build === 'muscular' && !feminine
    const wide = [trunk, 1, trunk]
    const hips = heavy ? 1.12 : trunk
    add(body, feminine ? S.pelvisFeminine : S.pelvis, trousers, [0, 0, 0], [hips, 1, hips])
    add(body, S.belt, black, [0, 0, 0], [hips, 1, hips])
    add(upper, feminine ? S.torsoFeminine : heavy ? S.torsoHeavy : muscular ? S.torsoMuscular : S.torso, shirt, [0, 0, 0], wide)
    if (!offDuty) add(upper, feminine ? S.vestFeminine : heavy ? S.vestHeavy : muscular ? S.vestMuscular : S.vest, vest, [0, 0, 0], wide)
    add(upper, S.neck, skin, [0, 0, 0], feminine ? [0.84, 1, 0.88] : muscular ? [1.25, 1, 1.16] : [Math.max(1, trunk), 1, 1])
    // Radio on the belt, ID badge on the chest
    const chest = (feminine ? 0.15 : heavy ? 0.178 : muscular ? 0.172 : 0.139) * trunk
    if (!offDuty) add(body, this.box, black, [0.165 * hips, 1, 0.02], [0.035, 0.11, 0.055])
    const badge = new THREE.Group()
    badge.position.set(0.075, 1.27, chest)
    badge.rotation.y = 0.2
    if (!offDuty) upper.add(badge)
    add(badge, this.box, this.cloth('#eef1f2', 0.5), [0, 0, 0], [0.054, 0.08, 0.004])
    add(badge, this.box, this.cloth('#2d62a8', 0.5), [0, 0.027, 0.003], [0.054, 0.02, 0.003])

    onHead(this.heads[look.face], skin)
    onHead(S.nose, skin, [0, feminine ? 0.163 : 0, 0], feminine ? [0.85, 0.9, 1] : [1, 1, 1])
    const lips = this.material(`lips:${look.skin}:${feminine}`, () => new THREE.MeshStandardMaterial({
      color: new THREE.Color(look.skin).multiply(new THREE.Color(feminine ? '#e08a86' : '#c9b0aa')), roughness: 0.5,
    }))
    onHead(this.ball, lips, [0, 1.589, 0.091], feminine ? [0.04, 0.013, 0.014] : [0.042, 0.009, 0.013])
    if (look.beard === 'full') onHead(this.beards[look.face], hair)
    if (look.beard === 'long') onHead(this.longBeards[look.face], hair)
    if (look.beard !== 'none') onHead(this.ball, hair, [0, 1.604, 0.0965], [0.056, 0.012, 0.016])
    for (const s of [-1, 1]) {
      onHead(this.ball, skin, [s * 0.074, 1.645, -0.002], [0.014, 0.05, 0.03])
      // Eyes, lids and brows follow the curve of the face
      const eye = [
        onHead(this.ball, this.cloth('#d9d4cb', 0.4), [s * 0.029, 1.656, 0.0865], [0.024, 0.009, 0.011]),
        onHead(this.ball, this.cloth('#1d1410', 0.3), [s * 0.0285, 1.656, 0.09], [0.0095, 0.009, 0.006]),
        onHead(this.ball, skin, [s * 0.029, 1.6615, 0.0865], [0.029, 0.008, 0.015]),
        onHead(this.ball, hair, [s * 0.031, 1.675, 0.0875], [0.034, feminine ? 0.004 : 0.0065, 0.009]),
      ]
      if (feminine) eye.push(onHead(this.ball, black, [s * 0.0295, 1.6595, 0.0885], [0.028, 0.003, 0.012]))
      for (const part of eye) part.rotation.y = s * 0.45
    }

    const hat = look.headwear === 'cap' || look.headwear === 'hardhat'
    if (look.hair === 'long') onHead(S.hairLong, hair, [0, hat ? -0.012 : 0, 0])
    else if (look.hair === 'buzz' || (hat && look.hair !== 'bald')) onHead(S.hairBuzz, hair)
    else if (look.hair === 'curly') onHead(this.curly, hair)
    else if (look.hair !== 'bald') onHead(S.hairShort, hair)
    if (look.hair === 'quiff' && !hat) onHead(S.quiff, hair)
    if (look.hair === 'ponytail') onHead(S.ponytail, hair)
    if (look.hair === 'bun') onHead(this.ball, hair, hat ? [0, 1.65, -0.122] : [0, 1.79, -0.055], [0.092, 0.078, 0.088])
    if (look.headwear === 'cap') {
      onHead(S.cap, black)
      onHead(S.brim, black)
    } else if (look.headwear === 'hardhat') onHead(S.hardhat, this.cloth('#e9ebec', 0.35))
    else if (look.headwear === 'headset') {
      onHead(this.band, black, [0, 1.65, -0.004], [1, 1.5, 1.6])
      for (const s of [-1, 1]) onHead(this.ball, black, [s * 0.084, 1.645, -0.002], [0.028, 0.066, 0.056])
      const boom = onHead(this.box, black, [-0.07, 1.603, 0.052], [0.004, 0.004, 0.1])
      boom.rotation.set(0.3, 0.35, 0)
      onHead(this.ball, black, [-0.05, 1.588, 0.098], [0.013, 0.011, 0.016])
    }
    if (look.glasses) {
      for (const s of [-1, 1]) {
        onHead(this.box, black, [s * 0.031, 1.669, 0.104], [0.046, 0.005, 0.004])
        onHead(this.box, black, [s * 0.031, 1.643, 0.103], [0.04, 0.003, 0.004])
        onHead(this.box, black, [s * 0.055, 1.657, 0.1], [0.004, 0.028, 0.005])
        onHead(this.box, black, [s * 0.073, 1.665, 0.05], [0.004, 0.005, 0.1])
      }
      onHead(this.box, black, [0, 1.664, 0.107], [0.02, 0.004, 0.004])
    }

    const joint = (parent: THREE.Object3D, x: number, y: number) => {
      const pivot = new THREE.Group()
      pivot.position.set(x, y, 0)
      parent.add(pivot)
      return pivot
    }
    const legs = [-1, 1].map((s) => {
      const hip = joint(body, s * 0.085 * hips, 0.91)
      add(hip, S.thigh, trousers, [0, 0, 0], [build.leg, 1, build.leg])
      const knee = joint(hip, 0, -0.45)
      // A rounded kneecap where thigh and shin meet, so a bent knee has no gap or crease
      add(knee, this.ball, trousers, [0, 0.004, 0.004], [0.108 * build.leg, 0.1, 0.118 * build.leg])
      add(knee, S.shin, trousers, [0, 0, 0], [build.leg, 1, build.leg])
      add(knee, S.shoe, shoes, [0, 0, 0], feminine ? [0.9, 1, 0.92] : [1, 1, 1])
      return { hip, knee }
    })
    const arms = [-1, 1].map((s) => {
      const shoulder = joint(upper, s * (feminine ? 0.167 : muscular ? 0.226 : 0.192) * trunk, 1.4)
      shoulder.rotation.z = s * (heavy ? 0.16 : muscular ? 0.13 : 0.08)
      shoulder.userData.rest = shoulder.rotation.z
      add(shoulder, S.upperArm, shirt, [0, 0, 0], [arm, 1, arm])
      const elbow = joint(shoulder, 0, -0.28)
      const cuff = look.longSleeves ? 1.14 : 1
      add(elbow, S.forearm, look.longSleeves ? shirt : skin, [0, 0, 0], [arm * cuff, 1, arm * cuff])
      // The palm turns in towards the body
      const hand = add(elbow, s < 0 ? this.hands.left : this.hands.right, skin)
      return { shoulder, elbow, hand }
    })
    // Network engineers carry an open laptop on the forearm; everyone else a tablet with their trade's app
    const laptop = role === 'network_engineer'
    // Each person's screen is their own, since it can show their own callout
    const [screenW, screenH] = laptop ? [320, 200] : [192, 264]
    const screenTex = canvas(screenW, screenH, (c) => drawScreen(c, screenW, screenH, laptop ? 'laptop' : role, NO_SCREEN, null))
    const screenMat = new THREE.MeshBasicMaterial({ map: screenTex })
    const tablet = new THREE.Group()
    tablet.position.set(0, -0.4, 0.03)
    const lid = new THREE.Group()
    if (laptop) {
      const shell = this.cloth('#2b2f33', 0.45)
      add(tablet, this.box, shell, [0, -0.05, 0], [0.3, 0.21, 0.016])
      add(tablet, this.plane, this.cloth('#121416', 0.7), [0, -0.085, 0.0085], [0.26, 0.11, 1])
      add(tablet, this.plane, this.cloth('#3a3f44', 0.5), [0, 0.02, 0.0085], [0.09, 0.05, 1])
      // The lid hinges at the far edge and opens up towards the face
      lid.position.set(0, -0.155, 0.008)
      tablet.add(lid)
      add(lid, this.box, shell, [0, 0.105, 0.0045], [0.3, 0.2, 0.008])
      const display = add(lid, this.plane, screenMat, [0, 0.105, 0.0003], [0.27, 0.17, 1])
      display.rotation.y = Math.PI
    } else {
      add(tablet, this.box, black, [0, 0, 0], [0.18, 0.25, 0.009])
      const display = add(tablet, this.plane, screenMat, [0, 0, 0.0055], [0.16, 0.22, 1])
      // The top of the screen is the far edge, away from the hand
      display.rotation.z = Math.PI
    }
    if (!offDuty) arms[0].elbow.add(tablet)

    // The trade's own tool, in the other hand: a clamp meter, a thermal camera or a radio
    const tool = new THREE.Group()
    tool.position.set(0, -0.3, 0.02)
    arms[1].elbow.add(tool)
    const toolPose: Pose | null = role === 'electrician' ? 'kneeling' : role === 'cooling_specialist' ? 'scanning' : role === 'security_officer' ? 'radio' : null
    if (role === 'electrician') {
      add(tool, this.box, this.cloth('#f2c200', 0.5), [0, -0.07, 0], [0.065, 0.15, 0.034])
      add(tool, this.box, this.material('meter', () => new THREE.MeshBasicMaterial({ color: '#9fd8b0' })), [0, -0.05, 0.018], [0.044, 0.036, 0.002])
      for (const x of [-0.02, 0.02]) add(tool, this.box, black, [x, -0.17, 0], [0.018, 0.06, 0.03])
    } else if (role === 'cooling_specialist') {
      add(tool, this.box, black, [0, -0.02, 0], [0.034, 0.09, 0.04])
      add(tool, this.box, this.cloth('#3a3f44', 0.5), [0, -0.1, 0.03], [0.064, 0.12, 0.06])
      add(tool, this.box, this.cloth('#e8742a', 0.5), [0, -0.1, 0.061], [0.066, 0.03, 0.004])
      add(tool, this.ball, black, [0, -0.16, 0.03], [0.04, 0.012, 0.04])
    } else if (role === 'security_officer') {
      add(tool, this.box, black, [0, -0.05, 0], [0.05, 0.11, 0.03])
      add(tool, this.box, black, [0.012, -0.14, 0], [0.008, 0.07, 0.008])
    }
    tool.visible = false

    const shadow = add(group, this.plane, contact, [0, 0.014, 0], [0.75, 0.62, 1])
    shadow.rotation.x = -Math.PI / 2
    shadow.visible = !offDuty
    group.scale.setScalar(look.height)

    // Out of step with everyone else, but the same every time for the same person
    let clock = [...id].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 9973, 7) / 997.3
    // Each frame's pose as one list of numbers, so the last pose shown can fade into the next activity's
    const joints = [
      ...legs.flatMap(({ hip, knee }) => [[hip, 'x'], [knee, 'x']] as const),
      [arms[0].shoulder, 'x'], [arms[0].elbow, 'x'], [arms[0].shoulder, 'y'],
      [arms[1].shoulder, 'x'], [arms[1].elbow, 'x'], [arms[1].shoulder, 'y'], [arms[1].shoulder, 'z'],
      [tablet, 'y'], [tablet, 'x'], [lid, 'x'], [head, 'x'], [head, 'y'], [waist, 'x'], [upper, 'y'], [body, 'y'], [body, 'z'],
    ] as const
    const BODY = joints.length
    const goal = new Array<number>(BODY + 3).fill(0)
    const shown = new Array<number>(BODY + 3).fill(0)
    let from: number[] | null = null
    let current: Activity | null = null
    let leaving: Activity | null = null
    let since = 0
    let blend = 0.3
    let amp = 1
    const smoothstep = (t: number) => t * t * (3 - 2 * t)
    /** 0 to 1 as `x` passes from `a` to `b`, eased at both ends */
    const ramp = (x: number, a: number, b: number) => smoothstep(Math.min(1, Math.max(0, (x - a) / (b - a))))
    const mix = (a: number, b: number, t: number) => a + (b - a) * t

    /** Where every joint should be for an activity right now */
    const target = (activity: Activity, stride: number) => {
      const sway = (pace: number, size: number) => Math.sin(clock * pace) * size
      const jogging = activity === 'jogging'
      const walking = activity === 'walking' || jogging
      const kneel = activity === 'kneeling'
      // Bob, sway and head turns, scaled right down when reduced motion is asked for
      const motion = this.calm ? 0.35 : 1
      legs.forEach((_, i) => {
        const phase = stride + i * Math.PI
        // Kneeling: one knee on the floor, the other foot planted in front
        goal[i * 2] = jogging ? -Math.sin(phase) * 0.55 - 0.12 : walking ? -Math.sin(phase) * 0.42 * amp - 0.06 : kneel ? (i === 0 ? 0.05 : -1.45) : 0
        // Swinging forward the knee folds; landing it gives a little to take the weight
        // Jogging, the trailing foot kicks up high behind
        goal[i * 2 + 1] = jogging ? 0.3 + Math.max(0, Math.cos(phase)) * 1.25 : walking ? 0.08 + Math.max(0, Math.cos(phase)) * 0.85 * amp + Math.max(0, -Math.cos(phase)) * Math.max(0, Math.sin(phase)) * 0.16 : kneel ? (i === 0 ? 1.55 : 1.4) : 0.02
      })
      const swing = Math.sin(stride)
      // Left arm, right arm (shoulder forward, elbow bend, shoulder inward), head nod and turn, lean at the waist
      let [lsx, lex, lsy, rsx, rex, rsy, rsz, nod, look, lean, twist] = [-0.42, -1.28, 0.5, -0.5, -1.35 + sway(4, 0.04), -0.5, 0, 0.3, sway(0.5, 0.14), 0, 0]
      switch (activity) {
        case 'walking':
          // The carrying arm hardly swings; the free one swings opposite the legs, bending more as it comes forward.
          // Shoulders turn against the hips, and the head stays steady over them
          ;[lsx, lex, lsy] = [swing * 0.14 * amp - 0.05, -0.55, 0.12]
          ;[rsx, rex, rsy] = [-swing * 0.38 * amp, -0.22 + Math.min(0, -swing) * 0.35 * amp, 0]
          ;[nod, look, lean, twist] = [0.04, swing * 0.06 * amp * motion, 0.04, -swing * 0.14 * amp]
          break
        case 'jogging':
          // Elbows bent and pumping, the device hugged close, leaning into it
          ;[lsx, lex, lsy] = [swing * 0.3 - 0.25, -1.45, 0.2]
          ;[rsx, rex, rsy] = [-swing * 0.6 - 0.1, -1.5, 0]
          ;[nod, look, lean, twist] = [0.02, 0, 0.14, -swing * 0.18]
          break
        case 'working':
          [rsx, rex, rsy, nod] = [-1.3 + sway(2.1, 0.09), -0.35 + sway(3.3, 0.1), 0, -0.02]
          break
        case 'patching':
          // Both hands in the rack, working cables loose and back in
          [lsx, lex, lsy, rsx, rex, rsy] = [-1.15 + sway(1.7, 0.12), -0.55 + sway(2.3, 0.15), 0.25, -1.05 + sway(1.3, 0.14), -0.6 + sway(2.9, 0.12), -0.25]
          ;[nod, look, lean] = [0.06 + sway(0.6, 0.06), sway(0.35, 0.2), 0.06]
          break
        case 'kneeling':
          [lsx, lex, lsy, rsx, rex, rsy, nod, look, lean] = [-0.3, -1.1, 0.4, -0.95 + sway(0.9, 0.08), -0.25, -0.1, 0.35, sway(0.4, 0.1), 0.22]
          break
        case 'scanning':
          // Sweeping the camera up and down the face of the equipment, eyes following it
          [rsx, rex, rsy, lsx, lex] = [-1.35 + sway(0.7, 0.28), -0.15, -0.12, -0.42, -1.2]
          ;[nod, look, twist] = [0.05 + sway(0.7, 0.28) * 0.6, 0, sway(0.45, 0.18)]
          break
        case 'typing':
          [lsx, lex, lsy, rsx, rex, rsy, nod, look, lean] = [-0.6, -0.85 + sway(11, 0.03), 0.25, -0.6, -0.85 + sway(13, 0.03), -0.25, 0.12, 0, 0.12]
          break
        case 'radio': {
          // Raising the radio to speak, then lowering it to listen
          const talking = ramp(Math.sin(clock * 0.35), 0.05, 0.35)
          ;[lsx, lex, lsy] = [-0.1, -0.5, 0.15]
          ;[rsx, rex, rsy, rsz] = [mix(-0.1, -0.45, talking), mix(-0.5, -2.35, talking), -0.35 * talking, 0.55 * talking]
          ;[nod, look] = [0, sway(0.4, 0.55)]
          break
        }
        case 'talking': {
          // Turns at speaking: gesturing with the free hand, then listening and nodding
          const speaking = ramp(Math.sin(clock * 0.8), -0.3, 0.3)
          ;[lsx, lex, lsy] = [-0.25, -1.1, 0.4]
          ;[rsx, rex, rsy] = [mix(-0.05, -0.55 + sway(2.4, 0.12), speaking), mix(-0.3, -1.2 + sway(3.1, 0.25), speaking), mix(0, -0.2 + sway(1.7, 0.15), speaking)]
          ;[nod, look] = [mix(0.08 + Math.max(0, sway(2.6, 0.09)), 0.02 + sway(2, 0.04), speaking), mix(0, sway(0.9, 0.12), speaking)]
          break
        }
      }
      const rest = arms[1].shoulder.userData.rest as number
      goal.splice(4, 7, lsx, lex, lsy, rsx, rex, rsy, rest + rsz)
      // Held in front of the body with the screen tipped towards the face
      goal.splice(11, 3, walking ? Math.PI / 2 : 0, walking || laptop ? 0 : -0.5, walking ? 0 : 1.82)
      goal.splice(14, 4, nod, look, lean, twist)
      // Hips turn with the stepping leg and drop on the free side
      goal[18] = walking ? swing * 0.08 * amp * motion : 0
      goal[19] = walking ? Math.cos(stride) * 0.025 * amp * motion : 0
      // Highest over the standing leg, lowest with both feet down. A jog leaves the ground between steps
      goal[BODY] = jogging ? (-0.03 + Math.abs(Math.cos(stride)) * 0.06) * motion
        : walking ? (-0.022 * amp + Math.abs(Math.cos(stride)) * 0.026 * amp) * motion : kneel ? -0.4 : 0
      goal[BODY + 1] = walking ? -Math.cos(stride) * 0.014 * amp * motion : 0
      goal[BODY + 2] = -1 + Math.sin(clock * 1.6) * 0.0015 * motion
    }
    const pose = (dt: number, activity: Activity, stride: number, speed = 1.1) => {
      clock += dt
      // Faster walkers take bigger steps; a change of pace takes a stride or so to show
      const pace = Math.min(1.3, Math.max(0.5, speed / 1.1))
      amp = current === null ? pace : amp + (pace - amp) * Math.min(1, dt * 3)
      if (activity !== current) {
        // From wherever the body is now, so a change halfway through a blend carries on smoothly
        if (current !== null) {
          from = shown.slice()
          // Long enough that the joint with furthest to go moves at most about 4 radians (or 0.8 m) a second
          target(activity, stride)
          const far = goal.reduce((m, g, i) => Math.max(m, Math.abs(g - from![i]) * (i >= BODY ? 5 : 1)), 0)
          blend = Math.min(1, Math.max(0.3, far * 0.375))
        }
        leaving = current
        current = activity
        since = 0
      }
      since += dt
      target(activity, stride)
      const w = from ? smoothstep(Math.min(1, since / blend)) : 1
      for (let i = 0; i < goal.length; i++) shown[i] = from ? mix(from[i], goal[i], w) : goal[i]
      if (w >= 1) from = null
      joints.forEach(([o, axis], i) => { o.rotation[axis] = shown[i] })
      body.position.y = shown[BODY]
      body.position.x = shown[BODY + 1]
      upper.position.y = shown[BODY + 2]
      // Devices change hands halfway through, when the arms are on their way
      const holding = w < 0.5 && leaving ? leaving : activity
      tablet.visible = holding !== 'patching' && holding !== 'typing' && holding !== 'radio'
      tool.visible = holding === toolPose || (holding === 'working' && toolPose === 'radio')
    }
    const screen = (data: ScreenData, duty: string | null) => {
      const c = (screenTex.image as HTMLCanvasElement).getContext('2d')
      if (!c) return
      drawScreen(c, screenW, screenH, laptop ? 'laptop' : role, data, duty)
      screenTex.needsUpdate = true
    }
    const dispose = () => {
      screenTex.dispose()
      screenMat.dispose()
    }
    return { group, pose, screen, rig: { waist, head, legs, arms }, dispose }
  }
}

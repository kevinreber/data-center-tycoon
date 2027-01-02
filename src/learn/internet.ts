// The way from someone's home to the data center, built like an architect's model on the table: a home cut
// open, the fiber in the ground, the provider, an exchange, and the building everything else happens in.
// Everything keeps to the muted colors of real materials, so the way the question goes is what stands out.
// Not to scale.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { PersonKit } from '@/game3d/person'
import { at, box, cylinder, dice, labelTexture, maker, paint, path, propeller, range } from './kit'
import type { Exhibit, FlowPath, Item, Part, PartKit, V } from './kit'
import type { Flow } from './content'

const W = 15.6
const D = 8.6
/** Where things stand, as x and z */
const HOUSE = [-5.4, 1.5] as const
const PROVIDER = [-1.7, 2.3] as const
const EXCHANGE = [1.1, -1.9] as const
const DC = [5.2, 0.7] as const
/** The data center's walls: width, height and depth, and where their middle is */
export const DC_SIZE = [3.5, 1.16, 2.5] as const
export const DC_SPOT = [DC[0], DC[1] - 0.15] as const
/** The view of everything at once */
export const WHOLE: { pos: V; target: V } = { pos: [0, 15.4, 16], target: [0, 0, 0.2] }
const LAPTOP: V = [-6.1, 0.757, 1.75]
const WIFI: V = [-4.35, 1.1, 0.55]
/** Under the street, past the provider, over the hills to the exchange, and on */
const TO_PROVIDER: V[] = [[-4.35, 0.03, 0.3], [-3.3, 0.03, 0.3], [-3.3, 0.03, 3.4], [-1.7, 0.03, 3.4], [-1.7, 0.03, 2.8]]
const TO_EXCHANGE: V[] = [[-1.1, 0.03, 2.3], [-0.2, 0.03, 2.3], [-0.2, 0.03, 0.3], [-1.4, 0.03, -0.6], [-1.4, 0.03, -1.9], [0.3, 0.03, -1.9]]
const TO_DC: V[] = [[1.9, 0.03, -1.9], [2.7, 0.03, -1.9], [2.7, 0.03, 0.7], [3.4, 0.03, 0.7]]
/** Other networks that meet at the exchange */
const OTHERS: V[][] = [
  [[1.1, 0.03, -2.5], [1.1, 0.03, -4.2]], [[1.6, 0.03, -2.5], [1.6, 0.03, -3.3], [6.8, 0.03, -3.3], [7.7, 0.03, -3.3]],
  [[0.6, 0.03, -2.5], [0.6, 0.03, -3.4], [-3.6, 0.03, -3.4], [-7.7, 0.03, -3.4]],
]
const RIVER: [number, number][] = [[-2.7, -4.27], [-2.4, -2.6], [-2.7, -1.2], [-2.1, 0.4], [-2.85, 1.6], [-2.8, 3], [-2.9, 4.27]]
/** Middle, size, and how many layers high */
const HILLS: [number, number, number, number, number][] = [[-5.7, -2.2, 1.7, 1.05, 8], [-4.4, -2.55, 0.65, 0.65, 4], [4.7, -2.25, 1.25, 0.72, 5], [6.4, -2.2, 1.05, 0.85, 7]]
const ROADS: [number, number][][] = [[[-7.8, 3.75], [7.8, 3.75]], [[2.2, 3.75], [2.2, -4.3]], [[-3.65, 3.75], [-3.65, -4.3]]]
const CONCRETE = '#a9a79f'

/** Fine speckle over whatever was painted, so no surface is one flat color */
function speckle(g: CanvasRenderingContext2D, w: number, h: number, n: number, seed: number, strength = 0.07, size = 2) {
  const r = dice(seed)
  for (let i = 0; i < n; i++) {
    g.fillStyle = r() < 0.5 ? `rgba(0,0,0,${strength})` : `rgba(255,255,255,${strength})`
    g.fillRect(r() * w, r() * h, size * (0.5 + r()), size * (0.5 + r()))
  }
}

/** Fields, streets and paved yards, as muted as they look from the air */
const ground = () => paint(2048, Math.round((2048 * D) / W), (g) => {
  const k = 2048 / W
  const r = dice(21)
  g.fillStyle = '#626759'
  g.fillRect(0, 0, 2048, 2048)
  g.save()
  g.setTransform(k, 0, 0, k, (W / 2) * k, (D / 2) * k)
  for (let i = 0; i < 46; i++) {
    const w = 0.8 + r() * 1.3
    const d = 0.6 + r() * 0.9
    g.save()
    g.translate((r() - 0.5) * W, (r() - 0.5) * D)
    g.rotate((r() - 0.5) * 0.6)
    g.fillStyle = ['#6a6c5a', '#5b6153', '#706d5c', '#5f6658'][Math.floor(r() * 4)]
    g.globalAlpha = 0.7
    g.fillRect(-w / 2, -d / 2, w, d)
    // Furrows
    g.globalAlpha = 0.1
    g.fillStyle = '#1d2019'
    for (let x = -w / 2; x < w / 2; x += 0.05) g.fillRect(x, -d / 2, 0.018, d)
    g.restore()
  }
  g.lineJoin = 'round'
  const line = (points: readonly (readonly [number, number])[], color: string, width: number, dash: number[] = []) => {
    g.strokeStyle = color
    g.lineWidth = width
    g.setLineDash(dash)
    g.beginPath()
    points.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z)))
    g.stroke()
  }
  for (const road of ROADS) line(road, '#85847d', 0.5)
  for (const road of ROADS) line(road, '#36383a', 0.38)
  for (const road of ROADS) line(road, '#a3a199', 0.012, [0.13, 0.13])
  g.setLineDash([])
  const yard = (x: number, z: number, w: number, d: number, color: string) => {
    g.fillStyle = color
    g.fillRect(x - w / 2, z - d / 2, w, d)
    g.strokeStyle = 'rgba(20,22,22,.35)'
    g.lineWidth = 0.008
    for (let a = x - w / 2; a <= x + w / 2; a += 0.4) { g.beginPath(); g.moveTo(a, z - d / 2); g.lineTo(a, z + d / 2); g.stroke() }
    for (let b = z - d / 2; b <= z + d / 2; b += 0.4) { g.beginPath(); g.moveTo(x - w / 2, b); g.lineTo(x + w / 2, b); g.stroke() }
  }
  yard(DC[0] + 0.05, DC[1] + 0.15, 4.9, 4.1, '#77776f')
  yard(DC[0] - 1.2, 3.2, 0.7, 0.8, '#55575a')
  yard(DC[0] + 0.9, 3.2, 1.5, 0.8, '#55575a')
  yard(PROVIDER[0], PROVIDER[1], 1.7, 1.4, '#77776f')
  yard(EXCHANGE[0], EXCHANGE[1], 2, 1.7, '#77776f')
  // Parking bays in front of the data center
  g.fillStyle = '#c5c3ba'
  for (let i = 0; i < 9; i++) g.fillRect(DC[0] + 0.24 + i * 0.17, 2.28, 0.012, 0.36)
  g.restore()
  speckle(g, 2048, 1130, 26000, 5)
})

/** Boards laid side by side, each with its own tone and grain */
const planks = (rows: number, tones: string[], seed: number) => paint(1024, 1024, (g) => {
  const r = dice(seed)
  const h = 1024 / rows
  for (let i = 0; i < rows; i++) for (let x = -r() * 500; x < 1024;) {
    const w = 380 + r() * 300
    g.save()
    g.beginPath()
    g.rect(x, i * h, w, h)
    g.clip()
    g.fillStyle = tones[Math.floor(r() * tones.length)]
    g.fillRect(x, i * h, w, h)
    for (let n = 0; n < 26; n++) {
      const y = (i + r()) * h
      g.strokeStyle = `rgba(52,32,18,${0.05 + r() * 0.13})`
      g.lineWidth = 0.6 + r() * 1.6
      g.beginPath()
      g.moveTo(x, y)
      g.bezierCurveTo(x + w * 0.3, y + (r() - 0.5) * 9, x + w * 0.6, y + (r() - 0.5) * 9, x + w, y + (r() - 0.5) * 5)
      g.stroke()
    }
    g.strokeStyle = 'rgba(25,15,8,.6)'
    g.lineWidth = 2
    g.strokeRect(x, i * h, w, h)
    g.restore()
    x += w
  }
})

/** Threads over and under each other */
const weave = (base: string, seed: number, step = 6) => paint(512, 512, (g) => {
  const r = dice(seed)
  g.fillStyle = base
  g.fillRect(0, 0, 512, 512)
  for (let y = 0; y < 512; y += step) for (let x = 0; x < 512; x += step) {
    const l = r() * 0.1
    g.fillStyle = (x / step + y / step) % 2 ? `rgba(0,0,0,${0.05 + l})` : `rgba(255,255,255,${0.03 + l * 0.7})`
    g.fillRect(x, y, step - 0.8, step - 0.8)
  }
})

const bricks = () => paint(1024, 640, (g) => {
  const r = dice(31)
  g.fillStyle = '#77716a'
  g.fillRect(0, 0, 1024, 640)
  for (let y = 0; y < 40; y++) for (let x = -1; x < 26; x++) {
    g.fillStyle = ['#6b4c40', '#614539', '#745346', '#5a4238', '#6f5a4d'][Math.floor(r() * 5)]
    g.fillRect(x * 41 + (y % 2) * 20, y * 16, 38, 13)
  }
  speckle(g, 1024, 640, 9000, 8)
})

/** Cast panels with joints between them, streaked a little by the rain */
const panels = (across: number, up: number, base: string, seed: number) => paint(1024, 512, (g) => {
  const r = dice(seed)
  for (let x = 0; x < across; x++) for (let y = 0; y < up; y++) {
    g.fillStyle = base
    g.fillRect((x * 1024) / across, (y * 512) / up, 1024 / across, 512 / up)
    g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${r() * 0.05})`
    g.fillRect((x * 1024) / across, (y * 512) / up, 1024 / across, 512 / up)
  }
  for (let i = 0; i < 130; i++) {
    g.fillStyle = `rgba(30,30,28,${r() * 0.05})`
    g.fillRect(r() * 1024, 0, 2 + r() * 9, 60 + r() * 380)
  }
  g.fillStyle = 'rgba(25,26,26,.75)'
  for (let x = 0; x <= across; x++) g.fillRect((x * 1024) / across - 1.5, 0, 3, 512)
  for (let y = 0; y <= up; y++) g.fillRect(0, (y * 512) / up - 1.5, 1024, 3)
  speckle(g, 1024, 512, 7000, seed + 1, 0.05)
})

/** Rows of windows, some with a light on */
const windows = (across: number, up: number, wall: string, seed: number) => paint(256, 512, (g) => {
  const r = dice(seed)
  g.fillStyle = wall
  g.fillRect(0, 0, 256, 512)
  for (let x = 0; x < across; x++) for (let y = 0; y < up; y++) {
    g.fillStyle = r() < 0.1 ? '#cfb483' : r() < 0.5 ? '#29323a' : '#36424c'
    g.fillRect(((x + 0.2) * 256) / across, ((y + 0.22) * 512) / up, (0.6 * 256) / across, (0.52 * 512) / up)
  }
})

const near = (x: number, z: number, [a, b]: readonly [number, number], w: number, d: number) => Math.abs(x - a) < w && Math.abs(z - b) < d
const alongRun = (x: number, z: number, run: V[], gap: number) => run.slice(1).some((b, i) => {
  const a = run[i]
  const t = THREE.MathUtils.clamp(((x - a[0]) * (b[0] - a[0]) + (z - a[2]) * (b[2] - a[2])) / ((b[0] - a[0]) ** 2 + (b[2] - a[2]) ** 2), 0, 1)
  return Math.hypot(x - a[0] - t * (b[0] - a[0]), z - a[2] - t * (b[2] - a[2])) < gap
})
const taken = (x: number, z: number) =>
  near(x, z, HOUSE, 2.05, 1.75) || near(x, z, PROVIDER, 1, 0.9) || near(x, z, EXCHANGE, 1.25, 1) || near(x, z, DC, 2.7, 2.35) || (x > 3.4 && x < 7 && z > 2.6)
  || Math.abs(z - 3.75) < 0.4 || Math.abs(x - 2.2) < 0.4 || Math.abs(x + 3.65) < 0.4
  || alongRun(x, z, RIVER.map(([a, b]): V => [a, 0, b]), 0.48) || [TO_PROVIDER, TO_EXCHANGE, TO_DC, ...OTHERS].some((run) => alongRun(x, z, run, 0.24))

/** A sheet of card cut along a contour line, lying flat */
function contour(rx: number, rz: number, seed: number, thick: number) {
  const shape = new THREE.Shape()
  for (const i of range(49)) {
    const a = (i / 48) * Math.PI * 2
    const wobble = 1 + 0.1 * Math.sin(a * 2 + seed) + 0.06 * Math.sin(a * 3 + seed * 2.3) + 0.025 * Math.sin(a * 7 + seed)
    shape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rx * wobble, Math.sin(a) * rz * wobble)
  }
  return new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false }).rotateX(-Math.PI / 2)
}

/** A flat ribbon that follows some points */
function ribbon(points: [number, number][], width: number) {
  const line = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z))).getPoints(60)
  const shape = [1, -1].flatMap((side) => {
    const edge = line.map((p, i) => {
      const t = line[Math.min(i + 1, 60)].clone().sub(line[Math.max(i - 1, 0)]).normalize()
      // Cut off square where it meets the edge of the table
      return new THREE.Vector2(p.x - side * t.z * width, -p.z)
    })
    return side > 0 ? edge : edge.reverse()
  })
  return new THREE.ShapeGeometry(new THREE.Shape(shape)).rotateX(-Math.PI / 2)
}

/** A leafy crown made of a few rough clumps, and a fir */
function trees() {
  const r = dice(77)
  const clumps = range(5).map((i) => {
    const g = new THREE.IcosahedronGeometry(0.3, 1)
    const p = g.getAttribute('position')
    const v = new THREE.Vector3()
    for (const n of range(p.count)) {
      v.fromBufferAttribute(p, n)
      v.multiplyScalar(1 + 0.16 * Math.sin(v.x * 31 + v.y * 23 + v.z * 41 + i))
      p.setXYZ(n, v.x, v.y, v.z)
    }
    // Shaded as if round, so the leaves look soft and not cut from stone
    const normal = g.getAttribute('normal')
    for (const n of range(p.count)) {
      v.fromBufferAttribute(p, n).normalize()
      normal.setXYZ(n, v.x, v.y, v.z)
    }
    return i ? g.translate(Math.cos(i * 1.6) * 0.22, (r() - 0.5) * 0.3, Math.sin(i * 1.6) * 0.22) : g.translate(0, 0.2, 0)
  })
  const tiers = range(5).map((i) => new THREE.ConeGeometry(0.5 - i * 0.085, 0.36, 9).rotateY(i).translate(0, -0.32 + i * 0.17, 0))
  const made = [mergeGeometries(clumps), mergeGeometries(tiers)]
  for (const g of [...clumps, ...tiers]) g.dispose()
  return made
}

/** A roof with a ridge along x, one unit in every direction */
const gable = () => {
  const shape = new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(0.5, 0), new THREE.Vector2(0, 1)])
  return new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5).rotateY(Math.PI / 2)
}

function buildLand(land: PartKit) {
  // A dark wooden base with a thin metal edge
  land.soft(land.mat('#2a211b', 0.1, 0.5), [0, -0.26, 0], [W + 0.16, 0.36, D + 0.16], 0.03)
  land.add(land.mat('#8d9296', 0.9, 0.35), [0, -0.05, 0], [W + 0.06, 0.05, D + 0.06])
  land.add(land.mat('#565b4f', 0, 0.95), [0, -0.013, 0], [W, 0.024, D])
  land.face(land.skin(ground(), '#626759', 0, 0.95), [0, 0.001, 0], W, D)
  // Gravel banks and still, dark water
  land.add(land.mat('#7d7a6c', 0, 0.95), [0, 0.003, 0], [1, 1, 1], ribbon(RIVER, 0.33)).castShadow = false
  land.add(land.mat('#1f272a', 0.2, 0.14), [0, 0.006, 0], [1, 1, 1], ribbon(RIVER, 0.25)).castShadow = false
  // The road crosses on a bridge
  land.soft(land.mat('#8c8a82', 0, 0.85), [-2.84, 0.016, 3.75], [1.1, 0.03, 0.46], 0.01)
  land.add(land.mat('#36383a', 0, 0.9), [-2.84, 0.033, 3.75], [1.12, 0.004, 0.36])
  land.many(land.mat('#a3a199', 0, 0.8), [-1, 1].map((s) => ({ pos: [-2.84, 0.055, 3.75 + s * 0.215], size: [1.1, 0.06, 0.02] })))

  // Hills stacked from layers of card, the way models are made
  const card = [land.mat('#6f7163', 0, 0.95), land.mat('#676a5d', 0, 0.95)]
  for (const [x, z, rx, rz, layers] of HILLS) for (const i of range(layers)) {
    const k = Math.sqrt(1 - i / layers)
    land.add(card[i % 2], [x + i * 0.02, i * 0.085, z], [1, 1, 1], contour(rx * k, rz * k, x + i * 0.12, 0.085))
  }

  const r = dice(5)
  const [leafy, fir] = trees()
  const crowns: Item[][] = [[], [], []]
  const trunks: Item[] = []
  const onHill = (x: number, z: number) => HILLS.some(([a, b, w, d]) => Math.hypot((x - a) / w, (z - b) / d) < 1.15)
  for (let i = 0; i < 4000 && trunks.length < 250; i++) {
    const x = (r() - 0.5) * (W - 0.4)
    const z = (r() - 0.5) * (D - 0.4)
    // They stand in woods more than one by one
    if (taken(x, z) || onHill(x, z) || Math.sin(x * 1.7 + 1) + Math.sin(z * 2.1 + x) < -0.5 + r() * 0.9 || near(x, z, [0.9, 1.4], 0.95, 0.95)) continue
    const h = 0.2 + r() * 0.17
    const kind = Math.floor(r() * 3)
    crowns[kind].push({ pos: [x, 0.07 + h / 2, z], size: kind === 2 ? [h * 0.62, h * 1.25, h * 0.62] : [h * 0.8, h * 0.9, h * 0.8], rot: [0, r() * 6, 0] })
    trunks.push({ pos: [x, 0.05, z], size: [0.022, 0.12, 0.022] })
  }
  land.many(land.mat('#4b5441', 0, 0.95), crowns[0], leafy)
  land.many(land.mat('#5b5f49', 0, 0.95), crowns[1], leafy)
  land.many(land.mat('#39443a', 0, 0.95), crowns[2], fir)
  land.many(land.mat('#4a3d31', 0, 0.9), trunks, cylinder)

  // A neighborhood in rows, and a small city on the far side of the river
  const walls: Item[] = []
  const roofs: Item[] = []
  const stacks: Item[] = []
  for (const row of range(4)) for (const i of range(5)) {
    const x = 0.12 + i * 0.38
    const z = 0.62 + row * 0.52
    if (r() < 0.12) continue
    const w = 0.23 + r() * 0.05
    walls.push({ pos: [x, 0.075, z], size: [w, 0.18, 0.19] })
    roofs.push({ pos: [x, 0.18, z], size: [w + 0.035, 0.1, 0.24] })
    stacks.push({ pos: [x + 0.06, 0.255, z - 0.04], size: [0.03, 0.09, 0.03] })
  }
  land.many(land.mat('#b6b1a5', 0, 0.85), walls)
  land.many(land.mat('#5a5a58', 0, 0.8), roofs, gable())
  land.many(land.mat('#7a6a60', 0, 0.9), stacks)
  land.many(land.mat('#d9b981', 0, 0.4), walls.flatMap(({ pos: [x, , z] }) => [-0.05, 0.05].map((o): Item => ({ pos: [x + o, 0.08, z + 0.0955], size: [0.035, 0.05, 0.002] }))))
  const tops: Item[] = []
  const blocks: Item[][] = [[], [], []]
  for (const i of range(4)) for (const j of range(3)) {
    const x = -1.0 + i * 0.4
    const z = -4.02 + j * 0.62 + (j === 0 ? 0.05 : 0)
    if (taken(x, z)) continue
    const h = 0.32 + r() * 0.62
    blocks[(i + j) % 3].push({ pos: [x, h / 2, z], size: [0.25, h, 0.24] })
    tops.push({ pos: [x, h + 0.008, z], size: [0.262, 0.016, 0.252] }, { pos: [x + 0.03, h + 0.035, z - 0.03], size: [0.09, 0.045, 0.08] })
  }
  blocks.forEach((b, i) => { if (b.length) land.many(land.skin(windows(6, 15, ['#8f8b82', '#76777a', '#a39c8f'][i], 40 + i), '#8f8b82', 0.1, 0.6), b) })
  land.many(land.mat('#66686a', 0.1, 0.8), tops)

  // Cars and street lights give the size away
  const paintwork = ['#c9cacb', '#2b2e31', '#74797e'].map((c) => land.mat(c, 0.5, 0.35))
  const cars = [...range(9).map((i): V => [-7 + i * 1.62 + r() * 0.5, 0, 3.75 + (i % 2 ? 0.09 : -0.09)]), [6.4, 0, 2.47] as V, [5.72, 0, 2.47] as V, [6.06, 0, 2.47] as V]
  cars.forEach(([x, , z], i) => {
    if (Math.abs(x + 2.84) < 0.7) return
    const parked = i > 8
    land.soft(paintwork[i % 3], [x, 0.036, z], parked ? [0.085, 0.036, 0.2] : [0.2, 0.036, 0.085], 0.014)
    land.soft(land.mat('#191d21', 0.3, 0.2), [x, 0.064, z], parked ? [0.072, 0.032, 0.11] : [0.11, 0.032, 0.072], 0.012)
  })
  // None in front of the home, where they would stand in the way
  const lamps = range(9).map((i): V => [-3.34 + i * 1.32, 0, 3.49])
  land.many(land.mat('#50565b', 0.7, 0.4), lamps.flatMap(([x, , z]): Item[] => [{ pos: [x, 0.17, z], size: [0.012, 0.34, 0.012] }, { pos: [x, 0.335, z + 0.05], size: [0.01, 0.01, 0.11] }]))
  land.many(land.mat('#ffe2ad', 0, 0.4), lamps.map(([x, , z]) => ({ pos: [x, 0.328, z + 0.095], size: [0.022, 0.008, 0.04] })))
}

/** A room at home, with its front and half its roof cut away. Returns what makes the person type */
function buildHome(home: PartKit, materials: Part['materials']) {
  const [hx, hz] = HOUSE
  const floor = 0.117
  const wood = (seed: number) => home.skin(planks(1, ['#8f6d4c', '#84633f'], seed), '#84633f', 0, 0.68)
  const steel = home.mat('#262728', 0.2, 0.55)
  home.soft(home.mat('#85837c', 0, 0.95), [hx, 0.045, hz], [3.34, 0.09, 2.34], 0.012)
  home.add(home.skin(planks(13, ['#a98560', '#9e7a56', '#b08d68', '#96724f'], 12), '#a98560', 0, 0.68), [hx, 0.102, hz], [3.16, 0.03, 2.18])
  // Walls with a thickness: plaster inside, the cut left dark
  const plaster = home.mat('#c3beb4', 0, 0.95)
  const cut = home.mat('#3a3835', 0, 0.95)
  const back = hz - 1.09
  const [wx, wy, ww, wh] = [hx - 0.42, 1.06, 0.86, 0.72]
  // The back wall leaves a real opening for the window
  home.add(plaster, [(hx - 1.6 + wx - ww / 2) / 2, 0.86, back], [wx - ww / 2 - hx + 1.6, 1.52, 0.1])
  home.add(plaster, [(hx + 1.6 + wx + ww / 2) / 2, 0.86, back], [hx + 1.6 - wx - ww / 2, 1.52, 0.1])
  home.add(plaster, [wx, (0.1 + wy - wh / 2) / 2, back], [ww, wy - wh / 2 - 0.1, 0.1])
  home.add(plaster, [wx, (1.62 + wy + wh / 2) / 2, back], [ww, 1.62 - wy - wh / 2, 0.1])
  home.add(plaster, [hx - 1.6, 0.86, hz], [0.1, 1.52, 2.28])
  home.add(cut, [hx - 1.6, 0.86, hz + 1.142], [0.102, 1.522, 0.006])
  home.add(cut, [hx + 1.602, 0.86, back], [0.006, 1.522, 0.102])
  home.add(cut, [hx - 1.6, 1.622, hz + 0.33], [0.102, 0.006, 1.63])
  const trim = home.mat('#dcd8cf', 0, 0.6)
  home.add(trim, [hx, floor + 0.05, back + 0.056], [3.1, 0.1, 0.014])
  home.add(trim, [hx - 1.544, floor + 0.05, hz], [0.014, 0.1, 2.26])
  // Window: glass, frame and sill
  home.add(home.mat('#6f8896', 0.2, 0.08), [wx, wy, back - 0.02], [ww, wh, 0.01])
  home.many(trim, [
    ...[-1, 0, 1].map((s): Item => ({ pos: [wx + s * (ww / 2 - 0.018), wy, back + 0.01], size: [0.036, wh, 0.06] })),
    ...[-1, 1].map((s): Item => ({ pos: [wx, wy + s * (wh / 2 - 0.018), back + 0.01], size: [ww, 0.036, 0.06] })),
  ])
  home.soft(trim, [wx, wy - wh / 2 - 0.012, back + 0.08], [ww + 0.12, 0.028, 0.12], 0.008)
  // Linen curtains, in folds
  const linen = home.mat('#a8a294', 0, 0.98)
  for (const s of [-1, 1]) home.many(linen, range(6).map((i) => ({ pos: [wx + s * (ww / 2 + 0.02 + i * 0.026), 0.86, back + 0.1 + (i % 2) * 0.016], size: [0.036, 1.3, 0.036] })), cylinder)
  home.add(steel, [wx, 1.515, back + 0.108], [1.34, 0.014, 0.014])

  // Half a roof: rafters and boards below, slates on top
  const pitch = -0.6
  const slope = (d: number, up: number): [number, number] => [1.62 + d * Math.sin(-pitch) + up * Math.cos(pitch), back - 0.16 + d * Math.cos(pitch) - up * Math.sin(-pitch)]
  const [by, bz] = slope(0.62, 0.05)
  home.add(home.skin(planks(9, ['#7d654c', '#735b43'], 4), '#735b43', 0, 0.8), [hx, by, bz], [3.5, 0.03, 1.26], box, [pitch, 0, 0])
  const beam = home.mat('#6d553f', 0, 0.8)
  const [ry, rz] = slope(0.62, -0.005)
  home.many(beam, range(9).map((i) => ({ pos: [hx - 1.6 + i * 0.4, ry, rz], size: [0.05, 0.085, 1.24], rot: [pitch, 0, 0] as V })))
  const r = dice(17)
  const slates: Item[][] = [[], [], []]
  for (const row of range(11)) for (const i of range(23)) {
    const [y, z] = slope(0.02 + row * 0.115, 0.078)
    const x = hx - 1.75 + 0.076 + i * 0.152 + (row % 2) * 0.05 - 0.025
    slates[Math.floor(r() * 3)].push({ pos: [x, y + r() * 0.004, z], size: [0.147, 0.012, 0.15], rot: [pitch + 0.07, 0, 0] })
  }
  slates.forEach((s, i) => home.many(home.mat(['#3d4144', '#464a4d', '#35393c'][i], 0.1, 0.7), s))
  const [gy, gz] = slope(-0.05, 0.02)
  home.add(home.mat('#5b6166', 0.7, 0.45), [hx, gy, gz], [3.5, 0.06, 0.07], cylinder, [0, 0, 0]).geometry = box
  home.add(home.skin(bricks(), '#6b4c40', 0, 0.9), [hx + 1.05, 2.12, hz - 0.62], [0.3, 0.66, 0.26])
  home.soft(home.mat(CONCRETE, 0, 0.9), [hx + 1.05, 2.47, hz - 0.62], [0.36, 0.05, 0.32], 0.01)

  // Rug, sofa, a shelf with books, a plant and a floor lamp
  const rug = home.skin(weave('#a39a89', 6, 8), '#a39a89', 0, 1)
  home.add(rug, [hx + 0.62, floor + 0.007, hz + 0.32], [1.45, 0.014, 1.1])
  const wool = home.skin(weave('#5f666b', 9), '#5f666b', 0, 1)
  const sofa = [hx + 0.62, hz - 0.66] as const
  home.soft(wool, [sofa[0], floor + 0.16, sofa[1]], [1.36, 0.15, 0.6], 0.03)
  home.soft(wool, [sofa[0], floor + 0.36, sofa[1] - 0.24], [1.36, 0.48, 0.14], 0.05)
  home.manySoft(wool, [0.13, 0.38, 0.62], [-1, 1].map((s): V => [sofa[0] + s * 0.65, floor + 0.24, sofa[1] + 0.01]), 0.045)
  home.manySoft(wool, [0.575, 0.13, 0.5], [-1, 1].map((s): V => [sofa[0] + s * 0.291, floor + 0.3, sofa[1] + 0.05]), 0.05)
  for (const s of [-1, 1]) home.soft(wool, [sofa[0] + s * 0.29, floor + 0.47, sofa[1] - 0.13], [0.55, 0.27, 0.13], 0.06).rotation.x = -0.16
  const pillow = home.soft(home.skin(weave('#a5937a', 3), '#a5937a', 0, 1), [sofa[0] - 0.42, floor + 0.46, sofa[1] - 0.02], [0.27, 0.27, 0.1], 0.05)
  pillow.rotation.set(-0.3, 0.3, 0.12)
  home.many(steel, [-1, 1].flatMap((a) => [-1, 1].map((b): Item => ({ pos: [sofa[0] + a * 0.6, floor + 0.045, sofa[1] + b * 0.24], size: [0.025, 0.09, 0.025] }))), cylinder)
  home.add(wood(2), [hx + 1.02, 1.035, back + 0.16], [0.98, 0.03, 0.2])
  home.many(steel, [-1, 1].map((s) => ({ pos: [hx + 1.02 + s * 0.38, 0.98, back + 0.13], size: [0.015, 0.1, 0.14] })))
  const spines = ['#6d5f52', '#8a857a', '#3f4a50', '#77493c', '#5c6255', '#b0a896']
  const shelf = [...range(8).map((i) => 0.585 + i * 0.036), ...range(4).map((i) => 1.31 + i * 0.038)]
  shelf.forEach((x, i) => {
    const h = 0.16 + r() * 0.07
    home.add(home.mat(spines[(i * 5) % 6], 0, 0.8), [hx + x, 1.05 + h / 2, back + 0.15], [0.03, h, 0.14])
  })
  const pot = [hx + 1.36, hz + 0.02] as const
  home.add(home.mat('#8d877c', 0, 0.85), [pot[0], floor + 0.12, pot[1]], [1, 1, 1], new THREE.CylinderGeometry(0.125, 0.095, 0.24, 28))
  home.add(home.mat('#2b2520', 0, 1), [pot[0], floor + 0.236, pot[1]], [0.22, 0.012, 0.22], cylinder)
  // Long leaves that arch over
  const leaf = new THREE.PlaneGeometry(0.085, 0.62, 2, 10)
  const bent = leaf.getAttribute('position')
  for (const i of range(bent.count)) {
    const t = bent.getY(i) / 0.62 + 0.5
    const across = bent.getX(i)
    bent.setXYZ(i, across * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.12)), t * 0.62 - t * t * 0.16, t * t * 0.3 - Math.abs(across) * 0.35)
  }
  leaf.computeVertexNormals()
  const green = home.mat('#46573f', 0, 0.55)
  green.side = THREE.DoubleSide
  home.many(green, range(15).map((i) => {
    const s = 0.65 + r() * 0.45
    return { pos: [pot[0], floor + 0.23, pot[1]], size: [s, s, 0.4 + r() * 0.75], rot: [0, i * 2.4, 0] }
  }), leaf)
  // A print on the wall by the desk
  home.add(steel, [hx - 1.542, 1.2, hz + 0.25], [0.012, 0.46, 0.62])
  home.add(home.mat('#d5d0c4', 0, 0.9), [hx - 1.535, 1.2, hz + 0.25], [0.004, 0.42, 0.58])
  home.many(home.mat('#6b6a64', 0, 0.9), range(4).map((i) => ({ pos: [hx - 1.532, 1.09 + i * 0.045, hz + 0.25 + (i % 2) * 0.05], size: [0.002, 0.03 + i * 0.012, 0.34 - i * 0.06] })))

  // Desk on black trestles, with a lamp, a mug and a notebook
  const top = floor + 0.628
  home.add(wood(8), [hx - 0.83, top - 0.018, hz + 0.25], [0.74, 0.036, 1.4])
  home.many(steel, [-1, 1].flatMap((s) => [
    ...[-1, 1].map((a): Item => ({ pos: [hx - 0.83 + a * 0.3, floor + 0.296, hz + 0.25 + s * 0.6], size: [0.03, 0.592, 0.03] })),
    { pos: [hx - 0.83, floor + 0.02, hz + 0.25 + s * 0.6], size: [0.62, 0.03, 0.03] } as Item,
  ]))
  const mug = home.mat('#ded9cf', 0, 0.35)
  home.add(mug, [hx - 0.78, top + 0.045, hz + 0.68], [0.075, 0.09, 0.075], cylinder)
  home.add(home.mat('#2a1a12', 0, 0.2), [hx - 0.78, top + 0.091, hz + 0.68], [0.064, 0.002, 0.064], cylinder)
  home.add(mug, [hx - 0.78, top + 0.045, hz + 0.725], [1, 1, 1], new THREE.TorusGeometry(0.024, 0.006, 8, 18), [0, Math.PI / 2, 0])
  home.soft(home.mat('#2f3438', 0, 0.7), [hx - 0.62, top + 0.01, hz - 0.22], [0.2, 0.02, 0.15], 0.006).rotation.y = 0.2
  const lampAt = [hx - 1.08, hz - 0.28] as const
  home.add(steel, [lampAt[0], top + 0.01, lampAt[1]], [0.15, 0.02, 0.15], cylinder)
  home.add(steel, [lampAt[0], top + 0.19, lampAt[1]], [0.014, 0.36, 0.014], cylinder)
  home.add(steel, [lampAt[0] + 0.1, top + 0.4, lampAt[1] + 0.04], [0.014, 0.24, 0.014], cylinder, [0.2, 0, -1.15])
  home.add(steel, [lampAt[0] + 0.21, top + 0.42, lampAt[1] + 0.06], [1, 1, 1], new THREE.CylinderGeometry(0.022, 0.065, 0.09, 24, 1, true)).material = (() => {
    const shade = home.mat('#23272b', 0.6, 0.45)
    shade.side = THREE.DoubleSide
    return shade
  })()
  home.add(home.mat('#ffdca0', 0, 0.4), [lampAt[0] + 0.21, top + 0.39, lampAt[1] + 0.06], [0.05, 0.03, 0.05], cylinder)

  // Office chair
  const px = hx - 0.14
  const pz = hz + 0.25
  const seat = floor + 0.395
  const shell = home.mat('#2b2f33', 0.1, 0.75)
  home.soft(shell, [px + 0.02, seat - 0.035, pz], [0.43, 0.07, 0.43], 0.03)
  home.soft(shell, [px + 0.25, seat + 0.32, pz], [0.045, 0.44, 0.38], 0.02).rotation.z = -0.12
  home.add(steel, [px + 0.24, seat + 0.05, pz], [0.03, 0.2, 0.06], box, [0, 0, -0.1])
  home.add(home.mat('#9ba2a7', 0.9, 0.3), [px + 0.02, floor + 0.2, pz], [0.04, 0.27, 0.04], cylinder)
  const legs = range(5).map((i) => (i / 5) * Math.PI * 2 + 0.3)
  home.many(steel, legs.map((a) => ({ pos: [px + 0.02 + Math.cos(a) * 0.12, floor + 0.075, pz - Math.sin(a) * 0.12], size: [0.25, 0.024, 0.034], rot: [0, a, 0] })))
  home.many(steel, legs.map((a) => ({ pos: [px + 0.02 + Math.cos(a) * 0.23, floor + 0.028, pz - Math.sin(a) * 0.23], size: [0.056, 0.024, 0.056], rot: [Math.PI / 2, 0, a] })), cylinder)

  // The person asking: the same bodies as the staff in the hall, in their own clothes
  const someone = new PersonKit().atDesk('someone', {
    figure: 'feminine', build: 'average', height: 0.86, face: 'soft', hair: 'bun', beard: 'none', glasses: false, longSleeves: true,
    skin: '#a5704a', hairColor: '#1f1814', shirt: '#b3aa9a', trousers: '#39424d', shoes: '#d3cfc6',
  })
  someone.group.position.set(px, seat + 0.075 - 0.91 * 0.86, pz)
  someone.group.rotation.y = -Math.PI / 2
  someone.group.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || !o.visible) return
    o.castShadow = o.receiveShadow = true
    if (o.material instanceof THREE.MeshStandardMaterial && !materials.includes(o.material)) materials.push(o.material)
  })
  home.group.add(someone.group)
  return someone.type
}

/** Box-shaped machines on a roof: a grille on the side and a fan on top */
function rooftop(p: PartKit, spots: V[], size: V) {
  p.manySoft(p.mat('#909293', 0.15, 0.6), size, spots, 0.012)
  p.many(p.mat('#2e3438', 0.3, 0.6), spots.flatMap(([x, y, z]) => range(4).map((i): Item => ({ pos: [x, y - size[1] * 0.28 + i * size[1] * 0.18, z + size[2] / 2 + 0.002], size: [size[0] * 0.8, size[1] * 0.09, 0.004] }))))
}

function buildDatacenter(dc: PartKit) {
  const [dx, dz] = DC
  const [w, h, d] = DC_SIZE
  const z0 = DC_SPOT[1]
  const front = z0 + d / 2
  const wall = dc.skin(panels(14, 3, CONCRETE, 51), CONCRETE, 0, 0.85)
  dc.add(wall, [dx, h / 2 + 0.03, z0], [w, h, d])
  dc.add(dc.mat('#5c5e5d', 0, 0.9), [dx, 0.03, z0], [w + 0.06, 0.06, d + 0.06])
  // Roof edge around a dark membrane
  const metal = dc.mat('#64676a', 0.15, 0.6)
  dc.add(dc.mat('#4b4f51', 0, 0.95), [dx, h + 0.035, z0], [w - 0.06, 0.02, d - 0.06])
  for (const s of [-1, 1]) {
    dc.add(metal, [dx, h + 0.065, z0 + s * (d / 2 - 0.01)], [w + 0.04, 0.1, 0.05])
    dc.add(metal, [dx + s * (w / 2 - 0.01), h + 0.065, z0], [0.05, 0.1, d])
  }
  // Louvers along the side, for the air the generators and plant rooms need
  const dark = dc.mat('#232425', 0.1, 0.65)
  dc.many(dark, range(3).map((i) => ({ pos: [dx - w / 2 - 0.003, 0.78, z0 - 0.75 + i * 0.62], size: [0.01, 0.4, 0.48] })))
  dc.many(metal, range(3).flatMap((i) => range(9).map((j): Item => ({ pos: [dx - w / 2 - 0.012, 0.6 + j * 0.045, z0 - 0.75 + i * 0.62], size: [0.022, 0.008, 0.48], rot: [0, 0, 0.5] }))))
  // Glass entrance with people inside its hours
  const lobby = [dx - 0.95, front + 0.2] as const
  dc.add(dc.mat('#3b3c3d', 0.1, 0.6), [lobby[0], 0.655, lobby[1]], [1.42, 0.05, 0.52])
  dc.add(dc.mat('#8b8378', 0, 0.8), [lobby[0], 0.31, front + 0.03], [1.26, 0.6, 0.02])
  dc.add(dc.mat('#ffdca0', 0, 0.4), [lobby[0], 0.622, lobby[1] - 0.02], [1.0, 0.008, 0.05])
  dc.add(dc.mat('#8fb0c0', 0.1, 0.06, 0.28), [lobby[0], 0.33, lobby[1] + 0.2], [1.3, 0.6, 0.012])
  dc.many(dc.mat('#8fb0c0', 0.1, 0.06, 0.28), [-1, 1].map((s) => ({ pos: [lobby[0] + s * 0.65, 0.33, lobby[1]], size: [0.012, 0.6, 0.4] })))
  dc.many(dark, range(7).map((i) => ({ pos: [lobby[0] - 0.65 + i * 0.2167, 0.33, lobby[1] + 0.2], size: [0.018, 0.6, 0.026] })))
  dc.add(dark, [lobby[0], 0.44, lobby[1] + 0.2], [1.3, 0.014, 0.024])
  dc.soft(dc.mat('#4a4037', 0, 0.7), [lobby[0] - 0.2, 0.13, lobby[1] - 0.05], [0.42, 0.14, 0.12], 0.02)
  // Loading docks: ribbed doors, rubber buffers and lights over them
  for (const i of range(3)) {
    const x = dx + 0.32 + i * 0.58
    dc.add(dc.mat('#7f8182', 0.15, 0.6), [x, 0.27, front + 0.012], [0.42, 0.46, 0.02])
    dc.many(dc.mat('#606263', 0.15, 0.6), range(9).map((j) => ({ pos: [x, 0.07 + j * 0.05, front + 0.024], size: [0.42, 0.008, 0.006] })))
    dc.many(dark, [-1, 1].map((s) => ({ pos: [x + s * 0.235, 0.27, front + 0.03], size: [0.045, 0.5, 0.06] })))
    dc.add(dark, [x, 0.525, front + 0.03], [0.51, 0.045, 0.06])
    dc.add(dc.mat('#ffe2ad', 0, 0.4), [x, 0.62, front + 0.02], [0.06, 0.02, 0.03])
  }
  dc.face(dc.skin(labelTexture(['DATA CENTER'], CONCRETE, '#25292b', 1024, 140, 104), CONCRETE, 0, 0.85), [dx + 0.9, 0.9, front + 0.003], 1.36, 0.186, [0, 0, 0])
  // Where the fiber goes in
  dc.soft(dc.mat('#505254', 0.15, 0.6), [dx - w / 2 - 0.05, 0.15, dz], [0.12, 0.28, 0.3], 0.015)

  // Chillers on steel rails, joined by insulated pipes
  const fans: THREE.Group[] = []
  const paintwork = dc.mat('#a4a9ab', 0.4, 0.5)
  const coil = dc.mat('#282a2b', 0.1, 0.65)
  const roof = h + 0.05
  for (const i of range(4)) {
    const x = dx - 1.2 + i * 0.8
    dc.many(metal, [-1, 1].map((s) => ({ pos: [x + s * 0.24, roof + 0.02, z0 - 0.15], size: [0.03, 0.04, 1.62] })))
    dc.soft(coil, [x, roof + 0.16, z0 - 0.15], [0.52, 0.24, 1.5], 0.01)
    dc.many(paintwork, [-1, 1].flatMap((s) => range(4).map((j): Item => ({ pos: [x + s * 0.262, roof + 0.16, z0 - 0.9 + j * 0.5], size: [0.012, 0.25, 0.035] }))))
    dc.many(paintwork, [-1, 1].map((s) => ({ pos: [x, roof + 0.16, z0 - 0.15 + s * 0.752], size: [0.53, 0.25, 0.012] })))
    dc.soft(paintwork, [x, roof + 0.29, z0 - 0.15], [0.57, 0.03, 1.56], 0.01)
    for (const o of [-0.5, 0, 0.5]) fans.push(propeller(dc, [x, roof + 0.335, z0 - 0.15 + o], 0.43))
  }
  const lagging = dc.mat('#b9bcbc', 0.6, 0.4)
  dc.pipes(lagging, [0.84, 0.94].map((o): V[] => [[dx - 1.45, roof + 0.09, z0 + o], [dx + 1.5, roof + 0.09, z0 + o], [dx + 1.5, roof - 0.02, z0 + o]]), 0.03, 0.08)
  dc.pipes(lagging, range(4).map((i): V[] => [[dx - 1.2 + i * 0.8, roof + 0.13, z0 + 0.6], [dx - 1.2 + i * 0.8, roof + 0.13, z0 + 0.84]]), 0.022, 0.05)

  // Generators in weatherproof housings, and their fuel
  const housing = dc.mat('#7f8580', 0.3, 0.6)
  for (const o of [-1.05, -0.2, 0.65]) {
    const [x, z] = [dx + 2.08, dz + o]
    dc.add(dc.mat('#64665f', 0, 0.9), [x, 0.03, z], [0.5, 0.06, 0.76])
    dc.soft(housing, [x, 0.24, z], [0.4, 0.36, 0.66], 0.015)
    dc.many(dark, range(5).map((j) => ({ pos: [x, 0.13 + j * 0.05, z + 0.332], size: [0.3, 0.026, 0.006] })))
    dc.many(dark, [-0.16, 0.1].map((q) => ({ pos: [x - 0.202, 0.25, z + q], size: [0.006, 0.26, 0.2] })))
    dc.add(metal, [x + 0.08, 0.5, z - 0.2], [0.05, 0.2, 0.05], cylinder)
  }
  dc.add(paintwork, [dx + 2.08, 0.17, dz + 1.36], [0.24, 0.42, 0.24], cylinder, [Math.PI / 2, 0, 0])
  // A wire fence around the plot, open at the front
  const [fx0, fx1, fz0, fz1] = [dx - 2.32, dx + 2.42, dz - 1.82, dz + 2.12]
  const posts = [
    ...range(17).map((i): V => [fx0 + (i / 16) * (fx1 - fx0), 0.12, fz0]),
    ...range(14).flatMap((i): V[] => [[fx0, 0.12, fz0 + (i / 13) * (fz1 - fz0)], [fx1, 0.12, fz0 + (i / 13) * (fz1 - fz0)]]),
  ].filter(([x, , z]) => !(x === fx0 && Math.abs(z - dz) < 0.12))
  dc.many(metal, posts.map((pos) => ({ pos, size: [0.012, 0.24, 0.012] })))
  dc.many(metal, range(3).flatMap((i): Item[] => [
    { pos: [(fx0 + fx1) / 2, 0.07 + i * 0.08, fz0], size: [fx1 - fx0, 0.004, 0.004] },
    ...[fx0, fx1].map((x): Item => ({ pos: [x, 0.07 + i * 0.08, (fz0 + fz1) / 2], size: [0.004, 0.004, fz1 - fz0] })),
  ]))
  return fans
}

export function buildInternet(): Exhibit {
  const root = new THREE.Group()
  const parts: Part[] = []
  const part = maker(root, parts)

  const land = part('land', [0, 0, 0], [0.4, 0.1, 3.3])
  buildLand(land)

  const home = part('home', [0, 0, 0], [HOUSE[0] + 0.9, 1.75, 0.45])
  const type = buildHome(home, parts[parts.length - 1].materials)

  // ── The laptop. Its screen shows the question, then the answer
  const laptop = part('laptop', [0, 0.5, 0], [LAPTOP[0] - 0.3, 1.16, LAPTOP[2] + 0.15])
  const shell = laptop.mat('#8d9296', 0.85, 0.35)
  const [lx, ly, lz] = LAPTOP
  laptop.soft(shell, [lx, ly, lz], [0.29, 0.018, 0.42], 0.007)
  laptop.add(laptop.mat('#17191b', 0, 0.8), [lx - 0.035, ly + 0.0092, lz], [0.13, 0.002, 0.37])
  laptop.many(laptop.mat('#2b2f32', 0, 0.7), range(5).flatMap((r) => range(14).map((i): Item => ({ pos: [lx - 0.085 + r * 0.025, ly + 0.0115, lz - 0.169 + i * 0.026], size: [0.02, 0.004, 0.021] }))))
  laptop.add(laptop.mat('#7c8185', 0.8, 0.4), [lx + 0.085, ly + 0.0092, lz], [0.07, 0.002, 0.13])
  const lean = 0.3
  const lid = new THREE.Vector3(lx - 0.145, ly + 0.008, lz)
  const tall = 0.28
  const onLid = (up: number, out: number): V => [lid.x - Math.sin(lean) * up + Math.cos(lean) * out, lid.y + Math.cos(lean) * up + Math.sin(lean) * out, lz]
  laptop.soft(shell, onLid(tall / 2, -0.005), [0.01, tall, 0.42], 0.004).rotation.z = lean
  laptop.add(laptop.mat('#0d0f11', 0, 0.3), onLid(tall / 2, 0.0008), [0.002, tall - 0.012, 0.408], box, [0, 0, lean])
  const screen = (draw: (g: CanvasRenderingContext2D) => void) => {
    const m = laptop.skin(paint(768, 496, (g) => {
      g.fillStyle = '#f2f1ee'
      g.fillRect(0, 0, 768, 496)
      g.fillStyle = '#dddbd5'
      g.fillRect(0, 0, 768, 44)
      draw(g)
    }), '#f2f1ee', 0, 0.35)
    const f = laptop.face(m, onLid(tall / 2, 0.003), 0.392, 0.253, [0, Math.PI / 2, 0])
    f.rotation.order = 'YXZ'
    f.rotation.x = -lean
    return f
  }
  const lines = (g: CanvasRenderingContext2D, text: string[], x: number, y: number, ink: string) => {
    g.fillStyle = ink
    g.font = '600 58px sans-serif'
    text.forEach((l, i) => g.fillText(l, x, y + i * 72))
  }
  const asking = screen((g) => {
    lines(g, ['What color is', 'the sky?'], 60, 190, '#24282b')
    g.strokeStyle = '#8b8a85'
    g.lineWidth = 3
    g.strokeRect(34, 104, 700, 210)
  })
  const answered = screen((g) => {
    g.fillStyle = '#dedcd6'
    g.fillRect(34, 70, 700, 92)
    lines(g, ['What color is the sky?'], 56, 136, '#5c6063')
    lines(g, ['Blue. On a clear day,', 'air scatters blue', 'light the most.'], 56, 250, '#1f2326')
  })

  // ── The box that joins the home to the street, with the fiber coming in through the wall
  const wifi = part('wifi', [0, 0.5, 0], [WIFI[0], WIFI[1] + 0.14, WIFI[2]])
  wifi.soft(wifi.mat('#d6d4ce', 0, 0.5), WIFI, [0.32, 0.055, 0.19], 0.018)
  wifi.many(wifi.mat('#2a2e31', 0, 0.6), range(12).map((i) => ({ pos: [WIFI[0] - 0.11 + i * 0.02, WIFI[1] + 0.028, WIFI[2] - 0.02], size: [0.007, 0.002, 0.1] })))
  wifi.many(wifi.mat('#d6d4ce', 0, 0.5), [-1, 1].map((s) => ({ pos: [WIFI[0] + s * 0.135, WIFI[1] + 0.12, WIFI[2] - 0.085], size: [0.02, 0.24, 0.02] })), cylinder)
  wifi.many(wifi.mat('#8fe0b0', 0, 0.4), range(4).map((i) => ({ pos: [WIFI[0] - 0.05 + i * 0.03, WIFI[1] + 0.004, WIFI[2] + 0.0955], size: [0.009, 0.006, 0.004] })))
  wifi.pipe(wifi.mat('#c9773a', 0, 0.5), [[WIFI[0] + 0.08, WIFI[1], WIFI[2] - 0.07], [WIFI[0] + 0.08, WIFI[1] - 0.02, 0.32], [WIFI[0], 0.6, 0.31], [WIFI[0], 0.05, 0.3]], 0.01, 0.05)

  // ── Fiber in the ground, drawn on top of it so it can be followed. The only strong color here
  const cables = part('cables', [0, 0.25, 0], [-0.75, 0.12, -0.1])
  cables.pipes(cables.mat('#e07b2a', 0.1, 0.4), [TO_PROVIDER, TO_EXCHANGE, TO_DC], 0.036, 0.2)
  cables.pipes(cables.mat('#565b5e', 0.4, 0.5), OTHERS, 0.024, 0.2)
  const covers = [[-3.3, 1.9], [-0.2, 1.3], [-1.4, -1.3], [2.7, -0.6]] as const
  cables.many(cables.mat('#77787a', 0, 0.9), covers.map(([x, z]) => ({ pos: [x, 0.02, z], size: [0.26, 0.04, 0.26] })), cylinder)
  cables.many(cables.mat('#3f4447', 0.8, 0.5), covers.map(([x, z]) => ({ pos: [x, 0.072, z], size: [0.2, 0.012, 0.2] })), cylinder)

  // ── The provider's building: brick, few windows, a mast
  const provider = part('provider', [0, 0.8, 0], [PROVIDER[0], 1.0, PROVIDER[1]])
  const [ax, az] = PROVIDER
  provider.add(provider.skin(bricks(), '#6b4c40', 0, 0.9), [ax, 0.36, az], [1.15, 0.72, 0.9])
  const stone = provider.mat(CONCRETE, 0, 0.9)
  provider.add(stone, [ax, 0.03, az], [1.2, 0.06, 0.95])
  provider.add(stone, [ax, 0.74, az], [1.21, 0.05, 0.96])
  provider.add(provider.mat('#4b4f51', 0, 0.95), [ax, 0.766, az], [1.09, 0.006, 0.84])
  const frame = provider.mat('#292a2b', 0.1, 0.6)
  provider.many(frame, [-0.38, 0.38].map((o) => ({ pos: [ax + o, 0.3, az + 0.452], size: [0.25, 0.26, 0.016] })))
  provider.many(provider.mat('#5f7684', 0.2, 0.1), [-0.38, 0.38].flatMap((o) => [-1, 1].map((s): Item => ({ pos: [ax + o + s * 0.056, 0.3, az + 0.461], size: [0.1, 0.23, 0.004] }))))
  provider.many(stone, [-0.38, 0.38].map((o) => ({ pos: [ax + o, 0.16, az + 0.465], size: [0.29, 0.022, 0.04] })))
  provider.add(frame, [ax, 0.225, az + 0.455], [0.2, 0.36, 0.02])
  provider.add(stone, [ax, 0.435, az + 0.52], [0.34, 0.022, 0.16])
  provider.face(provider.skin(labelTexture(['PROVIDER'], CONCRETE, '#25292b', 512, 84, 62), CONCRETE, 0, 0.85), [ax, 0.575, az + 0.4525], 0.62, 0.1, [0, 0, 0])
  rooftop(provider, [[ax - 0.32, 0.84, az + 0.1], [ax - 0.32, 0.84, az - 0.22]], [0.3, 0.15, 0.22])
  const mast = provider.mat('#93999d', 0.8, 0.4)
  const [mx, mz] = [ax + 0.34, az - 0.16]
  provider.many(mast, range(3).map((i) => ({ pos: [mx + Math.cos(i * 2.094) * 0.045, 1.16, mz + Math.sin(i * 2.094) * 0.045], size: [0.012, 0.8, 0.012] })), cylinder)
  provider.many(mast, range(9).flatMap((j) => range(3).map((i): Item => ({ pos: [mx + Math.cos(i * 2.094 + 1.047) * 0.0225, 0.82 + j * 0.085, mz + Math.sin(i * 2.094 + 1.047) * 0.0225], size: [0.08, 0.006, 0.006], rot: [0, -(i * 2.094 + 1.047) + Math.PI / 2, 0.5 * (j % 2 ? 1 : -1)] }))))
  provider.manySoft(provider.mat('#c3c4c1', 0, 0.6), [0.04, 0.2, 0.06], range(3).map((i): V => [mx + Math.cos(i * 2.094) * 0.09, 1.44, mz + Math.sin(i * 2.094) * 0.09]), 0.01)

  // ── The exchange, with glass walls so its switches show
  const exchange = part('exchange', [0, 0.8, 0], [EXCHANGE[0], 1.05, EXCHANGE[1]])
  const [ex, ez] = EXCHANGE
  const slab = exchange.mat(CONCRETE, 0, 0.9)
  const black = exchange.mat('#292a2b', 0.1, 0.6)
  exchange.add(slab, [ex, 0.045, ez], [1.62, 0.09, 1.22])
  exchange.add(slab, [ex, 0.86, ez], [1.7, 0.09, 1.3])
  exchange.add(exchange.mat('#4b4f51', 0, 0.95), [ex, 0.907, ez], [1.6, 0.006, 1.2])
  exchange.add(exchange.mat('#ffe6c0', 0, 0.4), [ex, 0.808, ez + 0.1], [1.2, 0.008, 0.05])
  exchange.many(black, [-1, 1].flatMap((s) => [
    ...range(6).map((i): Item => ({ pos: [ex - 0.76 + i * 0.304, 0.45, ez + s * 0.56], size: [0.022, 0.73, 0.03] })),
    ...range(4).map((i): Item => ({ pos: [ex + s * 0.76, 0.45, ez - 0.56 + i * 0.3733], size: [0.03, 0.73, 0.022] })),
  ]))
  exchange.add(exchange.mat('#8fb0c0', 0.1, 0.06, 0.2), [ex, 0.45, ez], [1.5, 0.72, 1.1])
  exchange.manySoft(exchange.mat('#202122', 0.1, 0.6), [0.2, 0.6, 0.4], range(5).map((i): V => [ex - 0.56 + i * 0.28, 0.39, ez + 0.1]), 0.008)
  exchange.many(exchange.mat('#3e4041', 0.15, 0.6), range(5).flatMap((i) => range(9).map((j): Item => ({ pos: [ex - 0.56 + i * 0.28, 0.14 + j * 0.06, ez + 0.302], size: [0.17, 0.045, 0.006] }))))
  exchange.many(exchange.mat('#a9e6c4', 0, 0.4), range(5).flatMap((i) => range(9).flatMap((j) => range(5).map((k): Item => ({ pos: [ex - 0.62 + i * 0.28 + k * 0.027, 0.14 + j * 0.06, ez + 0.306], size: [0.012, 0.009, 0.004] })))))
  exchange.face(exchange.skin(labelTexture(['EXCHANGE'], CONCRETE, '#25292b', 512, 60, 46), CONCRETE, 0, 0.9), [ex, 0.86, ez + 0.6515], 0.64, 0.075, [0, 0, 0])
  rooftop(exchange, [[ex - 0.4, 0.99, ez - 0.2], [ex, 0.99, ez - 0.2], [ex + 0.4, 0.99, ez - 0.2]], [0.3, 0.16, 0.36])

  // ── The data center, with its chillers on the roof and generators beside it
  const datacenter = part('datacenter', [0, 0.8, 0], [DC[0], 1.75, DC[1]])
  const fans = buildDatacenter(datacenter)

  // ── What moves: out over Wi-Fi, then as light through the fiber, and back again
  const lift = (run: V[]) => run.map(([x, , z]) => at(cables, x, 0.1, z))
  const wire = [...lift(TO_PROVIDER), at(provider, ax, 0.24, az + 0.5), ...lift(TO_EXCHANGE), at(exchange, ex, 0.5, ez + 0.62), ...lift(TO_DC)]
  const trip = [at(laptop, lid.x - Math.sin(lean) * tall, lid.y + tall, lz), at(wifi, WIFI[0], WIFI[1] + 0.1, WIFI[2] + 0.1), at(wifi, WIFI[0], 0.4, 0.22), ...wire]
  const flows: FlowPath[] = []
  const flow = (name: Flow, color: [string, string], count: number, size: number, pts: (() => THREE.Vector3)[]) => flows.push({ flow: name, color, count, size, points: path(...pts) })
  flow('question', ['#ffd9a0', '#ffd9a0'], 44, 0.075, trip)
  flow('answer', ['#a8f0c6', '#a8f0c6'], 44, 0.075, [...trip].reverse())
  for (const run of OTHERS) {
    flow('traffic', ['#aebcc4', '#aebcc4'], 5, 0.05, lift(run))
    flow('traffic', ['#aebcc4', '#aebcc4'], 5, 0.05, lift(run).reverse())
  }

  let clock = 0
  return {
    root, parts, flows,
    update: ({ flows: moving, dt }) => {
      const back = moving.includes('answer')
      answered.visible = back
      asking.visible = !back
      clock += dt
      if (dt && !back) type(clock)
      for (const f of fans) f.rotation.y += dt * 6
    },
    views: {
      whole: WHOLE,
      home: { pos: [-2.6, 2.6, 5.45], target: [-5.42, 0.84, 1.15] },
      laptop: { pos: [-4.7, 1.5, 2.6], target: [-6.05, 0.84, 1.72] },
      wifi: { pos: [-3.5, 1.75, 2.3], target: [-4.4, 1.05, 0.55] },
      datacenter: { pos: [2, 4.2, 7.4], target: [5.2, 0.6, 0.7] },
      land: WHOLE,
      cables: WHOLE,
    },
  }
}

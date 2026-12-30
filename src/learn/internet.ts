// The way from someone's home to the data center, as a model landscape on the table: a cutaway house, the
// fiber in the ground, the provider, an exchange, and the building everything else happens in. Not to scale.
import * as THREE from 'three'
import { at, ball, box, cylinder, dice, labelTexture, maker, paint, path, propeller, range } from './kit'
import type { Exhibit, FlowPath, Item, Part, V } from './kit'
import type { Flow } from './content'

const W = 15.6
const D = 8.6
/** Where things stand, as x and z */
const HOUSE = [-5.4, 1.5] as const
const PROVIDER = [-1.7, 2.3] as const
const EXCHANGE = [1.1, -1.9] as const
const DC = [5.2, 0.7] as const
const LAPTOP: V = [-6.02, 0.78, 1.75]
const WIFI: V = [-4.35, 1.12, 0.52]
/** Under the street, past the provider, over the hills to the exchange, and on */
const TO_PROVIDER: V[] = [[-4.35, 0.04, 0.3], [-3.3, 0.04, 0.3], [-3.3, 0.04, 3.4], [-1.7, 0.04, 3.4], [-1.7, 0.04, 2.8]]
const TO_EXCHANGE: V[] = [[-1.1, 0.04, 2.3], [-0.2, 0.04, 2.3], [-0.2, 0.04, 0.3], [-1.4, 0.04, -0.6], [-1.4, 0.04, -1.9], [0.3, 0.04, -1.9]]
const TO_DC: V[] = [[1.9, 0.04, -1.9], [2.7, 0.04, -1.9], [2.7, 0.04, 0.7], [3.4, 0.04, 0.7]]
/** Other networks that meet at the exchange */
const OTHERS: V[][] = [
  [[1.1, 0.04, -2.5], [1.1, 0.04, -4.2]], [[1.6, 0.04, -2.5], [1.6, 0.04, -3.3], [6.8, 0.04, -3.3], [7.7, 0.04, -3.3]],
  [[0.6, 0.04, -2.5], [0.6, 0.04, -3.4], [-3.6, 0.04, -3.4], [-7.7, 0.04, -3.4]],
]
const RIVER: [number, number][] = [[-2.7, -4.3], [-2.4, -2.6], [-2.7, -1.2], [-2.1, 0.4], [-2.6, 1.6], [-2.3, 3], [-2.6, 4.3]]
const HILLS: V[] = [[-5.6, 1.5, -2.2], [-4.2, 1.0, -2.5], [4.6, 0.9, -2.2], [6.3, 1.3, -2.3]]

/** Fields, the river, the streets and the paved yards */
const map = () => paint(2048, Math.round((2048 * D) / W), (g) => {
  const k = 2048 / W
  g.setTransform(k, 0, 0, k, (W / 2) * k, (D / 2) * k)
  const r = dice(21)
  g.fillStyle = '#4f7a4a'
  g.fillRect(-W / 2, -D / 2, W, D)
  for (let i = 0; i < 70; i++) {
    g.fillStyle = ['#5a8650', '#47704a', '#6d8f4f', '#7d9455', '#56804a'][Math.floor(r() * 5)]
    g.save()
    g.translate((r() - 0.5) * W, (r() - 0.5) * D)
    g.rotate((r() - 0.5) * 0.5)
    g.fillRect(-0.7, -0.5, 0.8 + r(), 0.5 + r() * 0.7)
    g.restore()
  }
  const line = (points: readonly (readonly [number, number])[], color: string, width: number, dash: number[] = []) => {
    g.strokeStyle = color
    g.lineWidth = width
    g.lineCap = dash.length ? 'butt' : 'round'
    g.lineJoin = 'round'
    g.setLineDash(dash)
    g.beginPath()
    points.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z)))
    g.stroke()
    g.setLineDash([])
  }
  line(RIVER, '#c9bd8d', 0.62)
  line(RIVER, '#3f86ad', 0.48)
  for (const road of [[[-7.8, 3.75], [7.8, 3.75]], [[2.2, 3.75], [2.2, -4.3]], [[-3.65, 3.75], [-3.65, -4.3]]] as [number, number][][]) {
    line(road, '#3d4247', 0.4)
    line(road, '#d9d3b8', 0.025, [0.16, 0.14])
  }
  g.fillStyle = '#7c8286'
  g.fillRect(DC[0] - 2.35, DC[1] - 1.85, 4.7, 3.9)
  g.fillRect(PROVIDER[0] - 0.8, PROVIDER[1] - 0.65, 1.6, 1.3)
  g.fillRect(EXCHANGE[0] - 1, EXCHANGE[1] - 0.8, 2, 1.6)
})

const near = (x: number, z: number, [a, b]: readonly [number, number], w: number, d: number) => Math.abs(x - a) < w && Math.abs(z - b) < d
const alongRun = (x: number, z: number, run: V[], gap: number) => run.slice(1).some((b, i) => {
  const a = run[i]
  const t = THREE.MathUtils.clamp(((x - a[0]) * (b[0] - a[0]) + (z - a[2]) * (b[2] - a[2])) / ((b[0] - a[0]) ** 2 + (b[2] - a[2]) ** 2), 0, 1)
  return Math.hypot(x - a[0] - t * (b[0] - a[0]), z - a[2] - t * (b[2] - a[2])) < gap
})
const taken = (x: number, z: number) =>
  near(x, z, HOUSE, 2.05, 1.75) || near(x, z, PROVIDER, 1, 0.9) || near(x, z, EXCHANGE, 1.25, 1) || near(x, z, DC, 2.6, 2.2)
  || Math.abs(z - 3.75) < 0.36 || Math.abs(x - 2.2) < 0.36 || Math.abs(x + 3.65) < 0.36
  || alongRun(x, z, RIVER.map(([a, b]): V => [a, 0, b]), 0.45) || [TO_PROVIDER, TO_EXCHANGE, TO_DC, ...OTHERS].some((run) => alongRun(x, z, run, 0.3))

export function buildInternet(): Exhibit {
  const root = new THREE.Group()
  const parts: Part[] = []
  const part = maker(root, parts)

  // ── The land, with small towns and woods to show there is a lot of it
  const land = part('land', [0, 0, 0], [0.4, 0.1, 3.3])
  land.soft(land.mat('#4a3b2c', 0, 0.95), [0, -0.23, 0], [W, 0.42, D], 0.06)
  land.face(land.skin(map(), '#4f7a4a', 0, 0.95), [0, 0.001, 0], W - 0.06, D - 0.06)
  const grass = land.mat('#507a49', 0, 0.95)
  for (const [x, h, z] of HILLS) land.add(grass, [x, -0.1, z], [2.3, h, 1.5], ball)
  const r = dice(5)
  const trees: Item[] = []
  const trunks: Item[] = []
  for (let i = 0; i < 900 && trees.length < 150; i++) {
    const x = (r() - 0.5) * (W - 0.5)
    const z = (r() - 0.5) * (D - 0.4)
    if (taken(x, z) || HILLS.some(([a, , c]) => near(x, z, [a, c], 1.1, 0.75))) continue
    const h = 0.26 + r() * 0.24
    trees.push({ pos: [x, 0.08 + h / 2, z], size: [h * 0.62, h, h * 0.62] })
    trunks.push({ pos: [x, 0.05, z], size: [0.04, 0.12, 0.04] })
  }
  land.many(land.mat('#2f5f3a', 0, 0.9), trees, new THREE.ConeGeometry(0.5, 1, 7))
  land.many(land.mat('#5a4330', 0, 0.9), trunks, cylinder)
  const walls: Item[] = []
  const roofs: Item[] = []
  for (let i = 0; i < 500 && walls.length < 34; i++) {
    // Two towns, either side of the river
    const [cx, cz] = i % 2 ? [-0.7, -3.2] : [0.9, 1.2]
    const x = cx + (r() - 0.5) * 2.6
    const z = cz + (r() - 0.5) * 1.8
    if (taken(x, z) || Math.abs(z) > D / 2 - 0.3 || walls.some((w) => near(x, z, [w.pos[0], w.pos[2]], 0.34, 0.34))) continue
    walls.push({ pos: [x, 0.09, z], size: [0.24, 0.18, 0.2] })
    roofs.push({ pos: [x, 0.235, z], size: [0.38, 0.13, 0.34], rot: [0, Math.PI / 4, 0] })
  }
  land.many(land.mat('#d8cdb8', 0, 0.85), walls)
  land.many(land.mat('#9a4b38', 0, 0.8), roofs, new THREE.ConeGeometry(0.5, 1, 4))

  // ── A house with its front and half its roof taken away
  const home = part('home', [0, 0, 0], [HOUSE[0] + 0.9, 1.75, 0.45])
  const [hx, hz] = HOUSE
  const plaster = home.mat('#e6ddcc', 0, 0.9)
  const timber = home.mat('#8a6040', 0, 0.75)
  home.soft(home.mat('#9aa0a3', 0, 0.9), [hx, 0.04, hz], [3.3, 0.1, 2.3], 0.02)
  home.add(home.mat('#b07f52', 0, 0.6), [hx, 0.1, hz], [3.16, 0.03, 2.16])
  home.many(timber, range(8).map((i) => ({ pos: [hx, 0.1175, hz - 0.95 + i * 0.27], size: [3.14, 0.002, 0.012] })))
  home.add(plaster, [hx, 0.85, hz - 1.08], [3.2, 1.5, 0.08])
  home.add(plaster, [hx - 1.58, 0.85, hz], [0.08, 1.5, 2.2])
  const tiles = home.mat('#8f4636', 0, 0.8)
  home.add(tiles, [hx, 1.86, hz - 0.72], [3.5, 0.07, 1.12], box, [-0.62, 0, 0])
  home.many(home.mat('#743629', 0, 0.85), range(6).map((i) => ({ pos: [hx, 1.62 + i * 0.105, hz - 1.09 + i * 0.147], size: [3.52, 0.03, 0.05], rot: [-0.62, 0, 0] as V })))
  home.soft(home.mat('#a5553f', 0, 0.9), [hx + 1.05, 2.1, hz - 0.85], [0.3, 0.7, 0.3], 0.02)
  // Window, picture, rug, shelf of books, plant and lamp
  home.add(home.mat('#f4f1ea', 0, 0.6), [hx - 0.35, 1.02, hz - 1.03], [0.74, 0.66, 0.05])
  home.add(home.mat('#8fc6ec', 0.1, 0.2), [hx - 0.35, 1.02, hz - 1.0], [0.64, 0.56, 0.02])
  home.many(home.mat('#f4f1ea', 0, 0.6), [{ pos: [hx - 0.35, 1.02, hz - 0.985], size: [0.03, 0.56, 0.02] }, { pos: [hx - 0.35, 1.02, hz - 0.985], size: [0.64, 0.03, 0.02] }])
  home.add(home.mat('#31578a', 0, 0.95), [hx + 0.35, 0.123, hz + 0.3], [1.5, 0.012, 1.1])
  home.add(home.mat('#c9d4e2', 0, 0.95), [hx + 0.35, 0.13, hz + 0.3], [1.3, 0.008, 0.9])
  home.add(timber, [hx + 1.05, 0.98, hz - 0.96], [0.86, 0.035, 0.2])
  home.many(home.mat('#c2703a', 0, 0.8), range(3).map((i) => ({ pos: [hx + 0.72 + i * 0.06, 1.1, hz - 0.96], size: [0.045, 0.2, 0.14] })))
  home.many(home.mat('#3c7c74', 0, 0.8), range(2).map((i) => ({ pos: [hx + 1.34 + i * 0.06, 1.09, hz - 0.96], size: [0.045, 0.18, 0.14] })))
  home.add(home.mat('#b9603c', 0, 0.8), [hx + 1.3, 0.22, hz - 0.72], [0.22, 0.22, 0.22], cylinder)
  home.many(home.mat('#3f8a4c', 0, 0.8), range(7).map((i) => ({ pos: [hx + 1.3 + Math.cos(i * 0.9) * 0.1, 0.48, hz - 0.72 + Math.sin(i * 0.9) * 0.1], size: [0.07, 0.42, 0.03], rot: [Math.sin(i * 0.9) * 0.4, i * 0.9, -Math.cos(i * 0.9) * 0.4] as V })), ball)
  // Sofa under the shelf
  const fabric = home.mat('#6d7f92', 0, 0.95)
  home.soft(fabric, [hx + 0.6, 0.27, hz - 0.72], [1.0, 0.26, 0.5], 0.07)
  home.soft(fabric, [hx + 0.6, 0.45, hz - 0.93], [1.0, 0.46, 0.14], 0.06)
  // Desk and chair
  home.soft(timber, [hx - 0.75, 0.64, hz + 0.25], [0.72, 0.05, 1.15], 0.015)
  home.many(timber, [-1, 1].flatMap((a) => [-1, 1].map((b): Item => ({ pos: [hx - 0.75 + a * 0.31, 0.37, hz + 0.25 + b * 0.52], size: [0.045, 0.5, 0.045] }))))
  home.add(home.mat('#e8e4da', 0, 0.5), [hx - 0.85, 0.72, hz + 0.68], [0.1, 0.12, 0.1], cylinder)
  const chair = home.mat('#39424b', 0.2, 0.7)
  const px = hx + 0.02
  const pz = hz + 0.25
  home.soft(chair, [px, 0.42, pz], [0.42, 0.06, 0.42], 0.025)
  home.soft(chair, [px + 0.23, 0.7, pz], [0.05, 0.42, 0.38], 0.02)
  home.add(chair, [px, 0.27, pz], [0.05, 0.26, 0.05], cylinder)
  home.many(chair, [0, 1].map((i): Item => ({ pos: [px, 0.14, pz], size: [0.44, 0.035, 0.05], rot: [0, i * 1.57 + 0.78, 0] })))
  // The person asking, typing with their back to the room
  const shirt = home.mat('#e2a13b', 0, 0.9)
  const skin = home.mat('#b57d57', 0, 0.7)
  const jeans = home.mat('#37506f', 0, 0.9)
  const limb = new THREE.CapsuleGeometry(0.5, 1, 4, 10)
  const bone = (m: THREE.Material, a: V, b: V, thick: number) => {
    const from = new THREE.Vector3(...a)
    const to = new THREE.Vector3(...b)
    // The capsule is one thick at each end and two long
    const mesh = home.add(m, from.clone().add(to).multiplyScalar(0.5).toArray(), [thick, (from.distanceTo(to) + thick) / 2, thick], limb)
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.sub(from).normalize())
  }
  bone(shirt, [px + 0.06, 0.55, pz], [px - 0.01, 0.86, pz], 0.27)
  bone(skin, [px - 0.01, 0.96, pz], [px - 0.02, 1.06, pz], 0.09)
  home.add(skin, [px - 0.04, 1.16, pz], [0.23, 0.27, 0.22], ball)
  home.add(home.mat('#2d211b', 0, 0.95), [px - 0.005, 1.2, pz], [0.26, 0.26, 0.25], ball)
  for (const s of [-1, 1]) {
    bone(shirt, [px, 0.9, pz + s * 0.16], [px - 0.12, 0.7, pz + s * 0.2], 0.095)
    bone(skin, [px - 0.12, 0.7, pz + s * 0.2], [px - 0.44, 0.72, pz + s * 0.09], 0.065)
    bone(jeans, [px + 0.02, 0.5, pz + s * 0.09], [px - 0.36, 0.5, pz + s * 0.1], 0.13)
    bone(jeans, [px - 0.36, 0.5, pz + s * 0.1], [px - 0.33, 0.18, pz + s * 0.1], 0.1)
    home.soft(home.mat('#f0eee8', 0, 0.8), [px - 0.38, 0.15, pz + s * 0.1], [0.2, 0.07, 0.09], 0.03)
  }

  // ── The laptop. Its screen shows the question, then the answer
  const laptop = part('laptop', [0, 0.5, 0], [LAPTOP[0] - 0.3, 1.16, LAPTOP[2] + 0.15])
  const shell = laptop.mat('#b9c0c6', 0.8, 0.35)
  laptop.soft(shell, [LAPTOP[0] - 0.02, 0.68, LAPTOP[2]], [0.34, 0.025, 0.5], 0.01)
  laptop.add(laptop.mat('#23282d', 0, 0.8), [LAPTOP[0] + 0.0, 0.694, LAPTOP[2]], [0.18, 0.004, 0.44])
  const lean = 0.24
  const lid = laptop.soft(shell, [LAPTOP[0] - 0.235, 0.85, LAPTOP[2]], [0.02, 0.34, 0.5], 0.01)
  lid.rotation.z = lean
  const screen = (lines: string[], ink: string) => {
    const m = laptop.face(laptop.skin(labelTexture(lines, '#f3f7fb', ink, 512, 340, 64), '#f3f7fb', 0, 0.4), [LAPTOP[0] - 0.221, 0.852, LAPTOP[2]], 0.46, 0.3, [0, Math.PI / 2, 0])
    m.rotation.order = 'YXZ'
    m.rotation.x = -lean
    return m
  }
  const asking = screen(['What color', 'is the sky?'], '#12324a')
  const answered = screen(['Blue. Air', 'scatters blue', 'light the most.'], '#0b5cad')

  // ── The box that joins the home to the street, with the fiber coming in through the wall
  const wifi = part('wifi', [0, 0.5, 0], [WIFI[0], WIFI[1] + 0.14, WIFI[2]])
  wifi.soft(wifi.mat('#f2f4f5', 0, 0.45), WIFI, [0.36, 0.1, 0.2], 0.025)
  wifi.many(wifi.mat('#22272b', 0, 0.6), [-1, 1].map((s) => ({ pos: [WIFI[0] + s * 0.14, WIFI[1] + 0.16, WIFI[2] - 0.06], size: [0.025, 0.28, 0.025] })), cylinder)
  wifi.many(wifi.mat('#35e08a', 0, 0.4), range(4).map((i) => ({ pos: [WIFI[0] - 0.09 + i * 0.05, WIFI[1], WIFI[2] + 0.102], size: [0.02, 0.02, 0.01] })))
  wifi.pipe(wifi.mat('#f0c33c', 0, 0.5), [[WIFI[0] + 0.1, WIFI[1], WIFI[2] - 0.05], [WIFI[0] + 0.1, WIFI[1] - 0.02, 0.32], [WIFI[0], 0.6, 0.31], [WIFI[0], 0.06, 0.3]], 0.016, 0.06)

  // ── Fiber in the ground, drawn on top of it so it can be followed
  const cables = part('cables', [0, 0.25, 0], [-0.75, 0.12, -0.1])
  cables.pipes(cables.mat('#f08a2c', 0, 0.5), [TO_PROVIDER, TO_EXCHANGE, TO_DC], 0.055, 0.22)
  cables.pipes(cables.mat('#7a6f63', 0, 0.6), OTHERS, 0.035, 0.22)
  cables.many(cables.mat('#8d959b', 0.7, 0.4), ([[-3.3, 1.9], [-0.2, 1.3], [-1.4, -1.3], [2.7, -0.6]] as const).map(([x, z]) => ({ pos: [x, 0.05, z], size: [0.26, 0.09, 0.26] })), cylinder)

  const sign = (p: typeof land, words: string, [x, y, z]: V, w: number, h: number) =>
    p.face(p.skin(labelTexture([words], '#14202b', '#dff1ff', 512, Math.round((512 * h) / w), 46), '#14202b'), [x, y, z], w, h, [0, 0, 0])

  // ── The provider's building
  const provider = part('provider', [0, 0.8, 0], [PROVIDER[0], 1.0, PROVIDER[1]])
  const [ax, az] = PROVIDER
  provider.soft(provider.mat('#a4664c', 0, 0.9), [ax, 0.36, az], [1.15, 0.72, 0.9], 0.02)
  provider.soft(provider.mat('#6b7278', 0.2, 0.7), [ax, 0.75, az], [1.22, 0.07, 0.97], 0.02)
  provider.many(provider.mat('#bfe2f7', 0.1, 0.25), [-0.36, 0.36].map((o) => ({ pos: [ax + o, 0.24, az + 0.452], size: [0.24, 0.2, 0.02] })))
  provider.add(provider.mat('#2b3339', 0.2, 0.6), [ax, 0.18, az + 0.452], [0.2, 0.34, 0.02])
  sign(provider, 'PROVIDER', [ax, 0.53, az + 0.456], 0.9, 0.17)
  provider.add(provider.mat('#c5ccd1', 0.8, 0.35), [ax + 0.38, 1.12, az - 0.2], [0.03, 0.7, 0.03], cylinder)
  provider.many(provider.mat('#e8ecee', 0.1, 0.5), range(3).map((i) => ({ pos: [ax + 0.38, 1.36, az - 0.2], size: [0.14, 0.2, 0.05], rot: [0, (i * Math.PI * 2) / 3, 0] as V })))

  // ── The exchange, with glass walls so its switches show
  const exchange = part('exchange', [0, 0.8, 0], [EXCHANGE[0], 1.05, EXCHANGE[1]])
  const [ex, ez] = EXCHANGE
  exchange.soft(exchange.mat('#59636b', 0.3, 0.6), [ex, 0.05, ez], [1.6, 0.1, 1.2], 0.02)
  exchange.soft(exchange.mat('#59636b', 0.3, 0.6), [ex, 0.86, ez], [1.68, 0.1, 1.28], 0.02)
  exchange.many(exchange.mat('#aab3ba', 0.8, 0.35), [-1, 1].flatMap((a) => [-1, 1].map((b): Item => ({ pos: [ex + a * 0.76, 0.45, ez + b * 0.56], size: [0.06, 0.76, 0.06] }))))
  exchange.add(exchange.mat('#a9d8f2', 0.1, 0.1, 0.22), [ex, 0.45, ez], [1.5, 0.74, 1.1])
  exchange.manySoft(exchange.mat('#1b2126', 0.4, 0.5), [0.24, 0.62, 0.5], range(4).map((i): V => [ex - 0.51 + i * 0.34, 0.42, ez]), 0.015)
  exchange.many(exchange.mat('#46d7ff', 0, 0.4), range(4).flatMap((i) => range(6).map((j): Item => ({ pos: [ex - 0.51 + i * 0.34, 0.2 + j * 0.085, ez + 0.254], size: [0.18, 0.018, 0.01] }))))
  sign(exchange, 'EXCHANGE', [ex, 0.86, ez + 0.645], 0.8, 0.09)

  // ── The data center, with its chillers on the roof and generators beside it
  const datacenter = part('datacenter', [0, 0.8, 0], [DC[0], 1.75, DC[1]])
  const [dx, dz] = DC
  const panel = datacenter.mat('#c4cbd0', 0.3, 0.6)
  datacenter.soft(panel, [dx, 0.6, dz - 0.15], [3.5, 1.2, 2.5], 0.03)
  datacenter.many(datacenter.mat('#aab3ba', 0.4, 0.5), range(15).map((i) => ({ pos: [dx - 1.68 + i * 0.24, 0.6, dz + 1.105], size: [0.03, 1.16, 0.02] })))
  datacenter.many(datacenter.mat('#aab3ba', 0.4, 0.5), range(10).map((i) => ({ pos: [dx - 1.755, 0.6, dz - 1.3 + i * 0.25], size: [0.02, 1.16, 0.03] })))
  datacenter.soft(datacenter.mat('#7b858d', 0.4, 0.5), [dx, 1.23, dz - 0.15], [3.6, 0.08, 2.6], 0.02)
  datacenter.soft(datacenter.mat('#26323c', 0.3, 0.3), [dx - 0.95, 0.34, dz + 1.3], [1.3, 0.68, 0.5], 0.03)
  datacenter.many(datacenter.mat('#9ed2f2', 0.1, 0.2), range(4).map((i) => ({ pos: [dx - 1.38 + i * 0.29, 0.36, dz + 1.553], size: [0.24, 0.44, 0.01] })))
  datacenter.many(datacenter.mat('#59636b', 0.5, 0.5), range(2).map((i) => ({ pos: [dx + 0.55 + i * 0.7, 0.3, dz + 1.11], size: [0.5, 0.58, 0.03] })))
  sign(datacenter, 'DATA CENTER', [dx + 0.75, 0.88, dz + 1.122], 1.6, 0.27)
  // Where the fiber goes in
  datacenter.soft(datacenter.mat('#f08a2c', 0.1, 0.6), [dx - 1.78, 0.16, dz], [0.1, 0.3, 0.34], 0.02)
  const fans: THREE.Group[] = []
  for (const i of range(3)) {
    const x = dx - 1.05 + i * 1.05
    datacenter.soft(datacenter.mat('#e3e7ea', 0.3, 0.5), [x, 1.39, dz - 0.35], [0.84, 0.24, 1.3], 0.03)
    for (const o of [-0.32, 0.32]) fans.push(propeller(datacenter, [x, 1.53, dz - 0.35 + o], 0.52))
  }
  datacenter.manySoft(datacenter.mat('#3f7a5a', 0.3, 0.5), [0.42, 0.42, 0.8], [-0.9, 0.05, 1].map((o): V => [dx + 2.05, 0.23, dz + o]), 0.03)

  // ── What moves: out over Wi-Fi, then as light through the fiber, and back again
  const lift = (run: V[]) => run.map(([x, , z]) => at(cables, x, 0.17, z))
  const wire = [...lift(TO_PROVIDER), at(provider, ax, 0.3, az + 0.5), ...lift(TO_EXCHANGE), at(exchange, ex, 0.5, ez + 0.62), ...lift(TO_DC)]
  const trip = [at(laptop, LAPTOP[0] - 0.05, 0.86, LAPTOP[2]), at(wifi, WIFI[0], WIFI[1] + 0.1, WIFI[2] + 0.1), at(wifi, WIFI[0], 0.4, 0.22), ...wire]
  const flows: FlowPath[] = []
  const flow = (name: Flow, color: [string, string], count: number, size: number, pts: (() => THREE.Vector3)[]) => flows.push({ flow: name, color, count, size, points: path(...pts) })
  flow('question', ['#ffd166', '#ffd166'], 34, 0.13, trip)
  flow('answer', ['#5ff0a8', '#5ff0a8'], 34, 0.13, [...trip].reverse())
  for (const run of OTHERS) {
    flow('traffic', ['#9fc4dc', '#9fc4dc'], 5, 0.09, lift(run))
    flow('traffic', ['#9fc4dc', '#9fc4dc'], 5, 0.09, lift(run).reverse())
  }

  return {
    root, parts, flows,
    update: ({ flows: moving, dt }) => {
      const back = moving.includes('answer')
      answered.visible = back
      asking.visible = !back
      for (const f of fans) f.rotation.y += dt * 6
    },
    views: {
      whole: { pos: [0, 16.4, 15.1], target: [0, 0, 0.2] },
      home: { pos: [-2.3, 2.75, 5.5], target: [-5.25, 0.72, 1.2] },
      laptop: { pos: [-4.5, 1.7, 3.4], target: [-5.9, 0.8, 1.7] },
      wifi: { pos: [-3.2, 2, 3], target: [-4.5, 0.95, 0.6] },
      datacenter: { pos: [2.2, 4.6, 8], target: [5.1, 0.6, 0.6] },
      land: { pos: [0, 16.4, 15.1], target: [0, 0, 0.2] },
      cables: { pos: [0, 16.4, 15.1], target: [0, 0, 0.2] },
    },
  }
}

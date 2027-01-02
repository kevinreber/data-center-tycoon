// The GPU server. 1 unit = 10 cm. Shapes and positions are simplified; sizes are close to the real hardware.
import * as THREE from 'three'
import { at, BLUE, boardTexture, COPPER, crop, cylinder, fan, GOLD, hexagon, labelTexture, maker, path, range, RED, sprinkle, v, ventTexture } from './kit'
import type { Exhibit, FlowPath, Item, Part, V } from './kit'
import type { Flow } from './content'
import { MODULE_SIZE, PLATE_LABEL, PORT_X } from './gpu'
import { gpuFace } from '@/game3d/textures'

const both = [-1, 1]

export function buildServer(): Exhibit {
  const root = new THREE.Group()
  const parts: Part[] = []
  const part = maker(root, parts)
  const W = 4.4
  const H = 3.56
  const D = 8.8

  // ── Case
  const lid = part('lid', [0, 3.4, 0], [1.7, H, 2.6])
  lid.soft(lid.mat('#8d969e', 0.75, 0.4), [0, H, 0], [W, 0.05, D], 0.02)
  for (const s of both) lid.add(lid.mat('#7f8890', 0.75, 0.42), [s * (W / 2 - 0.015), H - 0.12, 0], [0.03, 0.22, D])
  lid.face(lid.skin(ventTexture(44, 10), '#6d767d', 0.6, 0.5), [0, H + 0.027, -3.0], 3.7, 1.0)
  lid.face(lid.skin(labelTexture(['CAUTION', '130 kg / LIFT ONLY'], '#e2b52e', '#14171a', 320, 110, 28), '#e2b52e'), [1.2, H + 0.027, 3.1], 1.3, 0.45)
  lid.face(lid.skin(labelTexture(['AIRFLOW  >>>>'], '#8d969e', '#2b3238', 320, 70, 30), '#8d969e', 0.5, 0.5), [-1.0, H + 0.027, 1.6], 1.4, 0.3, [-Math.PI / 2, 0, Math.PI / 2])
  lid.screws(both.flatMap((s) => range(5).map((i): V => [s * 2.05, H + 0.04, -3.9 + i * 1.95])), 0.12)

  // The gold bezel in front of the fans comes away with the cover
  const bezel = lid.device(gpuFace())
  lid.soft(lid.mat('#1b1d20', 0.4, 0.5), [0, 2.5, D / 2 + 0.03], [W, 2.06, 0.08], 0.02)
  lid.add(bezel, [0, 2.5, D / 2 + 0.073], [W - 0.06, 2.0, 1], crop(36, 26, 952, 478, 1024, 640))

  // The tub stays put, so the parts have somewhere to come from
  const tubParts: Part[] = []
  const tub = maker(root, tubParts)('tub', [0, 0, 0], [0, 0, 0])
  delete tub.group.userData.part
  const steel = tub.mat('#59626a', 0.65, 0.48)
  tub.add(steel, [0, 0, 0], [W, 0.06, D])
  for (const s of both) {
    tub.add(steel, [s * W / 2, 0.75, 0], [0.05, 1.5, D])
    // Slide rails that hang the server in the rack
    tub.add(tub.mat('#aab2b8', 0.85, 0.35), [s * (W / 2 + 0.06), 0.8, 0], [0.06, 0.34, D * 0.94])
    tub.many(tub.mat('#2c3338', 0.4, 0.6), range(9).map((i) => ({ pos: [s * (W / 2 + 0.095), 0.8, -3.6 + i * 0.9], size: [0.01, 0.1, 0.3] })))
    tub.soft(tub.mat('#30373d', 0.5, 0.5), [s * (W / 2 + 0.16), 0.75, D / 2], [0.3, 1.5, 0.08], 0.02)
  }
  tub.many(tub.mat(GOLD, 0.9, 0.4), range(24).map((i) => ({ pos: [-1.95 + (i % 4) * 1.3, 0.07, -1.9 + Math.floor(i / 4) * 0.84], size: [0.09, 0.08, 0.09] })), hexagon)

  // ── Upper deck: eight GPUs in two columns, with the switches that join them behind
  const gx = [-1.05, 1.05]
  const gz = [2.55, 1.25, -0.05, -1.35]
  const deck = 1.75
  const gpus = part('gpus', [0, 1.7, 0], [-1.05, deck + 0.7, 2.55])
  gpus.add(gpus.mat('#0f2a20', 0.1, 0.7), [0, deck, 0.1], [4.1, 0.07, 6.6])
  gpus.face(gpus.lacquer(boardTexture(4.1, 6.6, '#133629', '#23614a', 41, [['GPU BASEBOARD', 0.28, 0.985]]), '#133629'), [0, deck + 0.036, 0.1], 4.08, 6.58)
  const seats = gx.flatMap((x) => gz.map((z) => [x, z] as const))
  sprinkle(gpus, 170, 3.9, 6.4, deck + 0.036, 17, (x, z) => seats.some(([a, b]) => Math.abs(x - a) < 0.92 && Math.abs(z - b) < 0.6) || z < -1.95, 0.06)
  // The modules are the ones in gpu.ts with everything on: same places and sizes, at an eighth of the scale
  const G = MODULE_SIZE
  const seated = (spots: V[]) => seats.flatMap(([x, z]) => spots.map((p): V => [x + p[0] * G, deck + 0.14 + p[1] * G, z + p[2] * G]))
  const each = (spots: V[], size: V): Item[] => seated(spots).map((pos) => ({ pos, size: [size[0] * G, size[1] * G, size[2] * G] }))
  const blocksOf = (m: THREE.Material, [w, h, d]: V, spots: V[], radius = 0.01) => gpus.manySoft(m, [w * G, h * G, d * G], seated(spots), radius)
  blocksOf(gpus.mat('#15362a', 0.2, 0.6), [14, 0.3, 7.8], [[0, 0, 0]])
  gpus.many(gpus.mat('#15181b', 0.2, 0.6), each([[-4.6, -0.5, 0], [4.6, -0.5, 0]], [1.4, 0.6, 6]))
  blocksOf(gpus.mat('#4b5157', 0.55, 0.5), [0.62, 0.5, 0.6], both.flatMap((s) => [4.1, 5.45].flatMap((x) => range(8).map((i): V => [s * x, 0.36, -2.75 + i * 0.786]))), 0.008)
  gpus.many(gpus.mat('#b9c0c5', 0.85, 0.3), each(both.flatMap((s) => both.flatMap((e) => [4.3, 4.82].map((x): V => [s * x, 0.42, e * 3.52]))), [0.44, 0.62, 0.44]), cylinder)
  const copper = gpus.mat(COPPER, 0.92, 0.32)
  const posts = both.flatMap((s) => both.map((e): V => [s * 3.85, 0, e * 2.6]))
  const on = (y: number): V[] => posts.map(([x, , z]) => [x, y, z])
  const ports: V[] = [[-PORT_X, 0, 0], [PORT_X, 0, 0]]
  const over = (y: number): V[] => ports.map(([x]) => [x, y, 0])
  blocksOf(copper, [7, 0.87, 6.6], [[0, 1.225, 0]])
  blocksOf(copper, [0.8, 0.2, 0.7], on(0.92), 0.005)
  gpus.many(gpus.mat('#b8bfc4', 0.9, 0.3), each(on(1.26), [0.6, 0.5, 0.6]), cylinder)
  gpus.many(gpus.mat('#c3cacf', 0.9, 0.3), each(on(1.56), [0.4, 0.18, 0.4]), cylinder)
  gpus.many(gpus.mat('#c3cacf', 0.9, 0.3), each([-3.1, 3.1].flatMap((z) => [-3.3, -1.1, 1.1, 3.3].map((x): V => [x, 1.69, z])), [0.2, 0.09, 0.2]), cylinder)
  gpus.many(gpus.mat('#aeb6bc', 0.9, 0.3), each(over(1.76), [0.95, 0.26, 0.95]), hexagon)
  gpus.many(gpus.mat('#aeb6bc', 0.9, 0.3), each(over(2.05), [0.74, 0.4, 0.74]), cylinder)
  // Every module keeps its own short hoses. The manifolds plug into the ends
  const hose = (x: number) => seats.map(([a, c]) => [[x, 2, 0], [x, 3, 0], [x, 3, -5]].map(([p, q, r]): V => [a + p * G, deck + 0.14 + q * G, c + r * G]))
  gpus.pipes(gpus.mat(BLUE, 0.1, 0.4), hose(-PORT_X), 0.3 * G, 0.6 * G)
  gpus.pipes(gpus.mat(RED, 0.1, 0.4), hose(PORT_X), 0.3 * G, 0.6 * G)
  const plate = gpus.skin(labelTexture(...PLATE_LABEL), '#d9dee1', 0.3, 0.45)
  for (const [x, , z] of seated([[0, 0, 1.65]])) gpus.face(plate, [x, deck + 0.14 + 1.665 * G, z], 2.4 * G, 1.6 * G)

  const sw = part('nvswitch', [0, 1.7, -0.9], [-1.5, deck + 0.55, -2.6])
  const swx = range(4).map((i) => -1.5 + i)
  sw.manySoft(sw.mat('#1c5b41', 0.15, 0.55), [0.86, 0.06, 0.86], swx.map((x): V => [x, deck + 0.075, -2.6]), 0.02)
  sw.manySoft(sw.mat('#8f999f', 0.85, 0.35), [0.62, 0.07, 0.62], swx.map((x): V => [x, deck + 0.14, -2.6]), 0.02)
  sw.many(sw.mat('#a9b4bc', 0.88, 0.32), swx.flatMap((x) => range(15).map((i) => ({ pos: [x - 0.35 + i * 0.05, deck + 0.34, -2.6] as V, size: [0.016, 0.34, 0.78] as V }))))
  sw.screws(swx.flatMap((x) => both.map((s): V => [x + s * 0.38, deck + 0.14, -2.6 + s * 0.38])), 0.08)

  // ── Coolant: two manifolds, a pair of hoses per GPU, and quick couplings at the back
  const pipes = part('coolant', [0, 2.75, 0], [0.16, deck + 0.95, -1.9])
  const cold = pipes.mat(BLUE, 0.1, 0.38)
  const warm = pipes.mat(RED, 0.1, 0.38)
  const metal = pipes.mat('#b3bbc1', 0.9, 0.3)
  const py = deck + 0.82
  for (const [m, x] of [[cold, -0.16], [warm, 0.16]] as const) {
    pipes.pipe(m, [[x, py, -4.5], [x, py, 2.95]], 0.1)
    pipes.add(metal, [x, py, 2.97], [0.23, 0.08, 0.23], cylinder, [Math.PI / 2, 0, 0])
    for (const [z, d, w] of [[-4.2, 0.12, 0.27], [-4.5, 0.3, 0.25], [-4.72, 0.16, 0.3]]) pipes.add(metal, [x, py, z], [w, d, w], z === -4.72 ? hexagon : cylinder, [Math.PI / 2, 0, 0])
  }
  const joints: Item[] = []
  // Blue on the left of every module and red on the right, as in gpu.ts
  const end = deck + 0.14 + 3 * G
  const reach = 5 * G
  const along: V = [Math.PI / 2, 0, 0]
  const across: V = [0, 0, Math.PI / 2]
  for (const [x, z] of seats) {
    const [blue, red] = [x - PORT_X * G, x + PORT_X * G]
    const back = z - reach
    pipes.pipe(cold, [[-0.16, py, back], [blue, py, back], [blue, end, back], [blue, end, back + 0.1]], 0.04, 0.08)
    pipes.pipe(warm, [[0.16, py, back - 0.2], [red, py, back - 0.2], [red, end, back - 0.2], [red, end, back + 0.02]], 0.04, 0.08)
    joints.push({ pos: [blue, end, back + 0.04], size: [0.12, 0.08, 0.12], rot: along }, { pos: [red, end, back + 0.02], size: [0.12, 0.08, 0.12], rot: along })
    joints.push({ pos: [-0.16 + Math.sign(x) * 0.14, py, back], size: [0.13, 0.06, 0.13], rot: across }, { pos: [0.16 + Math.sign(x) * 0.14, py, back - 0.2], size: [0.13, 0.06, 0.13], rot: across })
  }
  pipes.many(metal, joints, cylinder)

  // ── Lower deck: the ordinary computer that feeds the GPUs
  const cpus = part('cpus', [0, 0.35, 0], [-1.05, 0.85, 0.6])
  cpus.add(cpus.mat('#0f2a20', 0.1, 0.7), [0, 0.14, 0.2], [4.1, 0.06, 4.4])
  cpus.face(cpus.lacquer(boardTexture(4.1, 4.4, '#133629', '#23614a', 77, [['SYSTEM BOARD', 0.36, 0.975], ['CPU0', 0.2, 0.62], ['CPU1', 0.72, 0.62]]), '#133629'), [0, 0.171, 0.2], 4.08, 4.38)
  sprinkle(cpus, 200, 3.9, 4.2, 0.171, 29, (x, z) => gx.some((g) => Math.abs(x - g) < 1.0) && z > -0.95 && z < 2.05, 0.06)
  for (const x of gx) {
    cpus.soft(cpus.mat('#23282c', 0.4, 0.5), [x, 0.2, 0.6], [0.78, 0.06, 0.9], 0.02)
    cpus.soft(cpus.mat('#b4bdc4', 0.88, 0.3), [x, 0.29, 0.6], [0.72, 0.12, 0.8], 0.02)
    // Copper pipes carry the heat up into the fins
    for (const s of both) for (const o of [0.12, 0.26]) cpus.pipe(cpus.mat(COPPER, 0.9, 0.35), [[x + s * 0.02, 0.35, 0.6 + s * o], [x + s * 0.27, 0.35, 0.6 + s * o], [x + s * 0.27, 0.78, 0.6 + s * o]], 0.025, 0.06)
  }
  cpus.many(cpus.mat('#8b959d', 0.88, 0.35), gx.flatMap((x) => range(13).map((i) => ({ pos: [x, 0.4 + i * 0.029, 0.6] as V, size: [0.72, 0.01, 0.84] as V }))))
  cpus.many(cpus.mat('#4b5157', 0.5, 0.5), gx.flatMap((x) => range(9).map((i) => ({ pos: [x - 0.36 + i * 0.09, 0.22, 2.2] as V, size: [0.07, 0.1, 0.07] as V }))))
  cpus.soft(cpus.mat('#15181b', 0.2, 0.45), [0, 0.2, -1.4], [0.34, 0.06, 0.34], 0.01)
  cpus.add(cpus.mat('#c9d0d4', 0.9, 0.25), [1.5, 0.19, -1.5], [0.2, 0.05, 0.2], cylinder)
  // Two small drives that hold the operating system
  cpus.many(cpus.mat('#1a2f6b', 0.1, 0.5), both.map((s) => ({ pos: [s * 0.08 - 1.4, 0.2, -1.5], size: [0.13, 0.02, 0.62] })))

  const mem = part('memory', [0, 0.95, 0], [0, 0.62, 1.5])
  const sticks = gx.flatMap((x) => both.flatMap((s) => range(8).map((i) => [x + s * (0.47 + (i % 4) * 0.13), i < 4 ? 1.35 : -0.25] as const)))
  mem.many(mem.mat('#14181b', 0.1, 0.6), sticks.map(([x, z]) => ({ pos: [x, 0.215, z], size: [0.075, 0.08, 1.32] })))
  mem.many(mem.mat('#e6e9ea', 0.1, 0.6), sticks.flatMap(([x, z]) => both.map((s) => ({ pos: [x, 0.31, z + s * 0.64] as V, size: [0.05, 0.22, 0.05] as V }))))
  mem.many(mem.mat('#1f6b45', 0.1, 0.55), sticks.map(([x, z]) => ({ pos: [x, 0.4, z], size: [0.016, 0.31, 1.22] })))
  mem.many(mem.mat(GOLD, 0.9, 0.35), sticks.map(([x, z]) => ({ pos: [x, 0.265, z], size: [0.02, 0.03, 1.14] })))
  mem.many(mem.mat('#101316', 0.1, 0.45), sticks.flatMap(([x, z]) => range(9).map((i) => ({ pos: [x, 0.42, z - 0.52 + i * 0.13] as V, size: [0.044, 0.19, 0.1] as V }))))

  const nics = part('nics', [0, 0.35, -1.6], [-1.6, 1.15, -3.0])
  const nx = range(8).map((i) => -1.9 + i * 0.46)
  nics.many(nics.mat('#17523a', 0.1, 0.55), nx.map((x) => ({ pos: [x, 0.62, -2.9], size: [0.03, 0.85, 1.5] })))
  nics.many(nics.mat(GOLD, 0.9, 0.35), nx.map((x) => ({ pos: [x, 0.185, -2.75], size: [0.034, 0.06, 0.9] })))
  nics.many(nics.mat('#8f999f', 0.88, 0.35), nx.flatMap((x) => range(11).map((i) => ({ pos: [x + 0.09, 0.42 + i * 0.042, -2.85] as V, size: [0.13, 0.012, 0.72] as V }))))
  nics.many(nics.mat('#6f7a82', 0.85, 0.4), nx.map((x) => ({ pos: [x + 0.03, 0.63, -2.85], size: [0.03, 0.5, 0.74] })))
  nics.many(nics.mat('#c5ccd2', 0.9, 0.3), nx.map((x) => ({ pos: [x + 0.05, 0.62, -3.68], size: [0.22, 1.0, 0.03] })))
  nics.many(nics.mat('#aab3ba', 0.9, 0.3), nx.map((x) => ({ pos: [x + 0.07, 0.62, -3.52], size: [0.15, 0.3, 0.42] })))
  nics.many(nics.mat('#090b0d', 0, 0.9), nx.map((x) => ({ pos: [x + 0.07, 0.62, -3.735], size: [0.11, 0.24, 0.03] })))
  nics.many(nics.mat('#6ee7a8', 0, 0.5), nx.map((x) => ({ pos: [x + 0.07, 0.86, -3.7], size: [0.035, 0.035, 0.02] })))

  // The ordinary network has a card of its own, apart from the eight that belong to the GPUs
  const ethernet = part('ethernet', [0, 0.35, -1.6], [1.93, 1.2, -3.0])
  ethernet.add(ethernet.mat('#17406b', 0.1, 0.55), [1.93, 0.62, -2.9], [0.03, 0.85, 1.4])
  ethernet.add(ethernet.mat(GOLD, 0.9, 0.35), [1.93, 0.185, -2.75], [0.034, 0.06, 0.9])
  ethernet.add(ethernet.mat('#c5ccd2', 0.9, 0.3), [1.96, 0.62, -3.68], [0.2, 1.0, 0.03])
  ethernet.soft(ethernet.mat('#2b3238', 0.6, 0.45), [2.0, 0.62, -2.8], [0.1, 0.4, 0.5], 0.02)
  for (const y of [0.4, 0.8]) {
    ethernet.add(ethernet.mat('#aab3ba', 0.9, 0.3), [1.98, y, -3.52], [0.13, 0.22, 0.42])
    ethernet.add(ethernet.mat('#090b0d', 0, 0.9), [1.98, y, -3.735], [0.09, 0.16, 0.03])
  }

  const bays = range(8).map((i) => -1.75 + i * 0.5)
  const drives = part('drives', [0, 0.35, 1.5], [1.5, 1.0, 3.4])
  drives.manySoft(drives.mat('#343b41', 0.6, 0.45), [0.4, 0.66, 1.2], bays.map((x): V => [x, 0.52, 3.36]), 0.03)
  drives.manySoft(drives.mat('#1a1e22', 0.3, 0.55), [0.44, 0.74, 0.12], bays.map((x): V => [x, 0.52, 4.02]), 0.03)
  const grille = drives.skin(ventTexture(5, 7, '#23292e'), '#23292e', 0.4, 0.6)
  const tag = drives.skin(labelTexture(['3.84 TB', 'NVMe'], '#dfe4e6', '#1a1e22', 128, 96, 24), '#dfe4e6')
  for (const x of bays) {
    drives.face(grille, [x + 0.05, 0.48, 4.083], 0.28, 0.42, [0, 0, 0])
    drives.face(tag, [x, 0.852, 3.45], 0.3, 0.24)
  }
  drives.many(drives.mat('#9aa3aa', 0.85, 0.35), bays.map((x) => ({ pos: [x - 0.15, 0.52, 4.11], size: [0.045, 0.58, 0.05] })))
  drives.many(drives.mat('#c4472f', 0.1, 0.5), bays.map((x) => ({ pos: [x - 0.15, 0.78, 4.14], size: [0.06, 0.07, 0.03] })))
  drives.many(drives.mat('#6ee7a8', 0, 0.5), bays.map((x) => ({ pos: [x + 0.1, 0.8, 4.085], size: [0.05, 0.03, 0.02] })))

  // ── Power: six supplies, and the copper bars that take their output to the GPUs
  const psus = part('psus', [0, 1.7, -2.4], [1.7, deck + 1.35, -3.8])
  const px = range(6).map((i) => -1.8 + i * 0.72)
  psus.manySoft(psus.mat('#7a848c', 0.78, 0.4), [0.64, 1.15, 1.2], px.map((x): V => [x, deck + 0.7, -3.75]), 0.03)
  const mesh = psus.skin(ventTexture(8, 8, '#3a4147'), '#3a4147', 0.5, 0.5)
  const rating = psus.skin(labelTexture(['3.3 kW', 'AC IN / DC OUT'], '#e4e8ea', '#1a1e22', 224, 110, 26), '#e4e8ea')
  for (const x of px) {
    psus.face(mesh, [x, deck + 0.92, -4.352], 0.5, 0.5, [0, Math.PI, 0])
    psus.face(rating, [x, deck + 1.277, -3.7], 0.5, 0.25)
  }
  psus.many(psus.mat('#0d1012', 0.1, 0.7), px.map((x) => ({ pos: [x - 0.1, deck + 0.42, -4.37], size: [0.3, 0.24, 0.05] })))
  psus.many(psus.mat('#c3cacf', 0.95, 0.3), px.flatMap((x) => [-0.08, 0, 0.08].map((o) => ({ pos: [x - 0.1 + o, deck + 0.42 + (o ? -0.03 : 0.05), -4.4] as V, size: [0.02, 0.07, 0.03] as V }))))
  psus.many(psus.mat('#2a7de0', 0.1, 0.5), px.map((x) => ({ pos: [x + 0.2, deck + 0.42, -4.41], size: [0.06, 0.26, 0.1] })))
  psus.many(psus.mat('#6ee7a8', 0, 0.5), px.map((x) => ({ pos: [x + 0.2, deck + 0.62, -4.36], size: [0.05, 0.05, 0.02] })))
  psus.many(psus.mat(COPPER, 0.92, 0.32), [0.26, 0.44].map((y) => ({ pos: [0, deck + y, -3.1], size: [4.1, 0.1, 0.05] })))

  // ── Fans
  const fans = part('fans', [0, 1.7, 1.9], [-1.4, deck + 1.55, 3.95])
  const rotors = [-1.4, 0, 1.4].map((x) => fan(fans, [x, deck + 0.78, 3.95], 1.35, 0.5))

  // ── What moves through it. The CPUs are the hub of the lower deck, the GPUs of the upper one
  const flows: FlowPath[] = []
  const flow = (name: Flow, color: [string, string], count: number, size: number, ...pts: (() => THREE.Vector3)[]) => flows.push({ flow: name, color, count, size, points: path(...pts) })
  flow('question', ['#ffd166', '#ffd166'], 7, 0.13, at(ethernet, 1.93, 0.6, -4.3), at(ethernet, 1.93, 0.6, -2.9), at(ethernet, 1.9, 0.3, -2.2), at(cpus, 1.05, 0.3, -1.2), at(cpus, 1.05, 0.9, 0.6))
  flow('answer', ['#5dffa8', '#5dffa8'], 7, 0.13, at(cpus, 1.05, 0.9, 0.6), at(cpus, 1.05, 0.3, -1.2), at(ethernet, 1.9, 0.3, -2.2), at(ethernet, 1.93, 0.6, -2.9), at(ethernet, 1.93, 0.6, -4.3))
  for (const x of gx) {
    for (const o of [-0.6, 0.6]) for (const z of [1.35, -0.25]) flow('ram', ['#c8a6ff', '#c8a6ff'], 5, 0.09, at(mem, x + o, 0.6, z), at(cpus, x + o * 0.5, 0.85, 0.6))
    for (const o of [-0.5, 0.5]) flow('drive', ['#ff9f5a', '#ffd3a6'], 6, 0.11, at(drives, x + o, 0.6, 3.3), at(drives, x + o, 0.6, 2.5), at(cpus, x + o * 0.5, 0.75, 1.0))
    for (const z of gz) {
      // Out through the edge of the board, as the real connectors do
      const s = Math.sign(x)
      const route = [at(cpus, x, 0.9, 0.6), at(cpus, x + s * 0.95, 0.9, 0.6), at(gpus, x + s * 0.95, deck + 0.1, z), at(gpus, x, deck + 0.55, z)]
      flow('pcie', ['#ffd166', '#ffd166'], 8, 0.11, ...route)
      flow('back', ['#5dffa8', '#5dffa8'], 6, 0.11, ...[...route].reverse())
    }
  }
  seats.forEach(([x, z], n) => {
    const chip = swx[n % 4]
    const hop = [at(gpus, x, deck + 0.6, z), at(gpus, x * 0.35, deck + 0.75, z), at(sw, chip, deck + 0.75, -1.9), at(sw, chip, deck + 0.55, -2.6)]
    flow('nvlink', ['#5dffa8', '#4cc3ff'], 9, 0.12, ...hop)
    flow('nvlink', ['#4cc3ff', '#5dffa8'], 9, 0.12, ...[...hop].reverse())
    const rail = [at(gpus, x, deck + 0.6, z), at(gpus, x + Math.sign(x) * 0.95, deck + 0.6, z), at(gpus, x + Math.sign(x) * 0.95, deck, -3.0), at(nics, nx[n], 1.0, -2.9), at(nics, nx[n], 0.62, -3.6), at(nics, nx[n], 0.62, -5)]
    flow('rails', ['#c8a6ff', '#8f6bff'], 12, 0.11, ...rail)
    flow('power', ['#ffe08a', '#ff9f3a'], 9, 0.1, at(psus, x * 1.4, deck + 0.7, -3.8), at(psus, x * 1.4, deck + 0.44, -3.1), at(gpus, x + Math.sign(x) * 0.8, deck + 0.3, -2), at(gpus, x + Math.sign(x) * 0.8, deck + 0.3, z), at(gpus, x, deck + 0.4, z))
    const [blue, red, back] = [x - PORT_X * G, x + PORT_X * G, z - reach]
    flow('coolant', ['#7fb6ff', '#7fb6ff'], 12, 0.13, at(pipes, -0.16, py + 0.14, -4.6), at(pipes, -0.16, py + 0.14, back), at(pipes, blue, py + 0.12, back), at(gpus, blue, end + 0.08, back), at(gpus, blue, end + 0.08, z))
    flow('coolant', ['#ffa28a', '#ffa28a'], 12, 0.13, at(gpus, red, end + 0.08, z), at(gpus, red, end + 0.08, back), at(pipes, red, py + 0.12, back - 0.2), at(pipes, 0.16, py + 0.14, back - 0.2), at(pipes, 0.16, py + 0.14, -4.6))
  })
  for (const x of [-1.6, -0.5, 0.5, 1.6]) for (const y of [0.55, 1.1]) flow('air', ['#8fd0ff', '#ffb08a'], 9, 0.09, () => v(x, y, 5.6), () => v(x, y, -5.6))

  return {
    root, parts, flows,
    faults: {
      gpu: { label: 'This GPU has a fault', at: at(gpus, seats[2][0], deck + 0.32, seats[2][1]), size: [1.8, 0.6, 1.15] },
    },
    update: ({ speed, dt }) => { for (const r of rotors) r.rotation.z += dt * (4 + speed * 8) },
    views: { whole: { pos: [8.6, 8.8, 13], target: [0, 2.6, 0] }, back: { pos: [7.4, 8.4, -13], target: [0, 2.4, -1] } },
  }
}

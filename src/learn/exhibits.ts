// The two machines you can open in the Learning Hall, built from simple parts.
// Shapes and positions are simplified; sizes are close to the real hardware.
import * as THREE from 'three'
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
}
export interface Exhibit {
  root: THREE.Group
  parts: Part[]
  flows: FlowPath[]
  /** Called every frame: how far apart it is, how hard it works, and seconds passed (0 with reduced motion) */
  update: (explode: number, speed: number, dt: number) => void
  views: Record<string, { pos: [number, number, number]; target: [number, number, number] }>
}

type V = [number, number, number]
const box = new THREE.BoxGeometry(1, 1, 1)
const cylinder = new THREE.CylinderGeometry(0.5, 0.5, 1, 24)
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

function maker(root: THREE.Group, parts: Part[]) {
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
        m = new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough, transparent: opacity < 1, opacity, depthWrite: opacity === 1 })
        cache.set(key, m)
        part.materials.push(m)
      }
      return m
    }
    const add = (m: THREE.Material, pos: V, size: V, geometry: THREE.BufferGeometry = box, rot?: V) => {
      const mesh = new THREE.Mesh(geometry, m)
      mesh.position.set(...pos)
      mesh.scale.set(...size)
      if (rot) mesh.rotation.set(...rot)
      mesh.castShadow = mesh.receiveShadow = !m.transparent
      group.add(mesh)
      return mesh
    }
    /** Many copies of one shape in a single draw */
    const many = (m: THREE.Material, items: { pos: V; size: V }[], geometry: THREE.BufferGeometry = box) => {
      const mesh = new THREE.InstancedMesh(geometry, m, items.length)
      const matrix = new THREE.Matrix4()
      items.forEach(({ pos, size }, i) => mesh.setMatrixAt(i, matrix.makeScale(...size).setPosition(...pos)))
      mesh.castShadow = mesh.receiveShadow = true
      group.add(mesh)
      return mesh
    }
    const pipe = (m: THREE.Material, points: V[], radius: number) => {
      const path = new THREE.CurvePath<THREE.Vector3>()
      for (let i = 1; i < points.length; i++) path.add(new THREE.LineCurve3(v(...points[i - 1]), v(...points[i])))
      const mesh = new THREE.Mesh(new THREE.TubeGeometry(path as unknown as THREE.Curve<THREE.Vector3>, points.length * 14, radius, 12), m)
      mesh.castShadow = true
      group.add(mesh)
    }
    return { group, mat, add, many, pipe }
  }
}

const COPPER = '#c9793f'
const BLUE = '#2f80ed'
const RED = '#f0603c'
const range = (n: number) => Array.from({ length: n }, (_, i) => i)

// ── GPU server: 1 unit = 10 cm ───────────────────────────────────

export function buildServer(): Exhibit {
  const root = new THREE.Group()
  const parts: Part[] = []
  const part = maker(root, parts)
  const W = 4.4
  const H = 3.56
  const D = 8.8

  const lid = part('lid', [0, 3.4, 0], [1.7, H, 2.6])
  const steel = lid.mat('#8d969e', 0.7, 0.42)
  lid.add(steel, [0, H, 0], [W, 0.05, D])
  lid.many(lid.mat('#4c545b', 0.5, 0.6), range(9).map((i) => ({ pos: [0, H + 0.03, -3.4 + i * 0.16] as V, size: [3.2, 0.02, 0.06] as V })))

  // The tub stays put, so the parts have somewhere to come from
  const tub = new THREE.Group()
  root.add(tub)
  const tubMat = new THREE.MeshStandardMaterial({ color: '#59626a', metalness: 0.6, roughness: 0.5 })
  for (const [pos, size] of [
    [[0, 0, 0], [W, 0.06, D]], [[-W / 2, 0.75, 0], [0.05, 1.5, D]], [[W / 2, 0.75, 0], [0.05, 1.5, D]],
  ] as [V, V][]) {
    const m = new THREE.Mesh(box, tubMat)
    m.position.set(...pos)
    m.scale.set(...size)
    m.castShadow = m.receiveShadow = true
    tub.add(m)
  }

  // Upper deck: eight GPUs in two columns, with the switches that join them behind
  const gx = [-1.05, 1.05]
  const gz = [2.55, 1.25, -0.05, -1.35]
  const deck = 1.75
  const gpus = part('gpus', [0, 1.7, 0], [-1.05, deck + 0.65, 2.55])
  gpus.add(gpus.mat('#14301f', 0.1, 0.7), [0, deck, 0.1], [4.1, 0.07, 6.6])
  const seats = gx.flatMap((x) => gz.map((z) => [x, z] as const))
  gpus.many(gpus.mat('#1c2126', 0.3, 0.6), seats.map(([x, z]) => ({ pos: [x, deck + 0.12, z], size: [1.75, 0.14, 1.12] })))
  gpus.many(gpus.mat(COPPER, 0.9, 0.32), seats.map(([x, z]) => ({ pos: [x, deck + 0.36, z], size: [1.35, 0.34, 0.92] })))
  gpus.many(gpus.mat('#dfe5e9', 0.4, 0.4), seats.map(([x, z]) => ({ pos: [x, deck + 0.535, z], size: [0.5, 0.012, 0.32] })))

  const sw = part('nvswitch', [0, 1.7, -0.9], [-1.5, deck + 0.45, -2.6])
  sw.many(sw.mat('#23292e', 0.3, 0.6), range(4).map((i) => ({ pos: [-1.5 + i, deck + 0.08, -2.6], size: [0.86, 0.08, 0.86] })))
  sw.many(sw.mat('#a9b4bc', 0.85, 0.3), range(4).map((i) => ({ pos: [-1.5 + i, deck + 0.26, -2.6], size: [0.6, 0.28, 0.6] })))

  const pipes = part('coolant', [0, 2.75, 0], [0.16, deck + 0.95, -1.9])
  const cold = pipes.mat(BLUE, 0.1, 0.35)
  const warm = pipes.mat(RED, 0.1, 0.35)
  const py = deck + 0.82
  pipes.pipe(cold, [[-0.16, py, -4.5], [-0.16, py, 2.9]], 0.1)
  pipes.pipe(warm, [[0.16, py, -4.5], [0.16, py, 2.9]], 0.1)
  for (const [x, z] of seats) {
    const s = Math.sign(x)
    pipes.pipe(cold, [[-0.16, py, z + 0.22], [x + s * 0.3, py, z + 0.22], [x + s * 0.3, deck + 0.52, z + 0.22]], 0.055)
    pipes.pipe(warm, [[0.16, py + 0.0, z - 0.22], [x - s * 0.3, py, z - 0.22], [x - s * 0.3, deck + 0.52, z - 0.22]], 0.055)
  }

  // Lower deck: the ordinary computer that feeds the GPUs
  const cpus = part('cpus', [0, 0.35, 0], [-1.05, 0.72, 0.6])
  cpus.add(cpus.mat('#173a2a', 0.1, 0.7), [0, 0.14, 0.2], [4.1, 0.06, 4.4])
  cpus.many(cpus.mat('#b4bdc4', 0.85, 0.28), [-1.05, 1.05].map((x) => ({ pos: [x, 0.3, 0.6], size: [0.72, 0.26, 0.78] })))
  cpus.many(cpus.mat('#8b959d', 0.85, 0.35), [-1.05, 1.05].flatMap((x) => range(9).map((i) => ({ pos: [x - 0.32 + i * 0.08, 0.56, 0.6] as V, size: [0.02, 0.28, 0.78] as V }))))

  const mem = part('memory', [0, 0.95, 0], [0, 0.62, 1.5])
  const sticks = [-1.05, 1.05].flatMap((x) => [-1, 1].flatMap((s) => range(8).map((i) => [x + s * (0.45 + (i % 4) * 0.13), i < 4 ? 1.35 : -0.25] as const)))
  mem.many(mem.mat('#1f6b45', 0.1, 0.6), sticks.map(([x, z]) => ({ pos: [x, 0.38, z], size: [0.035, 0.36, 1.2] })))
  mem.many(mem.mat('#101316', 0.1, 0.5), sticks.flatMap(([x, z]) => range(4).map((i) => ({ pos: [x, 0.4, z - 0.42 + i * 0.28] as V, size: [0.06, 0.2, 0.2] as V }))))

  const nics = part('nics', [0, 0.35, -1.6], [-1.6, 1.1, -3.0])
  nics.many(nics.mat('#1d5a3c', 0.1, 0.6), range(8).map((i) => ({ pos: [-1.75 + i * 0.5, 0.62, -2.9], size: [0.05, 0.85, 1.5] })))
  nics.many(nics.mat('#c5ccd2', 0.9, 0.3), range(8).map((i) => ({ pos: [-1.75 + i * 0.5, 0.62, -3.68], size: [0.18, 0.7, 0.14] })))
  nics.many(nics.mat('#7f8a93', 0.8, 0.35), range(8).map((i) => ({ pos: [-1.68 + i * 0.5, 0.62, -2.9], size: [0.1, 0.5, 0.6] })))

  const drives = part('drives', [0, 0.35, 1.5], [1.5, 0.95, 3.4])
  drives.many(drives.mat('#30373d', 0.5, 0.5), range(8).map((i) => ({ pos: [-1.75 + i * 0.5, 0.52, 3.4], size: [0.42, 0.7, 1.3] })))
  drives.many(drives.mat('#6ee7a8', 0, 0.5), range(8).map((i) => ({ pos: [-1.75 + i * 0.5, 0.72, 4.06], size: [0.06, 0.06, 0.02] })))

  const psus = part('psus', [0, 1.7, -2.4], [1.7, deck + 1.35, -3.8])
  psus.many(psus.mat('#717b84', 0.75, 0.4), range(6).map((i) => ({ pos: [-1.8 + i * 0.72, deck + 0.7, -3.75], size: [0.62, 1.15, 1.2] })))
  psus.many(psus.mat('#15191c', 0.2, 0.6), range(6).map((i) => ({ pos: [-1.8 + i * 0.72, deck + 0.7, -4.36], size: [0.4, 0.4, 0.03] })))

  const fans = part('fans', [0, 1.7, 1.9], [-1.4, deck + 1.55, 3.95])
  const frame = fans.mat('#262c31', 0.3, 0.6)
  const blade = fans.mat('#5c6871', 0.3, 0.5)
  const rotors: THREE.Group[] = []
  for (const x of [-1.4, 0, 1.4]) {
    // An open square frame, so the blades show
    for (const s of [-1, 1]) {
      fans.add(frame, [x + s * 0.64, deck + 0.78, 3.95], [0.06, 1.34, 0.5])
      fans.add(frame, [x, deck + 0.78 + s * 0.64, 3.95], [1.34, 0.06, 0.5])
    }
    const rotor = new THREE.Group()
    rotor.position.set(x, deck + 0.78, 3.95)
    const hub = new THREE.Mesh(cylinder, blade)
    hub.scale.set(0.4, 0.3, 0.4)
    hub.rotation.x = Math.PI / 2
    rotor.add(hub)
    for (const i of range(7)) {
      const arm = new THREE.Group()
      arm.rotation.z = (i / 7) * Math.PI * 2
      const b = new THREE.Mesh(box, blade)
      b.position.y = 0.38
      b.scale.set(0.26, 0.42, 0.03)
      b.rotation.y = 0.6
      arm.add(b)
      rotor.add(arm)
    }
    fans.group.add(rotor)
    rotors.push(rotor)
  }

  return {
    root, parts, flows: [],
    update: (_explode, speed, dt) => { for (const r of rotors) r.rotation.z += dt * (4 + speed * 8) },
    views: { whole: { pos: [8.6, 8.8, 13], target: [0, 2.6, 0] } },
  }
}

// ── GPU module: 1 unit = 1 cm ────────────────────────────────────

/** 144 blocks are made and 132 switched on. Which ones are off varies from chip to chip; these are one per row */
export const BLOCKS = 144
export const isSpare = (i: number) => i % 12 === (Math.floor(i / 12) * 5 + 2) % 12

export function buildGpu(): Exhibit {
  const root = new THREE.Group()
  const parts: Part[] = []
  const part = maker(root, parts)

  const board = part('board', [0, 0, 0], [6.2, 0.15, 3.2])
  board.add(board.mat('#12251b', 0.1, 0.65), [0, 0, 0], [14, 0.18, 7.8])
  for (const x of [-4.6, 4.6]) board.add(board.mat('#1a1d20', 0.2, 0.7), [x, -0.3, 0], [1.4, 0.42, 6])
  board.many(board.mat('#c9ced2', 0.9, 0.35), [[-6.6, -3.5], [6.6, -3.5], [-6.6, 3.5], [6.6, 3.5]].map(([x, z]) => ({ pos: [x, 0.12, z], size: [0.5, 0.08, 0.5] })), cylinder)

  const power = part('power', [0, 0.7, 0], [-5.2, 0.7, 2.6])
  const vrm = [-5.8, -4.6, 4.6, 5.8].flatMap((x) => range(7).map((i) => [x, -2.7 + i * 0.9] as const))
  power.many(power.mat('#3a4046', 0.4, 0.55), vrm.map(([x, z]) => ({ pos: [x, 0.35, z], size: [0.85, 0.5, 0.72] })))
  power.many(power.mat('#8a7a58', 0.3, 0.5), range(26).flatMap((i) => [-1, 1].map((s) => ({ pos: [-3.4 + i * 0.27, 0.15, s * 3.45] as V, size: [0.14, 0.12, 0.26] as V }))))

  const substrate = part('substrate', [0, 1.3, 0], [2.7, 0.35, 2.7])
  substrate.add(substrate.mat('#1f5a3a', 0.1, 0.55), [0, 0.21, 0], [6, 0.2, 6])
  // A metal ring keeps the thin package flat
  const ring = substrate.mat('#9ea8af', 0.85, 0.35)
  for (const s of [-1, 1]) {
    substrate.add(ring, [s * 2.82, 0.4, 0], [0.32, 0.18, 6])
    substrate.add(ring, [0, 0.4, s * 2.82], [5.4, 0.18, 0.32])
  }

  const interposer = part('interposer', [0, 2.5, 0], [-2.4, 0.38, -1.7])
  interposer.add(interposer.mat('#7d6fa8', 0.55, 0.3), [0, 0.345, 0], [5.1, 0.05, 3.7])

  const die = part('die', [0, 4, 0], [0, 0.6, 1.3])
  const DW = 2.5
  const DD = 3.26
  die.add(die.mat('#20262c', 0.6, 0.3), [0, 0.42, 0], [DW, 0.09, DD])
  const top = 0.47
  // Two halves of blocks with the shared cache between them, memory controllers at the sides, links at the ends
  die.add(die.mat('#7a5cff', 0.3, 0.4), [0, top + 0.012, 0], [DW - 0.5, 0.024, 0.24])
  for (const s of [-1, 1]) die.add(die.mat('#2f9bd6', 0.3, 0.4), [s * (DW / 2 - 0.1), top + 0.012, 0], [0.12, 0.024, DD - 0.3])
  die.add(die.mat('#e0a22e', 0.3, 0.4), [0, top + 0.012, DD / 2 - 0.09], [DW - 0.3, 0.024, 0.1])
  die.add(die.mat('#d95f4a', 0.3, 0.4), [0, top + 0.012, -DD / 2 + 0.09], [DW - 0.3, 0.024, 0.1])
  const blockMat = new THREE.MeshBasicMaterial({ color: '#ffffff' })
  const blocks = new THREE.InstancedMesh(box, blockMat, BLOCKS)
  const matrix = new THREE.Matrix4()
  const cw = (DW - 0.44) / 12
  const cd = (DD / 2 - 0.12 - 0.2) / 6
  for (const i of range(BLOCKS)) {
    const col = i % 12
    const row = Math.floor(i / 12)
    const half = row < 6 ? -1 : 1
    matrix.makeScale(cw * 0.8, 0.03, cd * 0.8).setPosition((col - 5.5) * cw, top + 0.015, half * (0.15 + ((row % 6) + 0.5) * cd))
    blocks.setMatrixAt(i, matrix)
    blocks.setColorAt(i, new THREE.Color('#123'))
  }
  die.group.add(blocks)

  const hbm = part('hbm', [0, 4, 0], [1.93, 1.1, 1.13])
  const LAYERS = 8
  const sites = [-1, 1].flatMap((s) => [-1.13, 0, 1.13].map((z) => [s * 1.93, z] as const))
  const floors: { mesh: THREE.Mesh; level: number }[] = []
  sites.forEach(([x, z], n) => {
    const blank = n === 0
    if (blank) {
      hbm.add(hbm.mat('#737b81', 0.2, 0.6), [x, 0.56, z], [1.02, 0.38, 1.04])
      return
    }
    hbm.add(hbm.mat('#2f9bd6', 0.3, 0.4), [x, 0.395, z], [1.05, 0.05, 1.08])
    for (const level of range(LAYERS)) floors.push({ level, mesh: hbm.add(hbm.mat(level % 2 ? '#39424a' : '#56636d', 0.35, 0.45), [x, 0.45, z], [1, 0.034, 1.02]) })
  })

  const plate = part('plate', [0, 7, 0], [-2.6, 1.8, 2.6])
  const copper = plate.mat(COPPER, 0.92, 0.3)
  plate.add(copper, [0, 0.94, 0], [7, 0.3, 6.6])
  plate.many(copper, range(34).map((i) => ({ pos: [0, 1.28, -2.45 + i * 0.148], size: [5, 0.42, 0.045] })))
  for (const s of [-1, 1]) {
    plate.add(copper, [s * 3.3, 1.3, 0], [0.4, 0.46, 6.6])
    plate.add(copper, [0, 1.3, s * 3.1], [6.2, 0.46, 0.4])
  }
  // The back half of the lid stays on; the front half is cut away
  plate.add(copper, [0, 1.58, -1.65], [7, 0.12, 3.3])
  plate.add(plate.mat('#e9a878', 0.2, 0.2, 0.16), [0, 1.58, 1.65], [7, 0.12, 3.3])
  plate.pipe(plate.mat(BLUE, 0.1, 0.35), [[-2.85, 1.5, 0], [-2.85, 3, 0], [-2.85, 3, -5]], 0.3)
  plate.pipe(plate.mat(RED, 0.1, 0.35), [[2.85, 1.5, 0], [2.85, 3, 0], [2.85, 3, -5]], 0.3)

  // Paths read the parts' positions, so they stretch as the layers move
  const at = (p: { group: THREE.Group }, x: number, y: number, z: number) => () => v(x, y, z).add(p.group.position)
  const path = (...pts: (() => THREE.Vector3)[]) => () => pts.map((f) => f())
  const flows: FlowPath[] = []
  for (const [i, z] of [-2, -0.7, 0.7, 2].entries()) {
    const x = i % 2 ? 4.6 : -4.6
    const route = [at(board, x, -0.5, z), at(board, x, 0.12, z), at(substrate, x * 0.5, 0.34, z), at(interposer, x * 0.2, 0.4, z * 0.4), at(die, x * 0.1, 0.52, z * 0.4)]
    flows.push({ flow: 'in', points: path(...route), color: ['#ffd166', '#ffd166'], count: 9, size: 0.13 })
    flows.push({ flow: 'out', points: path(...[...route].reverse()), color: ['#5dffa8', '#5dffa8'], count: 14, size: 0.13 })
  }
  sites.forEach(([x, z], n) => {
    if (n === 0) return
    const s = Math.sign(x)
    for (const lane of [-0.3, 0, 0.3]) {
      flows.push({
        flow: 'memory', color: ['#4cc3ff', '#b8f0ff'], count: 7, size: 0.075,
        points: path(at(hbm, x, 0.75, z + lane), at(hbm, x - s * 0.52, 0.5, z + lane), at(interposer, x - s * 0.6, 0.4, z + lane), at(die, s * 1.1, 0.53, z + lane), at(die, s * 0.3, 0.53, z + lane)),
      })
    }
  })
  for (const x of [-0.8, 0, 0.8]) for (const z of [-1, 0, 1]) flows.push({ flow: 'heat', points: path(at(die, x, 0.5, z), at(plate, x * 2, 0.8, z * 1.6)), color: ['#ff7b3a', '#ff3d2e'], count: 4, size: 0.12 })
  for (const z of [0.5, 1.2, 1.9, 2.4]) {
    flows.push({
      flow: 'coolant', color: [BLUE, RED], count: 16, size: 0.15,
      points: path(at(plate, -2.85, 2.9, 0), at(plate, -2.85, 1.45, 0), at(plate, -2.7, 1.45, z), at(plate, 2.7, 1.45, z), at(plate, 2.85, 1.45, 0), at(plate, 2.85, 2.9, 0)),
    })
  }

  let clock = 0
  let step = -1
  let shown = -1
  const dark = new THREE.Color('#14242e')
  const spare = new THREE.Color('#4a1f22')
  const lit = new THREE.Color('#4dffa0')
  const tint = new THREE.Color()
  return {
    root, parts, flows,
    update: (explode, speed, dt) => {
      // The memory floors open up a little as the module comes apart
      for (const f of floors) f.mesh.position.y = 0.45 + f.level * (0.041 + explode * 0.09)
      clock += dt
      const now = Math.floor(clock * 7)
      if (now === step && speed === shown) return
      step = now
      shown = speed
      for (const i of range(BLOCKS)) {
        // A cheap repeatable shuffle, so the busy blocks change without flashing all at once
        const r = Math.abs(Math.sin(i * 91.7 + Math.floor((now + i) / 6) * 47.3) * 43758.5) % 1
        blocks.setColorAt(i, isSpare(i) ? spare : tint.copy(dark).lerp(lit, r < speed ? 0.55 + r * 0.45 : 0.06))
      }
      if (blocks.instanceColor) blocks.instanceColor.needsUpdate = true
    },
    views: {
      whole: { pos: [10, 10, 13], target: [0, 1.6, 0] },
      side: { pos: [11, 9.5, 17.5], target: [0, 4.3, 0] },
      die: { pos: [4.5, 6.8, 6.5], target: [0, 1.6, 0] },
      top: { pos: [0.6, 6.6, 3.6], target: [0, 1, 0] },
    },
  }
}

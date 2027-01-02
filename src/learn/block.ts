// One of the GPU's 132 core blocks (NVIDIA calls it a streaming multiprocessor). The counts are the
// published ones; the layout is a diagram, because the real floor plan is not public.
import * as THREE from 'three'
import { at, box, labelTexture, maker, path, range } from './kit'
import { closedBlock } from './gpu'
import type { Exhibit, FlowPath, Item, Part, V } from './kit'
import { GROUPS_PER_QUARTER, newQuarter, QUARTERS, turn } from './warps'

export const CORES = 32
export const PRECISE = 16
const CELLS = 8
export const LAMPS = { running: '#2bff9a', ready: '#2f9bff', waiting: '#a8661c', off: '#1a2229' }

export function buildBlock(): Exhibit {
  const root = new THREE.Group()
  const parts: Part[] = []
  const part = maker(root, parts)
  const quarters = [-1, 1].flatMap((z) => [-1, 1].map((x) => [x * 2.55, z < 0 ? -1.95 : 1.55] as const))

  const slab = part('slab', [0, 0, 0], [0, 0, 0])
  delete slab.group.userData.part
  parts.length = 0
  slab.soft(slab.mat('#1b232b', 0.5, 0.4), [0, -0.1, 0], [10.8, 0.2, 10], 0.06)
  slab.manySoft(slab.mat('#26313b', 0.5, 0.45), [4.85, 0.06, 3.3], quarters.map(([x, z]): V => [x, 0.02, z]), 0.05)
  // Arrives looking as it does on the chip, and then the outside fades
  const cover = closedBlock()
  cover.scale.multiplyScalar(10.8)
  cover.position.y = cover.position.y * 10.8 - 0.2
  slab.group.add(cover)
  // Wiring that joins the pieces
  slab.many(slab.mat('#b8864a', 0.8, 0.4), quarters.flatMap(([x, z]) => range(24).map((i) => ({ pos: [x - 2.2 + i * 0.19, 0.054, z + 0.1] as V, size: [0.025, 0.012, 3.0] as V }))))

  const name = (p: ReturnType<typeof part>, text: string, color: string, pos: V, w: number, d: number) =>
    p.face(p.skin(labelTexture([text], color, '#ffffff', Math.round(w * 160), Math.round(d * 160), Math.round(d * 95)), color, 0.1, 0.6), pos, w, d)

  const fetch = part('fetch', [0, 2.6, 0], [-3.6, 0.5, -4.2])
  fetch.soft(fetch.mat('#8a5a1f', 0.3, 0.5), [0, 0.16, -4.25], [9.9, 0.28, 0.62], 0.05)
  name(fetch, 'INSTRUCTION CACHE', '#8a5a1f', [0, 0.303, -4.25], 4, 0.42)

  const scheduler = part('scheduler', [0, 1.9, 0], [-4.6, 0.5, -3.35])
  scheduler.manySoft(scheduler.mat('#313b46', 0.4, 0.45), [4.6, 0.24, 0.34], quarters.map(([x, z]): V => [x, 0.17, z - 1.4]), 0.04)

  const registers = part('registers', [0, 1.2, 0], [-4.6, 0.55, -2.75])
  registers.manySoft(registers.mat('#1c5f8c', 0.3, 0.5), [4.6, 0.3, 0.55], quarters.map(([x, z]): V => [x, 0.2, z - 0.85]), 0.04)
  registers.many(registers.mat('#3e9ed4', 0.3, 0.45), quarters.flatMap(([x, z]) => range(CORES).flatMap((i) => [-0.13, 0.13].map((o) => ({ pos: [x - 2.17 + i * 0.14, 0.36, z - 0.85 + o] as V, size: [0.1, 0.03, 0.2] as V })))))

  // Each core is a small tile on a socket, so 32 of them read as 32
  const socket = (p: ReturnType<typeof part>, items: Item[]) => p.many(p.mat('#11181e', 0.4, 0.5), items.map(({ pos: [x, , z], size: [w, , d] }) => ({ pos: [x, 0.1, z], size: [w * 1.12, 0.12, d * 1.12] })))
  // Lit tiles keep their exact color on top; darker sides make them read as solid
  const lit = box.clone()
  const normals = lit.getAttribute('normal')
  lit.setAttribute('color', new THREE.Float32BufferAttribute(range(normals.count).flatMap((i) => Array(3).fill(normals.getY(i) > 0.5 ? 1 : normals.getZ(i) > 0.5 ? 0.42 : 0.28)), 3))
  const light = () => new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false, vertexColors: true })
  const tiles = (p: ReturnType<typeof part>, items: Item[]) => {
    socket(p, items)
    const mesh = p.many(light(), items, lit)
    mesh.castShadow = false
    return mesh
  }
  const cores = part('cores', [0, 0.45, 0], [-4.6, 0.45, -1.4])
  const coreTiles = tiles(cores, quarters.flatMap(([x, z]) => range(CORES).map((i) => ({ pos: [x - 2.13 + (i % 8) * 0.235, 0.2, z - 0.3 + Math.floor(i / 8) * 0.46] as V, size: [0.18, 0.12, 0.38] as V }))))
  const precise = part('precise', [0, 0.45, 0], [-1.95, 0.45, 0.1])
  precise.many(precise.mat('#11181e', 0.4, 0.5), quarters.flatMap(([x, z]) => range(PRECISE).map((i) => ({ pos: [x - 0.18 + (i % 4) * 0.2, 0.1, z - 0.3 + Math.floor(i / 4) * 0.46] as V, size: [0.17, 0.12, 0.42] as V }))))
  precise.many(precise.mat('#a34f7d', 0.2, 0.5), quarters.flatMap(([x, z]) => range(PRECISE).map((i) => ({ pos: [x - 0.18 + (i % 4) * 0.2, 0.2, z - 0.3 + Math.floor(i / 4) * 0.46] as V, size: [0.15, 0.12, 0.38] as V }))))

  const tensor = part('tensor', [0, 0.45, 0], [-1.0, 0.7, 1.6])
  tensor.manySoft(tensor.mat('#3b2470', 0.3, 0.5), [1.42, 0.2, 1.84], quarters.map(([x, z]): V => [x + 1.38, 0.13, z + 0.39]), 0.04)
  const cellTiles = tensor.many(light(), quarters.flatMap(([x, z]) => range(CELLS * CELLS).map((i) => ({ pos: [x + 1.38 + ((i % CELLS) - 3.5) * 0.165, 0.27, z + 0.39 + (Math.floor(i / CELLS) - 3.5) * 0.215] as V, size: [0.13, 0.1, 0.175] as V }))), lit)
  cellTiles.castShadow = false

  const loadstore = part('loadstore', [0, 0.45, 0], [4.75, 0.5, 2.4])
  loadstore.many(loadstore.mat('#2c8f86', 0.3, 0.5), quarters.flatMap(([x, z]) => range(8).map((i) => ({ pos: [x + 2.24, 0.18, z - 0.4 + i * 0.225] as V, size: [0.18, 0.22, 0.17] as V }))))

  const l1 = part('l1', [0, 0.9, 0], [-3.6, 0.5, 3.9])
  l1.soft(l1.mat('#4c33a0', 0.3, 0.5), [0, 0.17, 3.85], [9.9, 0.3, 0.8], 0.05)
  l1.many(l1.mat('#7f63e6', 0.3, 0.45), range(64).flatMap((i) => [-0.2, 0.2].map((o) => ({ pos: [-4.76 + i * 0.151, 0.33, 3.85 + o] as V, size: [0.11, 0.03, 0.32] as V }))).filter(({ pos: [x] }) => Math.abs(x) > 2.1))
  name(l1, '256 KB SHARED MEMORY', '#4c33a0', [0, 0.324, 3.85], 4, 0.5)

  const texture = part('texture', [0, 0.45, 0], [3.6, 0.4, 4.65])
  texture.manySoft(texture.mat('#56636d', 0.4, 0.5), [2.3, 0.2, 0.36], range(4).map((i): V => [-3.75 + i * 2.5, 0.12, 4.6]), 0.04)

  const flows: FlowPath[] = []
  for (const [x, z] of quarters) {
    const edge = x > 0 ? 5.15 : -5.15
    flows.push({ flow: 'instructions', color: ['#ffc14d', '#ffe2a6'], count: 12, size: 0.13, points: path(at(fetch, edge, 0.4, -4.25), at(scheduler, edge, 0.4, z - 1.4), at(scheduler, x, 0.42, z - 1.4), at(registers, x, 0.45, z - 0.85)) })
    flows.push({ flow: 'load', color: ['#a58bff', '#5cc8ff'], count: 14, size: 0.13, points: path(at(l1, x + 2.24, 0.45, 3.85), at(loadstore, x + 2.24, 0.42, z + 1.2), at(loadstore, x + 2.24, 0.42, z - 0.4), at(registers, x + 2.0, 0.45, z - 0.85), at(registers, x - 2.0, 0.45, z - 0.85)) })
    for (const i of range(8)) {
      const cx = x - 2.13 + i * 0.235
      flows.push({ flow: 'sums', color: ['#5cc8ff', '#2bff9a'], count: 4, size: 0.085, points: path(at(registers, cx, 0.42, z - 0.85), at(cores, cx, 0.34, z - 0.3), at(cores, cx, 0.34, z + 1.1)) })
    }
    for (const i of [-3, -1, 1, 3]) {
      const tx = x + 1.38 + i * 0.165
      flows.push({ flow: 'tensor', color: ['#5cc8ff', '#c8a6ff'], count: 5, size: 0.09, points: path(at(registers, tx, 0.42, z - 0.85), at(tensor, tx, 0.42, z - 0.4), at(tensor, tx, 0.42, z + 1.2)) })
    }
  }

  // One lamp per thread group, on the scheduler
  const lamps = scheduler.many(light(), quarters.flatMap(([x, z]) => range(GROUPS_PER_QUARTER).map((i) => ({ pos: [x - 2.06 + i * 0.275, 0.3, z - 1.4] as V, size: [0.2, 0.05, 0.2] as V }))), lit)
  lamps.castShadow = false

  // Each quarter starts a little out of step with the others
  let state = range(QUARTERS).map(newQuarter)
  let clock = 0
  let shown = -1
  let shownTensor = false
  const c = new THREE.Color()
  const paintAll = (groups: number, tensorOn: boolean) => {
    state.forEach((q, n) => {
      for (const i of range(GROUPS_PER_QUARTER)) {
        const kind = i >= groups ? 'off' : i === q.running ? 'running' : q.wait[i] > 0 ? 'waiting' : 'ready'
        lamps.setColorAt(n * GROUPS_PER_QUARTER + i, c.set(LAMPS[kind]))
      }
      const on = q.running >= 0
      for (const i of range(CORES)) coreTiles.setColorAt(n * CORES + i, c.set(on && !tensorOn ? '#1fc977' : '#17423a'))
      for (const i of range(CELLS * CELLS)) cellTiles.setColorAt(n * CELLS * CELLS + i, c.set(on && tensorOn ? ((i % CELLS) + Math.floor(i / CELLS)) % 2 ? '#a877ff' : '#c39bff' : '#47307c'))
    })
    for (const m of [lamps, coreTiles, cellTiles]) if (m.instanceColor) m.instanceColor.needsUpdate = true
  }

  return {
    root, parts, flows,
    unbox: 1,
    update: ({ speed, dt, flows: on, unboxed }) => {
      cover.visible = unboxed < 1
      cover.material.opacity = 1 - unboxed
      const groups = Math.max(1, Math.round(speed * GROUPS_PER_QUARTER))
      const tensorOn = on.includes('tensor')
      clock += dt
      // Slow enough to follow by eye. The real thing takes over a billion turns a second
      const due = clock > 0.3
      if (!due && groups === shown && tensorOn === shownTensor) return
      if (due || groups !== shown) {
        clock = 0
        state = state.map((q) => turn(q, groups))
      }
      shown = groups
      shownTensor = tensorOn
      paintAll(groups, tensorOn)
    },
    views: {
      whole: { pos: [0, 11.5, 10.5], target: [0, 0, 0.2] },
      side: { pos: [7.5, 8, 11], target: [0, 1, 0] },
      quarter: { pos: [-3.2, 6, 5], target: [-2.6, 0.2, 1.1] },
      groups: { pos: [-2.6, 6.2, 2.4], target: [-2.55, 0.2, -1.9] },
      tensor: { pos: [-0.6, 4.4, 4.8], target: [-1.2, 0.2, 1.7] },
    },
  }
}

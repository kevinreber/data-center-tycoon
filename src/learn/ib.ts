// An InfiniBand switch with 64 ports in 32 cages. 1 unit = 10 cm, but the chip is drawn larger than it is
// so its insides can be seen. How the real chip is laid out is not public.
import * as THREE from 'three'
import { at, COPPER, boardTexture, cylinder, fan, labelTexture, maker, path, range, sprinkle, v, ventTexture } from './kit'
import type { Exhibit, FlowPath, Part, V } from './kit'
import type { Flow } from './content'
import { EVERYONE, SERVER_COLORS } from './round'

const both = [-1, 1]
export const CAGES = 32
const PURPLE = '#8f5be0'

export function buildIb(): Exhibit {
  const root = new THREE.Group()
  const parts: Part[] = []
  const part = maker(root, parts)
  const W = 4.4
  const H = 0.44
  const D = 6.6
  const CZ = 0.75

  const lid = part('lid', [0, 3.2, -3.4], [1.6, H + 0.05, 1.8])
  lid.soft(lid.mat('#23282d', 0.7, 0.42), [0, H, 0], [W, 0.03, D], 0.01)
  for (const s of both) lid.add(lid.mat('#1e2327', 0.7, 0.42), [s * (W / 2 - 0.01), H - 0.06, 0], [0.02, 0.12, D])
  lid.face(lid.skin(labelTexture(['64 x 400G', 'INFINIBAND'], '#23282d', '#cdb4ff', 384, 150, 46), '#23282d', 0.5, 0.5), [-1.2, H + 0.018, 2.3], 1.3, 0.5)
  lid.screws(both.flatMap((s) => [-3.1, 0, 3.1].map((z): V => [s * 2.08, H + 0.025, z])), 0.09)

  const board = part('board', [0, 0, 0], [1.9, 0.15, -0.9])
  const steel = board.mat('#4a5259', 0.65, 0.48)
  board.add(steel, [0, 0, 0], [W, 0.04, D])
  for (const s of both) board.add(steel, [s * W / 2, H / 2, 0], [0.03, H, D])
  board.add(board.mat('#0f1f1a', 0.1, 0.7), [0, 0.05, 0.75], [4.2, 0.05, 4.7])
  board.face(board.lacquer(boardTexture(4.2, 4.7, '#122c25', '#2a6a55', 47, [['MAIN BOARD', 0.4, 0.98]]), '#122c25'), [0, 0.077, 0.75], 4.18, 4.68)
  sprinkle(board, 240, 4.0, 2.4, 0.078, 29, (x) => Math.abs(x) < 1.05, 0.06)
  for (const s of both) board.many(board.mat('#4b5157', 0.5, 0.5), range(8).map((i) => ({ pos: [s * 1.2, 0.13, -0.15 + i * 0.22], size: [0.17, 0.12, 0.17] })))

  // ── Cages: two rows of sixteen. Each holds a double module, so two links share one cage
  const ports = part('ports', [0, 0.25, 1.6], [-1.4, 0.5, 3.0])
  const spots = range(CAGES).map((i) => [-1.965 + (i % 16) * 0.262, i < 16 ? 0.31 : 0.14] as const)
  const front = D / 2
  ports.many(ports.mat('#aab3ba', 0.9, 0.3), spots.map(([x, y]) => ({ pos: [x, y, front - 0.5], size: [0.24, 0.15, 1.0] })))
  ports.many(ports.mat('#07090b', 0, 0.9), spots.map(([x, y]) => ({ pos: [x, y, front + 0.005], size: [0.2, 0.105, 0.02] })))
  ports.many(ports.mat('#c8a6ff', 0, 0.5), spots.flatMap(([x, y]) => both.map((s) => ({ pos: [x + s * 0.05, y + 0.065, front + 0.012] as V, size: [0.03, 0.013, 0.02] as V }))))
  const plugged = [1, 3, 6, 9, 12, 14, 17, 20, 22, 25, 27, 30].map((i) => spots[i])
  ports.manySoft(ports.mat('#c9d0d5', 0.85, 0.35), [0.19, 0.1, 0.4], plugged.map(([x, y]): V => [x, y, front + 0.16]), 0.015)
  const pull = ports.mat(PURPLE, 0.1, 0.5)
  ports.many(pull, plugged.map(([x, y]) => ({ pos: [x, y, front + 0.42], size: [0.14, 0.05, 0.14] })))
  ports.pipes(pull, plugged.flatMap(([x, y]) => both.map((s): V[] => [[x + s * 0.045, y, front + 0.46], [x + s * 0.045, y, front + 0.9], [x + s * 0.045, 0, front + 1.35]])), 0.022, 0.25)

  // ── The switching chip, with the two things that make it special drawn on top
  const chip = part('chip', [0, 0.55, 0], [-0.72, 0.2, CZ + 0.72])
  chip.soft(chip.mat('#1c5b41', 0.15, 0.55), [0, 0.1, CZ], [1.75, 0.05, 1.75], 0.01)
  chip.soft(chip.mat('#262c44', 0.55, 0.35), [0, 0.14, CZ], [1.4, 0.04, 1.4], 0.01)
  const lines = range(11).map((i) => -0.5 + i * 0.1)
  chip.many(chip.mat('#5b6ea8', 0.5, 0.4), [...lines.map((o) => ({ pos: [o, 0.163, CZ] as V, size: [0.012, 0.008, 1.02] as V })), ...lines.map((o) => ({ pos: [0, 0.163, CZ + o] as V, size: [1.02, 0.008, 0.012] as V }))])
  chip.many(chip.mat('#c9b27a', 0.4, 0.5), both.flatMap((a) => range(12).map((i) => ({ pos: [a * 0.81, 0.135, CZ - 0.7 + i * 0.127] as V, size: [0.05, 0.03, 0.07] as V }))))

  // Room for waiting packets: sixteen spaces along each edge, one per port
  const buffers = part('buffers', [0, 0.8, 0], [0.62, 0.22, CZ - 0.62])
  const slots = range(4).flatMap((side) => range(16).map((i): V => {
    const o = -0.6 + i * 0.08
    return side === 0 ? [o, 0.185, CZ + 0.63] : side === 1 ? [o, 0.185, CZ - 0.63] : side === 2 ? [-0.63, 0.185, CZ + o] : [0.63, 0.185, CZ + o]
  }))
  const cells = buffers.many(buffers.mat('#ffffff', 0, 0.5), slots.map((pos, i) => ({ pos, size: i < 32 ? [0.06, 0.05, 0.11] : [0.11, 0.05, 0.06] })))

  // The unit that adds numbers up as they pass
  const adder = part('adder', [0, 1.05, 0], [0, 0.26, CZ])
  adder.soft(adder.mat('#3b2a63', 0.4, 0.45), [0, 0.185, CZ], [0.66, 0.03, 0.5], 0.01)
  const sums = adder.many(adder.mat('#ffffff', 0, 0.5), range(8).map((i) => ({ pos: [-0.225 + (i % 4) * 0.15, 0.215, CZ + (i < 4 ? 0.11 : -0.11)], size: [0.12, 0.04, 0.17] })))

  const cooler = part('cooler', [0, 2.1, 0], [0.5, 0.5, CZ])
  cooler.soft(cooler.mat(COPPER, 0.9, 0.34), [0, 0.235, CZ], [2.0, 0.035, 1.8], 0.01)
  cooler.many(cooler.mat('#a9b4bc', 0.88, 0.32), range(50).map((i) => ({ pos: [-0.98 + i * 0.04, 0.33, CZ], size: [0.01, 0.16, 1.78] })))
  cooler.screws(both.flatMap((a) => both.map((b): V => [a * 0.92, 0.26, CZ + b * 0.82])), 0.08)

  // ── The small computer that can run the whole network
  const manager = part('manager', [0, 0.85, -0.3], [-1.5, 0.35, -1.45])
  manager.add(manager.mat('#133629', 0.1, 0.6), [-1.4, 0.16, -1.45], [1.1, 0.03, 0.95])
  manager.soft(manager.mat('#9aa4ab', 0.85, 0.35), [-1.6, 0.22, -1.45], [0.42, 0.06, 0.42], 0.01)
  manager.many(manager.mat('#8b959d', 0.88, 0.35), range(9).map((i) => ({ pos: [-1.76 + i * 0.04, 0.3, -1.45], size: [0.012, 0.1, 0.4] })))
  manager.many(manager.mat('#101316', 0.1, 0.45), range(4).map((i) => ({ pos: [-1.12, 0.19, -1.75 + i * 0.2], size: [0.22, 0.03, 0.14] })))

  const fans = part('fans', [0, 0.2, -1.4], [0.2, 0.55, -3.0])
  const rotors = range(7).map((i) => fan(fans, [-1.14 + i * 0.38, 0.22, -3.0], 0.36, 0.4, '#6a7680'))
  fans.many(fans.mat('#5b46a0', 0.1, 0.5), range(7).map((i) => ({ pos: [-0.98 + i * 0.38, 0.22, -3.24], size: [0.03, 0.2, 0.08] })))

  const psus = part('psus', [0, 0.2, -1.9], [1.77, 0.55, -2.75])
  const px = [-1.76, 1.76]
  psus.manySoft(psus.mat('#7a848c', 0.78, 0.4), [0.76, 0.38, 1.3], px.map((x): V => [x, 0.22, -2.65]), 0.02)
  const mesh = psus.skin(ventTexture(7, 4, '#3a4147'), '#3a4147', 0.5, 0.5)
  for (const x of px) psus.face(mesh, [x + 0.13, 0.22, -3.303], 0.42, 0.28, [0, Math.PI, 0])
  psus.many(psus.mat('#0d1012', 0.1, 0.7), px.map((x) => ({ pos: [x - 0.23, 0.22, -3.32], size: [0.22, 0.2, 0.05] })))
  psus.many(psus.mat('#c9d0d4', 0.9, 0.3), px.map((x) => ({ pos: [x, 0.22, -1.9], size: [0.42, 0.12, 0.2] })), cylinder)

  const flows: FlowPath[] = []
  const flow = (name: Flow, color: [string, string], count: number, size: number, ...pts: (() => THREE.Vector3)[]) => flows.push({ flow: name, color, count, size, points: path(...pts) })
  /** From a cable to the edge of the chip, where that port's waiting room is */
  const route = (i: number) => {
    const [x, y] = plugged[i]
    return [at(ports, x, y, front + 1.4), at(ports, x, y, front - 1.1), at(buffers, x * 0.3, 0.27, CZ + 0.63)]
  }
  const middle = at(chip, 0, 0.3, CZ)
  flow('packet', ['#ffd166', '#ffd166'], 9, 0.12, ...route(1), middle)
  flow('forward', ['#5dffa8', '#5dffa8'], 9, 0.12, middle, ...route(4).reverse())
  for (const [a, b] of [[0, 4], [2, 7], [3, 9], [6, 10], [8, 11], [5, 1]]) flow('traffic', ['#c8a6ff', '#5dffa8'], 12, 0.08, ...route(a), middle, ...route(b).reverse())
  // Word goes back the other way: there is room for more
  for (const i of [1, 4, 8, 10]) flow('credit', ['#5dffa8', '#5dffa8'], 6, 0.07, ...route(i).reverse())
  for (const [n, i] of [0, 2, 3, 5].entries()) {
    const add = at(adder, -0.225 + n * 0.15, 0.3, CZ + 0.05)
    flow('sum', [SERVER_COLORS[n], SERVER_COLORS[n]], 8, 0.12, ...route(i), add)
    flow('total', [EVERYONE, EVERYONE], 8, 0.12, add, ...route([6, 8, 9, 11][n]).reverse())
  }
  flow('watch', ['#8fd0ff', '#8fd0ff'], 9, 0.1, at(manager, -1.6, 0.35, -1.45), at(manager, -1.0, 0.3, -0.7), at(chip, -0.5, 0.3, CZ - 0.6), middle)
  // The map goes out over the network's own cables, to the other switches
  for (const i of [7, 11]) flow('watch', ['#8fd0ff', '#8fd0ff'], 8, 0.09, middle, ...route(i).reverse())
  for (const x of px) flow('power', ['#ffe08a', '#ff9f3a'], 10, 0.1, at(psus, x, 0.3, -4.3), at(psus, x, 0.3, -1.9), at(board, x * 0.6, 0.2, -0.4), at(chip, x * 0.1, 0.15, CZ))
  for (const x of range(7).map((i) => -1.5 + i * 0.5)) flow('air', ['#8fd0ff', '#ff9a6b'], 9, 0.07, () => v(x, 0.3, 4.5), () => v(x, 0.3, -4.7))

  const color = new THREE.Color()
  const free = new THREE.Color('#2fbf7a')
  const taken = new THREE.Color('#ffb02e')
  const idle = new THREE.Color('#6a5a9a')
  const total = new THREE.Color(EVERYONE)
  let clock = 0
  return {
    root, parts, flows,
    update: ({ speed, dt, flows: moving }) => {
      for (const r of rotors) r.rotation.z += dt * (6 + speed * 12)
      clock += dt
      // Spaces fill as packets land and empty as they leave
      const busy = moving.some((f) => f === 'credit' || f === 'traffic')
      slots.forEach((_, i) => cells.setColorAt(i, color.lerpColors(free, taken, busy ? THREE.MathUtils.smoothstep(Math.sin(clock * 2.2 + i * 1.7), 0.1, 0.6) : 0)))
      const adding = moving.includes('sum')
      for (let i = 0; i < 8; i++) sums.setColorAt(i, color.lerpColors(idle, total, adding ? 0.6 + 0.4 * Math.sin(clock * 5 - i) : 0))
      if (cells.instanceColor) cells.instanceColor.needsUpdate = true
      if (sums.instanceColor) sums.instanceColor.needsUpdate = true
    },
    views: {
      whole: { pos: [6, 6.4, 9.2], target: [0, 0.9, 0.2] },
      front: { pos: [1.6, 2.6, 8], target: [0, 0.6, 1.8] },
      chip: { pos: [1.9, 4.4, 5.9], target: [0, 0.7, 1.4] },
    },
  }
}

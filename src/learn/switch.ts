// A 1U data center switch with 32 fast ports. 1 unit = 10 cm. Shapes and positions are simplified.
import * as THREE from 'three'
import { at, COPPER, boardTexture, cylinder, fan, labelTexture, lamp, maker, path, range, sprinkle, v, ventTexture } from './kit'
import type { Exhibit, FlowPath, Part, V } from './kit'
import type { Flow } from './content'

const both = [-1, 1]
export const PORTS = 32

export function buildSwitch(): Exhibit {
  const root = new THREE.Group()
  const parts: Part[] = []
  const part = maker(root, parts)
  const W = 4.4
  const H = 0.44
  const D = 5.6

  const lid = part('lid', [0, 2.4, -3], [1.6, H + 0.05, 1.6])
  lid.soft(lid.mat('#2b3238', 0.7, 0.42), [0, H, 0], [W, 0.03, D], 0.01)
  for (const s of both) lid.add(lid.mat('#252b30', 0.7, 0.42), [s * (W / 2 - 0.01), H - 0.06, 0], [0.02, 0.12, D])
  lid.face(lid.skin(labelTexture(['32 x 400G'], '#2b3238', '#b9c4cc', 384, 110, 46), '#2b3238', 0.5, 0.5), [-1.2, H + 0.018, 1.9], 1.3, 0.37)
  lid.screws(both.flatMap((s) => [-2.6, 0, 2.6].map((z): V => [s * 2.08, H + 0.025, z])), 0.09)

  const board = part('board', [0, 0, 0], [1.9, 0.15, -0.6])
  const steel = board.mat('#4a5259', 0.65, 0.48)
  board.add(steel, [0, 0, 0], [W, 0.04, D])
  for (const s of both) board.add(steel, [s * W / 2, H / 2, 0], [0.03, H, D])
  board.add(board.mat('#101d2c', 0.1, 0.7), [0, 0.05, 0.5], [4.2, 0.05, 4.2])
  board.face(board.lacquer(boardTexture(4.2, 4.2, '#13263a', '#2b5478', 91, [['MAIN BOARD', 0.4, 0.98]]), '#13263a'), [0, 0.077, 0.5], 4.18, 4.18)
  sprinkle(board, 220, 4.0, 1.9, 0.078, 13, (x) => Math.abs(x) < 0.85, 0.06)
  for (const s of both) board.many(board.mat('#4b5157', 0.5, 0.5), range(6).map((i) => ({ pos: [s * 1.05, 0.13, -0.5 + i * 0.2], size: [0.15, 0.12, 0.15] })))

  // ── Ports: two rows of sixteen metal cages, a few with fiber plugged in
  const ports = part('ports', [0, 0.25, 1.5], [-1.4, 0.5, 2.5])
  const spots = range(PORTS).map((i) => [-2.02 + (i % 16) * 0.262 + 0.055, i < 16 ? 0.31 : 0.14] as const)
  const plugged = [1, 3, 4, 8, 11, 14, 18, 21, 23, 26, 29].map((i) => spots[i])
  ports.many(ports.mat('#aab3ba', 0.9, 0.3), spots.map(([x, y]) => ({ pos: [x, y, 2.35], size: [0.235, 0.145, 0.9] })))
  ports.many(ports.mat('#07090b', 0, 0.9), spots.map(([x, y]) => ({ pos: [x, y, 2.805], size: [0.19, 0.1, 0.02] })))
  ports.many(ports.mat('#7d878f', 0.88, 0.35), spots.slice(0, 16).flatMap(([x]) => range(5).map((i) => ({ pos: [x - 0.08 + i * 0.04, 0.4, 2.3] as V, size: [0.012, 0.045, 0.6] as V }))))
  const leds = ports.mat('#6ee7a8', 0, 0.5)
  ports.many(leds, spots.filter((s) => s !== plugged[1]).map(([x, y]) => ({ pos: [x + 0.1, y + 0.062, 2.812], size: [0.02, 0.014, 0.02] })))
  const module = (at: typeof plugged) => [
    ports.manySoft(ports.mat('#c9d0d5', 0.85, 0.35), [0.18, 0.09, 0.34], at.map(([x, y]): V => [x, y, 2.95]), 0.015),
    ports.many(ports.mat('#2f80ed', 0.1, 0.5), at.map(([x, y]) => ({ pos: [x, y, 3.16], size: [0.09, 0.05, 0.12] }))),
    ...at.map(([x, y]) => ports.pipe(ports.mat('#e8c33a', 0.05, 0.5), [[x, y, 3.2], [x, y, 3.65], [x, -0.0, 4.1]], 0.02, 0.25)),
  ]
  module(plugged.filter((_, i) => i !== 1))
  // One module can be pulled out, and its port light is its own
  const loose = new THREE.Group()
  loose.add(...module([plugged[1]]))
  ports.group.add(loose)
  const led = ports.mat('#6ee7a9', 0, 0.5)
  ports.many(led, [{ pos: [plugged[1][0] + 0.1, plugged[1][1] + 0.062, 2.812], size: [0.03, 0.02, 0.02] }])

  // ── The one large chip that does the switching, under a wide cooler
  const chip = part('chip', [0, 1.1, 0], [0, 0.5, 0.65])
  chip.soft(chip.mat('#1c5b41', 0.15, 0.55), [0, 0.1, 0.65], [0.85, 0.05, 0.85], 0.01)
  chip.soft(chip.mat('#b4bdc4', 0.88, 0.3), [0, 0.145, 0.65], [0.6, 0.05, 0.6], 0.01)
  chip.soft(chip.mat(COPPER, 0.9, 0.34), [0, 0.19, 0.65], [1.5, 0.04, 1.4], 0.01)
  chip.many(chip.mat('#a9b4bc', 0.88, 0.32), range(38).map((i) => ({ pos: [-0.74 + i * 0.04, 0.3, 0.65], size: [0.01, 0.19, 1.38] })))
  chip.screws(both.flatMap((a) => both.map((b): V => [a * 0.68, 0.22, 0.65 + b * 0.62])), 0.08)

  // ── A small ordinary computer that runs the switch's software
  const manager = part('manager', [0, 0.75, -0.3], [-1.55, 0.35, -1.2])
  manager.add(manager.mat('#133629', 0.1, 0.6), [-1.45, 0.16, -1.2], [1.0, 0.03, 0.9])
  manager.soft(manager.mat('#9aa4ab', 0.85, 0.35), [-1.6, 0.22, -1.2], [0.4, 0.06, 0.4], 0.01)
  manager.many(manager.mat('#8b959d', 0.88, 0.35), range(9).map((i) => ({ pos: [-1.76 + i * 0.04, 0.3, -1.2], size: [0.012, 0.1, 0.38] })))
  manager.many(manager.mat('#101316', 0.1, 0.45), range(4).map((i) => ({ pos: [-1.18, 0.19, -1.5 + i * 0.2], size: [0.2, 0.03, 0.14] })))
  manager.add(manager.mat('#1a2f6b', 0.1, 0.5), [1.4, 0.13, -1.1], [0.22, 0.02, 0.8])

  const fans = part('fans', [0, 0.2, -1.4], [0.2, 0.55, -2.55])
  const rotors = range(5).map((i) => fan(fans, [-0.88 + i * 0.44, 0.22, -2.55], 0.41, 0.36, '#6a7680'))
  fans.many(fans.mat('#c0392b', 0.1, 0.5), range(5).map((i) => ({ pos: [-0.7 + i * 0.44, 0.22, -2.76], size: [0.03, 0.2, 0.08] })))

  const psus = part('psus', [0, 0.2, -1.9], [1.7, 0.55, -2.3])
  const px = [-1.68, 1.68]
  psus.manySoft(psus.mat('#7a848c', 0.78, 0.4), [0.9, 0.38, 1.2], px.map((x): V => [x, 0.22, -2.2]), 0.02)
  const mesh = psus.skin(ventTexture(8, 4, '#3a4147'), '#3a4147', 0.5, 0.5)
  const rating = psus.skin(labelTexture(['AC IN / 12 V DC OUT'], '#e4e8ea', '#1a1e22', 300, 90, 22), '#e4e8ea')
  for (const x of px) {
    psus.face(mesh, [x + 0.14, 0.22, -2.803], 0.5, 0.28, [0, Math.PI, 0])
    psus.face(rating, [x, 0.412, -2.1], 0.6, 0.18)
  }
  psus.many(psus.mat('#0d1012', 0.1, 0.7), px.map((x) => ({ pos: [x - 0.27, 0.22, -2.82], size: [0.24, 0.2, 0.05] })))
  psus.many(psus.mat('#c9d0d4', 0.9, 0.3), px.map((x) => ({ pos: [x, 0.22, -1.5], size: [0.5, 0.12, 0.2] })), cylinder)

  const flows: FlowPath[] = []
  const flow = (name: Flow, color: [string, string], count: number, size: number, ...pts: (() => THREE.Vector3)[]) => flows.push({ flow: name, color, count, size, points: path(...pts) })
  const route = (i: number) => {
    const [x, y] = plugged[i]
    return [at(ports, x, y, 4.2), at(ports, x, y, 1.9), at(chip, x * 0.3, 0.12, 1.1), at(chip, 0, 0.45, 0.65)]
  }
  // In by one port, out by exactly one other
  flow('packet', ['#ffd166', '#ffd166'], 8, 0.13, ...route(1))
  flow('forward', ['#5dffa8', '#5dffa8'], 8, 0.13, ...route(5).reverse())
  // The same port with a bad connection: a burst gets through, then nothing
  let clock = 0
  const up = () => clock % 2.4 < 1.3
  flows.push({ flow: 'flaky', color: ['#ffd166', '#ff5a3c'], count: 8, size: 0.13, points: path(...route(1)), on: up })
  // Everyone else's traffic, all at once
  for (const [a, b] of [[0, 4], [2, 7], [3, 9], [6, 10], [8, 1], [5, 2]]) flow('traffic', ['#4cc3ff', '#5dffa8'], 12, 0.085, ...route(a), ...route(b).reverse())
  flow('watch', ['#c8a6ff', '#c8a6ff'], 9, 0.1, at(manager, -1.6, 0.35, -1.2), at(manager, -1.0, 0.3, -0.6), at(chip, -0.4, 0.3, 0.2), at(chip, 0, 0.45, 0.65))
  for (const x of px) flow('power', ['#ffe08a', '#ff9f3a'], 10, 0.1, at(psus, x, 0.3, -3.8), at(psus, x, 0.3, -1.5), at(board, x * 0.6, 0.2, -0.2), at(chip, x * 0.1, 0.15, 0.65))
  for (const x of range(7).map((i) => -1.5 + i * 0.5)) flow('air', ['#8fd0ff', '#ff9a6b'], 9, 0.07, () => v(x, 0.3, 4), () => v(x, 0.3, -4.2))

  return {
    root, parts, flows,
    faults: {
      port: { label: 'Link keeps dropping', at: at(ports, plugged[1][0], plugged[1][1], 2.85), size: [0.32, 0.2, 0.75] },
      optic: { label: 'Module unplugged', at: at(ports, plugged[1][0], plugged[1][1], 3.5), size: [0.32, 0.24, 1.1] },
      dead: { label: 'Switch is dead', at: () => v(0, 0.24, 0), size: [W + 0.2, 0.6, D + 0.2] },
    },
    update: ({ speed, dt, faults }) => {
      clock += dt
      const dead = faults.includes('dead')
      if (!dead) for (const r of rotors) r.rotation.z += dt * (6 + speed * 12)
      lamp(leds, dead ? null : '#6ee7a8')
      lamp(led, dead ? null : faults.includes('optic') || (faults.includes('port') && !up()) ? '#ff4a2e' : '#6ee7a8')
      loose.position.z = THREE.MathUtils.damp(loose.position.z, faults.includes('optic') ? 0.75 : 0, 4, dt || 1)
    },
    views: { whole: { pos: [5.6, 5.8, 8.4], target: [0, 0.9, 0.2] }, front: { pos: [1.6, 2.6, 7.2], target: [0, 0.6, 1.2] } },
  }
}

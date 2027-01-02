// A chassis router: cards slide into a frame and meet at the back. 1 unit = 10 cm. A simplified, generic design.
import * as THREE from 'three'
import { at, boardTexture, fan, GOLD, labelTexture, maker, path, range, v, ventTexture } from './kit'
import type { Exhibit, FlowPath, Part, V } from './kit'
import type { Flow } from './content'
import { ROUTER_WHOLE } from './pullOut'

const both = [-1, 1]

export function buildRouter(): Exhibit {
  const root = new THREE.Group()
  const parts: Part[] = []
  const part = maker(root, parts)
  const W = 4.4
  const H = 5.4
  const D = 6

  const frame = part('case', [0, 0, 0], [2.0, H, 2.2])
  const steel = frame.mat('#39424a', 0.65, 0.46)
  frame.add(steel, [0, 0.03, 0], [W, 0.06, D])
  frame.add(steel, [0, H, 0], [W, 0.06, D])
  frame.add(steel, [-W / 2, H / 2, 0], [0.05, H, D])
  // One side is glass here, so the cards show
  frame.add(frame.mat('#9fc6e8', 0.1, 0.15, 0.09), [W / 2, H / 2, 0], [0.03, H, D])
  for (const z of both) frame.add(steel, [W / 2, H / 2, z * (D / 2 - 0.08)], [0.06, H, 0.16])
  for (const s of both) frame.soft(frame.mat('#30373d', 0.5, 0.5), [s * (W / 2 + 0.15), H / 2, D / 2], [0.3, H, 0.08], 0.02)

  // ── Line cards, front. The lowest one comes out on its own, with its cover off
  const slots = range(6).map((i) => 1.0 + i * 0.44)
  const cardZ = 1.35
  const panel = (p: ReturnType<typeof part>, y: number) => {
    p.soft(p.mat('#2b3339', 0.6, 0.45), [0, y, D / 2 - 0.02], [4.25, 0.38, 0.08], 0.02)
    for (const s of both) p.soft(p.mat('#c4472f', 0.1, 0.5), [s * 2.0, y, D / 2 + 0.06], [0.14, 0.26, 0.1], 0.02)
  }
  const cages = (p: ReturnType<typeof part>, y: number) => {
    const xs = range(12).map((i) => -1.65 + i * 0.3)
    p.many(p.mat('#aab3ba', 0.9, 0.3), xs.map((x) => ({ pos: [x, y, D / 2 - 0.3], size: [0.25, 0.2, 0.72] })))
    p.many(p.mat('#07090b', 0, 0.9), xs.map((x) => ({ pos: [x, y, D / 2 + 0.062], size: [0.19, 0.13, 0.02] })))
    p.many(p.mat('#6ee7a8', 0, 0.5), xs.map((x) => ({ pos: [x, y + 0.14, D / 2 + 0.03], size: [0.03, 0.02, 0.02] })))
  }
  const cards = part('cards', [0, 0, 0.9], [-1.9, slots[4], D / 2 + 0.1])
  for (const y of slots.slice(1)) {
    cards.soft(cards.mat('#6b757d', 0.75, 0.42), [0, y, cardZ - 0.1], [4.2, 0.34, 3.1], 0.02)
    panel(cards, y)
    cages(cards, y)
  }
  const out: V = [0, 0, 4.4]
  const y0 = slots[0]
  const open = part('card', out, [-1.9, y0 + 0.1, 0.6])
  open.add(open.mat('#101d2c', 0.1, 0.7), [0, y0 - 0.12, cardZ - 0.1], [4.2, 0.05, 3.1])
  open.face(open.lacquer(boardTexture(4.2, 3.1, '#13263a', '#2b5478', 53, [['LINE CARD', 0.42, 0.06]]), '#13263a'), [0, y0 - 0.093, cardZ - 0.1], 4.18, 3.08)
  open.many(open.mat(GOLD, 0.9, 0.35), range(20).map((i) => ({ pos: [-1.9 + i * 0.2, y0 - 0.02, -0.28], size: [0.12, 0.16, 0.1] })))
  panel(open, y0)
  const optics = part('optics', out, [-1.0, y0 + 0.2, D / 2 - 0.2])
  cages(optics, y0)
  const fibers = [-1.05, 0.15, 0.75]
  optics.manySoft(optics.mat('#c9d0d5', 0.85, 0.35), [0.17, 0.11, 0.36], fibers.map((x): V => [x, y0, D / 2 + 0.2]), 0.015)
  for (const x of fibers) optics.pipe(optics.mat('#e8c33a', 0.05, 0.5), [[x, y0, D / 2 + 0.38], [x, y0, D / 2 + 0.9], [x, 0.1, D / 2 + 1.4]], 0.025, 0.3)
  const lookup = part('lookup', out, [-0.95, y0 + 0.3, 1.45])
  for (const x of [-0.95, 0.95]) {
    lookup.soft(lookup.mat('#1c5b41', 0.15, 0.55), [x, y0 - 0.06, 1.45], [0.85, 0.05, 0.85], 0.01)
    lookup.soft(lookup.mat('#b4bdc4', 0.88, 0.3), [x, y0 - 0.02, 1.45], [0.62, 0.05, 0.62], 0.01)
    lookup.many(lookup.mat('#a9b4bc', 0.88, 0.32), range(17).map((i) => ({ pos: [x - 0.4 + i * 0.05, y0 + 0.1, 1.45], size: [0.012, 0.18, 0.8] })))
  }
  const buffers = part('buffers', out, [0, y0 + 0.1, 0.6])
  buffers.manySoft(buffers.mat('#14181b', 0.1, 0.42), [0.24, 0.06, 0.34], [-0.95, 0.95].flatMap((x) => range(4).map((i): V => [x - 0.48 + i * 0.32, y0 - 0.06, 0.55])), 0.01)

  // ── Two controllers, one in charge and one ready to take over
  const processors = part('processors', [0, 0.35, 1.9], [-1.0, 3.95, D / 2 + 0.1])
  for (const s of both) {
    const x = s * 1.06
    processors.soft(processors.mat('#6b757d', 0.75, 0.42), [x, 3.85, cardZ + 0.1], [2.05, 0.5, 2.7], 0.02)
    processors.soft(processors.mat('#1f2f45', 0.5, 0.45), [x, 3.85, D / 2 - 0.02], [2.08, 0.52, 0.08], 0.02)
    processors.many(processors.mat('#07090b', 0, 0.9), range(3).map((i) => ({ pos: [x - 0.7 + i * 0.26, 3.8, D / 2 + 0.025], size: [0.17, 0.15, 0.02] })))
    processors.face(processors.skin(labelTexture([s < 0 ? 'ACTIVE' : 'STANDBY'], '#1f2f45', s < 0 ? '#6ee7a8' : '#ffc14d', 200, 60, 30), '#1f2f45'), [x + 0.5, 3.85, D / 2 + 0.024], 0.62, 0.19, [0, 0, 0])
  }

  // ── Fabric cards stand upright behind the line cards, so each one touches them all
  const fabric = part('fabric', [0, 0, -1.6], [2.0, 3.0, -0.9])
  const fx = range(6).map((i) => -1.6 + i * 0.64)
  fabric.many(fabric.mat('#17523a', 0.1, 0.55), fx.map((x) => ({ pos: [x, 2.35, -1.1], size: [0.05, 3.2, 1.3] })))
  fabric.many(fabric.mat(GOLD, 0.9, 0.35), fx.flatMap((x) => slots.map((y) => ({ pos: [x, y, -0.41] as V, size: [0.09, 0.26, 0.1] as V }))))
  fabric.manySoft(fabric.mat('#a9b4bc', 0.88, 0.32), [0.16, 0.7, 0.7], fx.flatMap((x) => [1.6, 3.0].map((y): V => [x + 0.1, y, -1.15])), 0.02)

  const fans = part('fans', [0, 0, -3.0], [-1.0, 3.9, -2.75])
  const rotors = both.flatMap((x) => [1.45, 3.35].map((y) => fan(fans, [x * 1.0, y, -2.7], 1.8, 0.5)))

  const psus = part('psus', [0, 0.6, 1.4], [1.6, 4.85, D / 2])
  const px = range(4).map((i) => -1.56 + i * 1.04)
  psus.manySoft(psus.mat('#7a848c', 0.78, 0.4), [0.98, 0.9, 3.0], px.map((x): V => [x, 4.75, 1.5]), 0.03)
  const mesh = psus.skin(ventTexture(9, 8, '#3a4147'), '#3a4147', 0.5, 0.5)
  for (const x of px) psus.face(mesh, [x + 0.12, 4.78, D / 2 + 0.004], 0.6, 0.6, [0, 0, 0])
  psus.many(psus.mat('#6ee7a8', 0, 0.5), px.map((x) => ({ pos: [x - 0.36, 5.05, D / 2 + 0.01], size: [0.05, 0.05, 0.02] })))

  const flows: FlowPath[] = []
  const flow = (name: Flow, color: [string, string], count: number, size: number, ...pts: (() => THREE.Vector3)[]) => flows.push({ flow: name, color, count, size, points: path(...pts) })
  const exit = slots[3]
  flow('packet', ['#ffd166', '#ffd166'], 9, 0.15, at(optics, -1.05, y0, D / 2 + 1.4), at(optics, -1.05, y0, D / 2 - 0.5), at(lookup, -0.95, y0 + 0.24, 1.45))
  flow('lookup', ['#ffd166', '#c8a6ff'], 9, 0.12, at(lookup, -0.95, y0 + 0.24, 1.75), at(lookup, -0.6, y0 + 0.24, 1.45), at(lookup, -0.95, y0 + 0.24, 1.15), at(lookup, -1.3, y0 + 0.24, 1.45), at(lookup, -0.95, y0 + 0.24, 1.75))
  for (const o of [-0.45, -0.15, 0.15, 0.45]) {
    flow('queue', ['#ffd166', '#ffd166'], 6, 0.1, at(lookup, -0.95 + o * 0.6, y0 + 0.2, 1.1), at(buffers, -0.95 + o, y0 + 0.04, 0.55))
  }
  // Cut into pieces and spread over the fabric cards, then put back together on the way out
  for (const x of fx) flow('fabric', ['#ffd166', '#5dffa8'], 8, 0.11, at(buffers, -0.95, y0 + 0.05, 0.5), at(open, x, y0, -0.25), at(fabric, x, y0, -0.8), at(fabric, x, exit, -0.8), at(cards, x, exit + 0.02, -0.2), at(cards, x * 0.4 + 0.5, exit + 0.24, 1.3))
  flow('forward', ['#5dffa8', '#5dffa8'], 9, 0.15, at(cards, 0.5, exit + 0.05, 2.6), at(cards, 0.75, exit, D / 2), at(cards, 0.75, exit, D / 2 + 2.6))
  for (const y of [y0, slots[2], slots[4]]) flow('watch', ['#c8a6ff', '#c8a6ff'], 9, 0.11, at(processors, -1.06, 3.85, 1.4), at(processors, -2.3, 3.85, 1.4), at(y === y0 ? open : cards, -2.3, y, 1.4), at(y === y0 ? open : cards, -1.4, y + 0.2, 1.4))
  for (const y of range(5).map((i) => 0.9 + i * 0.6)) flow('air', ['#8fd0ff', '#ff9a6b'], 9, 0.1, () => v(-1.9, y, 5.4), () => v(-0.8, y, -5.5))

  return {
    root, parts, flows,
    update: ({ speed, dt }) => { for (const r of rotors) r.rotation.z += dt * (4 + speed * 7) },
    views: { whole: { pos: [...ROUTER_WHOLE.pos], target: [...ROUTER_WHOLE.target] }, card: { pos: [3.4, 4.6, 10.6], target: [0, 1.2, 5.4] } },
  }
}

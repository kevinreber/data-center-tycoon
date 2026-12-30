// An air-cooled chiller, the kind that stands on a roof. 1 unit = 60 cm. Simplified.
import * as THREE from 'three'
import { at, COPPER, cylinder, labelTexture, maker, path, propeller, range, v, ventTexture } from './kit'
import type { Exhibit, FlowPath, Item, Part, V } from './kit'
import type { Flow } from './content'

const both = [-1, 1]
const ALONG: V = [0, 0, Math.PI / 2]

export function buildChiller(): Exhibit {
  const root = new THREE.Group()
  const parts: Part[] = []
  const part = maker(root, parts)
  const L = 10
  const D = 3.6
  const DECK = 4.4

  const frame = part('frame', [0, 0, 0], [-1.6, 0.4, D / 2])
  const steel = frame.mat('#cfd4d8', 0.35, 0.5)
  for (const s of both) {
    frame.soft(steel, [0, 0.32, s * (D / 2 - 0.1)], [L, 0.26, 0.2], 0.03)
    frame.soft(steel, [0, DECK - 0.1, s * (D / 2 - 0.05)], [L, 0.2, 0.12], 0.03)
  }
  for (const x of [-4.9, -1.75, 1.6, 4.9]) {
    for (const s of both) frame.add(steel, [x, 2.3, s * (D / 2 - 0.08)], [0.16, 4.1, 0.14])
    frame.add(steel, [x, 0.32, 0], [0.16, 0.2, D])
  }
  frame.many(frame.mat('#14181b', 0.05, 0.9), [-4.6, -1.5, 1.5, 4.6].flatMap((x) => both.map((s): Item => ({ pos: [x, 0.09, s * 1.7], size: [0.34, 0.18, 0.34] }))), cylinder)

  // ── The barrel, with part of its jacket cut away
  const evaporator = part('evaporator', [0, 0, 1.9], [0.6, 1.9, 1.1])
  const [ey, ez] = [1.2, 0.85]
  evaporator.add(evaporator.mat('#1f2428', 0.05, 0.85), [-1.9, ey, ez], [1.35, 3.0, 1.35], cylinder, ALONG)
  evaporator.add(evaporator.mat('#1f2428', 0.05, 0.85), [3.1, ey, ez], [1.35, 0.8, 1.35], cylinder, ALONG)
  evaporator.add(evaporator.mat('#9fc6e8', 0.1, 0.15, 0.14), [1.15, ey, ez], [1.3, 3.1, 1.3], cylinder, ALONG)
  const tubes = range(37).map((i) => {
    const ring = i === 0 ? 0 : i < 7 ? 1 : i < 19 ? 2 : 3
    const a = ((i - [0, 1, 7, 19][ring]) / Math.max(1, ring * 6)) * Math.PI * 2
    return [ey + Math.sin(a) * ring * 0.17, ez + Math.cos(a) * ring * 0.17] as const
  })
  evaporator.many(evaporator.mat(COPPER, 0.9, 0.3), tubes.map(([y, z]) => ({ pos: [1.15, y, z], size: [0.09, 3.1, 0.09], rot: ALONG })), cylinder)
  evaporator.many(evaporator.mat('#8b959d', 0.85, 0.35), [0.2, 1.15, 2.1].map((x) => ({ pos: [x, ey, ez], size: [1.28, 0.03, 1.28], rot: ALONG })), cylinder)
  for (const x of [-3.45, 3.55]) evaporator.add(evaporator.mat('#aab3ba', 0.85, 0.35), [x, ey, ez], [1.5, 0.12, 1.5], cylinder, ALONG)
  for (const x of [-2.4, 2.9]) evaporator.add(evaporator.mat('#59636b', 0.5, 0.5), [x, 0.5, ez], [0.2, 0.3, 1.1])

  const compressors = part('compressors', [0, 0, -1.9], [-1.4, 2.1, -0.8])
  const spots = [-1.5, 1.7]
  for (const x of spots) {
    compressors.add(compressors.mat('#2f5f8f', 0.4, 0.45), [x, 1.15, -0.85], [1.05, 1.3, 1.05], cylinder, ALONG)
    compressors.add(compressors.mat('#274f78', 0.4, 0.45), [x + 1.0, 1.15, -0.85], [0.8, 0.8, 0.8], cylinder, ALONG)
    compressors.soft(compressors.mat('#22282d', 0.3, 0.5), [x - 0.1, 1.78, -0.85], [0.6, 0.3, 0.5], 0.04)
    compressors.many(compressors.mat('#c3cacf', 0.9, 0.3), range(10).map((i): Item => ({ pos: [x + 0.62, 1.15 + Math.sin(i * 0.628) * 0.46, -0.85 + Math.cos(i * 0.628) * 0.46], size: [0.09, 0.16, 0.09], rot: ALONG })), cylinder)
    for (const s of both) compressors.add(compressors.mat('#59636b', 0.5, 0.5), [x + s * 0.4, 0.55, -0.85], [0.14, 0.25, 0.8])
  }

  // ── Coils leaning together under the deck
  const condenser = part('condenser', [0, 1.5, 0], [2.6, 3.6, 1.2])
  const pairs = [-3.3, 0, 3.3]
  const lean = 0.42
  const coilAt = (s: number, y: number): V => [0, y, s * (0.35 + (y - 2.25) * 0.55)]
  condenser.many(condenser.mat('#a3adb4', 0.88, 0.32), pairs.flatMap((x) => both.flatMap((s) => range(70).map((i): Item => {
    const [, y, z] = coilAt(s, 3.25)
    return { pos: [x - 1.45 + i * 0.042, y, z], size: [0.012, 2.1, 0.2], rot: [s * lean * 1.2, 0, 0] }
  }))))
  condenser.pipes(condenser.mat(COPPER, 0.9, 0.32), pairs.flatMap((x) => both.flatMap((s) => range(6).map((i): V[] => {
    const [, y, z] = coilAt(s, 2.45 + i * 0.32)
    return [[x - 1.52, y, z + s * 0.04], [x + 1.52, y, z + s * 0.04]]
  }))), 0.04)
  condenser.add(condenser.mat('#cfd4d8', 0.35, 0.5), [0, 2.2, 0], [L - 0.2, 0.08, 0.9])

  const fans = part('fans', [0, 2.7, 0], [3.4, DECK + 0.5, 0.8])
  const spotsF = pairs.flatMap((x) => [-0.8, 0.8].map((o) => [x + o, 0] as const))
  fans.soft(fans.mat('#cfd4d8', 0.35, 0.5), [0, DECK, 0], [L, 0.08, D], 0.02)
  fans.many(fans.mat('#0c0f11', 0, 0.9), spotsF.map(([x, z]) => ({ pos: [x, DECK + 0.045, z], size: [1.46, 0.01, 1.46] })), cylinder)
  const wheels = spotsF.map(([x, z]) => propeller(fans, [x, DECK + 0.18, z], 1.5, '#39434a'))

  const controls = part('controls', [-1.5, 0, 0], [-4.9, 3.6, 1.2])
  controls.soft(controls.mat('#e1e5e8', 0.25, 0.5), [-5.35, 2.2, 0], [0.9, 3.7, 3.0], 0.04)
  controls.soft(controls.mat('#0c1013', 0.2, 0.35), [-5.3, 2.7, 1.52], [0.6, 0.5, 0.05], 0.02)
  controls.face(controls.skin(labelTexture(['WATER OUT 16 C', 'WATER IN 22 C', 'LOAD 68%'], '#06141c', '#7fe0ff', 384, 300, 40), '#06141c'), [-5.3, 2.7, 1.55], 0.54, 0.44, [0, 0, 0])
  controls.face(controls.skin(ventTexture(10, 10, '#c4cace'), '#c4cace', 0.3, 0.5), [-5.35, 1.1, 1.505], 0.6, 0.6, [0, 0, 0])
  controls.add(controls.mat('#c0392b', 0.1, 0.5), [-5.3, 2.2, 1.54], [0.14, 0.06, 0.14], cylinder, [Math.PI / 2, 0, 0])

  const pipes = part('pipes', [0, 0, 1.9], [2.9, 2.5, 2.4])
  const waterIn: V[] = [[7.2, 2.5, 2.4], [2.95, 2.5, 2.4], [2.95, 2.5, ez], [2.95, ey + 0.6, ez]]
  const waterOut: V[] = [[-2.9, ey - 0.0, ez + 0.6], [-2.9, ey, 2.75], [-2.9, 0.62, 2.75], [7.2, 0.62, 2.75]]
  pipes.pipe(pipes.mat('#7aa83e', 0.25, 0.4), waterIn, 0.2, 0.4)
  pipes.pipe(pipes.mat('#2f7fe0', 0.25, 0.4), waterOut, 0.2, 0.4)
  pipes.many(pipes.mat('#c3cacf', 0.9, 0.3), [[4.6, 2.5, 2.4], [4.6, 0.62, 2.75], [6, 2.5, 2.4], [6, 0.62, 2.75]].map((pos) => ({ pos: pos as V, size: [0.56, 0.12, 0.56], rot: ALONG })), cylinder)

  const valve = part('valve', [0, 0, 1.9], [4.15, 1.9, 0.6])
  const spray: V[] = [[4.2, 1.5, 0.3], [4.2, 1.2, ez], [3.6, 1.2, ez]]
  valve.pipe(valve.mat('#4b8fd6', 0.7, 0.35), spray, 0.08, 0.2)
  valve.add(valve.mat('#d2a544', 0.9, 0.3), [4.2, 1.5, 0.3], [0.34, 0.42, 0.34], cylinder)
  valve.add(valve.mat('#d2a544', 0.9, 0.3), [4.2, 1.6, 0.58], [0.38, 0.12, 0.38], cylinder, [Math.PI / 2, 0, 0])

  // ── The refrigerant's round trip
  const hot: V[] = [[-1.5, 1.7, -0.85], [-1.5, 2.0, -0.2], [-3.2, 2.05, 0], [-3.2, 2.5, 0.4]]
  const liquid: V[] = [[4.6, 2.5, 0.4], [4.6, 2.0, 0.1], [4.2, 1.8, 0.3], [4.2, 1.5, 0.3]]
  const suction: V[] = [[-3.5, ey + 0.3, ez], [-3.9, ey + 0.3, ez], [-3.9, 1.3, -0.85], [-2.1, 1.15, -0.85]]
  const lines = frame
  lines.pipe(lines.mat('#d2603f', 0.7, 0.35), hot, 0.1, 0.25)
  lines.pipe(lines.mat('#d99a3f', 0.8, 0.35), liquid, 0.08, 0.2)
  lines.pipe(lines.mat('#23282c', 0.05, 0.85), suction, 0.13, 0.3)

  const flows: FlowPath[] = []
  const flow = (name: Flow, color: [string, string], count: number, size: number, ...pts: (() => THREE.Vector3)[]) => flows.push({ flow: name, color, count, size, points: path(...pts) })
  const on = (p: ReturnType<typeof part>, pts: V[], out = 0.2) => pts.map(([x, y, z]) => at(p, x, y + out, z + out))
  flow('refrigerant', ['#9fd4ff', '#9fd4ff'], 12, 0.17, ...on(frame, suction))
  flow('refrigerant', ['#ff5a3c', '#ff5a3c'], 9, 0.17, at(compressors, -2.1, 1.75, -0.85), ...on(frame, hot))
  for (const s of both) flow('refrigerant', ['#ff5a3c', '#ffc04a'], 26, 0.15, ...([[-4.7, 4.1], [4.7, 3.7], [-4.7, 3.2], [4.7, 2.6]] as const).map(([x, y]) => { const [, h, z] = coilAt(s, y); return at(condenser, x, h, z + s * 0.2) }))
  flow('refrigerant', ['#ffc04a', '#ffc04a'], 6, 0.17, ...on(frame, liquid))
  flow('refrigerant', ['#4aa8ff', '#4aa8ff'], 5, 0.17, ...on(valve, spray))
  flow('refrigerant', ['#4aa8ff', '#9fd4ff'], 20, 0.13, at(evaporator, 3.5, ey - 0.2, ez + 0.2), at(evaporator, -3.4, ey - 0.2, ez + 0.2), at(evaporator, -3.4, ey + 0.2, ez + 0.2))
  flow('facility', ['#c6f06a', '#c6f06a'], 14, 0.2, ...on(pipes, waterIn, 0.18))
  flow('facility', ['#c6f06a', '#4aa8ff'], 16, 0.2, at(evaporator, 2.9, ey + 0.35, ez + 0.72), at(evaporator, 1.1, ey - 0.2, ez + 0.74), at(evaporator, -0.4, ey + 0.3, ez + 0.74), at(evaporator, -2.9, ey, ez + 0.74))
  flow('facility', ['#4aa8ff', '#4aa8ff'], 22, 0.2, ...on(pipes, waterOut, 0.18))
  for (const x of [-4.1, -2.5, -0.8, 0.8, 2.5, 4.1]) for (const s of both) flow('outside', ['#9fc8e8', '#ff8a5c'], 9, 0.17, () => v(x, 3.1, s * 4), () => v(x, 3.3, s * 0.35), () => v(x, 9, s * 0.35))

  return {
    root, parts, flows,
    update: ({ speed, dt }) => { wheels.forEach((w, i) => { if (i / wheels.length < 0.35 + speed) w.rotation.y += dt * (4 + speed * 8) }) },
    views: {
      whole: { pos: [7.5, 8.5, 14.5], target: [0.2, 2.3, 0.4] },
      evaporator: { pos: [4.5, 4.2, 8.5], target: [0.8, 1.6, 1.4] },
      valve: { pos: [9.4, 3.4, -1.2], target: [3.9, 1.6, 0.4] },
      compressors: { pos: [-5.5, 5, -9.5], target: [-0.3, 2.1, -0.6] },
    },
  }
}

// The two machines that cool the hall's air. They share a cabinet, filters and fans, and differ in
// where the cold comes from: chilled water (CRAH) or a refrigerant loop of its own (CRAC).
// 1 unit = 25 cm. Simplified.
import * as THREE from 'three'
import { at, blower, COPPER, cylinder, maker, path, propeller, range, v, ventTexture } from './kit'
import type { Exhibit, FlowPath, Item, Part, V } from './kit'
import type { Flow } from './content'
import { controllerScreen, hazardSticker, machineLabel } from '@/game3d/textures'

const both = [-1, 1]
const FLOOR = 1.7
const W = 9
const H = 8
const D = 3.6
const TOP = FLOOR + H
/** The coil leans back, from front bottom to rear top */
const TILT = 0.36

function buildAirUnit(kind: 'crah' | 'crac'): Exhibit {
  const root = new THREE.Group()
  const parts: Part[] = []
  const part = maker(root, parts)
  const crac = kind === 'crac'
  // The left bay holds the pipework; the coil and the fans have the rest
  const cx = 0.85

  const shell = part('case', [0, 0, 0], [-4.5, TOP - 0.8, 1.7])
  const steel = shell.mat('#dfe3e6', 0.15, 0.5)
  const dark = shell.mat('#3a434a', 0.5, 0.5)
  shell.add(steel, [0, FLOOR + H / 2, -D / 2], [W, H, 0.08])
  shell.add(steel, [-W / 2, FLOOR + H / 2, 0], [0.08, H, D])
  shell.add(steel, [W / 2, FLOOR + H / 2, 0], [0.08, H, D])
  shell.add(shell.mat('#9fc6e8', 0.1, 0.15, 0.06), [cx, FLOOR + H / 2, D / 2], [W - 2 * cx, H, 0.03])
  shell.add(dark, [-2.72, FLOOR + H / 2, 0], [0.06, H, D - 0.1])
  for (const x of [-W / 2, -2.72, W / 2]) shell.add(steel, [x, FLOOR + H / 2, D / 2], [0.16, H, 0.12])
  for (const y of [FLOOR + 0.06, TOP - 0.06]) shell.add(steel, [0, y, D / 2], [W, 0.16, 0.12])
  // Name, colored line, warning sign and louvred door, as on the machine in the game
  const print = (map: THREE.Texture) => {
    const m = shell.skin(map, '#39434a', 0, 0.5)
    m.transparent = true
    m.depthWrite = false
    return m
  }
  const side: V = [0, Math.PI / 2, 0]
  const sx = W / 2 + 0.04
  const line = shell.mat(crac ? '#4b98c9' : '#2fa7c9', 0.1, 0.5)
  shell.add(line, [sx + 0.005, TOP - 1.5, 0], [0.012, 0.07, D - 0.3])
  shell.add(line, [cx, TOP - 0.06, D / 2 + 0.065], [W - 2 * cx, 0.05, 0.01])
  shell.face(print(machineLabel(crac ? 'CRAC' : 'CRAH', 3.2, '#39434a')), [sx + 0.012, TOP - 0.85, 0.55], 1.9, 0.6, side)
  shell.face(print(hazardSticker()), [sx + 0.012, TOP - 2.05, 1.2], 0.42, 0.37, side)
  const seam = shell.mat('#2a3035', 0.2, 0.7)
  shell.add(seam, [sx, TOP - 1.6, 0], [0.012, 0.025, D - 0.04])
  shell.add(seam, [sx, FLOOR + 0.35, 0], [0.012, 0.03, D - 0.04])
  shell.add(shell.mat('#a3abb1', 0.6, 0.4), [sx + 0.01, FLOOR + 3, 0], [0.05, 4.4, D - 0.8])
  shell.add(seam, [sx + 0.02, FLOOR + 3, 0], [0.05, 4.16, D - 1.04])
  shell.many(shell.mat('#cfd5d9', 0.3, 0.45), range(30).map((i) => ({ pos: [sx + 0.05, FLOOR + 1 + i * 0.138, 0], size: [0.02, 0.13, D - 1.04], rot: [0, 0, -0.5] })))
  shell.soft(shell.mat('#14181b', 0.3, 0.4), [sx + 0.1, FLOOR + 5.75, -1.45], [0.12, 0.8, 0.13], 0.04)
  // The raised floor it stands on, and one perforated tile
  const tile = shell.mat('#8d969e', 0.2, 0.6)
  shell.many(tile, range(8).filter((i) => i !== 5).map((i) => ({ pos: [-5.6 + i * 1.6, FLOOR - 0.08, 3.1], size: [1.56, 0.14, 2.3] })))
  shell.face(shell.skin(ventTexture(14, 20, '#9aa4ab'), '#9aa4ab', 0.3, 0.5), [2.4, FLOOR + 0.0, 3.1], 1.56, 2.3)
  shell.many(shell.mat('#7c868e', 0.7, 0.4), range(5).flatMap((i) => [-1.9, 1.95, 4.2].map((z): Item => ({ pos: [-6 + i * 2.9, FLOOR / 2 - 0.05, z], size: [0.1, FLOOR - 0.1, 0.1] }))), cylinder)
  // Feet, and heads that screw up and down to level the floor
  for (const [y, h, w] of [[0.03, 0.05, 0.46], [FLOOR - 0.19, 0.06, 0.34], [FLOOR - 0.34, 0.09, 0.18]]) shell.many(shell.mat('#7c868e', 0.7, 0.4), range(5).flatMap((i) => [-1.9, 1.95, 4.2].map((z): Item => ({ pos: [-6 + i * 2.9, y, z], size: [w, h, w] }))))

  const filters = part('filters', [0, 1.8, 0], [cx + 1.5, TOP - 0.1, 0.6])
  filters.many(filters.mat('#3f8fc4', 0.1, 0.6), range(4).flatMap((i) => both.map((s): Item => ({ pos: [-1.8 + i * 1.76, TOP - 0.45, s * 0.85], size: [1.7, 0.08, 1.62] }))))
  filters.many(filters.mat('#eef1f2', 0, 0.9), range(4).flatMap((i) => range(16).flatMap((k) => both.map((s): Item => ({ pos: [-2.55 + i * 1.76 + k * 0.1, TOP - 0.34, s * 0.85], size: [0.02, 0.2, 1.5], rot: [0, 0, k % 2 ? 0.3 : -0.3] })))))

  // ── Coil: fins with copper pipes going back and forth
  const coil = part('coil', [0, 0.5, crac ? 1.4 : 1.2], [cx, FLOOR + 5.7, 0.8])
  const cy = FLOOR + 5.0
  const lean = (x: number, y: number, z: number): V => [x, cy + y * Math.cos(TILT) - z * Math.sin(TILT), -y * Math.sin(TILT) + z * Math.cos(TILT)]
  coil.many(coil.mat('#aeb8bf', 0.88, 0.32), range(150).map((i) => ({ pos: lean(cx - 3.3 + i * 0.0443, 0, 0), size: [0.012, 3.6, 0.5], rot: [-TILT, 0, 0] })))
  const rows = range(9).map((i) => -1.6 + i * 0.4)
  coil.many(coil.mat(COPPER, 0.9, 0.32), rows.flatMap((y) => both.map((s): Item => ({ pos: lean(cx, y, s * 0.14), size: [0.1, 6.9, 0.1], rot: [0, 0, Math.PI / 2] }))), cylinder)
  coil.pipes(coil.mat(COPPER, 0.9, 0.32), rows.slice(0, -1).map((y, i) => {
    const x = cx + (i % 2 ? -1 : 1) * 3.42
    const o = (i % 2 ? -1 : 1) * 0.16
    return [lean(x, y, 0.14), lean(x + o, y, 0.14), lean(x + o, y + 0.4, 0.14), lean(x, y + 0.4, 0.14)]
  }), 0.055, 0.15)
  for (const y of [-1.86, 1.86]) coil.add(coil.mat('#7c868e', 0.7, 0.4), lean(cx, y, 0), [6.9, 0.08, 0.62], undefined, [-TILT, 0, 0])

  const fans = part('fans', [0, 0, 0], [cx, FLOOR + 1.6, 1.2])
  const rotors = range(3).map((i) => blower(fans, [cx - 2.35 + i * 2.35, FLOOR - 0.55, 0], 1.7))
  fans.add(fans.mat('#59636b', 0.6, 0.45), [cx, FLOOR + 0.25, 0], [7.1, 0.06, D - 0.2])
  for (const i of range(3)) fans.add(fans.mat('#2b3238', 0.4, 0.5), [cx - 2.35 + i * 2.35, FLOOR + 0.22, 0], [1, 1, 1], new THREE.CylinderGeometry(0.85, 0.7, 0.5, 32, 1, true)).material = fans.mat('#2b3238', 0.4, 0.5)
  for (const m of fans.group.children) if (m instanceof THREE.Mesh) (m.material as THREE.Material).side = THREE.DoubleSide

  // Each fan hangs in a steel frame, on a finned motor with its own cable
  const rail = fans.mat('#8e979e', 0.8, 0.4)
  const motor = fans.mat('#2b3238', 0.4, 0.5)
  const bolt = fans.mat('#c3cacf', 0.9, 0.3)
  const low = FLOOR - 1.12
  const hubs = range(3).map((i) => cx - 2.35 + i * 2.35)
  fans.many(rail, hubs.flatMap((x) => both.flatMap((a): Item[] => [
    ...both.map((b): Item => ({ pos: [x + a * 0.98, (low + FLOOR + 0.2) / 2, b * 0.98], size: [0.07, FLOOR + 0.2 - low, 0.07] })),
    { pos: [x, low, a * 0.98], size: [2.03, 0.07, 0.07] }, { pos: [x + a * 0.98, low, 0], size: [0.07, 0.07, 1.9] }, { pos: [x + a * 0.25, low, 0], size: [0.07, 0.06, 1.9] },
  ])))
  fans.many(motor, hubs.flatMap((x): Item[] => [{ pos: [x, low + 0.16, 0], size: [0.62, 0.26, 0.62] }, ...range(4).map((k): Item => ({ pos: [x, low + 0.08 + k * 0.06, 0], size: [0.72, 0.018, 0.72] }))]), cylinder)
  fans.many(bolt, hubs.flatMap((x) => both.flatMap((a) => both.map((b): Item => ({ pos: [x + a * 0.98, low, b * 1.02], size: [0.06, 0.04, 0.06], rot: [Math.PI / 2, 0, 0] })))), cylinder)
  fans.pipes(fans.mat('#14181b', 0, 0.7), hubs.map((x): V[] => [[x + 0.3, low + 0.12, 0.1], [x + 0.7, low + 0.1, 0.6], [x + 0.9, low + 0.1, 0.9], [x + 0.9, FLOOR + 0.2, 0.9]]), 0.03, 0.12)

  const controls = part('controls', [0, 0, 1.4], [-3.6, FLOOR + 6.6, 2])
  controls.soft(controls.mat('#d5dade', 0.3, 0.5), [-3.6, FLOOR + 6.2, D / 2 + 0.02], [1.7, 3.3, 0.08], 0.03)
  controls.soft(controls.mat('#0c1013', 0.2, 0.35), [-3.6, FLOOR + 6.7, D / 2 + 0.09], [1.35, 0.95, 0.06], 0.03)
  controls.face(controls.device(controllerScreen(), 0.9, 0.2), [-3.6, FLOOR + 6.7, D / 2 + 0.125], 1.26, 0.86, [0, 0, 0])
  controls.add(controls.mat('#e8c33a', 0.1, 0.5), [-3.95, FLOOR + 5.55, D / 2 + 0.07], [0.44, 0.44, 0.02])
  controls.add(controls.mat('#c0392b', 0.1, 0.45), [-3.95, FLOOR + 5.55, D / 2 + 0.13], [0.3, 0.12, 0.3], cylinder, [Math.PI / 2, 0, 0])
  controls.add(controls.mat('#6ee7a8', 0, 0.5), [-3.4, FLOOR + 5.55, D / 2 + 0.08], [0.13, 0.05, 0.13], cylinder, [Math.PI / 2, 0, 0])
  controls.add(controls.mat('#39434a', 0.3, 0.5), [-3.1, FLOOR + 5.55, D / 2 + 0.08], [0.18, 0.06, 0.18], cylinder, [Math.PI / 2, 0, 0])

  const flows: FlowPath[] = []
  const flow = (name: Flow, color: [string, string], count: number, size: number, ...pts: (() => THREE.Vector3)[]) => flows.push({ flow: name, color, count, size, points: path(...pts) })
  for (const x of [cx - 3, cx - 1.8, cx - 0.6, cx + 0.6, cx + 1.8, cx + 3]) {
    flow('air', ['#ff7a4d', '#ff7a4d'], 5, 0.17, () => v(x, TOP + 3.2, 0.7), () => v(x, FLOOR + 5.6, 0.7))
    flow('air', ['#ff7a4d', '#58b4ff'], 3, 0.17, () => v(x, FLOOR + 5.6, 0.7), () => v(x, FLOOR + 3.6, -0.4))
    flow('air', ['#58b4ff', '#58b4ff'], 8, 0.17, () => v(x, FLOOR + 3.6, -0.4), () => v(x, FLOOR - 0.6, 0), () => v(x * 0.7 + 0.8, FLOOR - 0.9, 3.1), () => v(x * 0.25 + 2.0, FLOOR - 0.4, 3.1), () => v(x * 0.25 + 2.0, FLOOR + 3, 3.1))
  }
  const inlet = lean(cx - 3.4, -1.6, 0.14)
  const outlet = lean(cx - 3.4, 1.6, 0.14)
  const through = [inlet, lean(cx + 3.3, -1.2, 0.5), lean(cx - 3.3, -0.4, 0.5), lean(cx + 3.3, 0.4, 0.5), lean(cx - 3.3, 1.2, 0.5), outlet]
  let spin: (dt: number, speed: number) => void = () => {}

  if (!crac) {
    const valve = part('valve', [0, 0, 1.5], [-3.6, FLOOR + 3.5, 0.9])
    const cold: V[] = [[-4.1, TOP + 2.6, -0.8], [-4.1, FLOOR + 2.2, -0.8], [-4.1, FLOOR + 2.2, 0.6], [-3.2, FLOOR + 2.2, 0.6], [-3.2, inlet[1], inlet[2]], inlet]
    const warm: V[] = [outlet, [-3.3, outlet[1], outlet[2]], [-3.3, TOP + 2.6, -0.8]]
    valve.pipe(valve.mat('#2f7fe0', 0.25, 0.4), cold, 0.17, 0.4)
    valve.pipe(valve.mat('#7aa83e', 0.25, 0.4), warm, 0.17, 0.4)
    valve.add(valve.mat('#c9963f', 0.85, 0.35), [-3.65, FLOOR + 2.2, 0.6], [0.5, 0.6, 0.5], cylinder, [0, 0, Math.PI / 2])
    valve.soft(valve.mat('#e06a2c', 0.1, 0.5), [-3.65, FLOOR + 2.8, 0.6], [0.55, 0.6, 0.5], 0.05)
    const tray = part('tray', [0, 0, 1.9], [cx + 2.6, FLOOR + 3.0, 0.9])
    tray.add(tray.mat('#b9c2c8', 0.85, 0.35), [cx, FLOOR + 2.75, 0.68], [6.9, 0.05, 1.1])
    for (const z of [0.15, 1.22]) tray.add(tray.mat('#b9c2c8', 0.85, 0.35), [cx, FLOOR + 2.86, z], [6.9, 0.24, 0.04])
    tray.pipe(tray.mat('#e4e8ea', 0.05, 0.5), [[cx + 3.2, FLOOR + 2.7, 0.68], [cx + 3.2, FLOOR + 0.5, 0.68]], 0.07)
    flow('facility', ['#4aa8ff', '#4aa8ff'], 16, 0.19, ...cold.map(([x, y, z]) => at(valve, x, y, z + 0.26)))
    flow('facility', ['#4aa8ff', '#c6f06a'], 34, 0.17, ...through.map((p) => at(coil, ...p)))
    flow('facility', ['#c6f06a', '#c6f06a'], 7, 0.19, ...warm.map(([x, y, z]) => at(valve, x, y, z + 0.26)))
  } else {
    const compressors = part('compressors', [0, 0, 1.7], [-3.6, FLOOR + 2.2, 0.8])
    const cans: V[] = [[-3.95, FLOOR + 0.95, 0.7], [-3.95, FLOOR + 0.95, -0.7]]
    compressors.many(compressors.mat('#1c2125', 0.4, 0.4), cans.map((pos) => ({ pos, size: [0.95, 1.5, 0.95] })), cylinder)
    compressors.many(compressors.mat('#1c2125', 0.4, 0.4), cans.map(([x, y, z]) => ({ pos: [x, y + 0.75, z], size: [0.95, 0.5, 0.95] })), new THREE.SphereGeometry(0.5, 24, 12))
    compressors.many(compressors.mat('#e8c33a', 0.1, 0.5), cans.map(([x, y, z]) => ({ pos: [x, y, z + 0.475], size: [0.4, 0.3, 0.02] })))
    const wall = 5.8
    const condenser = part('condenser', [0, 0, 0], [8.1, FLOOR + 4.2, 1.2])
    condenser.add(condenser.mat('#7b6a5c', 0, 0.95), [wall, FLOOR + 3.2, -0.6], [0.3, 7.6, 5.4])
    condenser.soft(condenser.mat('#d5dade', 0.3, 0.5), [8.1, FLOOR + 0.35, 0], [3.2, 0.3, 3.2], 0.05)
    condenser.soft(condenser.mat('#d5dade', 0.3, 0.5), [8.1, FLOOR + 3.6, 0], [3.2, 0.35, 3.2], 0.05)
    for (const a of both) for (const b of both) condenser.add(condenser.mat('#d5dade', 0.3, 0.5), [8.1 + a * 1.5, FLOOR + 2, b * 1.5], [0.18, 3.2, 0.18])
    const fin = condenser.mat('#98a2aa', 0.88, 0.32)
    condenser.many(fin, both.flatMap((s) => range(60).map((i): Item => ({ pos: [8.1 - 1.4 + i * 0.0475, FLOOR + 2, s * 1.45], size: [0.012, 2.9, 0.22] }))))
    condenser.many(fin, range(60).map((i) => ({ pos: [8.1 + 1.45, FLOOR + 2, -1.4 + i * 0.0475], size: [0.22, 2.9, 0.012] })))
    condenser.pipes(condenser.mat(COPPER, 0.9, 0.32), range(7).map((i): V[] => [[6.7, FLOOR + 0.8 + i * 0.4, 1.47], [9.55, FLOOR + 0.8 + i * 0.4, 1.47], [9.55, FLOOR + 0.8 + i * 0.4, -1.47], [6.7, FLOOR + 0.8 + i * 0.4, -1.47]]), 0.05, 0.12)
    condenser.add(condenser.mat('#6d767d', 0.1, 0.9), [8.1, FLOOR / 2, 0], [4, FLOOR, 4.4])
    const wheel = propeller(condenser, [8.1, FLOOR + 3.86, 0], 2.6)
    spin = (dt, speed) => { wheel.rotation.y += dt * (3 + speed * 8) }

    const hot: V[] = [[-3.95, FLOOR + 1.9, 0], [-3.95, FLOOR + 3.2, -1.3], [-3.95, TOP + 0.6, -1.3], [6.4, TOP + 0.6, -1.3], [6.4, FLOOR + 3.2, -1.3], [6.8, FLOOR + 3.2, -1.3]]
    const liquid: V[] = [[6.8, FLOOR + 0.8, -1.3], [6.2, FLOOR + 0.8, -1.3], [6.2, TOP + 1.1, -1.3], [-3.3, TOP + 1.1, -1.3], [-3.3, FLOOR + 4.2, 0.4]]
    const cold: V[] = [[-3.3, FLOOR + 4.2, 0.4], [-3.3, inlet[1], inlet[2]], inlet]
    const suction: V[] = [outlet, [-3.0, outlet[1], outlet[2]], [-3.0, FLOOR + 5.4, -1.1], [-3.0, FLOOR + 0.5, -1.1], [-3.95, FLOOR + 0.5, -0.4]]
    const lines = compressors
    lines.pipe(lines.mat('#d2603f', 0.7, 0.35), hot, 0.09, 0.3)
    lines.pipe(lines.mat('#d99a3f', 0.8, 0.35), liquid, 0.07, 0.3)
    lines.pipe(lines.mat('#23282c', 0.05, 0.85), suction, 0.12, 0.3)
    const valve = part('valve', [0, 0, 1.7], [-3.3, FLOOR + 4.7, 0.6])
    valve.pipe(valve.mat('#4b8fd6', 0.7, 0.35), cold, 0.08, 0.2)
    valve.add(valve.mat('#d2a544', 0.9, 0.3), [-3.3, FLOOR + 4.2, 0.4], [0.34, 0.42, 0.34], cylinder)
    valve.add(valve.mat('#d2a544', 0.9, 0.3), [-3.3, FLOOR + 4.25, 0.72], [0.4, 0.14, 0.4], cylinder, [Math.PI / 2, 0, 0])
    const near = (p: ReturnType<typeof part>, pts: V[]) => pts.map(([x, y, z]) => at(p, x, y, z + 0.2))
    flow('refrigerant', ['#ff5a3c', '#ff5a3c'], 24, 0.19, ...near(lines, hot))
    flow('refrigerant', ['#ff5a3c', '#ffc04a'], 12, 0.19, ...([[6.7, FLOOR + 3.2, 1.7], [9.8, FLOOR + 2.4, 1.7], [9.8, FLOOR + 1.6, -1.6], [6.7, FLOOR + 0.8, -1.6]] as V[]).map((p) => at(condenser, ...p)))
    flow('refrigerant', ['#ffc04a', '#ffc04a'], 24, 0.17, ...near(lines, liquid))
    flow('refrigerant', ['#4aa8ff', '#4aa8ff'], 4, 0.19, ...near(valve, cold))
    flow('refrigerant', ['#4aa8ff', '#9fd4ff'], 30, 0.17, ...through.map((p) => at(coil, ...p)))
    flow('refrigerant', ['#9fd4ff', '#9fd4ff'], 12, 0.19, ...near(lines, suction))
    for (const [a, b] of [[-1, 1], [1, 1], [1, -1], [-0.4, 1]]) flow('outside', ['#9fc8e8', '#ff8a5c'], 9, 0.18, () => v(8.1 + a * 1.2, FLOOR + 1.8, b * 3.6), () => v(8.1 + a * 0.6, FLOOR + 2.2, b * 0.6), () => v(8.1 + a * 0.6, FLOOR + 6.6, b * 0.6))
  }

  return {
    root, parts, flows,
    faults: {
      fan: { label: 'Fan stopped', at: at(fans, cx, FLOOR - 0.5, 0), size: [2, 1.3, 2] },
      fans: { label: 'No airflow', at: at(fans, cx, FLOOR - 0.5, 0), size: [7, 1.3, 2.2] },
    },
    update: ({ speed, dt, faults }) => {
      if (!faults.includes('fans')) rotors.forEach((r, i) => { if (i !== 1 || !faults.includes('fan')) r.rotation.y += dt * (3 + speed * 12) })
      spin(dt, speed)
    },
    views: {
      whole: crac ? { pos: [6, 12, 20], target: [2.2, 5.2, 0] } : { pos: [6, 10.5, 16.5], target: [0, 5.2, 0.4] },
      fans: { pos: [1.5, 0.95, 6.2], target: [0.95, 1.05, 0] }, valve: { pos: [-7.2, 8, 8.4], target: [-3.4, 5.4, 0.4] },
      ...(crac ? { compressors: { pos: [-6.6, 6.2, 9], target: [-3.5, 3.9, 0] }, condenser: { pos: [13, 8.5, 10], target: [7.6, 4, 0] } } : {}),
    },
  }
}
export const buildCrah = () => buildAirUnit('crah')
export const buildCrac = () => buildAirUnit('crac')

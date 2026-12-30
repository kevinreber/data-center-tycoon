// Backup power: the grid, a generator, the switch that picks between them, and the batteries that
// cover the gap. 1 unit = 50 cm. Simplified, and much closer together than in a real building.
import * as THREE from 'three'
import { at, COPPER, cylinder, labelTexture, lamp, maker, path, range, ventTexture } from './kit'
import type { Exhibit, FlowPath, Item, Part, V } from './kit'
import type { Flow } from './content'

const both = [-1, 1]
/** Height of the overhead conduits */
const HIGH = 5.6
const GRID_Z = -2.6
const GEN_Z = 2.4

export function buildBackup(): Exhibit {
  const root = new THREE.Group()
  const parts: Part[] = []
  const part = maker(root, parts)
  const case_ = '#c9ced2'

  // Outdoors on concrete, indoors on a painted floor. Neither is a part
  const ground = maker(root, [])('ground', [0, 0, 0], [0, 0, 0])
  delete ground.group.userData.part
  ground.soft(ground.mat('#6d767d', 0.05, 0.95), [-7.1, 0.05, 0], [8.4, 0.1, 9], 0.04)
  ground.soft(ground.mat('#3b454d', 0.1, 0.7), [4, 0.05, 0], [13.4, 0.1, 9], 0.04)
  ground.add(ground.mat('#7b6a5c', 0, 0.95), [-2.8, 0.55, 0], [0.3, 1.1, 9])

  // ── Transformer
  const utility = part('utility', [-1.2, 0, -0.8], [-7.6, 3.6, GRID_Z])
  const green = utility.mat('#4c6b58', 0.3, 0.55)
  utility.soft(green, [-7.6, 1.6, GRID_Z], [2.6, 2.8, 1.8], 0.06)
  utility.many(green, both.flatMap((s) => range(13).map((i): Item => ({ pos: [-8.7 + i * 0.183, 1.5, GRID_Z + s * 1.12], size: [0.05, 2.1, 0.46] }))))
  for (const x of [-8.4, -7.6, -6.8]) {
    for (const i of range(4)) utility.add(utility.mat('#8a4b32', 0.1, 0.35), [x, 3.12 + i * 0.17, GRID_Z], [0.42 - i * 0.06, 0.09, 0.42 - i * 0.06], cylinder)
    utility.add(utility.mat('#c3cacf', 0.9, 0.3), [x, 3.45, GRID_Z], [0.09, 0.9, 0.09], cylinder)
    utility.pipe(utility.mat('#22282d', 0.1, 0.7), [[x, 3.85, GRID_Z], [x - 0.6, 5.4, GRID_Z], [-10.8, 6.4, GRID_Z]], 0.035, 0.5)
  }
  utility.face(utility.skin(labelTexture(['GRID'], '#e8c33a', '#15181b', 256, 110, 60), '#e8c33a'), [-7.6, 2.1, GRID_Z + 1.36], 0.9, 0.38, [0, 0, 0])

  // ── Generator on its fuel tank
  const tank = part('tank', [-0.6, 0, 1.2], [-9.4, 0.7, GEN_Z + 1.3])
  tank.soft(tank.mat('#2c343a', 0.5, 0.5), [-7.2, 0.52, GEN_Z], [5.8, 0.8, 2.2], 0.05)
  tank.face(tank.skin(labelTexture(['DIESEL  94%'], '#0b1a12', '#7dffb0', 256, 80, 34), '#0b1a12'), [-8.4, 0.55, GEN_Z + 1.105], 1.1, 0.34, [0, 0, 0])
  tank.add(tank.mat('#c0392b', 0.1, 0.5), [-9.7, 1.0, GEN_Z + 0.7], [0.3, 0.2, 0.3], cylinder)

  const generator = part('generator', [-0.6, 0.9, 1.2], [-7.4, 3.5, GEN_Z])
  const yellow = generator.mat('#d9a21b', 0.25, 0.45)
  const iron = generator.mat('#4b555c', 0.55, 0.5)
  generator.soft(yellow, [-7.5, 1.75, GEN_Z], [2.5, 1.2, 0.95], 0.08)
  generator.many(iron, both.flatMap((s) => range(6).map((i): Item => ({ pos: [-8.5 + i * 0.4, 2.42, GEN_Z + s * 0.32], size: [0.32, 0.3, 0.42] }))))
  generator.pipe(generator.mat('#8a5a3f', 0.7, 0.5), [[-8.5, 2.72, GEN_Z], [-6.6, 2.72, GEN_Z], [-6.6, 3.7, GEN_Z], [-6.6, 4.9, GEN_Z]], 0.13, 0.3)
  generator.add(generator.mat('#9aa4ab', 0.8, 0.4), [-6.6, 4.1, GEN_Z], [0.62, 1.1, 0.62], cylinder)
  generator.add(generator.mat('#b9c2c8', 0.8, 0.35), [-5.35, 1.8, GEN_Z], [1.35, 1.5, 1.35], cylinder, [0, 0, Math.PI / 2])
  generator.many(iron, range(9).map((i) => ({ pos: [-5.9 + i * 0.14, 1.8, GEN_Z], size: [1.42, 0.04, 1.42], rot: [0, 0, Math.PI / 2] })), cylinder)
  generator.soft(generator.mat('#30383f', 0.4, 0.5), [-5.3, 2.75, GEN_Z], [0.9, 0.45, 0.8], 0.04)
  const status = generator.mat('#6ee7a8', 0, 0.5)
  generator.add(status, [-5.3, 2.8, GEN_Z + 0.42], [0.14, 0.14, 0.04])
  // Radiator with the engine's fan behind it
  for (const s of both) {
    generator.add(iron, [-9.6, 1.95, GEN_Z + s * 0.95], [0.4, 2, 0.12])
    generator.add(iron, [-9.6, 1.95 + s * 0.95, GEN_Z], [0.4, 0.12, 2])
  }
  generator.face(generator.skin(ventTexture(22, 22, '#59636b'), '#59636b', 0.5, 0.5), [-9.72, 1.95, GEN_Z], 1.85, 1.85, [0, -Math.PI / 2, 0])
  const engineFan = new THREE.Group()
  engineFan.position.set(-9.25, 1.95, GEN_Z)
  for (const i of range(6)) {
    const arm = new THREE.Group()
    arm.rotation.x = (i / 6) * Math.PI * 2
    const blade = generator.soft(generator.mat('#d5dade', 0.2, 0.5), [0, 0.45, 0], [0.05, 0.7, 0.32], 0.02)
    blade.rotation.y = 0.6
    arm.add(blade)
    engineFan.add(arm)
  }
  generator.group.add(engineFan)

  // ── Transfer switch, front open
  const tx = -0.6
  const transfer = part('transfer', [0, 0, 0.6], [tx, 4.5, 0.7])
  const shell = transfer.mat(case_, 0.35, 0.5)
  for (const s of both) transfer.add(shell, [tx + s * 1.05, 2.1, 0], [0.08, 4, 1.5])
  transfer.add(shell, [tx, 2.1, -0.72], [2.1, 4, 0.06])
  for (const y of [0.15, 4.08]) transfer.add(shell, [tx, y, 0], [2.18, 0.1, 1.5])
  transfer.add(transfer.mat('#1b2126', 0.2, 0.7), [tx, 2.1, -0.62], [1.95, 3.75, 0.08])
  const bar = transfer.mat(COPPER, 0.9, 0.32)
  // Grid contact on the left, generator contact on the right, the hall below
  for (const s of both) {
    transfer.add(bar, [tx + s * 0.62, 3.35, -0.3], [0.2, 1.1, 0.14])
    transfer.soft(transfer.mat('#22282d', 0.3, 0.5), [tx + s * 0.62, 2.75, -0.38], [0.42, 0.3, 0.3], 0.03)
    transfer.face(transfer.skin(labelTexture([s < 0 ? 'GRID' : 'GENERATOR'], '#0c1216', s < 0 ? '#ffd166' : '#ff9f5a', 256, 64, 34), '#0c1216'), [tx + s * 0.5, 3.86, 0.77], 0.92, 0.23, [0, 0, 0])
  }
  transfer.add(bar, [tx, 0.95, -0.3], [0.24, 1.3, 0.14])
  const arm = new THREE.Group()
  arm.position.set(tx, 1.55, -0.2)
  const blade = transfer.soft(bar, [0, 0.72, 0], [0.18, 1.5, 0.1], 0.02)
  const grip = transfer.soft(transfer.mat('#c0392b', 0.1, 0.5), [0, 1.0, 0.1], [0.3, 0.34, 0.12], 0.03)
  arm.add(blade, grip)
  arm.rotation.z = 0.46
  transfer.group.add(arm)

  // ── UPS: a stack of power modules
  const ux = 3
  const ups = part('ups', [0, 0, 0], [ux, 4.5, 0.7])
  ups.soft(ups.mat('#2a3137', 0.4, 0.5), [ux, 2.1, 0], [2.2, 4, 1.5], 0.04)
  const drawers = range(5).map((i) => 0.65 + i * 0.52)
  ups.manySoft(ups.mat('#8b959d', 0.6, 0.42), [1.9, 0.44, 0.08], drawers.map((y): V => [ux, y, 0.78]), 0.02)
  const vent = ups.skin(ventTexture(16, 5, '#4b555c'), '#4b555c', 0.4, 0.5)
  for (const y of drawers) ups.face(vent, [ux - 0.2, y, 0.825], 1.2, 0.3, [0, 0, 0])
  const modules = ups.mat('#6ee7a8', 0, 0.5)
  ups.many(modules, drawers.map((y) => ({ pos: [ux + 0.75, y, 0.83], size: [0.1, 0.1, 0.03] })))
  const screen = (lines: string[], ink: string) => {
    const f = ups.face(ups.skin(labelTexture(lines, '#06141c', ink, 384, 128, 44), '#06141c'), [ux, 3.55, 0.77], 1.5, 0.5, [0, 0, 0])
    return f
  }
  const normal = screen(['ON GRID', 'BATTERY 100%'], '#7fe0ff')
  const discharging = screen(['ON BATTERY', '9 MIN LEFT'], '#ffb02e')
  const empty = screen(['OUTPUT OFF'], '#ff5a3c')

  // ── Batteries on open shelves
  const bx = 5.9
  const batteries = part('batteries', [0.4, 0, 0], [bx, 4.5, 0.7])
  const frame = batteries.mat('#59636b', 0.6, 0.45)
  for (const a of both) for (const b of both) batteries.add(frame, [bx + a * 1.15, 2.1, b * 0.7], [0.09, 4, 0.09])
  const shelves = range(5).map((i) => 0.4 + i * 0.75)
  batteries.many(frame, shelves.map((y) => ({ pos: [bx, y, 0], size: [2.3, 0.06, 1.45] })))
  const cells = shelves.flatMap((y) => range(4).map((i): V => [bx - 0.81 + i * 0.54, y + 0.26, 0.1]))
  batteries.manySoft(batteries.mat('#1f2a44', 0.15, 0.5), [0.46, 0.42, 1.1], cells, 0.03)
  batteries.many(batteries.mat('#c0392b', 0.1, 0.5), cells.map(([x, y]) => ({ pos: [x - 0.12, y + 0.24, 0.5], size: [0.1, 0.07, 0.1] })), cylinder)
  batteries.many(batteries.mat('#e4e8ea', 0.1, 0.5), cells.map(([x, y]) => ({ pos: [x + 0.12, y + 0.24, 0.5], size: [0.1, 0.07, 0.1] })), cylinder)
  batteries.many(batteries.mat(COPPER, 0.9, 0.32), cells.filter((_, i) => i % 4 < 3).map(([x, y]) => ({ pos: [x + 0.27, y + 0.29, 0.5], size: [0.34, 0.03, 0.07] })))
  const charge = batteries.mat('#6ee7a8', 0, 0.5)
  batteries.many(charge, cells.map(([x, y]) => ({ pos: [x, y + 0.05, 0.66], size: [0.26, 0.06, 0.02] })))

  // ── Output panel
  const ox = 8.7
  const panel = part('panel', [0.9, 0, 0], [ox, 4.5, 0.7])
  panel.soft(panel.mat(case_, 0.35, 0.5), [ox, 2.1, 0], [1.8, 4, 1.2], 0.04)
  panel.manySoft(panel.mat('#1b2126', 0.3, 0.5), [0.5, 0.26, 0.1], range(12).map((i): V => [ox - 0.35 + (i % 2) * 0.7, 0.8 + Math.floor(i / 2) * 0.42, 0.62]), 0.02)
  panel.many(panel.mat('#e4e8ea', 0.1, 0.5), range(12).map((i) => ({ pos: [ox - 0.35 + (i % 2) * 0.7, 0.84 + Math.floor(i / 2) * 0.42, 0.7], size: [0.12, 0.1, 0.08] })))
  panel.face(panel.skin(labelTexture(['TO THE HALL'], '#141a1f', '#7dffb0', 320, 80, 38), '#141a1f'), [ox, 3.62, 0.61], 1.3, 0.32, [0, 0, 0])

  // ── Conduits, and what runs along them
  const RUN = {
    grid: [[-6.3, 1.8, GRID_Z], [-5.2, 1.8, GRID_Z], [-5.2, HIGH, GRID_Z], [tx - 0.62, HIGH, GRID_Z], [tx - 0.62, HIGH, -0.3], [tx - 0.62, 3.9, -0.3]],
    gen: [[-5.3, 2.95, GEN_Z], [-5.3, HIGH, GEN_Z], [tx + 0.62, HIGH, GEN_Z], [tx + 0.62, HIGH, -0.3], [tx + 0.62, 3.9, -0.3]],
    ups: [[tx, 0.5, -0.3], [tx, 0.5, 1.5], [ux - 0.5, 0.5, 1.5], [ux - 0.5, 0.5, 0.7]],
    out: [[ux + 0.6, 4.1, -0.3], [ux + 0.6, HIGH, -0.3], [ox - 0.4, HIGH, -0.3], [ox - 0.4, 4.1, -0.3]],
    hall: [[ox + 0.4, 4.1, -0.3], [ox + 0.4, HIGH, -0.3], [ox + 3, HIGH, -0.3]],
    link: [[ux + 1.1, 1.6, -0.3], [bx - 1.1, 1.6, -0.3]],
  } satisfies Record<string, V[]>
  const steel = (p: ReturnType<typeof part>) => p.mat('#aab3ba', 0.8, 0.38)
  utility.pipe(steel(utility), RUN.grid, 0.12, 0.35)
  generator.pipe(steel(generator), RUN.gen, 0.12, 0.35)
  transfer.pipe(steel(transfer), RUN.ups, 0.12, 0.3)
  ups.pipe(steel(ups), RUN.out, 0.12, 0.35)
  panel.pipe(steel(panel), RUN.hall, 0.12, 0.35)
  batteries.pipe(batteries.mat('#c0392b', 0.1, 0.5), RUN.link, 0.09)

  const flows: FlowPath[] = []
  const flow = (name: Flow, color: string, count: number, ...pts: (() => THREE.Vector3)[]) => flows.push({ flow: name, color: [color, color], count, size: 0.2, points: path(...pts) })
  const along = (p: ReturnType<typeof part>, pts: V[]) => pts.map(([x, y, z]) => at(p, x, y + 0.12, z + 0.2))
  const pivot = at(transfer, tx, 1.55, 0.05)
  flow('utility', '#ffd166', 22, ...along(utility, RUN.grid), at(transfer, tx - 0.62, 2.9, 0.05), pivot, at(transfer, tx, 0.6, 0.05))
  flow('genset', '#ff9f5a', 22, ...along(generator, RUN.gen), at(transfer, tx + 0.62, 2.9, 0.05), pivot, at(transfer, tx, 0.6, 0.05))
  flow('charge', '#ffd166', 9, ...along(transfer, RUN.ups))
  flow('charge', '#5dffa8', 3, ...along(ups, RUN.link))
  flow('battery', '#5dffa8', 5, ...along(ups, RUN.link).reverse())
  flow('output', '#7fe0ff', 13, ...along(ups, RUN.out))
  flow('output', '#7fe0ff', 8, ...along(panel, RUN.hall))

  return {
    root, parts, flows,
    faults: {
      grid: { label: 'Grid power is out', at: at(utility, -7.6, 2, GRID_Z), size: [3, 3.6, 3.1] },
      start: { label: 'Generator did not start', at: at(generator, -7.3, 1.95, GEN_Z), size: [5.4, 2.2, 2.2] },
      empty: { label: 'Batteries empty', at: at(batteries, bx, 2.1, 0), size: [2.6, 4.2, 1.7] },
    },
    update: ({ dt, flows: moving, faults }) => {
      const running = moving.includes('genset')
      // The engine turns before it takes the load
      if (running || (faults.includes('grid') && moving.includes('battery') && !faults.includes('start'))) engineFan.rotation.x += dt * (running ? 16 : 7)
      arm.rotation.z = THREE.MathUtils.damp(arm.rotation.z, running ? -0.46 : 0.46, 5, dt || 1)
      const dead = faults.includes('empty')
      const draining = moving.includes('battery')
      normal.visible = !draining && !dead
      discharging.visible = draining
      empty.visible = dead
      lamp(modules, dead ? null : draining ? '#ffb02e' : '#6ee7a8')
      lamp(charge, dead ? null : draining ? '#ffb02e' : '#6ee7a8')
      lamp(status, running ? '#6ee7a8' : faults.includes('start') ? '#ff4a2e' : null)
    },
    views: {
      whole: { pos: [5, 13, 21], target: [-0.6, 1.8, 0] },
      transfer: { pos: [1.2, 5.2, 7.6], target: [tx, 2.4, 0] },
      generator: { pos: [-3.6, 6.2, 11.2], target: [-6.6, 2, 1.6] },
      inside: { pos: [7.2, 6.4, 13], target: [4.2, 2.3, 0] },
    },
  }
}

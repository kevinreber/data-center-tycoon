// An ordinary 2U server. 1 unit = 10 cm. Shapes and positions are simplified; sizes are close to real ones.
import * as THREE from 'three'
import { at, boardTexture, COPPER, crop, cylinder, fan, GOLD, labelTexture, lamp, maker, path, range, sprinkle, v } from './kit'
import type { Exhibit, FlowPath, Part, V } from './kit'
import type { Flow } from './content'
import { serverFace, serverRear } from '@/game3d/textures'

/** The bay whose drive fails in the lesson */
const BAD_BAY = 6
const both = [-1, 1]

export function buildNode(): Exhibit {
  const root = new THREE.Group()
  const parts: Part[] = []
  const part = maker(root, parts)
  const W = 4.4
  const H = 0.88
  const D = 7.6

  const lid = part('lid', [0, 2.6, -3.4], [1.6, H + 0.05, 2.2])
  lid.soft(lid.mat('#8d969e', 0.75, 0.4), [0, H, -0.35], [W, 0.04, D - 0.7], 0.015)
  for (const s of both) lid.add(lid.mat('#7f8890', 0.75, 0.42), [s * (W / 2 - 0.012), H - 0.09, -0.35], [0.024, 0.17, D - 0.7])
  lid.face(lid.skin(labelTexture(['SERVICE GUIDE', '1 LIFT LATCH  2 SLIDE BACK'], '#e4e8ea', '#1a1e22', 512, 200, 30), '#e4e8ea'), [-0.8, H + 0.023, 0.6], 2.0, 0.78)
  lid.soft(lid.mat('#2a7de0', 0.1, 0.45), [0, H + 0.05, 1.7], [0.5, 0.06, 0.24], 0.02)
  lid.screws(both.map((s): V => [s * 2.05, H + 0.03, -3.6]), 0.1)

  const tub = maker(root, [])('tub', [0, 0, 0], [0, 0, 0])
  delete tub.group.userData.part
  const steel = tub.mat('#59626a', 0.65, 0.48)
  tub.add(steel, [0, 0, 0], [W, 0.05, D])
  for (const s of both) {
    tub.add(steel, [s * W / 2, H / 2, 0], [0.04, H, D])
    tub.add(tub.mat('#aab2b8', 0.85, 0.35), [s * (W / 2 + 0.05), 0.45, 0], [0.05, 0.3, D * 0.94])
    tub.soft(tub.mat('#30373d', 0.5, 0.5), [s * (W / 2 + 0.15), H / 2, D / 2 - 0.05], [0.28, H, 0.08], 0.02)
  }
  // Ears, drives and power supplies wear the same pictures as the game's servers
  const [front, rear] = [serverFace(12), serverRear()]
  const ears = tub.device(front)
  for (const s of both) tub.add(ears, [s * (W / 2 + 0.15), H / 2, D / 2 - 0.008], [0.28, H, 1], crop(s < 0 ? 0 : 976, 0, 48, 192, 1024, 192))
  for (const s of both) tub.pipe(tub.mat('#aab2b8', 0.9, 0.3), [[s * (W / 2 + 0.06), 0.2, D / 2], [s * (W / 2 + 0.06), 0.2, D / 2 + 0.2], [s * (W / 2 + 0.06), 0.68, D / 2 + 0.2], [s * (W / 2 + 0.06), 0.68, D / 2]], 0.025, 0.06)
  tub.face(tub.lacquer(boardTexture(4.2, 4.6, '#133629', '#23614a', 63, [['SYSTEM BOARD', 0.36, 0.975]]), '#133629'), [0, 0.09, -1.2], 4.2, 4.6)
  tub.add(tub.mat('#0f2a20', 0.1, 0.7), [0, 0.06, -1.2], [4.2, 0.055, 4.6])
  sprinkle(tub, 170, 4.0, 4.4, 0.09, 31, (x, z) => (Math.abs(Math.abs(x) - 1.05) < 1 && z > -0.2) || z > 1.05 || (x < -0.7 && z < -0.9) , 0.06)
  // Small parts are laid out around zero; the board sits further back
  for (const o of tub.group.children.slice(-3)) o.position.z -= 1.2

  // ── Twelve large drives across the front, three high
  const drives = part('drives', [0, 0, 1.9], [1.4, 0.95, 3.4])
  const bays = range(12).map((i): V => [-1.61 + (i % 4) * 1.073, 0.17 + Math.floor(i / 4) * 0.27, 3.05])
  const bad = bays[BAD_BAY]
  const carrier = drives.device(front, 0)
  const bay = crop(54, 10, 226, 54, 1024, 192)
  const drive = (at: V[], light: THREE.MeshStandardMaterial) => [
    drives.manySoft(drives.mat('#8e979e', 0.8, 0.4), [1.0, 0.23, 1.35], at, 0.02),
    drives.manySoft(drives.mat('#1a1e22', 0.3, 0.55), [1.04, 0.25, 0.1], at.map(([x, y]): V => [x, y, 3.77]), 0.02),
    drives.many(carrier, at.map(([x, y]) => ({ pos: [x, y, 3.823], size: [1.03, 0.24, 1] })), bay),
    // The release latch stands proud, with its orange catch
    drives.manySoft(drives.mat('#7c858c', 0.8, 0.38), [0.15, 0.16, 0.05], at.map(([x, y]): V => [x + 0.39, y, 3.845]), 0.015),
    drives.many(drives.mat('#b5482c', 0.1, 0.5), at.map(([x, y]) => ({ pos: [x + 0.39, y - 0.065, 3.872], size: [0.15, 0.025, 0.01] }))),
    drives.many(light, at.map(([x, y]) => ({ pos: [x - 0.44, y - 0.063, 3.826], size: [0.11, 0.03, 0.012] }))),
  ]
  drive(bays.filter((b) => b !== bad), drives.mat('#6ee7a8', 0, 0.5))
  // One drive slides out on its own, with its own light
  const loose = new THREE.Group()
  const led = drives.mat('#6ee7a9', 0, 0.5)
  loose.add(...drive([bad], led))
  drives.group.add(loose)
  drives.add(drives.mat('#1f6b45', 0.1, 0.55), [0, 0.44, 2.3], [4.1, 0.72, 0.03])

  // ── Fans behind the drives
  const fans = part('fans', [0, 1.5, 0.6], [-1.75, 0.95, 1.75])
  const rotors = range(6).map((i) => fan(fans, [-1.75 + i * 0.7, 0.46, 1.75], 0.68, 0.34))

  // ── Processors under finned coolers, memory on both sides of each
  const gx = [-1.05, 1.05]
  const cpus = part('cpus', [0, 0.7, 0], [-1.05, 0.85, 0.2])
  for (const x of gx) {
    cpus.soft(cpus.mat('#23282c', 0.4, 0.5), [x, 0.12, 0.2], [0.78, 0.06, 0.9], 0.02)
    cpus.soft(cpus.mat('#b4bdc4', 0.88, 0.3), [x, 0.2, 0.2], [0.72, 0.1, 0.84], 0.02)
    for (const s of both) for (const o of [0.12, 0.26]) cpus.pipe(cpus.mat(COPPER, 0.9, 0.35), [[x + s * 0.02, 0.26, 0.2 + s * o], [x + s * 0.27, 0.26, 0.2 + s * o], [x + s * 0.27, 0.74, 0.2 + s * o]], 0.025, 0.06)
  }
  cpus.many(cpus.mat('#98a2aa', 0.88, 0.35), gx.flatMap((x) => range(15).map((i) => ({ pos: [x, 0.3 + i * 0.03, 0.2] as V, size: [0.72, 0.01, 0.9] as V }))))
  const memory = part('memory', [0, 1.3, 0], [0, 0.6, 0.2])
  const sticks = gx.flatMap((x) => both.flatMap((s) => range(4).map((i) => x + s * (0.5 + i * 0.135))))
  memory.many(memory.mat('#14181b', 0.1, 0.6), sticks.map((x) => ({ pos: [x, 0.13, 0.2], size: [0.075, 0.08, 1.4] })))
  memory.many(memory.mat('#e6e9ea', 0.1, 0.6), sticks.flatMap((x) => both.map((s) => ({ pos: [x, 0.22, 0.2 + s * 0.68] as V, size: [0.05, 0.2, 0.05] as V }))))
  memory.many(memory.mat('#1f6b45', 0.1, 0.55), sticks.map((x) => ({ pos: [x, 0.32, 0.2], size: [0.016, 0.31, 1.3] })))
  memory.many(memory.mat(GOLD, 0.9, 0.35), sticks.map((x) => ({ pos: [x, 0.18, 0.2], size: [0.02, 0.03, 1.2] })))
  memory.many(memory.mat('#101316', 0.1, 0.45), sticks.flatMap((x) => range(9).map((i) => ({ pos: [x, 0.34, -0.35 + i * 0.138] as V, size: [0.044, 0.19, 0.105] as V }))))

  // ── The back: network card, the small always-on computer, and two power supplies
  const network = part('network', [0, 1.1, -0.9], [0.9, 0.7, -2.9])
  network.add(network.mat('#17406b', 0.1, 0.55), [0.9, 0.3, -2.75], [1.5, 0.03, 1.6])
  network.soft(network.mat('#2b3238', 0.6, 0.45), [0.9, 0.38, -2.4], [0.5, 0.12, 0.5], 0.02)
  network.many(network.mat('#a9b4bc', 0.88, 0.32), range(9).map((i) => ({ pos: [0.7 + i * 0.05, 0.5, -2.4], size: [0.014, 0.14, 0.48] })))
  network.add(network.mat('#c5ccd2', 0.9, 0.3), [0.9, 0.42, -3.79], [1.56, 0.44, 0.03])
  network.many(network.mat('#aab3ba', 0.9, 0.3), both.map((s) => ({ pos: [0.9 + s * 0.32, 0.4, -3.45], size: [0.36, 0.2, 0.64] })))
  network.many(network.mat('#090b0d', 0, 0.9), both.map((s) => ({ pos: [0.9 + s * 0.32, 0.4, -3.81], size: [0.28, 0.13, 0.02] })))
  network.many(network.mat('#6ee7a8', 0, 0.5), both.map((s) => ({ pos: [0.9 + s * 0.32, 0.56, -3.81], size: [0.04, 0.04, 0.02] })))

  const manager = part('manager', [0, 0.9, -0.5], [-0.25, 0.4, -2.2])
  manager.soft(manager.mat('#15181b', 0.2, 0.45), [-0.25, 0.15, -2.2], [0.34, 0.07, 0.34], 0.01)
  manager.soft(manager.mat('#15181b', 0.2, 0.45), [-0.25, 0.14, -2.65], [0.22, 0.05, 0.16], 0.01)
  manager.add(manager.mat('#c9d0d4', 0.9, 0.25), [0.12, 0.14, -2.1], [0.2, 0.05, 0.2], cylinder)
  manager.add(manager.mat('#aab3ba', 0.9, 0.3), [-0.25, 0.25, -3.55], [0.24, 0.26, 0.44])
  manager.add(manager.mat('#0b0d0f', 0, 0.9), [-0.25, 0.25, -3.78], [0.17, 0.17, 0.02])

  const psus = part('psus', [0, 0.5, -1.7], [-1.55, 0.95, -2.9])
  const px = [-1.8, -1.02]
  psus.manySoft(psus.mat('#7a848c', 0.78, 0.4), [0.72, 0.76, 1.9], px.map((x): V => [x, 0.44, -2.85]), 0.03)
  const socket = psus.device(rear)
  const supply = crop(48, 8, 150, 176, 1024, 192)
  const rating = psus.skin(labelTexture(['800 W', 'AC IN / 12 V DC OUT'], '#e4e8ea', '#1a1e22', 256, 128, 24), '#e4e8ea')
  for (const x of px) {
    psus.add(socket, [x, 0.44, -3.803], [0.7, 0.74, 1], supply, [0, Math.PI, 0])
    psus.pipe(psus.mat('#aab2b8', 0.9, 0.3), [[x - 0.26, 0.17, -3.8], [x - 0.26, 0.17, -3.95], [x + 0.1, 0.17, -3.95], [x + 0.1, 0.17, -3.8]], 0.022, 0.05)
    psus.face(rating, [x, 0.823, -2.6], 0.56, 0.28)
  }

  const flows: FlowPath[] = []
  const flow = (name: Flow, color: [string, string], count: number, size: number, ...pts: (() => THREE.Vector3)[]) => flows.push({ flow: name, color, count, size, points: path(...pts) })
  const wire = [at(network, 1.22, 0.42, -5), at(network, 1.22, 0.42, -2.6), at(network, 0.9, 0.6, -2.4), at(cpus, 1.05, 0.3, -0.8), at(cpus, 1.05, 0.8, 0.2)]
  flow('question', ['#ffd166', '#ffd166'], 9, 0.12, ...wire)
  flow('answer', ['#5dffa8', '#5dffa8'], 9, 0.12, ...[...wire].reverse())
  for (const x of gx) {
    for (const o of [-0.7, 0.7]) flow('ram', ['#c8a6ff', '#c8a6ff'], 5, 0.09, at(memory, x + o, 0.52, 0.2), at(cpus, x + o * 0.3, 0.8, 0.2))
    for (const o of [-0.5, 0.5]) {
      flow('drive', ['#ff9f5a', '#ffd3a6'], 8, 0.1, at(drives, x + o, 0.85, 3.2), at(drives, x + o, 0.85, 2.3), at(cpus, x + o * 0.4, 0.8, 0.6))
      flow('store', ['#5dffa8', '#ff9f5a'], 8, 0.1, at(cpus, x + o * 0.4, 0.8, 0.6), at(drives, x + o, 0.85, 2.3), at(drives, x + o, 0.85, 3.2))
    }
  }
  // The copies on the other drives are read, and written to the new one
  for (const n of [1, 3, 8]) flow('rebuild', ['#5dffa8', '#ffd166'], 9, 0.1, at(drives, bays[n][0], bays[n][1] + 0.1, 3.95), at(drives, bays[n][0], 1.1, 3.95), at(drives, bays[n][0], 1.15, 2.6), at(drives, bad[0], 1.15, 2.9), at(drives, bad[0], 1.1, 3.98), at(drives, bad[0], bad[1] + 0.05, 3.98))
  for (const [i, x] of px.entries()) flow('power', ['#ffe08a', '#ff9f3a'], 12, 0.11, at(psus, x, 0.5, -4.8), at(psus, x, 0.5, -1.9), at(cpus, gx[i], 0.12, -0.6), at(cpus, gx[i], 0.3, 0.2))
  for (const x of range(7).map((i) => -1.8 + i * 0.6)) flow('air', ['#8fd0ff', '#ff9a6b'], 10, 0.08, () => v(x, 0.5, 5.4), () => v(x, 0.5, -5))
  flow('watch', ['#8fd0ff', '#8fd0ff'], 6, 0.09, at(manager, -0.25, 0.25, -5), at(manager, -0.25, 0.25, -2.2), at(cpus, -1.05, 0.3, 0.2))

  return {
    root, parts, flows,
    faults: {
      drive: { label: 'Drive failed', at: at(drives, bad[0], bad[1], 3.2), size: [1.08, 0.29, 1.5] },
      pulled: { label: 'Drive out', at: at(drives, bad[0], bad[1], 5), size: [1.08, 0.29, 1.5] },
      psu: { label: 'Power supply overheating', at: at(psus, px[0], 0.44, -2.85), size: [0.8, 0.86, 2.1] },
    },
    update: ({ speed, dt, faults, flows: moving }) => {
      for (const r of rotors) r.rotation.z += dt * (5 + speed * 10)
      lamp(led, faults.length ? (faults.includes('pulled') ? null : '#ff4a2e') : moving.includes('rebuild') ? '#ffb02e' : '#6ee7a8')
      loose.position.z = THREE.MathUtils.damp(loose.position.z, faults.includes('pulled') ? 1.8 : 0, 3, dt || 1)
    },
    views: { drives: { pos: [4.6, 4, 8.6], target: [0.3, 0.6, 2.4] }, whole: { pos: [7.2, 7.2, 10.5], target: [0, 1.1, 0] }, back: { pos: [6, 6.5, -10.5], target: [0, 0.9, -0.6] } },
  }
}

// The GPU server. 1 unit = 10 cm. Shapes and positions are simplified; sizes are close to the real hardware.
import * as THREE from 'three'
import { BLUE, boardTexture, box, COPPER, cylinder, GOLD, hexagon, labelTexture, maker, range, RED, sprinkle, ventTexture } from './kit'
import type { Exhibit, Item, Part, V } from './kit'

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
  gpus.face(gpus.skin(boardTexture(4.1, 6.6, '#133629', '#23614a', 41, [['GPU BASEBOARD', 0.28, 0.985]]), '#133629', 0.15, 0.55), [0, deck + 0.036, 0.1], 4.08, 6.58)
  const seats = gx.flatMap((x) => gz.map((z) => [x, z] as const))
  sprinkle(gpus, 170, 3.9, 6.4, deck + 0.036, 17, (x, z) => seats.some(([a, b]) => Math.abs(x - a) < 0.92 && Math.abs(z - b) < 0.6) || z < -1.95, 0.06)
  gpus.manySoft(gpus.mat('#15362a', 0.2, 0.6), [1.75, 0.05, 1.12], seats.map(([x, z]): V => [x, deck + 0.14, z]), 0.02)
  gpus.many(gpus.mat('#15181b', 0.2, 0.6), seats.flatMap(([x, z]) => both.map((s) => ({ pos: [x + s * 0.55, deck + 0.075, z] as V, size: [0.18, 0.08, 0.8] as V }))))
  gpus.many(gpus.mat('#4b5157', 0.5, 0.5), seats.flatMap(([x, z]) => both.flatMap((s) => range(7).map((i) => ({ pos: [x + s * 0.78, deck + 0.2, z - 0.42 + i * 0.14] as V, size: [0.1, 0.08, 0.1] as V })))))
  const copper = gpus.mat(COPPER, 0.9, 0.34)
  gpus.manySoft(copper, [1.3, 0.12, 0.96], seats.map(([x, z]): V => [x, deck + 0.24, z]), 0.03)
  gpus.manySoft(copper, [1.08, 0.2, 0.8], seats.map(([x, z]): V => [x, deck + 0.4, z]), 0.03)
  gpus.many(gpus.mat('#c3cacf', 0.9, 0.3), seats.flatMap(([x, z]) => both.flatMap((a) => both.map((b) => ({ pos: [x + a * 0.58, deck + 0.33, z + b * 0.41] as V, size: [0.09, 0.09, 0.09] as V })))), cylinder)
  gpus.many(gpus.mat('#aeb6bc', 0.9, 0.3), seats.flatMap(([x, z]) => both.map((s) => ({ pos: [x + s * 0.3, deck + 0.53, z + s * Math.sign(x) * 0.22] as V, size: [0.17, 0.07, 0.17] as V }))), hexagon)
  const plate = gpus.skin(labelTexture(['GPU', '700 W'], '#d9dee1', '#20262b', 192, 128, 40), '#d9dee1', 0.3, 0.45)
  for (const [x, z] of seats) gpus.face(plate, [x, deck + 0.502, z], 0.3, 0.2)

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
  for (const [x, z] of seats) {
    const s = Math.sign(x)
    pipes.pipe(cold, [[-0.16, py, z + 0.22], [x + s * 0.3, py, z + 0.22], [x + s * 0.3, deck + 0.56, z + 0.22]], 0.05, 0.14)
    pipes.pipe(warm, [[0.16, py, z - 0.22], [x - s * 0.3, py, z - 0.22], [x - s * 0.3, deck + 0.56, z - 0.22]], 0.05, 0.1)
    joints.push({ pos: [x + s * 0.3, deck + 0.6, z + 0.22], size: [0.14, 0.08, 0.14] }, { pos: [x - s * 0.3, deck + 0.6, z - 0.22], size: [0.14, 0.08, 0.14] })
    joints.push({ pos: [-0.16 + s * 0.14, py, z + 0.22], size: [0.14, 0.06, 0.14], rot: [0, 0, Math.PI / 2] }, { pos: [0.16 + s * 0.14, py, z - 0.22], size: [0.14, 0.06, 0.14], rot: [0, 0, Math.PI / 2] })
  }
  pipes.many(metal, joints, cylinder)

  // ── Lower deck: the ordinary computer that feeds the GPUs
  const cpus = part('cpus', [0, 0.35, 0], [-1.05, 0.85, 0.6])
  cpus.add(cpus.mat('#0f2a20', 0.1, 0.7), [0, 0.14, 0.2], [4.1, 0.06, 4.4])
  cpus.face(cpus.skin(boardTexture(4.1, 4.4, '#133629', '#23614a', 77, [['SYSTEM BOARD', 0.36, 0.975], ['CPU0', 0.2, 0.62], ['CPU1', 0.72, 0.62]]), '#133629', 0.15, 0.55), [0, 0.171, 0.2], 4.08, 4.38)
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
  const nx = range(8).map((i) => -1.75 + i * 0.5)
  nics.many(nics.mat('#17523a', 0.1, 0.55), nx.map((x) => ({ pos: [x, 0.62, -2.9], size: [0.03, 0.85, 1.5] })))
  nics.many(nics.mat(GOLD, 0.9, 0.35), nx.map((x) => ({ pos: [x, 0.185, -2.75], size: [0.034, 0.06, 0.9] })))
  nics.many(nics.mat('#8f999f', 0.88, 0.35), nx.flatMap((x) => range(11).map((i) => ({ pos: [x + 0.09, 0.42 + i * 0.042, -2.85] as V, size: [0.13, 0.012, 0.72] as V }))))
  nics.many(nics.mat('#6f7a82', 0.85, 0.4), nx.map((x) => ({ pos: [x + 0.03, 0.63, -2.85], size: [0.03, 0.5, 0.74] })))
  nics.many(nics.mat('#c5ccd2', 0.9, 0.3), nx.map((x) => ({ pos: [x + 0.05, 0.62, -3.68], size: [0.22, 1.0, 0.03] })))
  nics.many(nics.mat('#aab3ba', 0.9, 0.3), nx.map((x) => ({ pos: [x + 0.07, 0.62, -3.52], size: [0.15, 0.3, 0.42] })))
  nics.many(nics.mat('#090b0d', 0, 0.9), nx.map((x) => ({ pos: [x + 0.07, 0.62, -3.735], size: [0.11, 0.24, 0.03] })))
  nics.many(nics.mat('#6ee7a8', 0, 0.5), nx.map((x) => ({ pos: [x + 0.07, 0.86, -3.7], size: [0.035, 0.035, 0.02] })))

  const drives = part('drives', [0, 0.35, 1.5], [1.5, 1.0, 3.4])
  drives.manySoft(drives.mat('#343b41', 0.6, 0.45), [0.4, 0.66, 1.2], nx.map((x): V => [x, 0.52, 3.36]), 0.03)
  drives.manySoft(drives.mat('#1a1e22', 0.3, 0.55), [0.44, 0.74, 0.12], nx.map((x): V => [x, 0.52, 4.02]), 0.03)
  const grille = drives.skin(ventTexture(5, 7, '#23292e'), '#23292e', 0.4, 0.6)
  const tag = drives.skin(labelTexture(['3.84 TB', 'NVMe'], '#dfe4e6', '#1a1e22', 128, 96, 24), '#dfe4e6')
  for (const x of nx) {
    drives.face(grille, [x + 0.05, 0.48, 4.083], 0.28, 0.42, [0, 0, 0])
    drives.face(tag, [x, 0.852, 3.45], 0.3, 0.24)
  }
  drives.many(drives.mat('#9aa3aa', 0.85, 0.35), nx.map((x) => ({ pos: [x - 0.15, 0.52, 4.11], size: [0.045, 0.58, 0.05] })))
  drives.many(drives.mat('#c4472f', 0.1, 0.5), nx.map((x) => ({ pos: [x - 0.15, 0.78, 4.14], size: [0.06, 0.07, 0.03] })))
  drives.many(drives.mat('#6ee7a8', 0, 0.5), nx.map((x) => ({ pos: [x + 0.1, 0.8, 4.085], size: [0.05, 0.03, 0.02] })))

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
  const frame = fans.mat('#262c31', 0.3, 0.6)
  const blade = fans.mat('#5c6871', 0.3, 0.45)
  const fy = deck + 0.78
  const cx = [-1.4, 0, 1.4]
  const rotors: THREE.Group[] = []
  const wing = new THREE.CylinderGeometry(0.42, 0.42, 0.3, 8, 1, true, 0, 0.62).rotateX(Math.PI / 2)
  blade.side = THREE.DoubleSide
  for (const x of cx) {
    // An open square frame, so the blades show
    for (const s of both) {
      fans.add(frame, [x + s * 0.65, fy, 3.95], [0.05, 1.35, 0.5])
      fans.add(frame, [x, fy + s * 0.65, 3.95], [1.35, 0.05, 0.5])
    }
    const rotor = new THREE.Group()
    rotor.position.set(x, fy, 3.95)
    const hub = new THREE.Mesh(cylinder, blade)
    hub.scale.set(0.42, 0.34, 0.42)
    hub.rotation.x = Math.PI / 2
    rotor.add(hub)
    for (const i of range(9)) {
      const arm = new THREE.Group()
      arm.rotation.z = (i / 9) * Math.PI * 2
      const b = new THREE.Mesh(wing, blade)
      b.position.set(-0.3, 0.38, 0)
      b.rotation.set(0.25, 0.75, 0.2)
      b.scale.set(0.8, 0.95, 0.8)
      arm.add(b)
      rotor.add(arm)
    }
    fans.group.add(rotor)
    rotors.push(rotor)
    // Finger guard
    for (const r of [0.16, 0.29, 0.42, 0.55]) fans.add(fans.mat('#c3cacf', 0.9, 0.3), [x, fy, 4.21], [1, 1, 1], new THREE.TorusGeometry(r, 0.01, 6, 36))
    for (const a of [0.785, 2.356]) fans.add(fans.mat('#c3cacf', 0.9, 0.3), [x, fy, 4.21], [1.2, 0.02, 0.02], box, [0, 0, a])
  }
  fans.many(fans.mat('#c3cacf', 0.9, 0.3), cx.flatMap((x) => both.flatMap((a) => both.map((b) => ({ pos: [x + a * 0.6, fy + b * 0.6, 4.21] as V, size: [0.09, 0.03, 0.09] as V, rot: [Math.PI / 2, 0, 0] as V })))), cylinder)

  return {
    root, parts, flows: [],
    update: ({ speed, dt }) => { for (const r of rotors) r.rotation.z += dt * (4 + speed * 8) },
    views: { whole: { pos: [8.6, 8.8, 13], target: [0, 2.6, 0] } },
  }
}

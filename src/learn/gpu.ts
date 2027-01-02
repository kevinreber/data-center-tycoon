// One GPU module. 1 unit = 1 cm. Shapes and positions are simplified; sizes are close to the real hardware.
import * as THREE from 'three'
import { at, ball, BLUE, boardTexture, box, COPPER, cylinder, dice, GOLD, hexagon, labelTexture, maker, paint, path, range, RED, sprinkle } from './kit'
import type { Exhibit, FlowPath, Item, Part, V } from './kit'

/** 144 blocks are made and 132 switched on. Which ones are off varies from chip to chip; these are one per row */
export const BLOCKS = 144
export const isSpare = (i: number) => i % 12 === (Math.floor(i / 12) * 5 + 2) % 12
/** Colors of the chip's areas, also used by the key beside the model */
export const CHIP_COLORS = { busy: '#1fc977', idle: '#123a35', off: '#8a2430', cache: '#7650e8', memory: '#1f86c9', nvlink: '#dc9417', pcie: '#d1503c' }

/** Units of the GPU server per unit here, and where the hoses go in */
export const MODULE_SIZE = 0.125
export const PORT_X = 2.85

/** What a core block looks like from outside: its four quarters and the memory they share */
const blockArt = () => paint(512, 512, (g) => {
  g.scale(4, 4)
  g.fillStyle = '#8a8a8a'
  g.fillRect(0, 0, 128, 128)
  for (const x of [6, 67]) for (const y of [6, 56]) {
    g.fillStyle = '#ffffff'
    g.fillRect(x, y, 55, 44)
    g.fillStyle = '#9d9d9d'
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) g.fillRect(x + 4 + i * 8, y + 5 + j * 9, 5, 6)
    g.fillRect(x + 38, y + 5, 13, 34)
  }
  g.fillStyle = '#cfcfcf'
  g.fillRect(6, 106, 116, 16)
})
const blockSkin = () => new THREE.MeshBasicMaterial({ color: '#ffffff', map: blockArt(), toneMapped: false })

/** Width and depth of the chip, and of the space for one block */
const DW = 2.5
const DD = 3.26
const cw = (DW - 0.42) / 12
const cd = (DD / 2 - 0.13 - 0.16) / 6
const BLOCK_SIZE: V = [cw * 0.86, 0.03, cd * 0.86]
/** The block that the core block lesson opens up (`INSIDE.block` in fits.ts). Always lit */
const OPENED = 91
/** One block as it looks on the chip, 1 wide, standing on 0. The lesson takes it off like a lid */
export function closedBlock() {
  const mesh = new THREE.Mesh(box, blockSkin())
  mesh.material.color.set(CHIP_COLORS.busy)
  mesh.material.transparent = true
  // Seen from far away in the lesson's own measures, where the haze would pale it
  mesh.material.fog = false
  const [w, h, d] = BLOCK_SIZE
  mesh.scale.set(1, h / w, d / w)
  mesh.position.y = h / w / 2
  return mesh
}

type Make = ReturnType<typeof maker>
const sides = [-1, 1]
/** Out of sight while the module is closed, so the server leaves it out */
const inside = <T extends THREE.Object3D>(o: T): T => {
  o.userData.inside = true
  return o
}

function buildBase(part: Make) {
  // ── Board: traces, small parts, screws, and the two connectors underneath
  const board = part('board', [0, 0, 0], [6.2, 0.15, 3.2])
  board.soft(board.mat('#0f2a20', 0.1, 0.6), [0, 0, 0], [14, 0.18, 7.8], 0.05)
  board.face(board.lacquer(boardTexture(14, 7.8, '#123528', '#1f5a43', 7, [['GPU MODULE', 0.03, 0.965], ['J1', 0.17, 0.05], ['J2', 0.82, 0.05]]), '#123528'), [0, 0.092, 0], 13.9, 7.7)
  for (const x of [-4.6, 4.6]) {
    board.soft(board.mat('#1a1d20', 0.2, 0.7), [x, -0.27, 0], [1.4, 0.36, 6], 0.06)
    inside(board.many(board.mat(GOLD, 0.95, 0.3), range(48).flatMap((i) => [-0.45, -0.15, 0.15, 0.45].map((o) => ({ pos: [x + o, -0.47, -2.82 + i * 0.12] as V, size: [0.12, 0.06, 0.05] as V })))))
  }
  const corners: V[] = [[-6.6, 0.14, -3.5], [6.6, 0.14, -3.5], [-6.6, 0.14, 3.5], [6.6, 0.14, 3.5]]
  board.many(board.mat(GOLD, 0.9, 0.35), corners.map(([x, , z]) => ({ pos: [x, 0.1, z], size: [0.6, 0.03, 0.6] })), cylinder)
  board.screws(corners, 0.36)
  sprinkle(board, 260, 13.2, 7.2, 0.09, 11, (x, z) => (Math.abs(x) < 3.4 && Math.abs(z) < 3.3) || (Math.abs(x) > 3.5 && Math.abs(x) < 6.35 && Math.abs(z) < 3.2) || (Math.abs(x) > 6 && Math.abs(z) > 3))
  // The small helper chip that watches temperatures and power, and a serial sticker
  board.soft(board.mat('#15181b', 0.2, 0.5), [2.2, 0.16, 3.5], [0.6, 0.12, 0.42], 0.02)
  board.face(board.skin(labelTexture(['SN 0042', '|||| ||| || ||||'], '#e9ecec', '#15181b'), '#e9ecec'), [-1.6, 0.1, 3.52], 1.5, 0.42)

  // ── Power stages: each is a switching chip, its coil, and capacitors that smooth the result
  const power = part('power', [0, 0.7, 0], [-5.2, 0.8, 2.6])
  const rows = range(8).map((i) => -2.75 + i * 0.786)
  const coils = sides.flatMap((s) => [4.1, 5.45].flatMap((x) => rows.map((z): V => [s * x, 0.36, z])))
  power.manySoft(power.mat('#4b5157', 0.55, 0.5), [0.62, 0.5, 0.6], coils, 0.07)
  power.many(power.mat('#c98a4c', 0.9, 0.35), coils.flatMap(([x, , z]) => [-1, 1].map((o) => ({ pos: [x + o * 0.33, 0.16, z] as V, size: [0.08, 0.14, 0.34] as V }))))
  const switches = sides.flatMap((s) => [4.72, 6.05].flatMap((x) => rows.map((z): V => [s * x, 0.15, z])))
  power.many(power.mat('#111315', 0.2, 0.45), switches.map((pos) => ({ pos, size: [0.4, 0.12, 0.46] })))
  power.many(power.mat('#8d959b', 0.8, 0.35), switches.map(([x, , z]) => ({ pos: [x, 0.213, z], size: [0.22, 0.008, 0.26] })))
  power.many(power.mat('#a08257', 0.2, 0.5), range(30).flatMap((i) => sides.flatMap((s) => [3.28, 3.6].map((z) => ({ pos: [-3.35 + i * 0.231, 0.17, s * z] as V, size: [0.12, 0.13, 0.2] as V })))).filter(({ pos: [x, , z] }) => !(z > 3.2 && x > -2.5 && x < 2.7)))
  // Polymer capacitors where the 48 volts comes in
  const cans = sides.flatMap((s) => [-1, 1].flatMap((e) => [0, 0.52].map((o): V => [s * (4.3 + o), 0.42, e * 3.52])))
  power.many(power.mat('#b9c0c5', 0.85, 0.3), cans.map((pos) => ({ pos, size: [0.44, 0.62, 0.44] })), cylinder)
  power.many(power.mat('#2a4fa8', 0.2, 0.5), cans.map(([x, , z]) => ({ pos: [x + 0.1, 0.735, z], size: [0.18, 0.01, 0.26] })))

  // ── Package base: fine wiring on top, solder balls below, stiff metal ring round the edge
  const substrate = part('substrate', [0, 1.3, 0], [2.7, 0.4, 2.7])
  substrate.soft(substrate.mat('#1c5b41', 0.1, 0.5), [0, 0.23, 0], [6, 0.14, 6], 0.03)
  inside(substrate.face(substrate.lacquer(boardTexture(6, 6, '#1d6045', '#2f8560', 23), '#1d6045'), [0, 0.302, 0], 5.95, 5.95))
  const N = 34
  inside(substrate.many(substrate.mat('#c9d0d4', 0.95, 0.25), range(N * N).map((i) => ({ pos: [((i % N) - (N - 1) / 2) * 0.17, 0.125, (Math.floor(i / N) - (N - 1) / 2) * 0.17], size: [0.1, 0.075, 0.1] })), ball))
  const ring = substrate.mat('#9ba5ac', 0.9, 0.32)
  for (const s of sides) {
    substrate.soft(ring, [s * 2.82, 0.4, 0], [0.32, 0.18, 6], 0.03)
    substrate.soft(ring, [0, 0.4, s * 2.82], [5.36, 0.18, 0.32], 0.03)
  }
  // Capacitors as close to the chip as they can get
  inside(substrate.many(substrate.mat('#a08257', 0.2, 0.5), range(30).flatMap((i) => sides.flatMap((s) => [2.1, 2.32].map((z) => ({ pos: [-2.4 + i * 0.166, 0.335, s * z] as V, size: [0.08, 0.07, 0.13] as V }))))))
  inside(substrate.add(substrate.mat(GOLD, 0.9, 0.35), [-2.5, 0.305, -2.5], [0.16, 0.01, 0.16], box, [0, Math.PI / 4, 0]))
  return { board, power, substrate }
}

function buildPlate(part: Make) {
  // ── Cold plate: thin fins under a cut-away lid, a seal, springs and two fittings
  const plate = part('plate', [0, 7, 0], [-2.6, 1.8, 2.6])
  const copper = plate.mat(COPPER, 0.92, 0.32)
  inside(plate.add(plate.mat('#8e9498', 0.2, 0.8), [0, 0.775, 0], [5, 0.03, 3.6]))
  plate.soft(copper, [0, 0.94, 0], [7, 0.3, 6.6], 0.05)
  inside(plate.many(copper, range(64).map((i) => ({ pos: [0, 1.28, -2.47 + i * 0.0784], size: [5, 0.42, 0.026] }))))
  for (const s of sides) {
    plate.soft(copper, [s * 3.3, 1.3, 0], [0.4, 0.46, 6.6], 0.04)
    plate.soft(copper, [0, 1.3, s * 3.1], [6.2, 0.46, 0.4], 0.04)
    inside(plate.add(plate.mat('#101214', 0, 0.8), [s * 3.24, 1.535, 0.05], [0.08, 0.03, 6.3]))
    inside(plate.add(plate.mat('#101214', 0, 0.8), [0, 1.535, s * 3.08], [6.4, 0.03, 0.08]))
  }
  // The back half of the lid stays on. The front half comes off as the module opens, and leaves a clear one behind
  plate.soft(copper, [0, 1.6, -1.65], [7, 0.12, 3.3], 0.03)
  const glass = plate.add(plate.mat('#e9a878', 0.2, 0.2, 0.14), [0, 1.6, 1.65], [7, 0.12, 3.3])
  plate.screws([-3.3, -1.1, 1.1, 3.3].flatMap((x): V[] => [[x, 1.69, -3.1]]).concat([[-3.3, 1.69, -0.9], [3.3, 1.69, -0.9]]), 0.2)
  const cover = new THREE.Group()
  plate.group.add(cover)
  // A hair off the lid's color, so that it gets a material of its own to fade
  const lid = [plate.mat('#c08567', 0.92, 0.32), plate.mat('#c3cad0', 0.9, 0.3), plate.skin(labelTexture(['GPU', '700 W'], '#d9dee1', '#20262b', 192, 128, 40), '#d9dee1', 0.3, 0.45)]
  cover.add(
    plate.soft(lid[0], [0, 1.6, 1.65], [7, 0.12, 3.3], 0.03),
    plate.many(lid[1], [-3.3, -1.1, 1.1, 3.3].map((x) => ({ pos: [x, 1.69, 3.1], size: [0.2, 0.09, 0.2] })), cylinder),
    plate.face(lid[2], [0, 1.665, 1.65], 2.4, 1.6),
  )
  for (const m of lid) m.transparent = true
  const spring = new THREE.TorusGeometry(0.5, 0.09, 6, 16).rotateX(Math.PI / 2)
  const posts = sides.flatMap((x) => sides.map((z) => [x * 3.85, z * 2.6] as const))
  for (const [x, z] of posts) plate.soft(copper, [x, 0.92, z], [0.8, 0.2, 0.7], 0.05)
  plate.many(plate.mat('#b8bfc4', 0.9, 0.3), posts.flatMap(([x, z]) => range(5).map((i) => ({ pos: [x, 1.08 + i * 0.09, z] as V, size: [0.42, 0.42, 0.42] as V }))), spring)
  plate.screws(posts.map(([x, z]): V => [x, 1.56, z]), 0.4)
  for (const [x, color] of [[-PORT_X, BLUE], [PORT_X, RED]] as const) {
    plate.add(plate.mat('#aeb6bc', 0.9, 0.3), [x, 1.76, 0], [0.95, 0.26, 0.95], hexagon)
    plate.add(plate.mat('#aeb6bc', 0.9, 0.3), [x, 2.0, 0], [0.74, 0.3, 0.74], cylinder)
    plate.pipe(plate.mat(color, 0.1, 0.4), [[x, 2, 0], [x, 3, 0], [x, 3, -5]], 0.3, 0.6)
    plate.many(plate.mat('#c3cacf', 0.9, 0.3), [{ pos: [x, 2.22, 0], size: [0.68, 0.1, 0.68] }], cylinder)
  }
  return { plate, cover, glass, lid }
}

/** The closed module as it sits in the server: the same parts, without what can't be seen */
export function closedModule(): Part[] {
  const parts: Part[] = []
  const part = maker(new THREE.Group(), parts)
  buildBase(part)
  buildPlate(part).glass.visible = false
  return parts
}

export function buildGpu(): Exhibit {
  const root = new THREE.Group()
  const parts: Part[] = []
  const part = maker(root, parts)
  const { board, power, substrate } = buildBase(part)

  // ── Interposer: silicon with bundles of wire from each memory stack to the chip
  const interposer = part('interposer', [0, 2.5, 0], [-2.4, 0.38, -1.7])
  interposer.add(interposer.mat('#4d4a74', 0.6, 0.3), [0, 0.345, 0], [5.1, 0.05, 3.7])
  const wires = paint(1024, 744, (g) => {
    g.fillStyle = '#4a4672'
    g.fillRect(0, 0, 1024, 744)
    const sx = 1024 / 5.1
    const sz = 744 / 3.7
    for (const z of [-1.13, 0, 1.13]) for (const s of sides) for (let i = 0; i < 46; i++) {
      g.strokeStyle = i % 2 ? 'rgba(224,176,110,.75)' : 'rgba(150,196,240,.6)'
      g.beginPath()
      const y = (z - 0.48 + i * 0.0213 + 1.85) * sz
      g.moveTo((2.55 + s * 2.3) * sx, y)
      g.lineTo((2.55 + s * 0.9) * sx, y)
      g.stroke()
    }
  })
  interposer.face(interposer.skin(wires, '#4a4672', 0.45, 0.35), [0, 0.3715, 0], 5.08, 3.68)
  // The tiny solder dots the chip sits on
  interposer.many(interposer.mat('#d5dade', 0.95, 0.25), range(28 * 36).map((i) => ({ pos: [((i % 28) - 13.5) * 0.086, 0.378, (Math.floor(i / 28) - 17.5) * 0.088], size: [0.036, 0.016, 0.036] })))

  // ── The chip
  const die = part('die', [0, 4, 0], [0, 0.6, 1.3])
  die.soft(die.mat('#161c22', 0.6, 0.3), [0, 0.42, 0], [DW, 0.07, DD], 0.015)
  const top = 0.457
  const strip = (color: string, x: number, z: number, w: number, d: number, cells: number, along: 'x' | 'z') => {
    const long = along === 'x' ? w : d
    die.many(die.mat(color, 0.15, 0.55), range(cells).map((i) => {
      const o = ((i + 0.5) / cells - 0.5) * long
      const cell = (long / cells) * 0.84
      return along === 'x' ? { pos: [x + o, top + 0.012, z], size: [cell, 0.024, d] } : { pos: [x, top + 0.012, z + o], size: [w, 0.024, cell] }
    }))
  }
  // Shared cache in the middle, memory controllers down the sides, links to the outside at the ends
  strip(CHIP_COLORS.cache, 0, -0.06, DW - 0.36, 0.09, 20, 'x')
  strip(CHIP_COLORS.cache, 0, 0.06, DW - 0.36, 0.09, 20, 'x')
  for (const s of sides) strip(CHIP_COLORS.memory, s * (DW / 2 - 0.08), 0, 0.1, DD - 0.3, 6, 'z')
  strip(CHIP_COLORS.nvlink, 0, DD / 2 - 0.08, DW - 0.3, 0.09, 18, 'x')
  strip(CHIP_COLORS.pcie, 0, -DD / 2 + 0.08, DW - 0.3, 0.09, 4, 'x')
  const blocks = new THREE.InstancedMesh(box, blockSkin(), BLOCKS)
  // Eight neighborhoods of 18 blocks, with a gap round each
  const matrix = new THREE.Matrix4()
  const paintBlock = new THREE.Color()
  for (const i of range(BLOCKS)) {
    const col = i % 12
    const row = Math.floor(i / 12)
    const half = row < 6 ? -1 : 1
    const x = (col - 5.5) * cw * 0.975 + (col < 6 ? -1 : 1) * 0.016
    const z = half * (0.13 + ((row % 6) + 0.5) * cd * 0.965 + (row % 6 < 3 ? 0 : 0.03))
    blocks.setMatrixAt(i, matrix.makeScale(...BLOCK_SIZE).setPosition(x, top + 0.015, z))
    blocks.setColorAt(i, paintBlock.set(CHIP_COLORS.idle))
  }
  die.group.add(blocks)

  // ── Memory: eight floors on a base, joined by vertical wires
  const hbm = part('hbm', [0, 4, 0], [1.93, 1.1, 1.13])
  const LAYERS = 8
  const sites = sides.flatMap((s) => [-1.13, 0, 1.13].map((z) => [s * 1.93, z] as const))
  const floors: { mesh: THREE.Mesh; level: number }[] = []
  const risers: THREE.InstancedMesh[] = []
  const banks = paint(256, 256, (g) => {
    g.fillStyle = '#2b333a'
    g.fillRect(0, 0, 256, 256)
    g.fillStyle = '#46535e'
    for (let x = 0; x < 4; x++) for (let y = 0; y < 8; y++) g.fillRect(8 + x * 62, 6 + y * 31 + (y > 3 ? 4 : 0), 54, 24)
    g.fillStyle = '#c58a4e'
    for (let x = 0; x < 40; x++) for (let y = 0; y < 2; y++) g.fillRect(9 + x * 6, 125 + y * 5, 3, 3)
  })
  const layerTop = hbm.skin(banks, '#3b464f', 0.35, 0.45)
  sites.forEach(([x, z], n) => {
    if (n === 0) {
      hbm.soft(hbm.mat('#737b81', 0.2, 0.6), [x, 0.56, z], [1.02, 0.38, 1.04], 0.03)
      return
    }
    hbm.add(hbm.mat('#1f6f9f', 0.3, 0.45), [x, 0.395, z], [1.05, 0.05, 1.08])
    for (const level of range(LAYERS)) floors.push({ level, mesh: hbm.add(layerTop, [x, 0.45, z], [1, 0.034, 1.02]) })
    const wall = range(14).flatMap((i): Item[] => sides.map((s) => ({ pos: [x + (i - 6.5) * 0.066, 0, z + s * 0.4], size: [0.018, 1, 0.018] })))
    risers.push(hbm.many(hbm.mat(COPPER, 0.8, 0.35), wall))
  })

  const { plate, cover, glass, lid } = buildPlate(part)

  // Paths read the parts' positions, so they stretch as the layers move
  const flows: FlowPath[] = []
  for (const [i, z] of [-2, -0.7, 0.7, 2].entries()) {
    const x = i % 2 ? 4.6 : -4.6
    const route = [at(board, x, -0.5, z), at(board, x, 0.12, z), at(substrate, x * 0.5, 0.36, z), at(interposer, x * 0.2, 0.42, z * 0.4)]
    // PCIe and NVLink enter the chip at opposite ends
    const incoming = [...route, at(die, x * 0.1, 0.52, -DD / 2 + 0.08)]
    const outgoing = [...route, at(die, x * 0.1, 0.52, DD / 2 - 0.08)].reverse()
    flows.push({ flow: 'in', points: path(...incoming), color: ['#ffd166', '#ffd166'], count: 9, size: 0.12 })
    flows.push({ flow: 'out', points: path(...outgoing), color: ['#5dffa8', '#5dffa8'], count: 14, size: 0.12 })
  }
  sites.forEach(([x, z], n) => {
    if (n === 0) return
    const s = Math.sign(x)
    for (const lane of [-0.3, -0.1, 0.1, 0.3]) {
      flows.push({
        flow: 'memory', color: ['#4cc3ff', '#b8f0ff'], count: 7, size: 0.05,
        points: path(at(hbm, x, 0.75, z + lane), at(hbm, x - s * 0.52, 0.5, z + lane), at(interposer, x - s * 0.6, 0.4, z + lane), at(die, s * 1.17, 0.5, z + lane), at(die, s * 0.3, 0.5, lane * 0.2)),
      })
    }
  })
  // Finished work goes back to the memory, and current comes in from the connectors through the coils
  for (const s of sides) for (const z of [-1.13, 0, 1.13]) {
    if (s < 0 && z === -1.13) continue
    flows.push({ flow: 'keep', color: ['#5dffa8', '#c8a6ff'], count: 7, size: 0.08, points: path(at(die, s * 0.3, 0.55, z * 0.5), at(die, s * 1.17, 0.55, z), at(interposer, s * 1.33, 0.42, z), at(hbm, s * 1.93, 0.8, z)) })
  }
  for (const s of sides) for (const z of [-2.3, -0.8, 0.8, 2.3]) {
    flows.push({ flow: 'power', color: ['#ffe08a', '#ff9f3a'], count: 12, size: 0.13, points: path(at(board, s * 4.6, -0.5, z), at(board, s * 6.05, 0.12, z), at(power, s * 6.05, 0.3, z), at(power, s * 4.1, 0.7, z), at(substrate, s * 2.9, 0.55, z * 0.8), at(die, s * 0.8, 0.52, z * 0.4)) })
  }
  for (const x of [-0.8, 0, 0.8]) for (const z of [-1, 0, 1]) flows.push({ flow: 'heat', points: path(at(die, x, 0.5, z), at(plate, x * 2, 0.8, z * 1.6)), color: ['#ff7b3a', '#ff3d2e'], count: 4, size: 0.12 })
  for (const z of [0.5, 1.2, 1.9, 2.4]) {
    flows.push({
      flow: 'coolant', color: [BLUE, RED], count: 16, size: 0.13,
      points: path(at(plate, -2.85, 2.9, 0), at(plate, -2.85, 1.51, 0), at(plate, -2.7, 1.51, z), at(plate, 2.7, 1.51, z), at(plate, 2.85, 1.51, 0), at(plate, 2.85, 2.9, 0)),
    })
  }

  let clock = 0
  let step = -1
  let shown = -1
  let opened = -1
  let uncovered = -1
  const spare = new THREE.Color(CHIP_COLORS.off)
  const dark = new THREE.Color(CHIP_COLORS.idle)
  const lit = new THREE.Color(CHIP_COLORS.busy)
  const shade = range(BLOCKS).map(((r) => () => r())(dice(5)))
  return {
    root, parts, flows,
    faults: {
      hot: { label: 'Overheating', at: at(die, 0, 0.45, 0), size: [2.7, 0.24, 3.45] },
      stack: { label: 'Bad memory cell', at: at(hbm, sites[4][0], 0.72, sites[4][1]), size: [1.15, 0.75, 1.1] },
    },
    unbox: 1.7,
    update: ({ explode, speed, dt, unboxed }) => {
      if (unboxed !== uncovered) {
        uncovered = unboxed
        // Forward first, clear of the fittings, then up and away
        const t = THREE.MathUtils.smoothstep(unboxed, 0, 0.6)
        cover.position.set(0, 1.5 * t * t, 4.2 * t)
        cover.visible = t < 1
        glass.visible = t > 0
        for (const m of lid) m.opacity = 1 - THREE.MathUtils.smoothstep(t, 0.55, 1)
      }
      if (explode !== opened) {
        opened = explode
        // The memory floors open up a little as the module comes apart, and their wires stretch with them
        const gap = 0.041 + explode * 0.09
        for (const f of floors) f.mesh.position.y = 0.45 + f.level * gap
        const height = 0.03 + (LAYERS - 1) * gap
        for (const r of risers) {
          r.scale.y = height
          r.position.y = 0.42 + height / 2
        }
      }
      clock += dt
      const now = Math.floor(clock * 7)
      if (now === step && speed === shown) return
      step = now
      shown = speed
      for (const i of range(BLOCKS)) {
        // A cheap repeatable shuffle, so the busy blocks change without flashing all at once
        const r = Math.abs(Math.sin(i * 91.7 + Math.floor((now + i) / 6) * 47.3) * 43758.5) % 1
        blocks.setColorAt(i, isSpare(i) ? spare : paintBlock.copy(dark).lerp(lit, i === OPENED ? 1 : r < speed ? 0.75 + shade[i] * 0.25 : 0.05))
      }
      if (blocks.instanceColor) blocks.instanceColor.needsUpdate = true
    },
    views: {
      whole: { pos: [10, 10, 13], target: [0, 1.6, 0] },
      side: { pos: [11, 9.5, 17.5], target: [0, 4.3, 0] },
      die: { pos: [4.5, 6.8, 6.5], target: [0, 1.6, 0] },
      top: { pos: [0.5, 5.6, 2.9], target: [0, 1, 0.1] },
    },
  }
}

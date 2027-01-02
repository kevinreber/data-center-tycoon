// Backup power: the grid, a generator, the switch that picks between them, and the batteries that
// cover the gap. 1 unit = 50 cm. Simplified, and much closer together than in a real building.
import * as THREE from 'three'
import { at, COPPER, cylinder, dice, hexagon, labelTexture, lamp, maker, paint, path, perforated, range, ventTexture } from './kit'
import type { Exhibit, FlowPath, Item, Part, PartKit, V } from './kit'
import type { Flow } from './content'
import { controllerScreen, hazardSticker } from '@/game3d/textures'

const both = [-1, 1]
/** Height of the overhead conduits */
const HIGH = 5.6
const GRID_Z = -2.6
const GEN_Z = 2.4

/** A floor that has been walked on: fine grain, a few stains, and the joints between slabs or tiles */
const floorTexture = (base: string, w: number, h: number, joint: number, seed: number) => paint(w, h, (g) => {
  const roll = dice(seed)
  g.fillStyle = base
  g.fillRect(0, 0, w, h)
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = roll() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.07)'
    g.fillRect(roll() * w, roll() * h, 1 + roll() * 2, 1 + roll() * 2)
  }
  for (let i = 0; i < 14; i++) {
    const [x, y, r] = [roll() * w, roll() * h, 20 + roll() * 70]
    const stain = g.createRadialGradient(x, y, 0, x, y, r)
    stain.addColorStop(0, 'rgba(0,0,0,0.1)')
    stain.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = stain
    g.fillRect(x - r, y - r, r * 2, r * 2)
  }
  g.fillStyle = 'rgba(0,0,0,0.3)'
  for (let x = joint; x < w; x += joint) g.fillRect(x, 0, 2, h)
  for (let y = joint; y < h; y += joint) g.fillRect(0, y, w, 2)
})

const SIDE: V = [Math.PI / 2, 0, 0]
const LYING: V = [0, 0, Math.PI / 2]
const FRONT: V = [0, 0, 0]
/** The three phases of mains power, in muted versions of their usual colors */
const PHASES = ['#7a4a35', '#2a2d30', '#8b9298']

/** A ribbed porcelain insulator, 1 high and standing on the floor */
const insulator = (sheds: number) => new THREE.LatheGeometry([
  new THREE.Vector2(0, 0), new THREE.Vector2(0.3, 0),
  ...range(sheds).flatMap((i) => {
    const y = (i + 0.3) / (sheds + 0.3)
    const r = 0.5 - (i / sheds) * 0.14
    return [new THREE.Vector2(0.2, y), new THREE.Vector2(r, y + 0.02), new THREE.Vector2(r * 0.92, y + 0.045), new THREE.Vector2(0.2, y + 0.55 / sheds)]
  }),
  new THREE.Vector2(0.16, 1), new THREE.Vector2(0, 1),
], 24)

const ring = (radius: number, thick: number) => new THREE.TorusGeometry(radius, thick, 10, 28)

/** A round gauge with its needle at `level`, 0 to 1 */
const dial = (title: string, level: number) => paint(128, 128, (g) => {
  g.fillStyle = '#e9ebe8'
  g.beginPath()
  g.arc(64, 64, 64, 0, 7)
  g.fill()
  const turn = (t: number) => Math.PI * (0.8 + t * 1.4)
  for (const [from, to, color] of [[0, 0.7, '#4f7a5a'], [0.7, 0.85, '#c79a34'], [0.85, 1, '#a5352a']] as const) {
    g.strokeStyle = color
    g.lineWidth = 7
    g.beginPath()
    g.arc(64, 64, 52, turn(from), turn(to))
    g.stroke()
  }
  g.strokeStyle = '#1b1f22'
  g.lineWidth = 2
  for (const i of range(15)) {
    const a = turn(i / 14)
    g.beginPath()
    g.moveTo(64 + Math.cos(a) * 38, 64 + Math.sin(a) * 38)
    g.lineTo(64 + Math.cos(a) * 46, 64 + Math.sin(a) * 46)
    g.stroke()
  }
  g.fillStyle = '#1b1f22'
  g.font = 'bold 17px sans-serif'
  g.textAlign = 'center'
  g.fillText(title, 64, 104)
  g.lineWidth = 5
  g.beginPath()
  g.moveTo(64, 64)
  g.lineTo(64 + Math.cos(turn(level)) * 42, 64 + Math.sin(turn(level)) * 42)
  g.stroke()
  g.beginPath()
  g.arc(64, 64, 7, 0, 7)
  g.fill()
})

/** An engraved plate with a maker's data on it */
const nameplate = (title: string, rows: [string, string][]) => paint(320, 200, (g) => {
  g.fillStyle = '#b9bfc2'
  g.fillRect(0, 0, 320, 200)
  g.strokeStyle = '#33393d'
  g.lineWidth = 3
  g.strokeRect(7, 7, 306, 186)
  g.fillStyle = '#22272b'
  g.fillRect(7, 7, 306, 40)
  g.fillStyle = '#e2e6e8'
  g.font = 'bold 23px sans-serif'
  g.textAlign = 'center'
  g.fillText(title, 160, 36)
  g.fillStyle = '#22272b'
  g.font = '18px monospace'
  rows.forEach(([a, b], i) => {
    const y = 74 + i * 29
    g.textAlign = 'left'
    g.fillText(a, 18, y)
    g.textAlign = 'right'
    g.fillText(b, 302, y)
    g.fillRect(16, y + 7, 288, 1)
  })
})

/** The UPS's touch screen: where the power comes from right now, drawn as a line diagram */
const upsScreen = (draining: boolean) => paint(640, 330, (g) => {
  const on = draining ? '#ffb02e' : '#5dd6a0'
  const off = '#3b5563'
  g.fillStyle = '#071620'
  g.fillRect(0, 0, 640, 330)
  g.fillStyle = draining ? '#5a3a08' : '#0f3c35'
  g.fillRect(0, 0, 640, 62)
  g.fillStyle = on
  g.font = 'bold 34px sans-serif'
  g.textAlign = 'left'
  g.fillText(draining ? 'ON BATTERY' : 'ON GRID', 20, 43)
  g.textAlign = 'right'
  g.fillText(draining ? '9 MIN LEFT' : 'BATTERY 100%', 620, 43)
  const line = (color: string, ...pts: [number, number][]) => {
    g.strokeStyle = color
    g.lineWidth = 7
    g.beginPath()
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
    g.stroke()
  }
  line(draining ? off : on, [90, 130], [320, 130])
  line(on, [320, 130], [550, 130])
  line(on, [320, 130], [320, 205])
  const block = (x: number, y: number, name: string, color: string) => {
    g.fillStyle = '#10293a'
    g.fillRect(x - 62, y - 32, 124, 64)
    g.strokeStyle = color
    g.lineWidth = 4
    g.strokeRect(x - 62, y - 32, 124, 64)
    g.fillStyle = '#dbe8ef'
    g.font = 'bold 25px sans-serif'
    g.textAlign = 'center'
    g.fillText(name, x, y + 9)
  }
  block(90, 130, 'GRID', draining ? '#a5352a' : on)
  block(320, 130, 'UPS', on)
  block(550, 130, 'HALL', on)
  block(320, 225, 'BATTERY', on)
  g.fillStyle = '#9fb7c4'
  g.font = '22px monospace'
  g.textAlign = 'left'
  g.fillText(draining ? 'IN     0 V' : 'IN   480 V', 20, 305)
  g.textAlign = 'center'
  g.fillText('OUT 480 V', 320, 305)
  g.textAlign = 'right'
  g.fillText('LOAD 62%', 620, 305)
})

/** The front of one power module: vent, handles' shadow, print and a small display */
const moduleFace = (n: number) => paint(640, 148, (g) => {
  const sheen = g.createLinearGradient(0, 0, 0, 148)
  sheen.addColorStop(0, '#80888e')
  sheen.addColorStop(0.5, '#6f777d')
  sheen.addColorStop(1, '#5d656b')
  g.fillStyle = sheen
  g.fillRect(0, 0, 640, 148)
  g.fillStyle = '#0c0f12'
  for (let y = 0; y < 8; y++) for (let x = 0; x < 26; x++) {
    g.beginPath()
    for (let k = 0; k < 6; k++) g.lineTo(74 + x * 14 + (y % 2 ? 7 : 0) + Math.sin(k * Math.PI / 3) * 6.4, 20 + y * 13 + 6 + Math.cos(k * Math.PI / 3) * 6.4)
    g.fill()
  }
  g.fillStyle = '#dfe4e7'
  g.font = 'bold 19px sans-serif'
  g.fillText(`POWER MODULE ${n}`, 452, 34)
  g.font = '15px sans-serif'
  g.fillText('50 kW', 452, 54)
  g.fillStyle = '#0a1a22'
  g.fillRect(452, 66, 96, 46)
  g.fillStyle = '#7fd4ea'
  g.font = '17px monospace'
  g.fillText('480 V', 460, 85)
  g.fillText('62 %', 460, 104)
  g.fillStyle = '#c79a34'
  g.fillRect(72, 128, 366, 6)
})

/** The label on the front of one battery */
const batteryFace = () => paint(220, 200, (g) => {
  g.fillStyle = '#2b2f33'
  g.fillRect(0, 0, 220, 200)
  g.fillStyle = 'rgba(255,255,255,0.05)'
  for (let x = 8; x < 220; x += 18) g.fillRect(x, 0, 6, 200)
  g.fillStyle = '#c9cdca'
  g.fillRect(16, 46, 188, 84)
  g.fillStyle = '#35506b'
  g.fillRect(16, 46, 188, 24)
  g.fillStyle = '#eef1f2'
  g.font = 'bold 17px sans-serif'
  g.textAlign = 'center'
  g.fillText('SEALED BATTERY', 110, 64)
  g.fillStyle = '#1d2226'
  g.font = 'bold 27px sans-serif'
  g.fillText('12 V', 62, 103)
  g.font = '15px sans-serif'
  g.fillText('100 Ah', 62, 122)
  for (let i = 0; i < 22; i++) g.fillRect(118 + i * 3.5, 80, i % 3 ? 1.2 : 2.4, 38)
})

/** The inner door of the output panel, with one line of print for each breaker */
const panelFace = () => paint(440, 900, (g) => {
  g.fillStyle = '#b4babd'
  g.fillRect(0, 0, 440, 900)
  g.strokeStyle = 'rgba(0,0,0,0.35)'
  g.lineWidth = 4
  g.strokeRect(14, 14, 412, 872)
  g.fillStyle = '#1b2024'
  g.font = 'bold 21px sans-serif'
  g.textAlign = 'center'
  const rows = ['ROW A', 'ROW B', 'ROW C', 'COOLING', 'NETWORK', 'SPARE']
  rows.forEach((r, i) => {
    const y = 345 + i * 92
    for (const side of [0, 1]) {
      const x = 122 + side * 196
      g.fillStyle = '#eceeed'
      g.fillRect(x - 78, y - 20, 156, 26)
      g.fillStyle = '#1b2024'
      g.fillText(r === 'SPARE' ? r : `${r} ${side + 1}`, x, y)
    }
  })
})

/** Strips of terminals with a colored wire in each, as in any control cabinet */
function terminals(p: PartKit, x: number, y: number, z: number, count: number, drop: number) {
  const inks = ['#35506b', '#8e3a30', '#a9adaf', '#b08a3a', '#2c3135']
  p.add(p.mat('#aab3ba', 0.8, 0.38), [x, y, z], [count * 0.07 + 0.14, 0.07, 0.03])
  p.many(p.mat('#9c9a86', 0, 0.6), range(count).map((i) => ({ pos: [x + (i - (count - 1) / 2) * 0.07, y, z + 0.05], size: [0.058, 0.17, 0.08] })))
  p.many(p.mat('#c3cacf', 0.9, 0.3), range(count).flatMap((i) => both.map((s): Item => ({ pos: [x + (i - (count - 1) / 2) * 0.07, y + s * 0.05, z + 0.092], size: [0.032, 0.01, 0.032], rot: SIDE }))), cylinder)
  inks.forEach((ink, k) => {
    const runs = range(count).filter((i) => i % inks.length === k).map((i): V[] => {
      const wx = x + (i - (count - 1) / 2) * 0.07
      return [[wx, y - 0.07, z + 0.07], [wx, y - 0.15, z + 0.09], [wx, y - drop, z + 0.02]]
    })
    if (runs.length) p.pipes(p.mat(ink, 0, 0.6), runs, 0.012, 0.04)
  })
}

/** Collars where lengths of conduit are joined, and the threaded ring where one enters a cabinet */
function couplings(p: PartKit, at: { pos: V; along: 'x' | 'y' | 'z' }[]) {
  const turn = { x: LYING, y: FRONT, z: SIDE }
  p.many(p.mat('#8e979e', 0.85, 0.35), at.map(({ pos, along }) => ({ pos, size: [0.31, 0.2, 0.31], rot: turn[along] })), cylinder)
  p.many(p.mat('#5d666d', 0.8, 0.45), at.flatMap(({ pos, along }) => both.map((s): Item => ({ pos: [pos[0] + (along === 'x' ? s * 0.1 : 0), pos[1] + (along === 'y' ? s * 0.1 : 0), pos[2] + (along === 'z' ? s * 0.1 : 0)], size: [0.35, 0.04, 0.35], rot: turn[along] }))), cylinder)
}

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
  ground.face(ground.skin(floorTexture('#7d8182', 768, 824, 256, 5), '#7d8182', 0, 0.95), [-7.1, 0.104, 0], 8.3, 8.9, [-Math.PI / 2, 0, 0])
  ground.face(ground.skin(floorTexture('#4b5054', 1230, 824, 112, 6), '#4b5054', 0.05, 0.7), [4, 0.104, 0], 13.3, 8.9, [-Math.PI / 2, 0, 0])
  // The outer wall, cut low: brick, insulation and plaster
  ground.add(ground.mat('#7d6a60', 0, 0.95), [-2.9, 0.55, 0], [0.12, 1.1, 9])
  ground.add(ground.mat('#b9a77c', 0, 0.95), [-2.79, 0.55, 0], [0.1, 1.08, 8.98])
  ground.add(ground.mat('#aeb2b4', 0, 0.95), [-2.69, 0.55, 0], [0.1, 1.1, 9])
  ground.many(ground.mat('#5a4b44', 0, 0.95), range(7).map((i) => ({ pos: [-2.962, 0.16 + i * 0.14, 0], size: [0.008, 0.014, 9] })))
  ground.add(ground.mat('#454c51', 0.1, 0.8), [-2.62, 0.2, 0], [0.04, 0.2, 9])
  // Yellow lines keep the floor in front of the cabinets clear
  const line = ground.mat('#b39a4a', 0, 0.8)
  ground.add(line, [4.3, 0.107, 2.5], [11.6, 0.004, 0.09])
  for (const x of [-1.5, 10.1]) ground.add(line, [x, 0.107, 1.65], [0.09, 0.004, 1.78])

  // ── Transformer, filled with oil
  const utility = part('utility', [-1.2, 0, -0.8], [-7.6, 3.6, GRID_Z])
  const green = utility.mat('#59645d', 0.3, 0.55)
  const dark = utility.mat('#474f4a', 0.35, 0.55)
  const nickel = utility.mat('#c3cacf', 0.9, 0.3)
  utility.soft(green, [-7.6, 1.55, GRID_Z], [2.5, 2.4, 1.5], 0.07)
  // Bolted lid, skids to drag it into place, lugs to lift it
  utility.soft(dark, [-7.6, 2.78, GRID_Z], [2.66, 0.1, 1.66], 0.03)
  utility.soft(green, [-7.6, 2.87, GRID_Z], [2.66, 0.08, 1.66], 0.03)
  utility.many(nickel, both.flatMap((s) => range(13).map((i): Item => ({ pos: [-8.83 + i * 0.205, 2.93, GRID_Z + s * 0.76], size: [0.07, 0.06, 0.07] }))), hexagon)
  for (const s of both) {
    utility.soft(dark, [-7.6, 0.22, GRID_Z + s * 0.5], [2.9, 0.22, 0.2], 0.03)
    utility.many(dark, both.map((b) => ({ pos: [-7.6 + b * 1.3, 2.5, GRID_Z + s * 0.5], size: [0.16, 0.24, 0.08] })))
  }
  // Radiators: thin hollow plates between two pipes, front and back, so the oil circulates by itself
  for (const s of both) for (const bank of [-8.22, -6.98]) {
    utility.manySoft(green, [0.045, 1.72, 0.5], range(9).map((i): V => [bank - 0.46 + i * 0.115, 1.5, GRID_Z + s * 1.12]), 0.02)
    for (const y of [0.78, 2.22]) {
      utility.pipe(dark, [[bank - 0.52, y, GRID_Z + s * 1.12], [bank + 0.52, y, GRID_Z + s * 1.12]], 0.065)
      utility.pipe(dark, [[bank, y, GRID_Z + s * 0.7], [bank, y, GRID_Z + s * 1.12]], 0.065)
      utility.add(nickel, [bank, y, GRID_Z + s * 0.8], [0.22, 0.05, 0.22], cylinder, SIDE)
    }
  }
  // Oil expands as it warms up, into the drum on top
  utility.add(green, [-7.6, 3.42, GRID_Z - 0.62], [0.52, 1.9, 0.52], cylinder, LYING)
  for (const s of both) {
    utility.add(dark, [-7.6 + s * 0.95, 3.42, GRID_Z - 0.62], [0.57, 0.05, 0.57], cylinder, LYING)
    utility.add(dark, [-7.6 + s * 0.6, 3.04, GRID_Z - 0.62], [0.08, 0.34, 0.3])
  }
  utility.pipe(nickel, [[-7.1, 3.3, GRID_Z - 0.62], [-7.1, 3.1, GRID_Z - 0.4], [-7.1, 2.9, GRID_Z - 0.4]], 0.045, 0.1)
  // High voltage comes in through three porcelain insulators, low voltage leaves through four small ones
  const porcelain = utility.mat('#6b4334', 0.1, 0.3)
  const tall = insulator(7)
  utility.many(porcelain, [-8.4, -7.6, -6.8].map((x) => ({ pos: [x, 2.94, GRID_Z + 0.12], size: [0.5, 1.02, 0.5] })), tall)
  utility.many(nickel, [-8.4, -7.6, -6.8].flatMap((x): Item[] => [{ pos: [x, 2.95, GRID_Z + 0.12], size: [0.44, 0.06, 0.44] }, { pos: [x, 4.02, GRID_Z + 0.12], size: [0.1, 0.2, 0.1] }, { pos: [x, 4.08, GRID_Z + 0.12], size: [0.2, 0.05, 0.2] }]), cylinder)
  for (const x of [-8.4, -7.6, -6.8]) utility.pipe(utility.mat('#22282d', 0.1, 0.7), [[x, 4.1, GRID_Z + 0.12], [x - 0.6, 5.4, GRID_Z], [-10.8, 6.4, GRID_Z]], 0.035, 0.5)
  utility.many(porcelain, range(4).map((i) => ({ pos: [-8.05 + i * 0.3, 2.92, GRID_Z + 0.6], size: [0.2, 0.3, 0.2] })), insulator(3))
  utility.many(utility.mat(COPPER, 0.9, 0.35), range(4).map((i) => ({ pos: [-8.05 + i * 0.3, 3.27, GRID_Z + 0.6], size: [0.05, 0.12, 0.05] })), cylinder)
  // What someone on their rounds looks at: oil temperature, oil level, nameplate and the tap to take a sample
  for (const [i, [title, level]] of ([['TEMP', 0.42], ['OIL', 0.6]] as const).entries()) {
    const [x, y, z] = [-7.78 + i * 0.36, 2.48, GRID_Z + 0.78]
    utility.add(dark, [x, y, z], [0.33, 0.1, 0.33], cylinder, SIDE)
    const glass = utility.skin(dial(title, level), '#e9ebe8', 0, 0.3)
    const round = utility.add(glass, [x, y, z + 0.053], [0.29, 0.29, 1], new THREE.CircleGeometry(0.5, 28))
    round.castShadow = false
  }
  utility.face(utility.skin(labelTexture(['GRID'], '#c4c8c9', '#22272b', 256, 110, 60), '#c4c8c9'), [-7.6, 1.9, GRID_Z + 1.4], 0.9, 0.38, FRONT)
  utility.add(utility.mat('#9aa1a4', 0.6, 0.4), [-7.6, 1.9, GRID_Z + 1.385], [0.95, 0.43, 0.02])
  utility.face(utility.skin(nameplate('TRANSFORMER', [['POWER', '1500 kVA'], ['IN', '13 800 V'], ['OUT', '480 V'], ['COOLING', 'OIL / AIR']]), '#b9bfc2', 0.4, 0.45), [-7.6, 1.42, GRID_Z + 1.4], 0.66, 0.41, FRONT)
  utility.add(nickel, [-6.28, 0.62, GRID_Z + 0.3], [0.14, 0.2, 0.14], cylinder, LYING)
  utility.add(utility.mat('#8e3a30', 0.1, 0.5), [-6.17, 0.74, GRID_Z + 0.3], [0.24, 0.03, 0.24], cylinder)
  // Low-voltage cable box, where the conduit to the building starts
  utility.soft(dark, [-6.22, 1.75, GRID_Z], [0.34, 1.1, 0.9], 0.04)
  utility.many(nickel, both.flatMap((a) => both.map((b): Item => ({ pos: [-6.04, 1.75 + a * 0.46, GRID_Z + b * 0.37], size: [0.06, 0.04, 0.06], rot: LYING }))), hexagon)
  // Copper to earth
  utility.pipe(utility.mat(COPPER, 0.9, 0.4), [[-8.7, 0.5, GRID_Z + 0.76], [-8.95, 0.5, GRID_Z + 0.9], [-8.95, 0.11, GRID_Z + 1.2]], 0.025, 0.08)

  // ── Generator on its fuel tank
  const tank = part('tank', [-0.6, 0, 1.2], [-9.4, 0.7, GEN_Z + 1.3])
  const shellDark = tank.mat('#2c343a', 0.45, 0.5)
  const fitting = tank.mat('#c3cacf', 0.9, 0.3)
  tank.soft(shellDark, [-7.2, 0.52, GEN_Z], [5.8, 0.72, 2.2], 0.05)
  // Welded ribs, a walkable edge, and openings for a forklift
  tank.many(shellDark, both.flatMap((s) => range(8).map((i): Item => ({ pos: [-9.85 + i * 0.757, 0.52, GEN_Z + s * 1.12], size: [0.06, 0.64, 0.06] }))))
  for (const s of both) {
    tank.soft(tank.mat('#3a444b', 0.5, 0.45), [-7.2, 0.9, GEN_Z + s * 1.06], [5.9, 0.07, 0.2], 0.02)
    tank.many(tank.mat('#0c0f11', 0, 0.9), both.map((b) => ({ pos: [-7.2 + b * 0.95, 0.26, GEN_Z + s * 1.103], size: [0.5, 0.17, 0.01] })))
    tank.add(tank.mat('#1a1e21', 0.3, 0.7), [-7.2, 0.13, GEN_Z + s * 0.95], [5.8, 0.08, 0.24])
  }
  tank.face(tank.skin(labelTexture(['DIESEL  94%'], '#14181b', '#d5dade', 256, 80, 34), '#14181b'), [-8.715, 0.6, GEN_Z + 1.108], 0.64, 0.2, FRONT)
  // Sight glass: a tube filled to the level inside
  tank.add(tank.mat('#14181b', 0.2, 0.6), [-9.47, 0.53, GEN_Z + 1.108], [0.2, 0.6, 0.015])
  tank.add(tank.mat('#b5853a', 0, 0.3), [-9.47, 0.51, GEN_Z + 1.14], [0.06, 0.48, 0.06], cylinder)
  tank.add(tank.mat('#dbe4e8', 0, 0.1, 0.35), [-9.47, 0.53, GEN_Z + 1.14], [0.085, 0.54, 0.085], cylinder)
  tank.many(fitting, both.map((s) => ({ pos: [-9.47, 0.53 + s * 0.28, GEN_Z + 1.14], size: [0.12, 0.06, 0.12] })), hexagon)
  tank.face(tank.skin(nameplate('FUEL TANK', [['DIESEL', '4000 L'], ['WALLS', 'DOUBLE'], ['RUNS', '24 HOURS'], ['TEST', 'PASSED']]), '#b9bfc2', 0.4, 0.45), [-5.69, 0.55, GEN_Z + 1.108], 0.56, 0.35, FRONT)
  // Filler with its red cap, and a vent that lets air in as the fuel goes down
  tank.pipe(fitting, [[-9.85, 0.8, GEN_Z + 0.78], [-9.85, 1.2, GEN_Z + 0.78]], 0.08)
  tank.add(tank.mat('#8e3a30', 0.1, 0.5), [-9.85, 1.24, GEN_Z + 0.78], [0.24, 0.1, 0.24], cylinder)
  tank.pipe(fitting, [[-9.95, 0.8, GEN_Z - 0.85], [-9.95, 2.6, GEN_Z - 0.85], [-9.95, 2.6, GEN_Z - 0.65], [-9.95, 2.42, GEN_Z - 0.6]], 0.035, 0.1)

  const generator = part('generator', [-0.6, 0.9, 1.2], [-7.4, 3.5, GEN_Z])
  const block = generator.mat('#66706a', 0.35, 0.5)
  const iron = generator.mat('#4b555c', 0.55, 0.5)
  const rubber = generator.mat('#1c1f22', 0, 0.8)
  const bright = generator.mat('#b4bbc0', 0.85, 0.35)
  const rust = generator.mat('#6e5748', 0.7, 0.5)
  const wrap = generator.mat('#a39c8b', 0, 0.95)
  const cyl = range(6).map((i) => -8.5 + i * 0.4)

  // Engine block, with a cast rib and a round cover for each cylinder
  generator.soft(block, [-7.5, 1.75, GEN_Z], [2.5, 1.1, 0.9], 0.08)
  generator.soft(block, [-7.5, 2.24, GEN_Z], [2.56, 0.1, 1.0], 0.03)
  generator.soft(iron, [-7.5, 1.06, GEN_Z], [2.2, 0.28, 0.66], 0.06)
  generator.soft(block, [-7.5, 1.22, GEN_Z], [2.5, 0.07, 0.94], 0.02)
  for (const s of both) {
    const z = (d: number) => GEN_Z + s * d
    generator.manySoft(block, [0.07, 0.86, 0.08], range(7).map((i): V => [-8.7 + i * 0.4, 1.76, z(0.46)]), 0.02)
    generator.many(iron, cyl.map((x) => ({ pos: [x, 1.98, z(0.47)], size: [0.19, 0.05, 0.19], rot: SIDE })), cylinder)
    generator.many(bright, range(13).flatMap((i) => [1.22, 2.24].map((y): Item => ({ pos: [-8.7 + i * 0.2, y, z(y > 2 ? 0.5 : 0.47)], size: [0.05, 0.04, 0.05], rot: SIDE }))), hexagon)
    // One head for each cylinder, its cover held down by four bolts
    generator.manySoft(iron, [0.35, 0.2, 0.43], cyl.map((x): V => [x, 2.38, z(0.27)]), 0.03)
    generator.manySoft(block, [0.3, 0.16, 0.36], cyl.map((x): V => [x, 2.54, z(0.27)]), 0.05)
    generator.many(bright, cyl.flatMap((x) => both.flatMap((a) => both.map((b): Item => ({ pos: [x + a * 0.11, 2.63, z(0.27 + b * 0.13)], size: [0.045, 0.04, 0.045] })))), hexagon)
    // Fuel rail and a steel line to each injector
    generator.pipe(iron, [[-8.7, 2.12, z(0.56)], [-6.4, 2.12, z(0.56)]], 0.045)
    generator.pipes(bright, cyl.map((x): V[] => [[x, 2.12, z(0.57)], [x, 2.3, z(0.62)], [x, 2.47, z(0.5)]]), 0.018, 0.08)
    generator.many(bright, cyl.map((x) => ({ pos: [x, 2.12, z(0.57)], size: [0.07, 0.07, 0.07] })), hexagon)
    // Steel rails under everything, on rubber feet that take up the shaking
    generator.add(iron, [-7.2, 0.985, z(0.78)], [5.2, 0.1, 0.18])
    generator.add(iron, [-7.2, 0.95, z(0.78)], [5.2, 0.02, 0.28])
    generator.many(rubber, [-8.4, -6.5, -5.8, -4.9].map((x) => ({ pos: [x, 1.07, z(0.78)], size: [0.24, 0.09, 0.24] })), cylinder)
    generator.many(bright, [-8.4, -6.5, -5.8, -4.9].map((x) => ({ pos: [x, 1.14, z(0.78)], size: [0.08, 0.09, 0.08] })), hexagon)
    generator.manySoft(iron, [0.26, 0.06, 0.5], [-8.4, -6.5, -5.8, -4.9].map((x): V => [x, 1.14, z(0.6)]), 0.02)
  }
  // Hot side: a pipe from each cylinder, the turbocharger, and lagging up to the silencer
  generator.pipes(rust, cyl.map((x): V[] => [[x, 2.5, GEN_Z - 0.1], [x, 2.78, GEN_Z - 0.06], [x + 0.14, 2.86, GEN_Z]]), 0.055, 0.1)
  generator.pipe(rust, [[-8.55, 2.86, GEN_Z], [-6.3, 2.86, GEN_Z]], 0.1)
  generator.many(bright, range(6).map((i) => ({ pos: [-8.3 + i * 0.4, 2.86, GEN_Z], size: [0.25, 0.04, 0.25], rot: LYING })), cylinder)
  const snail = ring(0.2, 0.11)
  generator.add(rust, [-6.18, 2.86, GEN_Z], [1, 1, 1], snail, [0, Math.PI / 2, 0])
  generator.add(generator.mat('#9aa4ab', 0.8, 0.4), [-5.98, 2.86, GEN_Z], [1.05, 1.05, 1.05], snail, [0, Math.PI / 2, 0])
  generator.add(iron, [-6.08, 2.86, GEN_Z], [0.3, 0.32, 0.3], cylinder, LYING)
  generator.pipe(wrap, [[-6.18, 3.0, GEN_Z - 0.05], [-6.18, 3.3, GEN_Z - 0.05], [-6.6, 3.5, GEN_Z], [-6.6, 3.72, GEN_Z]], 0.13, 0.16)
  generator.many(bright, [3.62, 3.69].map((y) => ({ pos: [-6.6, y, GEN_Z], size: [0.38, 0.045, 0.38] })), cylinder)
  const can = generator.mat('#9aa4ab', 0.8, 0.4)
  generator.add(can, [-6.6, 4.3, GEN_Z], [0.66, 1.0, 0.66], cylinder)
  for (const [y, flip] of [[4.86, 0], [3.76, Math.PI]] as const) generator.add(can, [-6.6, y, GEN_Z], [1, 1, 1], new THREE.CylinderGeometry(0.14, 0.33, 0.12, 24), [flip, 0, 0])
  generator.many(iron, [3.98, 4.62].map((y) => ({ pos: [-6.6, y, GEN_Z], size: [0.69, 0.06, 0.69] })), cylinder)
  generator.pipe(rust, [[-6.6, 4.9, GEN_Z], [-6.6, 5.28, GEN_Z]], 0.11)
  // The flap on top keeps rain out and is pushed open by the exhaust
  generator.add(rust, [-6.52, 5.34, GEN_Z], [0.27, 0.025, 0.27], cylinder, [0, 0, 0.5])
  // Cold side: air filter, hose to the turbocharger, and charge air back to the engine
  generator.add(generator.mat('#c9cdca', 0.2, 0.45), [-5.75, 3.0, GEN_Z - 0.62], [0.52, 0.72, 0.52], cylinder, LYING)
  generator.many(rubber, both.map((s) => ({ pos: [-5.75 + s * 0.38, 3.0, GEN_Z - 0.62], size: [0.56, 0.07, 0.56], rot: LYING })), cylinder)
  generator.pipe(rubber, [[-5.9, 2.86, GEN_Z], [-5.72, 2.86, GEN_Z], [-5.72, 2.92, GEN_Z - 0.4]], 0.11, 0.12)
  generator.pipe(bright, [[-5.98, 2.62, GEN_Z + 0.12], [-5.98, 2.3, GEN_Z + 0.72], [-6.5, 1.95, GEN_Z + 0.72], [-6.5, 1.95, GEN_Z + 0.45]], 0.075, 0.16)
  // Filters, starter motor, oil cooler, dipstick
  generator.many(generator.mat('#c9cdca', 0.2, 0.45), range(3).map((i) => ({ pos: [-8.2 + i * 0.3, 1.5, GEN_Z + 0.62], size: [0.22, 0.42, 0.22] })), cylinder)
  generator.many(generator.mat('#35506b', 0.1, 0.5), range(3).map((i) => ({ pos: [-8.2 + i * 0.3, 1.5, GEN_Z + 0.62], size: [0.224, 0.13, 0.224] })), cylinder)
  generator.soft(iron, [-7.9, 1.78, GEN_Z + 0.58], [0.95, 0.14, 0.28], 0.03)
  generator.add(rubber, [-6.85, 1.45, GEN_Z + 0.62], [0.28, 0.62, 0.28], cylinder, LYING)
  generator.add(rubber, [-6.78, 1.66, GEN_Z + 0.62], [0.14, 0.4, 0.14], cylinder, LYING)
  generator.many(bright, [-7.13, -6.57].map((x) => ({ pos: [x, 1.45, GEN_Z + 0.62], size: [0.31, 0.04, 0.31], rot: LYING })), cylinder)
  generator.pipe(generator.mat('#8e2f27', 0.1, 0.55), [[-7.0, 1.68, GEN_Z + 0.62], [-7.2, 1.68, GEN_Z + 0.7], [-7.2, 1.05, GEN_Z + 0.9], [-5.9, 1.05, GEN_Z + 0.9]], 0.035, 0.1)
  generator.pipe(bright, [[-7.42, 1.2, GEN_Z + 0.5], [-7.42, 2.06, GEN_Z + 0.6]], 0.015)
  generator.add(generator.mat('#b08a3a', 0, 0.5), [-7.42, 2.1, GEN_Z + 0.6], [0.09, 0.03, 0.09], cylinder)
  generator.face(generator.skin(nameplate('DIESEL ENGINE', [['CYLINDERS', '12'], ['POWER', '1600 kW'], ['SPEED', '1800 RPM'], ['HOURS', '214']]), '#b9bfc2', 0.4, 0.45), [-6.72, 1.98, GEN_Z + 0.505], 0.34, 0.21, FRONT)

  // Flywheel housing, then the machine that makes the electricity
  generator.add(iron, [-6.17, 1.8, GEN_Z], [1.34, 0.16, 1.34], cylinder, LYING)
  generator.many(bright, range(16).map((i) => ({ pos: [-6.07, 1.8 + Math.sin((i * Math.PI) / 8) * 0.61, GEN_Z + Math.cos((i * Math.PI) / 8) * 0.61], size: [0.07, 0.05, 0.07], rot: LYING })), hexagon)
  const body = generator.mat('#7f898f', 0.55, 0.45)
  generator.add(body, [-5.3, 1.8, GEN_Z], [1.3, 1.34, 1.3], cylinder, LYING)
  generator.many(body, range(36).filter((i) => i < 15 || i > 21).map((i) => {
    const a = (i * Math.PI) / 18
    return { pos: [-5.3, 1.8 + Math.cos(a) * 0.68, GEN_Z + Math.sin(a) * 0.68], size: [1.16, 0.1, 0.03], rot: [a, 0, 0] } as Item
  }))
  for (const x of [-5.95, -4.66]) generator.add(iron, [x, 1.8, GEN_Z], [1.48, 0.09, 1.48], cylinder, LYING)
  const grille = generator.cutout(perforated(26, 26, '#59636b'), '#59636b')
  generator.add(generator.mat('#14181b', 0.2, 0.8), [-4.6, 1.8, GEN_Z], [1.2, 0.02, 1.2], cylinder, LYING)
  generator.add(grille, [-4.57, 1.8, GEN_Z], [1.3, 1.3, 1], new THREE.CircleGeometry(0.5, 32), [0, Math.PI / 2, 0])
  generator.add(iron, [-4.52, 1.8, GEN_Z], [0.46, 0.16, 0.46], cylinder, LYING)
  generator.add(bright, [-4.42, 1.8, GEN_Z], [0.2, 0.06, 0.2], cylinder, LYING)
  generator.manySoft(iron, [0.9, 0.3, 0.2], both.map((s): V => [-5.3, 1.24, GEN_Z + s * 0.52]), 0.04)
  generator.add(iron, [-5.75, 2.52, GEN_Z], [0.9, 0.9, 0.9], ring(0.1, 0.03))
  // Terminal box, with the controller that starts and watches the engine
  const boxed = generator.mat('#30383f', 0.4, 0.5)
  generator.soft(boxed, [-5.2, 2.74, GEN_Z], [0.96, 0.54, 0.84], 0.04)
  generator.soft(generator.mat('#c9ced2', 0.35, 0.5), [-5.2, 2.74, GEN_Z + 0.43], [0.88, 0.48, 0.05], 0.02)
  generator.face(generator.device(controllerScreen(), 0.9), [-5.34, 2.8, GEN_Z + 0.46], 0.46, 0.27, FRONT)
  generator.many(generator.mat('#14181b', 0.1, 0.6), range(4).map((i) => ({ pos: [-5.51 + i * 0.115, 2.59, GEN_Z + 0.46], size: [0.07, 0.05, 0.02] })))
  generator.add(generator.mat('#b08a3a', 0, 0.6), [-4.94, 2.64, GEN_Z + 0.46], [0.19, 0.03, 0.19], cylinder, SIDE)
  generator.add(generator.mat('#a5352a', 0.1, 0.45), [-4.94, 2.64, GEN_Z + 0.49], [0.12, 0.07, 0.12], cylinder, SIDE)
  const status = generator.mat('#6ee7a8', 0, 0.5)
  generator.add(status, [-4.94, 2.86, GEN_Z + 0.46], [0.09, 0.03, 0.09], cylinder, SIDE)
  // Wiring from the controller along the engine
  generator.pipe(rubber, [[-5.6, 2.55, GEN_Z + 0.3], [-5.95, 2.4, GEN_Z + 0.5], [-6.3, 2.05, GEN_Z + 0.53], [-8.65, 2.05, GEN_Z + 0.53]], 0.03, 0.15)

  // Fan belt round its pulleys
  const pulleys = [[1.5, 0, 0.52], [2.2, 0.0, 0.32], [1.95, 0.5, 0.22]] as const
  generator.many(iron, pulleys.map(([y, z, d]): Item => ({ pos: [-8.87, y, GEN_Z + z], size: [d, 0.1, d], rot: LYING })), cylinder)
  generator.many(bright, pulleys.map(([y, z, d]): Item => ({ pos: [-8.93, y, GEN_Z + z], size: [d * 0.4, 0.04, d * 0.4], rot: LYING })), cylinder)
  generator.pipes(rubber, [[[-8.87, 1.5, GEN_Z - 0.26], [-8.87, 2.2, GEN_Z - 0.16], [-8.87, 2.36, GEN_Z], [-8.87, 2.05, GEN_Z + 0.56], [-8.87, 1.88, GEN_Z + 0.58], [-8.87, 1.28, GEN_Z + 0.16], [-8.87, 1.24, GEN_Z - 0.1], [-8.87, 1.5, GEN_Z - 0.26]]], 0.025, 0.1)
  generator.add(generator.mat('#9aa4ab', 0.8, 0.4), [-8.66, 1.95, GEN_Z + 0.5], [0.28, 0.3, 0.28], cylinder, LYING)
  // Coolant hoses between the engine and the radiator, held by clamps
  const hoses: V[][] = [[[-8.7, 2.35, GEN_Z + 0.3], [-9.05, 2.78, GEN_Z + 0.55], [-9.5, 2.78, GEN_Z + 0.6]], [[-8.7, 1.35, GEN_Z - 0.3], [-9.05, 1.2, GEN_Z - 0.55], [-9.5, 1.2, GEN_Z - 0.6]]]
  for (const h of hoses) generator.pipe(rubber, h, 0.09, 0.2)
  generator.many(bright, hoses.map(([, , [x, y, z]]) => ({ pos: [x + 0.14, y, z], size: [0.2, 0.05, 0.2], rot: LYING })), cylinder)
  // Radiator: a finned core between two tanks, with a guard round the engine's fan
  generator.add(generator.mat('#23282c', 0.4, 0.7), [-9.68, 1.95, GEN_Z], [0.1, 1.7, 1.75])
  generator.many(generator.mat('#6a747b', 0.7, 0.45), range(44).map((i): Item => ({ pos: [-9.62, 1.95, GEN_Z - 0.86 + i * 0.04], size: [0.05, 1.66, 0.012] })))
  for (const s of both) {
    generator.soft(iron, [-9.63, 1.95, GEN_Z + s * 0.95], [0.36, 2.1, 0.12], 0.03)
    generator.soft(iron, [-9.63, 1.95 + s * 0.96, GEN_Z], [0.42, 0.22, 2.02], 0.05)
  }
  generator.add(bright, [-9.63, 3.06, GEN_Z - 0.4], [0.2, 0.09, 0.2], cylinder)
  generator.face(generator.skin(ventTexture(22, 22, '#59636b'), '#59636b', 0.5, 0.5), [-9.75, 1.95, GEN_Z], 1.78, 1.7, [0, -Math.PI / 2, 0])
  generator.add(iron, [-9.3, 1.95, GEN_Z], [1, 1, 1], new THREE.CylinderGeometry(0.88, 0.9, 0.3, 36, 1, true), LYING)
  iron.side = THREE.DoubleSide
  generator.many(bright, [0.3, 0.5, 0.7, 0.86].map((r) => ({ pos: [-9.1, 1.95, GEN_Z], size: [r, r, r], rot: [0, Math.PI / 2, 0] })), ring(1, 0.012))
  generator.many(bright, range(4).map((i) => ({ pos: [-9.1, 1.95, GEN_Z], size: [0.016, 1.74, 0.016], rot: [(i * Math.PI) / 4, 0, 0] })))
  const engineFan = new THREE.Group()
  engineFan.position.set(-9.3, 1.95, GEN_Z)
  for (const i of range(7)) {
    const arm = new THREE.Group()
    arm.rotation.x = (i / 7) * Math.PI * 2
    const blade = generator.soft(generator.mat('#3a4147', 0.3, 0.5), [0, 0.46, 0], [0.035, 0.7, 0.34], 0.015)
    blade.rotation.y = 0.6
    arm.add(blade)
    engineFan.add(arm)
  }
  engineFan.add(generator.add(bright, [0, 0, 0], [0.28, 0.16, 0.28], cylinder, LYING))
  generator.group.add(engineFan)

  // ── Transfer switch, doors open
  const tx = -0.6
  const transfer = part('transfer', [0, 0, 0.6], [tx, 4.5, 0.7])
  const shell = transfer.mat(case_, 0.35, 0.5)
  const inner = transfer.mat('#8d9599', 0.5, 0.5)
  const black = transfer.mat('#1d2226', 0.1, 0.55)
  const zinc = transfer.mat('#c3cacf', 0.9, 0.3)
  for (const s of both) transfer.add(shell, [tx + s * 1.05, 2.15, 0], [0.08, 3.94, 1.5])
  transfer.add(shell, [tx, 2.15, -0.72], [2.1, 3.94, 0.06])
  for (const y of [0.22, 4.1]) transfer.add(shell, [tx, y, 0], [2.18, 0.1, 1.5])
  transfer.add(black, [tx, 0.14, 0], [2.06, 0.1, 1.4])
  // Steel plate that everything is screwed to
  transfer.add(inner, [tx, 2.15, -0.64], [1.94, 3.7, 0.05])
  transfer.many(zinc, both.flatMap((a) => range(6).map((i): Item => ({ pos: [tx + a * 0.9, 0.5 + i * 0.66, -0.61], size: [0.06, 0.03, 0.06], rot: SIDE }))), hexagon)
  const bar = transfer.mat('#c98055', 0.75, 0.35)
  const ceramic = transfer.mat('#6b4334', 0.1, 0.35)
  const stub = insulator(3)
  // Three phases from the grid on the left, three from the generator on the right, the hall below
  const lanes = [-0.17, 0, 0.17]
  for (const s of both) {
    const sx = tx + s * 0.58
    transfer.manySoft(bar, [0.1, 1.05, 0.06], lanes.map((l): V => [sx + l, 3.45, -0.32]), 0.01)
    transfer.many(ceramic, [3.25, 3.72].flatMap((y) => lanes.map((l): Item => ({ pos: [sx + l, y, -0.6], size: [0.13, 0.25, 0.13], rot: SIDE }))), stub)
    transfer.many(zinc, [3.1, 3.25, 3.72].flatMap((y) => lanes.map((l): Item => ({ pos: [sx + l, y, -0.28], size: [0.06, 0.04, 0.06], rot: SIDE }))), hexagon)
    // Contact block: a pair of jaws for each phase, and plates that put out the spark between them
    transfer.soft(black, [sx, 2.84, -0.42], [0.66, 0.34, 0.34], 0.03)
    transfer.many(black, [-0.27, -0.085, 0.085, 0.27].map((l) => ({ pos: [sx + l, 2.82, -0.2], size: [0.025, 0.36, 0.28] })))
    transfer.many(bar, lanes.flatMap((l) => both.map((j): Item => ({ pos: [sx + l + j * 0.045, 2.74, -0.19], size: [0.018, 0.22, 0.14] }))))
    transfer.many(zinc, lanes.flatMap((l) => range(5).map((i): Item => ({ pos: [sx + l, 2.9 + i * 0.022, -0.18], size: [0.12, 0.008, 0.2] }))))
    transfer.face(transfer.skin(labelTexture([s < 0 ? 'GRID' : 'GENERATOR'], '#0c1216', '#d5dade', 256, 64, 34), '#0c1216'), [tx + s * 0.5, 3.97, 0.757], 0.92, 0.19, FRONT)
    // Cables drop from the conduit onto the bars
    PHASES.forEach((ink, i) => transfer.pipe(transfer.mat(ink, 0, 0.6), [[tx + s * 0.62 + (i - 1) * 0.06, 4.06, -0.3], [sx + lanes[i], 3.98, -0.28], [sx + lanes[i], 3.82, -0.27]], 0.04, 0.05))
  }
  transfer.manySoft(bar, [0.1, 1.0, 0.06], lanes.map((l): V => [tx + l, 1.1, -0.32]), 0.01)
  transfer.many(ceramic, [0.8, 1.35].flatMap((y) => lanes.map((l): Item => ({ pos: [tx + l, y, -0.6], size: [0.13, 0.25, 0.13], rot: SIDE }))), stub)
  transfer.many(zinc, [0.72, 0.84, 1.35].flatMap((y) => lanes.map((l): Item => ({ pos: [tx + l, y, -0.28], size: [0.06, 0.04, 0.06], rot: SIDE }))), hexagon)
  PHASES.forEach((ink, i) => transfer.pipe(transfer.mat(ink, 0, 0.6), [[tx + lanes[i], 0.68, -0.26], [tx + lanes[i], 0.5, -0.12], [tx + (i - 1) * 0.07, 0.36, 0.2]], 0.045, 0.1))
  // The arm: three blades on one insulated bar, so all three phases move together
  transfer.soft(black, [tx, 1.55, -0.38], [0.74, 0.3, 0.3], 0.03)
  const arm = new THREE.Group()
  arm.position.set(tx, 1.55, -0.18)
  arm.add(transfer.manySoft(bar, [0.07, 1.3, 0.05], lanes.map((l): V => [l, 0.6, 0]), 0.01))
  arm.add(transfer.add(zinc, [0, 0, 0.02], [0.16, 0.14, 0.16], cylinder, SIDE))
  arm.add(transfer.soft(transfer.mat('#a5352a', 0.1, 0.5), [0, 0.72, 0.06], [0.56, 0.2, 0.13], 0.04))
  arm.add(transfer.many(zinc, lanes.map((l) => ({ pos: [l, 0.72, 0.135], size: [0.06, 0.03, 0.06], rot: SIDE })), hexagon))
  arm.rotation.z = 0.46
  transfer.group.add(arm)
  // The controls on the left wall side: relays and terminals
  const duct = transfer.mat('#767d82', 0, 0.7)
  for (const x of [-0.84, 0.84]) {
    transfer.add(duct, [tx + x, 1.45, -0.56], [0.13, 1.9, 0.13])
    transfer.many(black, range(26).map((i) => ({ pos: [tx + x, 0.56 + i * 0.072, -0.494], size: [0.132, 0.016, 0.004] })))
  }
  transfer.manySoft(black, [0.11, 0.24, 0.2], range(3).map((i): V => [tx + 0.5 + i * 0.125, 1.72, -0.5]), 0.015)
  transfer.many(transfer.mat('#b08a3a', 0, 0.5), range(3).map((i) => ({ pos: [tx + 0.5 + i * 0.125, 1.76, -0.396], size: [0.05, 0.07, 0.01] })))
  terminals(transfer, tx + 0.55, 1.3, -0.6, 7, 0.5)
  terminals(transfer, tx - 0.55, 1.3, -0.6, 7, 0.5)
  transfer.manySoft(black, [0.11, 0.24, 0.2], range(3).map((i): V => [tx - 0.62 + i * 0.125, 1.72, -0.5]), 0.015)
  // Two doors, swung right back
  for (const s of both) {
    const door = new THREE.Group()
    door.position.set(tx + s * 1.08, 2.15, 0.76)
    door.rotation.y = s * 1.95
    const leaf = (mesh: THREE.Object3D) => door.add(mesh)
    const mid = -s * 0.52
    leaf(transfer.soft(shell, [mid, 0, 0.025], [1.04, 3.84, 0.05], 0.015))
    leaf(transfer.add(inner, [mid, 0, -0.012], [0.86, 3.6, 0.03]))
    leaf(transfer.many(inner, range(3).map((i) => ({ pos: [mid, -1.2 + i * 1.2, -0.035], size: [0.86, 0.06, 0.04] }))))
    leaf(transfer.many(zinc, range(3).map((i) => ({ pos: [0, -1.5 + i * 1.5, 0], size: [0.06, 0.22, 0.06] })), cylinder))
    if (s < 0) {
      // Behind the door's screen: its wiring. On the outside: the screen and a selector
      leaf(transfer.soft(black, [mid, 0.75, -0.08], [0.56, 0.4, 0.12], 0.02))
      leaf(transfer.pipe(transfer.mat('#35506b', 0, 0.6), [[mid, 0.56, -0.08], [mid, 0.2, -0.06], [0.06, 0.1, -0.05]], 0.03, 0.1))
      leaf(transfer.face(transfer.device(controllerScreen(), 0.9), [mid, 0.75, 0.056], 0.56, 0.34, FRONT))
    } else {
      const sheet = transfer.skin(nameplate('TRANSFER SWITCH', [['VOLTAGE', '480 V'], ['CURRENT', '2000 A'], ['POLES', '3'], ['TESTED', 'MONTHLY']]), '#b9bfc2', 0.3, 0.5)
      leaf(transfer.face(sheet, [mid, 0.75, -0.03], 0.6, 0.38, [0, Math.PI, 0]))
    }
    leaf(transfer.soft(black, [-s * 0.95, -0.1, 0.07], [0.06, 0.36, 0.06], 0.02))
    transfer.group.add(door)
  }

  // ── UPS: a stack of power modules
  const ux = 3
  const ups = part('ups', [0, 0, 0], [ux, 4.5, 0.7])
  const cabinet = ups.mat('#2a3137', 0.4, 0.5)
  const trim = ups.mat('#14181b', 0.2, 0.6)
  for (const s of both) ups.soft(cabinet, [ux + s * 1.05, 2.15, 0], [0.1, 3.9, 1.5], 0.03)
  ups.add(cabinet, [ux, 2.15, -0.05], [2.02, 3.88, 1.36])
  ups.soft(cabinet, [ux, 4.1, 0], [2.2, 0.1, 1.5], 0.03)
  ups.add(trim, [ux, 0.15, 0], [2.1, 0.12, 1.4])
  // Slots with a power module in each; it slides out on its handles
  const drawers = range(5).map((i) => 0.68 + i * 0.5)
  ups.many(trim, drawers.map((y) => ({ pos: [ux, y, 0.645], size: [1.98, 0.48, 0.03] })))
  ups.manySoft(ups.mat('#6f777d', 0.6, 0.42), [1.9, 0.44, 0.12], drawers.map((y): V => [ux, y, 0.7]), 0.02)
  drawers.forEach((y, i) => ups.face(ups.skin(moduleFace(5 - i), '#6f777d', 0.4, 0.45), [ux, y, 0.764], 1.86, 0.41, FRONT))
  ups.pipes(ups.mat('#c3cacf', 0.9, 0.3), drawers.flatMap((y) => both.map((s): V[] => [[ux + s * 0.85, y - 0.14, 0.76], [ux + s * 0.85, y - 0.14, 0.87], [ux + s * 0.85, y + 0.14, 0.87], [ux + s * 0.85, y + 0.14, 0.76]])), 0.02, 0.04)
  ups.many(ups.mat('#c3cacf', 0.9, 0.3), drawers.flatMap((y) => both.flatMap((a) => both.map((b): Item => ({ pos: [ux + a * 0.93, y + b * 0.18, 0.766], size: [0.04, 0.02, 0.04], rot: SIDE })))), hexagon)
  const modules = ups.mat('#6ee7a8', 0, 0.5)
  ups.many(modules, drawers.map((y) => ({ pos: [ux + 0.72, y + 0.05, 0.77], size: [0.07, 0.02, 0.07], rot: SIDE })), cylinder)
  // Head: a touch screen in a bezel, beside the breakers and the emergency button
  ups.soft(ups.mat('#39424a', 0.4, 0.5), [ux, 3.53, 0.69], [2.0, 1.02, 0.1], 0.03)
  ups.soft(trim, [ux - 0.28, 3.55, 0.745], [1.28, 0.74, 0.04], 0.03)
  const screen = (draining: boolean) => {
    const map = upsScreen(draining)
    const m = ups.skin(map, '#071620', 0, 0.35)
    m.emissive.set('#ffffff')
    m.emissiveIntensity = m.userData.shines = 0.75
    return ups.face(m, [ux - 0.28, 3.55, 0.768], 1.2, 0.62, FRONT)
  }
  ups.soft(trim, [ux + 0.7, 3.72, 0.75], [0.42, 0.34, 0.06], 0.02)
  ups.many(ups.mat('#d5dade', 0, 0.5), range(3).map((i) => ({ pos: [ux + 0.58 + i * 0.12, 3.74, 0.79], size: [0.05, 0.14, 0.05], rot: [0.3, 0, 0] })))
  ups.add(ups.mat('#b08a3a', 0, 0.6), [ux + 0.7, 3.3, 0.745], [0.27, 0.03, 0.27], cylinder, SIDE)
  ups.add(ups.mat('#a5352a', 0.1, 0.45), [ux + 0.7, 3.3, 0.78], [0.17, 0.08, 0.17], cylinder, SIDE)
  // Extractor fans on the roof
  for (const x of [-0.5, 0.5]) {
    ups.add(trim, [ux + x, 4.17, 0.2], [0.72, 0.05, 0.72], cylinder)
    ups.many(ups.mat('#aab3ba', 0.8, 0.38), [0.12, 0.22, 0.32].map((r) => ({ pos: [ux + x, 4.2, 0.2], size: [r, r, r], rot: SIDE })), ring(1, 0.035))
  }
  // Machines this strong carry a warning, and cabinets have seams and a lock
  const warn = (p: PartKit, pos: V, rot: V = [0, 0, 0]) => {
    const m = p.skin(hazardSticker(), '#e8b62c', 0, 0.5)
    m.transparent = true
    m.depthWrite = false
    p.face(m, pos, 0.34, 0.3, rot)
  }
  const flank = (p: PartKit, x: number, d: number, seam: string) => {
    for (const y of [0.45, 3.75]) p.add(p.mat(seam, 0.2, 0.7), [x + 0.002, y, 0], [0.01, 0.025, d - 0.1])
    p.many(p.mat(seam, 0.2, 0.7), range(9).map((i) => ({ pos: [x + 0.002, 0.8 + i * 0.11, 0], size: [0.01, 0.045, d * 0.6] })))
    warn(p, [x + 0.012, 3.2, 0], [0, Math.PI / 2, 0])
  }
  flank(transfer, tx + 1.09, 1.5, '#39434a')
  flank(ups, ux + 1.1, 1.5, '#12161a')
  const normal = screen(false)
  const discharging = screen(true)

  // ── Batteries on open shelves
  const bx = 5.9
  const batteries = part('batteries', [0.4, 0, 0], [bx, 4.5, 0.7])
  const frame = batteries.mat('#59636b', 0.6, 0.45)
  const lead = batteries.mat('#c3cacf', 0.9, 0.3)
  const link = batteries.mat(COPPER, 0.9, 0.32)
  for (const a of both) for (const b of both) {
    batteries.add(frame, [bx + a * 1.15, 2.1, b * 0.7], [0.09, 4, 0.09])
    batteries.add(batteries.mat('#39424a', 0.5, 0.5), [bx + a * 1.15, 0.13, b * 0.7], [0.24, 0.05, 0.24])
  }
  const shelves = range(5).map((i) => 0.4 + i * 0.75)
  batteries.many(frame, shelves.flatMap((y): Item[] => [{ pos: [bx, y, 0], size: [2.3, 0.05, 1.45] }, { pos: [bx, y + 0.02, 0.71], size: [2.3, 0.11, 0.03] }, { pos: [bx, y + 0.02, -0.71], size: [2.3, 0.11, 0.03] }]))
  batteries.many(lead, shelves.flatMap((y) => both.flatMap((a) => both.map((b): Item => ({ pos: [bx + a * 1.15, y + 0.02 + b * 0.03, 0.75], size: [0.04, 0.02, 0.04], rot: SIDE })))), hexagon)
  // Cross braces at the back and sides
  const brace = (pos: V, size: V, rot: V): Item => ({ pos, size, rot })
  batteries.many(frame, both.flatMap((s): Item[] => [brace([bx, 2.1, -0.74], [0.05, 4.3, 0.02], [0, 0, s * 0.52]), brace([bx + s * 1.18, 2.1, 0], [0.02, 4.1, 0.05], [0.33, 0, 0]), brace([bx + s * 1.18, 2.1, 0], [0.02, 4.1, 0.05], [-0.33, 0, 0])]))
  const cells = shelves.flatMap((y) => range(4).map((i): V => [bx - 0.81 + i * 0.54, y + 0.24, 0.08]))
  batteries.manySoft(batteries.mat('#2a2e33', 0.1, 0.6), [0.48, 0.38, 1.1], cells, 0.03)
  batteries.manySoft(batteries.mat('#363b41', 0.1, 0.55), [0.5, 0.05, 1.12], cells.map(([x, y, z]): V => [x, y + 0.19, z]), 0.02)
  const sticker = batteries.skin(batteryFace(), '#2b2f33', 0, 0.55)
  batteries.many(sticker, cells.map(([x, y]) => ({ pos: [x, y - 0.01, 0.632], size: [0.43, 0.34, 1] })), new THREE.PlaneGeometry(1, 1)).castShadow = false
  // Lead posts with a red and a black cap, joined in a row by copper links
  for (const [s, ink] of [[-1, '#a5352a'], [1, '#1b1f22']] as const) {
    batteries.many(batteries.mat(ink, 0.1, 0.5), cells.map(([x, y]) => ({ pos: [x + s * 0.15, y + 0.23, 0.46], size: [0.13, 0.05, 0.13] })), cylinder)
    batteries.many(lead, cells.map(([x, y]) => ({ pos: [x + s * 0.15, y + 0.275, 0.46], size: [0.07, 0.05, 0.07] })), hexagon)
  }
  batteries.many(link, cells.filter((_, i) => i % 4 < 3).map(([x, y]) => ({ pos: [x + 0.27, y + 0.258, 0.46], size: [0.34, 0.02, 0.09] })))
  // Each shelf is one more stretch of the same long row
  batteries.pipes(batteries.mat('#8e2f27', 0.1, 0.55), shelves.slice(0, 4).map((y, i): V[] => {
    const x = bx + (i % 2 ? -1 : 1) * 1.04
    return [[x - (i % 2 ? -0.1 : 0.1), y + 0.5, 0.46], [x, y + 0.5, 0.56], [x, y + 1.2, 0.56], [x - (i % 2 ? -0.1 : 0.1), y + 1.24, 0.46]]
  }), 0.032, 0.08)
  // A sensor on every battery, wired to the box that looks for a weak one
  batteries.manySoft(batteries.mat('#d5dade', 0.1, 0.5), [0.13, 0.04, 0.15], cells.map(([x, y]): V => [x, y + 0.235, 0.2]), 0.01)
  batteries.pipes(batteries.mat('#35506b', 0, 0.6), shelves.map((y): V[] => [[bx - 0.85, y + 0.5, 0.2], [bx + 0.85, y + 0.5, 0.2], [bx + 1.12, y + 0.5, 0.2], [bx + 1.12, 4.12, 0.2]]), 0.013, 0.05)
  batteries.soft(batteries.mat(case_, 0.35, 0.5), [bx + 0.72, 4.25, 0.1], [0.8, 0.36, 0.6], 0.03)
  batteries.face(batteries.skin(labelTexture(['BATTERY', 'MONITOR'], '#14202a', '#a9d5e6', 256, 128, 42), '#14202a'), [bx + 0.72, 4.26, 0.405], 0.46, 0.23, FRONT)
  batteries.soft(batteries.mat(case_, 0.35, 0.5), [bx - 0.72, 4.25, 0.1], [0.72, 0.36, 0.6], 0.03)
  batteries.add(batteries.mat('#b08a3a', 0, 0.6), [bx - 0.72, 4.25, 0.41], [0.24, 0.24, 0.03])
  batteries.soft(batteries.mat('#a5352a', 0.1, 0.5), [bx - 0.72, 4.25, 0.45], [0.06, 0.22, 0.07], 0.02)
  const charge = batteries.mat('#6ee7a8', 0, 0.5)
  batteries.many(charge, cells.map(([x, y]) => ({ pos: [x, y + 0.235, 0.29], size: [0.07, 0.045, 0.035] })))
  batteries.many(charge, cells.map(([x, y]) => ({ pos: [x + 0.14, y + 0.11, 0.636], size: [0.11, 0.035, 0.012] })))

  // ── Output panel
  const ox = 8.7
  const panel = part('panel', [0.9, 0, 0], [ox, 4.5, 0.7])
  const grey = panel.mat(case_, 0.35, 0.5)
  const molded = panel.mat('#1b2024', 0.1, 0.5)
  const steelish = panel.mat('#c3cacf', 0.9, 0.3)
  panel.soft(grey, [ox, 2.15, 0], [1.8, 3.94, 1.2], 0.04)
  panel.add(molded, [ox, 0.14, 0], [1.7, 0.1, 1.1])
  // Inner door behind a raised frame, with a name for every breaker
  panel.face(panel.skin(panelFace(), '#b4babd', 0.25, 0.5), [ox, 1.9, 0.604], 1.56, 3.19, FRONT)
  for (const s of both) {
    panel.soft(grey, [ox + s * 0.82, 1.9, 0.63], [0.1, 3.32, 0.08], 0.02)
    panel.soft(grey, [ox, 1.9 + s * 1.62, 0.63], [1.74, 0.1, 0.08], 0.02)
  }
  // One big breaker for everything, twelve for the cables to the hall. 900 pixels of print are 3.19 high
  const line6 = range(6).map((i) => 1.9 + 1.595 - ((345 + i * 92 + 32) / 900) * 3.19)
  const spots = line6.flatMap((y) => both.map((s): V => [ox + s * 0.35, y, 0.65]))
  panel.soft(molded, [ox, 2.95, 0.68], [0.62, 0.66, 0.18], 0.03)
  panel.soft(panel.mat('#2f363b', 0.1, 0.45), [ox, 2.95, 0.775], [0.44, 0.34, 0.04], 0.02)
  panel.soft(panel.mat('#d5dade', 0.1, 0.5), [ox, 3.0, 0.83], [0.13, 0.17, 0.12], 0.02)
  panel.many(steelish, both.flatMap((b) => range(3).map((i): Item => ({ pos: [ox - 0.2 + i * 0.2, 2.95 + b * 0.26, 0.775], size: [0.08, 0.03, 0.08], rot: SIDE }))), hexagon)
  for (const [i, t] of (['480 V', '742 A'] as const).entries()) {
    const m = panel.skin(labelTexture([t], '#0b1a14', '#8fe0b4', 192, 96, 48), '#0b1a14')
    panel.soft(molded, [ox + (i ? 0.56 : -0.56), 3.05, 0.64], [0.36, 0.24, 0.08], 0.02)
    panel.face(m, [ox + (i ? 0.56 : -0.56), 3.05, 0.683], 0.29, 0.145, FRONT)
  }
  panel.manySoft(molded, [0.56, 0.16, 0.13], spots, 0.02)
  panel.many(panel.mat('#33393e', 0.1, 0.5), spots.flatMap(([x, y, z]) => both.map((s): Item => ({ pos: [x + s * 0.09, y, z + 0.067], size: [0.008, 0.16, 0.006] }))))
  panel.manySoft(panel.mat('#d5dade', 0.1, 0.5), [0.1, 0.06, 0.09], spots.map(([x, y, z]): V => [x + 0.03, y, z + 0.09]), 0.01)
  panel.many(panel.mat('#6ee7a8', 0, 0.5), spots.slice(0, 10).map(([x, y, z]) => ({ pos: [x - 0.21, y, z + 0.068], size: [0.035, 0.035, 0.008] })))
  panel.many(steelish, spots.flatMap(([x, y, z]) => both.map((s): Item => ({ pos: [x + s * 0.25, y, z + 0.068], size: [0.035, 0.012, 0.035], rot: SIDE }))), hexagon)
  panel.soft(molded, [ox + 0.82, 1.9, 0.69], [0.05, 0.36, 0.06], 0.02)
  panel.face(panel.skin(labelTexture(['TO THE HALL'], '#141a1f', '#d5dade', 320, 80, 38), '#141a1f'), [ox, 3.81, 0.612], 1.3, 0.28, FRONT)

  flank(panel, ox + 0.9, 1.2, '#39434a')
  warn(panel, [ox, 3.36, 0.61])
  // ── Conduits, and what runs along them
  const RUN = {
    grid: [[-6.3, 1.8, GRID_Z], [-5.2, 1.8, GRID_Z], [-5.2, HIGH, GRID_Z], [tx - 0.62, HIGH, GRID_Z], [tx - 0.62, HIGH, -0.3], [tx - 0.62, 3.9, -0.3]],
    gen: [[-5.3, 2.95, GEN_Z], [-5.3, HIGH, GEN_Z], [tx + 0.62, HIGH, GEN_Z], [tx + 0.62, HIGH, -0.3], [tx + 0.62, 3.9, -0.3]],
    ups: [[tx, 0.42, 0.1], [tx, 0.42, 1.95], [ux - 0.5, 0.42, 1.95], [ux - 0.5, 0.42, 0.7]],
    out: [[ux + 0.6, 4.1, -0.3], [ux + 0.6, HIGH, -0.3], [ox - 0.4, HIGH, -0.3], [ox - 0.4, 4.1, -0.3]],
    hall: [[ox + 0.4, 4.1, -0.3], [ox + 0.4, HIGH, -0.3], [ox + 3, HIGH, -0.3]],
    link: [[ux + 1.1, 1.6, -0.3], [bx - 1.1, 1.6, -0.3]],
  } satisfies Record<string, V[]>
  const steel = (p: PartKit) => p.mat('#aab3ba', 0.8, 0.38)
  utility.pipe(steel(utility), RUN.grid, 0.12, 0.35)
  generator.pipe(steel(generator), RUN.gen, 0.12, 0.35)
  transfer.pipe(steel(transfer), RUN.ups, 0.12, 0.3)
  ups.pipe(steel(ups), RUN.out, 0.12, 0.35)
  panel.pipe(steel(panel), RUN.hall, 0.12, 0.35)
  batteries.pipe(batteries.mat('#8e2f27', 0.1, 0.55), RUN.link, 0.09)

  couplings(utility, [{ pos: [-5.9, 1.8, GRID_Z], along: 'x' }, { pos: [-5.2, 3.6, GRID_Z], along: 'y' }, { pos: [-3.4, HIGH, GRID_Z], along: 'x' }, { pos: [tx - 0.62, 4.3, -0.3], along: 'y' }])
  couplings(generator, [{ pos: [-5.3, 3.12, GEN_Z], along: 'y' }, { pos: [-5.3, 4.6, GEN_Z], along: 'y' }, { pos: [-2.8, HIGH, GEN_Z], along: 'x' }, { pos: [tx + 0.62, 4.3, -0.3], along: 'y' }])
  couplings(transfer, [{ pos: [tx, 0.42, 1.0], along: 'z' }, { pos: [1, 0.42, 1.95], along: 'x' }, { pos: [ux - 0.5, 0.42, 0.95], along: 'z' }])
  couplings(ups, [{ pos: [ux + 0.6, 4.3, -0.3], along: 'y' }, { pos: [5.7, HIGH, -0.3], along: 'x' }])
  couplings(panel, [{ pos: [ox - 0.4, 4.3, -0.3], along: 'y' }, { pos: [ox + 0.4, 4.3, -0.3], along: 'y' }, { pos: [ox + 1.9, HIGH, -0.3], along: 'x' }])

  const flows: FlowPath[] = []
  const flow = (name: Flow, color: string, count: number, ...pts: (() => THREE.Vector3)[]) => flows.push({ flow: name, color: [color, color], count, size: 0.2, points: path(...pts) })
  const along = (p: PartKit, pts: V[]) => pts.map(([x, y, z]) => at(p, x, y + 0.12, z + 0.2))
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
    },
    update: ({ dt, flows: moving, faults }) => {
      const running = moving.includes('genset')
      // The engine turns before it takes the load
      if (running || (faults.includes('grid') && moving.includes('battery') && !faults.includes('start'))) engineFan.rotation.x += dt * (running ? 16 : 7)
      arm.rotation.z = THREE.MathUtils.damp(arm.rotation.z, running ? -0.46 : 0.46, 5, dt || 1)
      const draining = moving.includes('battery')
      normal.visible = !draining
      discharging.visible = draining
      lamp(modules, draining ? '#ffb02e' : '#6ee7a8')
      lamp(charge, draining ? '#ffb02e' : '#6ee7a8')
      lamp(status, running ? '#6ee7a8' : faults.includes('start') ? '#ff4a2e' : null)
    },
    views: {
      whole: { pos: [5.2, 12.6, 25], target: [-0.2, 2.2, 0] },
      transfer: { pos: [1.3, 4.5, 6.6], target: [tx, 2.4, 0] },
      generator: { pos: [-3.9, 5.2, 9.6], target: [-6.9, 2.3, 1.6] },
      inside: { pos: [6.2, 4.6, 9.6], target: [4.6, 2.3, 0] },
      // The dead transformer behind the batteries that took over, and the engine in front of the batteries that run out
      batteries: { pos: [11.2, 6, 11], target: [1.6, 2, -0.6] },
      start: { pos: [-12.4, 6, 11.4], target: [-2.6, 1.9, 0.6] },
    },
  }
}

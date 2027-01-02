// Three rows of racks, front to front and back to back, with either aisle closed in.
// 1 unit = 60 cm, one floor tile. Simplified.
import * as THREE from 'three'
import { at, blower, hallMachine, labelTexture, maker, path, range, v, ventTexture } from './kit'
import type { Exhibit, FlowPath, Item, Part, PartKit, V } from './kit'
import type { Flow } from './content'
import { rackSide, serverFace, serverRear } from '@/game3d/textures'

const both = [-1, 1]
const FLOOR = 1
const RACK_H = 3.4
const RACK_D = 1.8
const TOP = FLOOR + RACK_H
const CEILING = TOP + 1.7
const COLS = 5
const xs = range(COLS).map((i) => -1.6 + i * 1.02)
const [X0, X1] = [xs[0] - 0.51, xs[COLS - 1] + 0.51]
/** Rows, and which way their fronts face. The first two share a cold aisle, the last two a hot one */
const ROWS = [{ z: -3.7, front: 1 }, { z: 0, front: -1 }, { z: 3.7, front: 1 }]
export const COLD_Z = -1.85
export const HOT_Z = 1.85
const AISLE_W = 1.9

export function buildAisle(): Exhibit {
  const root = new THREE.Group()
  const parts: Part[] = []
  const part = maker(root, parts)

  const floor = part('floor', [0, 0, 0], [2.9, FLOOR + 0.1, -1.85])
  const tileZ = range(12).map((i) => -5.4 + i * 1.0)
  // Perforated tiles only where racks breathe in
  const cold = (z: number) => Math.abs(z - COLD_Z) < 0.75 || Math.abs(z - 5.3) < 0.75
  const tiles = range(10).flatMap((i) => tileZ.map((z): V => [-5.2 + i * 1.02, FLOOR - 0.05, z]))
  const vented = tiles.filter(([x, , z]) => cold(z) && x > X0 && x < X1)
  floor.manySoft(floor.mat('#767f87', 0.15, 0.7), [1.0, 0.09, 0.98], tiles.filter((t) => !vented.includes(t)), 0.01)
  const vent = floor.skin(ventTexture(12, 12, '#b9c2c8'), '#b9c2c8', 0.4, 0.5)
  for (const [x, , z] of vented) floor.face(vent, [x, FLOOR - 0.005, z], 0.99, 0.97)
  floor.many(floor.mat('#8b959d', 0.7, 0.4), range(6).flatMap((i) => range(7).map((k): Item => ({ pos: [-5.7 + i * 2.04, FLOOR / 2 - 0.05, -5.9 + k * 2], size: [0.07, FLOOR - 0.1, 0.07] }))))
  floor.many(floor.mat('#3f5566', 0.1, 0.8), [{ pos: [0, 0.01, 0], size: [10.4, 0.02, 12] }])

  // ── Racks: server fronts one way, cables the other, and some spaces left empty
  const racks = part('racks', [0, 0, 0], [1.2, TOP + 0.1, 0])
  const blanks = part('blanks', [0, 0, 0], [2.0, FLOOR + 2.4, 4.75])
  const spots = ROWS.flatMap((r) => xs.map((x, i) => ({ ...r, x, gap: (i * 2 + (r.z > 0 ? 1 : 0)) % 4 })))
  racks.many(racks.mat('#2b3035', 0.5, 0.5), spots.flatMap(({ x, z }) => [
    ...both.map((s): Item => ({ pos: [x + s * 0.485, FLOOR + RACK_H / 2, z], size: [0.03, RACK_H, RACK_D] })),
    { pos: [x, TOP - 0.03, z], size: [1, 0.06, RACK_D] } as Item, { pos: [x, FLOOR + 0.05, z], size: [1, 0.1, RACK_D] } as Item]))
  const slot = (n: number) => FLOOR + 0.3 + n * 0.27
  const filled = spots.flatMap((s) => range(11).filter((n) => n < 5 + s.gap || n > 6 + s.gap).map((n) => ({ ...s, y: slot(n) })))
  const empty = spots.flatMap((s) => [5 + s.gap, 6 + s.gap].filter((n) => n < 11).map((n) => ({ ...s, y: slot(n) })))
  racks.many(racks.mat('#5c666e', 0.65, 0.45), filled.map(({ x, y, z }) => ({ pos: [x, y, z], size: [0.88, 0.25, RACK_D - 0.2] })))
  racks.many(racks.mat('#15191c', 0.3, 0.6), filled.map(({ x, y, z, front }) => ({ pos: [x, y, z + front * (RACK_D / 2 - 0.08)], size: [0.9, 0.24, 0.06] })))
  const plane = new THREE.PlaneGeometry(1, 1)
  for (const [maps, s, inset] of [[serverFace(12), 1, 0.045], [serverRear(), -1, 0.095]] as const) {
    racks.many(racks.device(maps), filled.map(({ x, y, z, front }) => ({ pos: [x, y, z + s * front * (RACK_D / 2 - inset)], size: [0.9, 0.24, 1], rot: [0, s * front > 0 ? 0 : Math.PI, 0] })), plane)
  }
  // Panels on the sides that show, at both ends of each row
  racks.many(racks.skin(rackSide(), '#2e3337', 0.35, 0.55), ROWS.flatMap(({ z }) => both.map((s): Item => ({ pos: [(s < 0 ? X0 : X1) + s * 0.012, FLOOR + RACK_H / 2, z], size: [RACK_D - 0.02, RACK_H - 0.02, 1], rot: [0, (s * Math.PI) / 2, 0] }))), plane)
  racks.many(racks.mat('#2f7fc4', 0.05, 0.6), filled.map(({ x, y, z, front }) => ({ pos: [x + 0.2, y, z - front * (RACK_D / 2 - 0.05)], size: [0.04, 0.27, 0.06] })))
  racks.many(racks.mat('#a83a2e', 0.05, 0.6), filled.map(({ x, y, z, front }) => ({ pos: [x - 0.25, y, z - front * (RACK_D / 2 - 0.05)], size: [0.04, 0.27, 0.06] })))
  blanks.manySoft(blanks.mat('#30383f', 0.3, 0.6), [0.9, 0.25, 0.04], empty.map(({ x, y, z, front }): V => [x, y, z + front * (RACK_D / 2 - 0.05)]), 0.01)

  /** A pair of glass doors and their frame, across one end of an aisle */
  const doors = (p: PartKit, x: number, z: number, glass: THREE.Material, light: THREE.Material, name: string, ink: string) => {
    const bar = p.mat('#2b3238', 0.55, 0.45)
    for (const s of both) {
      p.add(bar, [x, FLOOR + RACK_H / 2, z + s * (AISLE_W / 2 - 0.05)], [0.1, RACK_H, 0.1])
      p.add(glass, [x, FLOOR + 1.5, z + s * 0.43], [0.03, 2.9, 0.8])
      for (const o of [0.04, 0.82]) p.add(bar, [x, FLOOR + 1.5, z + s * o], [0.06, 2.95, 0.05])
      for (const h of [0.06, 2.95]) p.add(bar, [x, FLOOR + h, z + s * 0.43], [0.06, 0.1, 0.8])
      p.add(p.mat('#c3cacf', 0.9, 0.3), [x + 0.07, FLOOR + 1.5, z + s * 0.12], [0.03, 0.7, 0.03])
    }
    p.add(bar, [x, TOP - 0.17, z], [0.12, 0.34, AISLE_W])
    p.add(light, [x + 0.065, TOP - 0.36, z], [0.02, 0.03, AISLE_W - 0.1])
    p.face(p.skin(labelTexture([name], '#141a1f', ink, 384, 90, 50), '#141a1f'), [x + 0.065, TOP - 0.17, z], 1.2, 0.28, [0, Math.PI / 2, 0])
  }
  const lengths = (p: PartKit, y: number, z: number) => p.add(p.mat('#2b3238', 0.55, 0.45), [(X0 + X1) / 2, y, z], [X1 - X0, 0.09, 0.09])

  const coldBox = part('cold', [0, 1.5, 0], [1.4, TOP + 0.15, COLD_Z])
  const coldGlass = coldBox.mat('#7cc4ff', 0.1, 0.12, 0.2)
  const coldLight = coldBox.mat('#35a8ff', 0, 0.4)
  for (const x of [X0 - 0.02, X1 + 0.02]) doors(coldBox, x, COLD_Z, coldGlass, coldLight, 'COLD AISLE', '#7cc4ff')
  for (const s of both) lengths(coldBox, TOP + 0.06, COLD_Z + s * (AISLE_W / 2))
  for (const i of range(4)) {
    const w = (X1 - X0) / 3
    coldBox.add(coldBox.mat('#2b3238', 0.55, 0.45), [X0 + i * w, TOP + 0.06, COLD_Z], [0.07, 0.07, AISLE_W])
    if (i < 3) coldBox.add(coldGlass, [X0 + (i + 0.5) * w, TOP + 0.08, COLD_Z], [w - 0.07, 0.03, AISLE_W - 0.09])
  }

  const hotBox = part('hot', [0, 1.5, 0], [1.4, TOP + 0.9, HOT_Z])
  const hotGlass = hotBox.mat('#ff9a6b', 0.1, 0.12, 0.2)
  const hotLight = hotBox.mat('#ff6a3d', 0, 0.4)
  for (const x of [X0 - 0.02, X1 + 0.02]) {
    doors(hotBox, x, HOT_Z, hotGlass, hotLight, 'HOT AISLE', '#ff9a6b')
    hotBox.add(hotGlass, [x, (TOP + CEILING) / 2, HOT_Z], [0.03, CEILING - TOP, AISLE_W])
  }
  for (const s of both) {
    lengths(hotBox, TOP + 0.05, HOT_Z + s * (AISLE_W / 2))
    lengths(hotBox, CEILING - 0.05, HOT_Z + s * (AISLE_W / 2))
    hotBox.add(hotGlass, [(X0 + X1) / 2, (TOP + CEILING) / 2, HOT_Z + s * (AISLE_W / 2)], [X1 - X0, CEILING - TOP - 0.1, 0.03])
    for (const i of range(4)) hotBox.add(hotBox.mat('#2b3238', 0.55, 0.45), [X0 + (i * (X1 - X0)) / 3, (TOP + CEILING) / 2, HOT_Z + s * (AISLE_W / 2)], [0.06, CEILING - TOP, 0.06])
  }

  // ── Ceiling, open over the hot aisle, and the machine at the end
  const ceiling = part('ceiling', [0, 1.5, 0], [-2.6, CEILING + 0.1, HOT_Z + 1.4])
  const pane = ceiling.mat('#b9c8d4', 0.1, 0.4, 0.13)
  const [c0, c1] = [-5.7, X1 + 0.3]
  for (const [a, b] of [[-1.0, HOT_Z - AISLE_W / 2], [HOT_Z + AISLE_W / 2, 4.6]]) ceiling.add(pane, [(c0 + c1) / 2, CEILING, (a + b) / 2], [c1 - c0, 0.05, b - a])
  ceiling.add(pane, [(c0 + X0) / 2, CEILING, HOT_Z], [X0 - c0, 0.05, AISLE_W])
  const grid = ceiling.mat('#8b959d', 0.5, 0.5)
  for (const z of [-1.0, HOT_Z - AISLE_W / 2, HOT_Z + AISLE_W / 2, 4.6]) ceiling.add(grid, [(c0 + c1) / 2, CEILING, z], [c1 - c0, 0.07, 0.05])
  for (const x of range(8).map((i) => c0 + (i * (c1 - c0)) / 7)) ceiling.add(grid, [x, CEILING, 1.8], [0.05, 0.07, 5.6])
  ceiling.many(ceiling.mat('#39434a', 0.5, 0.5), range(24).map((i) => ({ pos: [X0 + 0.1 + (i * (X1 - X0 - 0.2)) / 23, CEILING, HOT_Z], size: [0.04, 0.05, AISLE_W - 0.1] })))

  const handler = part('handler', [-1.2, 0, 0], [-4.6, TOP + 0.3, 1.4])
  // The same machine as along the walls of the game's hall
  hallMachine(handler, 'crah', 3.8 * 0.6, 1 / 0.6, [-4.75, FLOOR, 0.6])
  handler.face(handler.skin(ventTexture(24, 10, '#59636b'), '#59636b', 0.4, 0.5), [-4.75, FLOOR + 3.505, 0.6], 3.5, 1.25, [-Math.PI / 2, 0, Math.PI / 2])
  const rotors = [-0.5, 0.6, 1.7].map((z) => blower(handler, [-4.75, FLOOR - 0.45, z], 0.9))

  const flows: FlowPath[] = []
  const flow = (name: Flow, color: [string, string], count: number, size: number, ...pts: (() => THREE.Vector3)[]) => flows.push({ flow: name, color, count, size, points: path(...pts) })
  const BLUE = '#58b4ff'
  const ORANGE = '#ff7a4d'
  const inlet = (z: number) => () => v(-4.75, TOP + 0.3, z)
  for (const [i, x] of xs.entries()) {
    for (const [r, { z, front }] of ROWS.entries()) {
      const y = FLOOR + 0.7 + ((i * 2 + r) % 5) * 0.55
      const aisleZ = z + front * 1.65
      const rearZ = z - front * 1.65
      flow('supply', [BLUE, BLUE], 9, 0.13, () => v(-4.5, 0.55, 0.6), () => v(x, 0.5, aisleZ), () => v(x, FLOOR + 0.2, aisleZ), () => v(x, y, aisleZ), () => v(x, y, z + front * 0.95))
      flow('supply', [BLUE, ORANGE], 4, 0.13, () => v(x, y, z + front * 0.95), () => v(x, y, z - front * 0.95))
      flow('exhaust', [ORANGE, ORANGE], 8, 0.13, () => v(x, y, z - front * 0.95), () => v(x, y, rearZ), () => v(x, TOP + 0.8, rearZ), () => v(-4, TOP + 0.9, rearZ * 0.4 + 0.3), inlet(0.6 + r * 0.6))
      // The row on its own at the back always breathes out into the room; the pair fills the chimney
      if (r === 0) flow('ducted', [ORANGE, ORANGE], 8, 0.13, () => v(x, y, z - 0.95), () => v(x, y, rearZ), () => v(x, TOP + 0.8, rearZ), () => v(-4.4, TOP + 0.9, rearZ * 0.4), inlet(-0.5))
      else flow('ducted', [ORANGE, ORANGE], 9, 0.13, () => v(x, y, z - front * 0.95), () => v(x, y, rearZ), () => v(x, CEILING + 0.45, rearZ), () => v(-4.75, CEILING + 0.45, 1.2), inlet(1.2))
    }
    // Hot air going over the top and back in; cold air going over the top and straight home
    if (i % 2 === 0) for (const { z, front } of ROWS) flow('recirc', [ORANGE, '#ffb38a'], 6, 0.17, () => v(x, FLOOR + 2.2, z - front * 1.5), () => v(x, TOP + 0.35, z - front * 1), () => v(x, TOP + 0.35, z + front * 1.1), () => v(x, FLOOR + 2.9, z + front * 1.2), () => v(x, FLOOR + 2.9, z + front * 0.7))
    else flow('bypass', ['#a8dcff', '#a8dcff'], 9, 0.15, () => v(x, FLOOR, COLD_Z), () => v(x, TOP + 1.1, COLD_Z), () => v(-4.2, TOP + 1.2, -0.6), inlet(-0.4))
  }

  return {
    root, parts, flows,
    faults: { handler: { label: 'Air handler stopped', at: at(handler, -4.75, FLOOR + 1.75, 0.6), size: [1.7, 3.7, 4] } },
    update: ({ speed, dt, faults }) => { if (!faults.includes('handler')) for (const r of rotors) r.rotation.y += dt * (3 + speed * 12) },
    views: {
      whole: { pos: [14.5, 11, 9.5], target: [-0.4, 2.6, 0] },
      cold: { pos: [11, 8.5, 1.5], target: [0.2, 2.6, -1.5] },
      hot: { pos: [11, 8, 9], target: [0, 3.4, 1.2] },
      end: { pos: [15.5, 5.2, 0], target: [0, 3, 0] },
    },
  }
}


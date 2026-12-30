// A full rack of ordinary servers and the switch that joins them. 1 unit = 20 cm. Simplified.
import * as THREE from 'three'
import { at, cylinder, labelTexture, lamp, maker, path, range, v, ventTexture } from './kit'
import type { Exhibit, FlowPath, Item, Part, V } from './kit'
import type { Flow } from './content'

const both = [-1, 1]
const W = 3
const D = 5.2
/** One rack unit */
const U = 0.2222
const BASE = 0.4
const y = (u: number) => BASE + u * U
export const RACK_SERVERS = 14
/** The one that slides out, counted from the bottom */
const OUT = 8
const FIRST_U = 2
const LEAF_U = 39

export function buildRack(): Exhibit {
  const root = new THREE.Group()
  const parts: Part[] = []
  const part = maker(root, parts)

  const heights = range(RACK_SERVERS).map((i) => y(FIRST_U + i * 2 + 1))

  const frame = part('frame', [0, 0, 0], [1.45, 9.9, 2.4])
  const steel = frame.mat('#4a545c', 0.6, 0.45)
  for (const a of both) for (const b of both) frame.add(steel, [a * (W / 2 - 0.05), 5.1, b * (D / 2 - 0.06)], [0.1, 9.8, 0.12])
  for (const h of [0.25, 9.95]) for (const s of both) {
    frame.add(steel, [s * (W / 2 - 0.05), h, 0], [0.1, 0.14, D])
    frame.add(steel, [0, h, s * (D / 2 - 0.06)], [W, 0.14, 0.12])
  }
  frame.add(steel, [0, 10, 0.5], [W, 0.04, D - 1.1])
  const rail = frame.mat('#aeb7bd', 0.85, 0.35)
  for (const a of both) for (const b of [-2.1, 2.42]) frame.add(rail, [a * 1.27, y(21), b], [0.1, 42 * U, 0.04])
  frame.many(frame.mat('#0c0f11', 0, 0.9), both.flatMap((a) => range(84).map((i) => ({ pos: [a * 1.27, y(0.25 + i * 0.5), 2.445] as V, size: [0.045, 0.045, 0.01] as V }))))
  // Rails the open server slides on
  frame.many(rail, both.map((s) => ({ pos: [s * 1.215, heights[OUT], 0.2], size: [0.02, 0.1, 4.5] })))
  for (const a of both) for (const b of both) frame.add(frame.mat('#14181b', 0.2, 0.7), [a * 1.3, 0.1, b * 2.3], [0.26, 0.2, 0.26], cylinder)

  const lights = new Map<string, THREE.MeshStandardMaterial>()
  const light = (p: ReturnType<typeof part>) => {
    const m = p.mat('#6ee7a8', 0, 0.5)
    lights.set(p.group.userData.part as string, m)
    return m
  }

  // ── Fronts and backs that every closed server shares
  const face = (p: ReturnType<typeof part>, ys: number[]) => {
    p.manySoft(p.mat('#1a1f23', 0.4, 0.5), [2.42, U * 2 - 0.02, 0.12], ys.map((h): V => [0, h, 2.45]), 0.02)
    const bays = ys.flatMap((h) => range(12).map((i): V => [-0.87 + (i % 4) * 0.58, h - 0.13 + Math.floor(i / 4) * 0.13, 2.515]))
    p.many(p.mat('#59636b', 0.7, 0.45), bays.map((pos) => ({ pos, size: [0.54, 0.11, 0.02] })))
    const vent = p.skin(ventTexture(14, 3, '#30373d'), '#30373d', 0.4, 0.6)
    for (const [bx, by] of bays) p.face(vent, [bx - 0.03, by, 2.527], 0.4, 0.08, [0, 0, 0])
    p.many(light(p), bays.map(([bx, by]) => ({ pos: [bx + 0.23, by, 2.53], size: [0.02, 0.03, 0.01] })))
  }
  const back = (p: ReturnType<typeof part>, ys: number[]) => {
    p.many(p.mat('#aab3ba', 0.85, 0.35), ys.map((h) => ({ pos: [0, h, -1.72], size: [2.3, U * 2 - 0.05, 0.03] })))
    p.many(p.mat('#07090b', 0, 0.9), ys.flatMap((h): Item[] => [
      ...[-0.86, -0.36].map((x): Item => ({ pos: [x, h, -1.74], size: [0.2, 0.22, 0.02] })),
      ...[0.5, 0.72].map((x): Item => ({ pos: [x, h + 0.05, -1.74], size: [0.16, 0.09, 0.02] }))]))
    p.many(light(p), ys.flatMap((h) => [-0.7, -0.2, 0.61].map((x): Item => ({ pos: [x, h + 0.12, -1.74], size: [0.03, 0.03, 0.02] }))))
  }
  const closed = heights.filter((_, i) => i !== OUT)

  const servers = part('servers', [0, 0, 0], [-0.5, heights[3], 2.6])
  servers.manySoft(servers.mat('#838d95', 0.75, 0.42), [2.38, U * 2 - 0.035, 4.1], closed.map((h): V => [0, h, 0.34]), 0.015)
  face(servers, closed)
  back(servers, closed)

  // ── One server on its rails, cover off
  const hy = heights[OUT]
  const server = part('server', [0, 0, 3.7], [0.4, hy + 0.3, 1.4])
  const tray = server.mat('#6b757d', 0.7, 0.45)
  server.add(tray, [0, hy - U + 0.03, 0.34], [2.38, 0.03, 4.1])
  for (const s of both) server.add(tray, [s * 1.18, hy, 0.34], [0.03, U * 2 - 0.04, 4.1])
  face(server, [hy])
  back(server, [hy])
  server.add(server.mat('#153a2c', 0.1, 0.6), [0, hy - U + 0.06, -0.6], [2.3, 0.02, 2.2])
  server.many(server.mat('#22282d', 0.3, 0.6), range(6).map((i) => ({ pos: [-0.95 + i * 0.38, hy, 1.25], size: [0.34, 0.36, 0.18] })))
  server.many(server.mat('#98a2aa', 0.88, 0.35), both.flatMap((s) => range(12).map((i) => ({ pos: [s * 0.56, hy - 0.12 + i * 0.024, 0.4] as V, size: [0.4, 0.008, 0.5] as V }))))
  server.many(server.mat('#1f6b45', 0.1, 0.55), both.flatMap((s) => [-0.36, -0.31, -0.26, 0.26, 0.31, 0.36].map((o) => ({ pos: [s * 0.56 + o, hy - 0.05, 0.4] as V, size: [0.014, 0.17, 0.8] as V }))))
  server.add(server.mat('#7a848c', 0.78, 0.4), [-0.6, hy, -1.2], [0.95, 0.34, 0.95])
  server.add(server.mat('#17406b', 0.1, 0.55), [0.6, hy, -1.3], [0.7, 0.02, 0.8])
  server.many(server.mat('#b9c2c8', 0.9, 0.3), both.map((s) => ({ pos: [s * 1.2, hy, 0.34], size: [0.02, 0.08, 4.1] })))

  const blanks = part('blanks', [0, 0, 1.3], [0.7, y(34), 2.6])
  const empty = [0.5, 1.5, ...range(8).map((i) => 30.5 + i), 38.5, 40.5, 41.5]
  blanks.manySoft(blanks.mat('#22272b', 0.3, 0.6), [2.5, U - 0.015, 0.05], empty.map((u): V => [0, y(u), 2.47]), 0.012)

  // ── The switch, ports to the back
  const ly = y(LEAF_U + 0.5)
  const leaf = part('leaf', [0, 0, 0], [-0.6, ly + 0.15, -2.3])
  leaf.soft(leaf.mat('#30383f', 0.7, 0.42), [0, ly, -0.7], [2.38, U - 0.02, 2.8], 0.015)
  const ports = range(32).map((i): V => [-1.06 + (i % 16) * 0.1415, ly + (i < 16 ? 0.045 : -0.045), -2.11])
  leaf.many(leaf.mat('#aab3ba', 0.9, 0.3), ports.map((pos) => ({ pos, size: [0.125, 0.078, 0.03] })))
  leaf.many(leaf.mat('#07090b', 0, 0.9), ports.map(([a, b, c]) => ({ pos: [a, b, c - 0.012], size: [0.1, 0.052, 0.02] })))
  leaf.many(light(leaf), ports.map(([a, b, c]) => ({ pos: [a + 0.056, b, c - 0.02], size: [0.012, 0.03, 0.01] })))
  leaf.face(leaf.skin(labelTexture(['LEAF SWITCH'], '#22282d', '#7fd6ff', 384, 64, 40), '#22282d'), [0, ly, 2.03], 1.4, 0.18, [0, 0, 0])
  leaf.soft(leaf.mat('#22282d', 0.4, 0.5), [0, ly, 1.35], [2.5, U - 0.02, 1.35], 0.012)

  // ── One copper cable per server, up one side; four fibers out of the top
  const wire = (i: number): V[] => {
    const h = heights[i] + 0.05
    const lane = 1.02 + (i % 5) * 0.055
    const deep = -2.0 - Math.floor(i / 5) * 0.07
    const [px, py] = ports[31 - i]
    return [[0.5, h, -1.74], [0.5, h, deep], [lane, h, deep], [lane, ly - 0.28 - (i % 3) * 0.05, deep - 0.15], [px, ly - 0.28 - (i % 3) * 0.05, -2.42], [px, py, -2.42], [px, py, -2.12]]
  }
  const copper = part('copper', [0, 0, 0], [1.25, y(26), -2.4])
  copper.pipes(copper.mat('#1f7fc4', 0.05, 0.55), range(RACK_SERVERS).filter((i) => i !== OUT).map(wire), 0.026, 0.1)
  const plug = copper.mat('#b9c2c8', 0.85, 0.35)
  copper.many(plug, range(RACK_SERVERS).filter((i) => i !== OUT).flatMap((i): Item[] => {
    const [px, py] = ports[31 - i]
    return [{ pos: [0.5, heights[i] + 0.05, -1.84], size: [0.13, 0.075, 0.2] }, { pos: [px, py, -2.2], size: [0.095, 0.05, 0.18] }]
  }))
  const straps = [6, 11, 16, 21, 26, 31]
  copper.many(copper.mat('#14181b', 0.1, 0.8), straps.map((u) => ({ pos: [1.13, y(u), -2.08], size: [0.36, 0.07, 0.3] })))
  const uplink = (i: number): V[] => {
    const [px, py] = ports[i * 2]
    return [[px, py, -2.12], [px, py, -2.55], [px, ly + 0.5, -2.55], [-0.5 + i * 0.1, 10.1, -2.3], [-0.5 + i * 0.1, 12.2, -2.3]]
  }
  const fiber = part('fiber', [0, 0, 0], [-0.3, 11.2, -2.3])
  fiber.pipes(fiber.mat('#e8c33a', 0.05, 0.5), range(4).map(uplink), 0.028, 0.16)
  fiber.many(fiber.mat('#b9c2c8', 0.85, 0.35), range(4).map((i) => ({ pos: [ports[i * 2][0], ports[i * 2][1], -2.22], size: [0.095, 0.05, 0.2] })))

  // ── Two power strips with their cords
  const pdus = part('pdus', [0, 0, 0], [-1.35, y(14), -2.5])
  const strip = (s: number) => s * 1.36
  const cord = (i: number, s: number): V[] => {
    const h = heights[i]
    const from = s < 0 ? -0.86 : -0.36
    const drop = s < 0 ? 0 : -0.13
    return [[from, h, -1.75], [from, h, -1.95], [from, h + drop, -2.02 - (s > 0 ? 0.3 : 0)], [strip(s), h + drop, -2.02 - (s > 0 ? 0.3 : 0)], [strip(s), h + drop, -2.35]]
  }
  for (const s of both) {
    pdus.soft(pdus.mat('#1b2024', 0.4, 0.5), [strip(s), y(20), -2.46], [0.2, 8.4, 0.2], 0.03)
    pdus.many(pdus.mat('#6d767d', 0.2, 0.6), range(30).map((i) => ({ pos: [strip(s), 0.75 + i * 0.27, -2.57], size: [0.11, 0.13, 0.02] })))
    pdus.face(pdus.skin(labelTexture([s < 0 ? 'A  1.9 kW' : 'B  1.9 kW'], '#0b1a12', '#7dffb0', 256, 96, 40), '#0b1a12'), [strip(s), 9.02, -2.57], 0.18, 0.24, [0, Math.PI, 0])
    pdus.pipe(pdus.mat(s < 0 ? '#c0392b' : '#2f63b8', 0.1, 0.6), [[strip(s), 9.2, -2.4], [strip(s), 12.2, -2.4]], 0.07)
    pdus.pipes(pdus.mat(s < 0 ? '#a83a2e' : '#33558f', 0.1, 0.6), range(RACK_SERVERS).filter((i) => i !== OUT).map((i) => cord(i, s)), 0.03, 0.08)
  }

  const flows: FlowPath[] = []
  const flow = (name: Flow, color: [string, string], count: number, size: number, ...pts: (() => THREE.Vector3)[]) => flows.push({ flow: name, color, count, size, points: path(...pts) })
  // Just outside the cable, where the dots can be seen
  const along = (p: ReturnType<typeof part>, pts: V[]) => pts.map(([a, b, c]) => at(p, a, b, c - 0.08))
  const chip = at(leaf, 0, ly + 0.2, -0.9)
  // From one server to its neighbor, turning around in the switch
  flow('local', ['#ffd166', '#5dffa8'], 22, 0.14, ...along(copper, wire(3)), chip, ...along(copper, wire(11)).reverse())
  for (const [n, i] of [1, 5, 9, 13].entries()) flow('uplink', ['#4cc3ff', '#ffd166'], 18, 0.13, ...along(copper, wire(i)), chip, ...along(fiber, uplink(n)))
  for (const s of both) for (const i of [1, 6, 11]) for (const name of s < 0 ? ['power'] as const : ['power', 'feedB'] as const) flow(name, ['#ffe08a', '#ff9f3a'], 14, 0.13, at(pdus, strip(s), 12, -2.62), at(pdus, strip(s), cord(i, s)[4][1], -2.62), ...along(pdus, cord(i, s)).reverse())
  // Messages that reach a dead switch and go no further
  for (const i of [1, 4, 7, 10, 13]) flow('lost', ['#ffd166', '#ff3d2e'], 9, 0.14, ...along(copper, wire(i)))
  for (const i of [0, 3, 6, 10, 13]) for (const x of [-0.8, 0, 0.8]) flow('air', ['#7cc8ff', '#ff8a5c'], 12, 0.1, () => v(x, heights[i], 5.2), () => v(x, heights[i], -5.2))

  return {
    root, parts, flows,
    faults: {
      feedA: { label: 'Feed A: no power', at: at(pdus, strip(-1), y(20), -2.46), size: [0.34, 8.6, 0.36] },
      feedB: { label: 'Feed B: breaker tripped', at: at(pdus, strip(1), y(20), -2.46), size: [0.34, 8.6, 0.36] },
      leaf: { label: 'Switch is dead', at: at(leaf, 0, ly, -0.7), size: [2.5, 0.32, 3] },
    },
    update: ({ faults }) => {
      const dark = faults.includes('feedA') && faults.includes('feedB')
      for (const [id, m] of lights) lamp(m, dark || (id === 'leaf' && faults.includes('leaf')) ? null : '#6ee7a8')
    },
    views: {
      whole: { pos: [4.6, 8.6, -14.6], target: [0, 5.4, 0] },
      servers: { pos: [8, 7.4, 13.5], target: [0, 5.2, 0.4] },
      server: { pos: [6.5, 9.4, 12.5], target: [0, 4.8, 3.2] },
      blanks: { pos: [4, 9.5, 9.5], target: [0, 7.8, 2] },
      leaf: { pos: [1.2, 10.9, -8.4], target: [0, 8.8, -1.9] },
    },
  }
}

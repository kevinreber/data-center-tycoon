// A coolant distribution unit that stands at the end of a row. 1 unit = 20 cm. Simplified.
import * as THREE from 'three'
import { at, cylinder, labelTexture, maker, path, range } from './kit'
import type { Exhibit, FlowPath, Item, Part, V } from './kit'
import type { Flow } from './content'

const both = [-1, 1]
const COOL = '#2f7fe0'
const WARM = '#e0563a'
const WATER = '#2fa58c'
const WATER_BACK = '#7aa83e'

export function buildCdu(): Exhibit {
  const root = new THREE.Group()
  const parts: Part[] = []
  const part = maker(root, parts)
  const W = 3.4
  const H = 10
  const D = 5.6

  const shell = part('case', [-1.2, 0, 0], [-1.7, 8.6, 1.6])
  const steel = shell.mat('#7d8890', 0.45, 0.55)
  shell.add(steel, [-W / 2, H / 2, 0], [0.06, H, D])
  shell.add(steel, [0, H / 2, -D / 2], [W, H, 0.06])
  shell.add(steel, [0, 0.12, 0], [W, 0.2, D])
  shell.add(shell.mat('#9fc6e8', 0.1, 0.15, 0.07), [W / 2, H / 2, 0], [0.03, H, D])
  for (const z of both) shell.add(steel, [W / 2, H / 2, z * (D / 2 - 0.06)], [0.1, H, 0.12])
  for (const z of [-2.7, 0.55, 2.7]) shell.add(steel, [0, H, z], [W, 0.08, 0.2])

  // ── Heat exchanger: plates pressed between two thick ends
  const exchanger = part('exchanger', [0, 0, 0], [0, 6.7, -0.2])
  const [ex, ey, ez] = [-0.55, 5.2, -1.0]
  exchanger.many(exchanger.mat('#c98a55', 0.9, 0.3), range(24).map((i) => ({ pos: [ex, ey, ez - 0.7 + i * 0.062], size: [1.2, 2.9, 0.02] })))
  exchanger.many(exchanger.mat('#c3ccd2', 0.9, 0.3), range(24).map((i) => ({ pos: [ex, ey, ez - 0.67 + i * 0.062], size: [1.24, 2.96, 0.018] })))
  for (const s of both) exchanger.soft(exchanger.mat('#2f6fb0', 0.35, 0.5), [ex, ey, ez + 0.02 + s * 0.84], [1.45, 3.25, 0.14], 0.04)
  const bolts = both.flatMap((a) => [-1.4, -0.7, 0, 0.7, 1.4].map((b) => [ex + a * 0.68, ey + b] as const))
  exchanger.many(exchanger.mat('#c3cacf', 0.9, 0.3), bolts.map(([x, y]) => ({ pos: [x, y, ez], size: [0.05, 2.1, 0.05], rot: [Math.PI / 2, 0, 0] })), cylinder)
  exchanger.add(exchanger.mat('#4b555c', 0.5, 0.5), [ex, 3.45, ez], [1.3, 0.12, 1.9])

  // Every pipe runs along one of these, and so does what flows in it
  const fz = ez + 0.95
  const front = fz + 0.35
  const RUN = {
    back: [[1.2, 12.5, -2.1], [1.2, 7.6, -2.1], [1.2, 7.6, front], [ex + 0.35, 6.35, front], [ex + 0.35, 6.35, fz]],
    toPump: [[ex + 0.35, 4.05, fz], [ex + 0.35, 4.05, front], [0.35, 3.0, front], [0.35, 0.75, front], [0.35, 0.75, 1.2]],
    toFilter: [[0.35, 0.75, 1.9], [1.15, 0.75, 1.9], [1.15, 3.2, 1.9]],
    out: [[1.15, 5.3, 1.9], [1.15, 8.6, 1.9], [0.4, 8.6, 1.9], [0.4, 8.6, -2.1], [0.4, 12.5, -2.1]],
    waterIn: [[-1.2, 12.5, -2.1], [-1.2, 9.2, -2.1], [-1.2, 9.2, front], [-1.2, 3.75, front], [ex - 0.35, 4.05, front], [ex - 0.35, 4.05, fz]],
    waterOut: [[ex - 0.35, 6.35, fz], [ex - 0.35, 6.35, front], [ex - 0.35, 9.0, front], [-0.4, 9.0, -2.1], [-0.4, 12.5, -2.1]],
  } satisfies Record<string, V[]>
  const pipes = part('pipes', [0, 0, 0], [0.4, 11.4, -2.1])
  const run = (color: string, points: V[]) => pipes.pipe(pipes.mat(color, 0.25, 0.4), points, 0.17, 0.4)
  run(WARM, RUN.back)
  run(COOL, RUN.toPump)
  run(COOL, RUN.toFilter)
  run(COOL, RUN.out)
  run(WATER, RUN.waterIn)
  run(WATER_BACK, RUN.waterOut)
  const collar = pipes.mat('#c3cacf', 0.9, 0.3)
  pipes.many(collar, [[1.2, 10.3, -2.1], [0.4, 10.3, -2.1], [-0.4, 10.3, -2.1], [-1.2, 10.3, -2.1], [1.15, 7.0, 1.9], [1.2, 8.8, -2.1]].map((pos) => ({ pos: pos as V, size: [0.5, 0.12, 0.5] })), cylinder)
  pipes.many(collar, [[ex + 0.35, 6.35], [ex + 0.35, 4.05], [ex - 0.35, 6.35], [ex - 0.35, 4.05]].map(([x, y]) => ({ pos: [x, y, fz + 0.02], size: [0.46, 0.1, 0.46], rot: [Math.PI / 2, 0, 0] })), cylinder)

  // ── Two pumps, motors on top
  const pumps = part('pumps', [0, 0, 1.6], [-0.4, 3, 1.4])
  const spots: V[] = [[0.35, 0.75, 1.55], [-0.95, 0.75, 1.55]]
  pumps.many(pumps.mat('#2f6fb0', 0.4, 0.45), spots.map(([x, y, z]) => ({ pos: [x, y, z], size: [1.05, 0.5, 1.05] })), cylinder)
  pumps.many(pumps.mat('#aab3ba', 0.85, 0.35), spots.map(([x, y, z]) => ({ pos: [x, y + 0.36, z], size: [0.7, 0.24, 0.7] })), cylinder)
  pumps.many(pumps.mat('#3a434a', 0.5, 0.5), spots.map(([x, y, z]) => ({ pos: [x, y + 1.2, z], size: [0.72, 1.4, 0.72] })), cylinder)
  pumps.many(pumps.mat('#4c565e', 0.55, 0.5), spots.flatMap(([x, y, z]) => range(18).map((i): Item => ({ pos: [x, y + 1.2, z], size: [0.02, 1.2, 0.92], rot: [0, (i / 18) * Math.PI, 0] }))))
  pumps.manySoft(pumps.mat('#22282d', 0.3, 0.5), [0.36, 0.34, 0.24], spots.map(([x, y, z]): V => [x, y + 1.3, z + 0.5]), 0.03)
  const rotors = spots.map(([x, y, z]) => {
    const cap = pumps.add(pumps.mat('#c3cacf', 0.9, 0.3), [x, y + 2.0, z], [0.5, 0.06, 0.5], cylinder)
    pumps.add(pumps.mat('#e8c33a', 0.1, 0.5), [x, y + 2.05, z], [0.4, 0.03, 0.07])
    return cap
  })
  pumps.pipe(pumps.mat(COOL, 0.25, 0.4), [[-0.95, 0.75, 1.9], [-0.95, 0.75, 2.2], [0.35, 0.75, 2.2], [0.35, 0.75, 1.9]], 0.14)

  const filters = part('filters', [0.8, 0, 0.3], [1.2, 5.3, 1.9])
  filters.add(filters.mat('#b9c2c8', 0.9, 0.28), [1.15, 4.25, 1.9], [0.74, 2.1, 0.74], cylinder)
  for (const y of [3.25, 5.25]) filters.add(filters.mat('#8b959d', 0.88, 0.35), [1.15, y, 1.9], [0.86, 0.12, 0.86], cylinder)
  filters.soft(filters.mat('#e8c33a', 0.1, 0.5), [1.15, 4.3, 2.29], [0.36, 0.5, 0.03], 0.01)
  filters.add(filters.mat('#0f1316', 0.2, 0.5), [0.8, 5.55, 1.9], [0.3, 0.12, 0.3], cylinder, [0, 0, Math.PI / 2])

  const valve = part('valve', [-0.2, 0, 0.5], [-1.2, 7.7, 0.4])
  valve.add(valve.mat('#c9963f', 0.85, 0.35), [-1.2, 6.9, front], [0.5, 0.6, 0.5], cylinder)
  valve.soft(valve.mat('#e06a2c', 0.1, 0.5), [-1.2, 6.95, front + 0.5], [0.5, 0.62, 0.42], 0.05)
  valve.add(valve.mat('#aab3ba', 0.9, 0.3), [-1.2, 6.95, front + 0.28], [0.12, 0.2, 0.12], cylinder, [Math.PI / 2, 0, 0])

  const tank = part('tank', [1.2, 0.3, -0.4], [1, 7.2, -1.2])
  tank.add(tank.mat('#a93a32', 0.3, 0.4), [0.95, 5.6, -1.2], [1.05, 1.5, 1.05], cylinder)
  for (const y of [4.85, 6.35]) tank.add(tank.mat('#a93a32', 0.3, 0.4), [0.95, y, -1.2], [1.05, 0.5, 1.05], new THREE.SphereGeometry(0.5, 24, 12))
  tank.pipe(tank.mat('#aab3ba', 0.85, 0.35), [[0.95, 6.5, -1.2], [0.95, 7.6, -1.2], [1.2, 7.6, -1.2]], 0.06)
  tank.face(tank.skin(labelTexture(['1.5 BAR'], '#e4e8ea', '#1a1e22', 256, 96, 44), '#e4e8ea'), [0.95, 5.6, -0.665], 0.5, 0.2, [0, 0, 0])

  const leaks = part('leaks', [0, 0, 0], [1.4, 0.45, 2.3])
  leaks.add(leaks.mat('#8b959d', 0.8, 0.4), [0, 0.24, 0], [W - 0.2, 0.03, D - 0.2])
  leaks.pipe(leaks.mat('#ffd400', 0, 0.6), [[-1.4, 0.29, 2.5], [1.45, 0.29, 2.5], [1.45, 0.29, -2.5], [-1.4, 0.29, -2.5], [-1.4, 0.29, 0.6], [1, 0.29, 0.4]], 0.045)

  const controls = part('controls', [-3.2, 0, 1.2], [-0.3, 7.6, 2.9])
  controls.soft(controls.mat('#30373d', 0.5, 0.5), [0, H / 2, D / 2 + 0.06], [W - 0.04, H - 0.1, 0.08], 0.02)
  controls.soft(controls.mat('#0c1013', 0.2, 0.35), [0, 6.6, D / 2 + 0.13], [1.7, 1.15, 0.06], 0.03)
  controls.face(controls.skin(labelTexture(['TO SERVERS  30 C', 'BACK        40 C', 'PUMP 1 ON   LEAK OK'], '#06141c', '#7fe0ff', 512, 340, 40), '#06141c'), [0, 6.6, D / 2 + 0.165], 1.56, 1.02, [0, 0, 0])
  controls.many(controls.mat('#14181b', 0.2, 0.7), range(12).map((i) => ({ pos: [0, 1.2 + i * 0.22, D / 2 + 0.105], size: [2.4, 0.07, 0.02] })))
  controls.add(controls.mat('#aab3ba', 0.9, 0.3), [1.45, 5, D / 2 + 0.16], [0.08, 1.1, 0.08], cylinder)

  const flows: FlowPath[] = []
  const flow = (name: Flow, color: [string, string], count: number, size: number, ...pts: (() => THREE.Vector3)[]) => flows.push({ flow: name, color, count, size, points: path(...pts) })
  const along = (points: V[], out = 0.24) => points.map(([x, y, z]) => at(pipes, x + out * 0.7, y, z + out))
  // The dots run along the outside of each pipe, where they can be seen
  flow('coolant', ['#ff6b4a', '#ff6b4a'], 15, 0.17, ...along(RUN.back))
  flow('coolant', ['#ff6b4a', '#4aa8ff'], 5, 0.17, ...along([RUN.back[4], RUN.toPump[0]]))
  flow('coolant', ['#4aa8ff', '#4aa8ff'], 10, 0.17, ...along(RUN.toPump))
  flow('coolant', ['#4aa8ff', '#4aa8ff'], 16, 0.17, ...along([...RUN.toFilter, ...RUN.out]))
  flow('facility', ['#5ff0d0', '#5ff0d0'], 14, 0.17, ...along(RUN.waterIn))
  flow('facility', ['#5ff0d0', '#c6f06a'], 5, 0.17, ...along([RUN.waterIn[5], RUN.waterOut[0]]))
  flow('facility', ['#c6f06a', '#c6f06a'], 12, 0.17, ...along(RUN.waterOut))
  // The second pump, when it has to take over
  flow('standby', ['#4aa8ff', '#4aa8ff'], 9, 0.2, ...([[0.35, 0.75, 1.0], [-0.95, 0.75, 1.0], [-0.95, 0.75, 2.2], [0.35, 0.75, 2.2]] as V[]).map(([x, y, z]) => at(pumps, x, y + 0.34, z + 0.15)))
  for (const y of [4.6, 5.2, 5.8]) flow('heat', ['#ff6b4a', '#c6f06a'], 5, 0.2, at(exchanger, ex + 0.6, y, fz + 0.05), at(exchanger, ex - 0.6, y, fz + 0.05))

  return {
    root, parts, flows,
    faults: {
      pump1: { label: 'Pump 1 stopped', at: at(pumps, spots[0][0], 1.6, spots[0][2]), size: [1.15, 2.5, 1.15] },
      pumps: { label: 'Both pumps stopped', at: at(pumps, -0.3, 1.6, 1.55), size: [2.5, 2.5, 1.2] },
    },
    update: ({ speed, dt, faults }) => {
      const turn = dt * (4 + speed * 14)
      const both = faults.includes('pumps')
      // The standby pump only turns when the first one can't
      if (!both && !faults.includes('pump1')) rotors[0].rotation.y += turn
      if (!both && faults.includes('pump1')) rotors[1].rotation.y += turn
    },
    views: { whole: { pos: [11, 9.5, 14.5], target: [0, 5.5, 0] }, exchanger: { pos: [0.2, 7.4, 8.4], target: [-0.45, 5.2, -0.6] }, valve: { pos: [0.4, 8.6, 6.4], target: [-1.0, 7, 0.2] }, both: { pos: [4.6, 6.2, 11.5], target: [-0.6, 2.6, 1.6] } },
  }
}

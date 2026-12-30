// Four GPU servers seen as one team: eight GPUs in each, the switch chips inside the server, and one
// InfiniBand switch per GPU number. A diagram, not to scale, so a whole training round fits in one view.
import * as THREE from 'three'
import { at, box, labelTexture, maker, path, range } from './kit'
import type { Exhibit, FlowPath, Part, V } from './kit'
import type { Flow } from './content'
import { EVERYONE, gpuNow, MODEL, ownColor, PER_SERVER, SERVER_COLORS, SERVERS, SLOW, SLOW_COLOR, stageOf, STILL } from './round'
import type { Stage } from './round'

const PITCH_X = 1.36
const PITCH_Z = 2.7
const GPUS = range(SERVERS * PER_SERVER)
const x = (gpu: number) => ((gpu % PER_SERVER) - (PER_SERVER - 1) / 2) * PITCH_X + 0.75
/** Server 1 is nearest */
const z = (gpu: number) => (1.5 - Math.floor(gpu / PER_SERVER)) * PITCH_Z + 1.2
const HOST_X = -5.7
const RAIL_Z = -6
const RAIL_Y = 1.5
const CELLS = range(9)
const BAR_H = 0.8

export function buildTeam(): Exhibit {
  const root = new THREE.Group()
  const parts: Part[] = []
  const part = maker(root, parts)
  const front = z(0)

  const servers = part('servers', [0, 0, 0], [5.4, 0.3, front + 1.1])
  for (const s of range(SERVERS)) {
    const sz = z(s * PER_SERVER)
    servers.soft(servers.mat('#3a444d', 0.6, 0.5), [-0.1, 0.06, sz], [13.1, 0.14, 2.36], 0.05)
    servers.soft(servers.mat('#59656f', 0.75, 0.4), [-0.1, 0.1, sz + 1.16], [13.1, 0.26, 0.08], 0.03)
    servers.face(servers.skin(labelTexture([`SERVER ${s + 1}`], '#1c242b', '#e8f2fa', 320, 64, 40), '#1c242b'), [HOST_X, 0.24, sz + 1.0], 1.35, 0.26)
  }

  // ── The ordinary computer in each server: two CPUs and a stack of drives
  const host = part('host', [0, 0.8, 0], [HOST_X, 0.75, front - 0.2])
  const hostZ = range(SERVERS).map((s) => z(s * PER_SERVER))
  host.manySoft(host.mat('#1f6b45', 0.1, 0.55), [1.3, 0.05, 1.7], hostZ.map((sz): V => [HOST_X, 0.16, sz - 0.1]), 0.02)
  host.manySoft(host.mat('#b4bdc4', 0.88, 0.3), [0.44, 0.2, 0.44], hostZ.flatMap((sz) => [-1, 1].map((s): V => [HOST_X + s * 0.32, 0.28, sz + 0.3])), 0.03)
  host.manySoft(host.mat('#8e979e', 0.8, 0.4), [1.1, 0.11, 0.62], hostZ.flatMap((sz) => range(4).map((i): V => [HOST_X, 0.25 + i * 0.14, sz - 0.55])), 0.02)

  // ── A stack of pages for every GPU, marked with its color
  const examples = part('examples', [0, 0.5, 1], [x(2), 0.35, front + 0.8])
  const pages = examples.many(examples.mat('#e9e4d6', 0, 0.8), GPUS.flatMap((g) => range(3).map(() => ({ pos: [x(g), 0, z(g)] as V, size: [1, 1, 1] as V }))))
  const tabs = examples.many(examples.mat('#ffffff', 0, 0.6), GPUS.map((g) => ({ pos: [x(g), 0, z(g)], size: [1, 1, 1] })))

  // ── GPUs. Each shows the model it holds, a bar of corrections, and a light along the front
  const gpus = part('gpus', [0, 0.9, 0], [x(4), 0.5, front + 0.2])
  gpus.manySoft(gpus.mat('#12171c', 0.3, 0.5), [1.08, 0.12, 1.42], GPUS.map((g): V => [x(g), 0.2, z(g) - 0.13]), 0.03)
  const white = gpus.mat('#ffffff', 0, 0.5)
  const model = gpus.many(white, GPUS.flatMap((g) => CELLS.map((c) => ({ pos: [x(g) + ((c % 3) - 1) * 0.31, 0.3, z(g) + 0.2 + (Math.floor(c / 3) - 1) * 0.24] as V, size: [0.28, 0.1, 0.21] as V }))))
  const bars = gpus.many(white, GPUS.map((g) => ({ pos: [x(g), 0.3, z(g)], size: [1, 1, 1] })))
  const lamps = gpus.many(white, GPUS.map((g) => ({ pos: [x(g), 0.28, z(g) + 0.53], size: [0.94, 0.06, 0.08] })))
  const slowFrame = new THREE.Group()
  for (const s of [-1, 1]) {
    slowFrame.add(gpus.add(gpus.mat(SLOW_COLOR, 0, 0.5), [x(SLOW) + s * 0.6, 0.24, z(SLOW) - 0.13], [0.08, 0.2, 1.62]))
    slowFrame.add(gpus.add(gpus.mat(SLOW_COLOR, 0, 0.5), [x(SLOW), 0.24, z(SLOW) - 0.13 + s * 0.77], [1.28, 0.2, 0.08]))
  }
  gpus.group.add(slowFrame)

  // ── The network inside each server
  const nvswitch = part('nvswitch', [0, 0.5, 0], [x(6), 0.35, front - 1.02])
  nvswitch.manySoft(nvswitch.mat('#2f6d5a', 0.3, 0.5), [10.8, 0.08, 0.24], hostZ.map((sz): V => [0.75, 0.17, sz - 1.02]), 0.02)
  nvswitch.manySoft(nvswitch.mat('#c3cbd1', 0.88, 0.3), [0.7, 0.14, 0.2], hostZ.flatMap((sz) => range(4).map((i): V => [0.75 + (i - 1.5) * PITCH_X * 2, 0.25, sz - 1.02])), 0.03)

  // ── One InfiniBand switch per GPU number, and a cable to it from that GPU in every server
  const rails = part('rails', [0, 1, -0.6], [x(3), RAIL_Y + 0.55, RAIL_Z])
  const lane = (g: number) => x(g) + 0.58 + Math.floor(g / PER_SERVER) * 0.055
  const cable = (g: number): V[] => [[x(g) + 0.4, 0.3, z(g) - 0.6], [lane(g), 0.42, z(g) - 0.62], [lane(g), 0.42, RAIL_Z + 1.1], [lane(g) - 0.58, RAIL_Y, RAIL_Z + 0.8], [lane(g) - 0.58, RAIL_Y, RAIL_Z + 0.3]]
  rails.manySoft(rails.mat('#4a3a72', 0.4, 0.45), [1.18, 0.5, 0.8], range(PER_SERVER).map((i): V => [x(i), RAIL_Y, RAIL_Z]), 0.04)
  for (const i of range(PER_SERVER)) rails.face(rails.skin(labelTexture([`FOR GPU ${i + 1}`], '#d9ccff', '#1c1433', 256, 72, 40), '#d9ccff'), [x(i), RAIL_Y + 0.256, RAIL_Z], 1.0, 0.3)
  rails.many(rails.mat('#aab3ba', 0.85, 0.35), [-4.6, 0, 4.6].map((o) => ({ pos: [0.75 + o, RAIL_Y / 2 - 0.12, RAIL_Z], size: [0.14, RAIL_Y, 0.14] })), box)
  rails.soft(rails.mat('#59636b', 0.7, 0.45), [0.75, RAIL_Y - 0.3, RAIL_Z], [11, 0.08, 0.7], 0.02)
  rails.pipes(rails.mat('#8f6be0', 0.1, 0.5), GPUS.map(cable), 0.024, 0.14)

  for (const mesh of [pages, tabs, model, bars, lamps]) mesh.frustumCulled = false

  const flows: FlowPath[] = []
  const flow = (name: Flow, color: [string, string], count: number, size: number, ...pts: (() => THREE.Vector3)[]) => flows.push({ flow: name, color, count, size, points: path(...pts) })
  for (const g of GPUS) {
    const s = Math.floor(g / PER_SERVER)
    const own = ownColor(g)
    const bar = at(gpus, x(g), 0.9, z(g) - 0.62)
    const page = at(examples, x(g), 0.4, z(g) + 0.82)
    const cells = at(gpus, x(g), 0.5, z(g) + 0.2)
    flow('deal', ['#ffffff', own], 3, 0.13, at(host, HOST_X, 0.7, z(g) - 0.4), at(host, HOST_X + 0.8, 0.7, z(g) + 0.82), page)
    flow('learn', [own, own], 2, 0.11, page, cells, bar)
    if (g === SLOW) flow('wait', [own, own], 3, 0.13, page, cells, bar)
    // Each part of the total goes by way of the switch chips to another GPU in the server
    const to = s * PER_SERVER + ((g + 3) % PER_SERVER)
    // Drawn above the bars, which would hide the switch chips' own strip
    flow('nvlink', [own, SERVER_COLORS[s]], 5, 0.16, bar, at(nvswitch, x(g), 1.2, z(g) - 1.02), at(nvswitch, x(to), 1.2, z(g) - 1.02), at(gpus, x(to), 0.9, z(g) - 0.62))
    const up = [bar, ...cable(g).slice(1).map(([a, b, c]) => at(rails, a, b + 0.06, c))]
    flow('rails', [SERVER_COLORS[s], EVERYONE], 5, 0.13, ...up)
    flow('rails', [EVERYONE, EVERYONE], 4, 0.13, ...[...up].reverse())
    flow('apply', [EVERYONE, EVERYONE], 2, 0.13, bar, at(gpus, x(g), 0.8, z(g) - 0.1), cells)
  }

  // ── What changes from moment to moment
  const own = GPUS.map((g) => new THREE.Color(ownColor(g)))
  const server = SERVER_COLORS.map((c) => new THREE.Color(c))
  const everyone = new THREE.Color(EVERYONE)
  const working = new THREE.Color('#4dff9f')
  const waiting = new THREE.Color('#ffb02e')
  const off = new THREE.Color('#2a3138')
  const matrix = new THREE.Matrix4()
  const color = new THREE.Color()
  const set = (mesh: THREE.InstancedMesh, i: number, pos: V, size: V) => mesh.setMatrixAt(i, matrix.makeScale(...size).setPosition(...pos))
  /** The weights as shades of blue: a new version of the model is a new pattern, the same in every GPU */
  const shade = (version: number, cell: number) => 0.3 + ((version * 5 + cell * 7 + ((version * cell) % 4) * 3) % 10) / 9
  let stage: Stage | null = null
  let seconds = 0

  const draw = () => {
    for (const g of GPUS) {
      const now = gpuNow(stage!, seconds, g)
      const e = Math.max(0.001, now.examples)
      for (const p of [0, 1, 2]) set(pages, g * 3 + p, [x(g) + (p - 1) * 0.03, 0.17 + p * 0.05 * e, z(g) + 0.84], [0.72 * e, 0.035, 0.34 * e])
      set(tabs, g, [x(g), 0.17 + 0.15 * e, z(g) + 0.84], [0.72 * e, 0.03, 0.12 * e])
      tabs.setColorAt(g, own[g])
      const whole = Math.floor(now.version)
      for (const c of CELLS) model.setColorAt(g * 9 + c, color.set(MODEL).multiplyScalar(THREE.MathUtils.lerp(shade(whole, c), shade(whole + 1, c), now.version - whole)))
      const h = now.corrections * BAR_H
      // Nothing to show until there is something in it
      const w = h > 0.01 ? 1 : 0.001
      set(bars, g, [x(g), 0.26 + h / 2, z(g) - 0.45], [0.92 * w, h + 0.001, 0.3 * w])
      const mine = server[Math.floor(g / PER_SERVER)]
      bars.setColorAt(g, now.shared <= 1 ? color.lerpColors(own[g], mine, now.shared) : color.lerpColors(mine, everyone, now.shared - 1))
      lamps.setColorAt(g, stage === 'learn' || stage === 'wait' ? (now.waiting ? waiting : working) : off)
    }
    slowFrame.visible = stage === 'wait'
    for (const mesh of [pages, tabs, model, bars, lamps]) {
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }

  return {
    root, parts, flows,
    update: ({ flows: moving, dt }) => {
      const next = stageOf(moving)
      seconds = next !== stage ? 0 : seconds + dt
      stage = next
      if (dt === 0) seconds = STILL[stage]
      draw()
    },
    views: { whole: { pos: [2.2, 15.6, 15.4], target: [-0.25, 0, -0.7] }, rails: { pos: [2.6, 9.5, 6.5], target: [0.6, 0.4, -3.6] } },
  }
}

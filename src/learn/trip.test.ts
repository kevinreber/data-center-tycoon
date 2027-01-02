import * as THREE from 'three'
import { BLOCK_SIZE } from './tile'
import { describe, expect, it, vi } from 'vitest'
import { enclosures } from '@/game3d/containment'
import { buildModel, chassisY, DIM, ROUTER_H, ROUTER_Y } from '@/game3d/layout'
import type { RackPos } from '@/game3d/layout'
import { WALL_STYLE } from '@/game3d/machines'
import { buildBlock } from './block'
import type { Machine } from './content'
import { divePath, scaleTo, wayBetween, wholeShot } from './dive'
import type { Level } from './dive'
import { around, inTheWay, seatBeside, seatInHall, seatInside } from './fits'
import type { HallPlan, Row, Unit } from './fits'
import { buildGpu } from './gpu'
import { learningHall } from './hall'
import { INCIDENTS } from './incidents'
import { JOURNEYS } from './journeys'
import type { Exhibit } from './kit'
import { buildRack } from './rack'
import { buildServer } from './server'
import { moved, planTrip, portrait } from './trip'
import type { End, Shot } from './trip'

vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)

// The hall as DataCenter3D describes it, without having to draw it
const hall = learningHall()
const m = buildModel(hall)
const gpus = new Set(hall.cabinets.filter((c) => c.podId).map((c) => c.id))
const units: Unit[] = []
const add = (kind: string, p: RackPos, y: number) => units.push({ kind, face: new THREE.Vector3(p.x, y, p.z + p.front * 0.512), yaw: p.front === 1 ? 0 : Math.PI })
for (const [id, p] of m.racks) {
  for (let i = 0; i < 4; i++) add(gpus.has(id) ? 'gpu' : i ? 'server' : 'storage', p, chassisY(i, gpus.has(id)) + 0.17)
  add('leaf', p, DIM.leafY)
  add(gpus.has(id) ? 'gpu_rack' : 'rack', p, DIM.rackH / 2)
}
for (const p of m.routers) for (const y of ROUTER_Y) add('router', p, y + ROUTER_H / 2)
for (const p of m.spines.values()) add('spine', p, 1.4)
for (const p of m.ibRacks.values()) add('ib', p, 1.8)
const cdu: RackPos = { x: m.rowHalfW + 0.42, z: 0, front: -1 }
add('cdu', cdu, DIM.rackH / 2)
for (const u of m.wall) {
  const inward = u.side === 'A' ? 1 : -1
  units.push({ kind: u.kind, face: new THREE.Vector3(u.x + (inward * WALL_STYLE[u.kind].d) / 2, WALL_STYLE[u.kind].h / 2, u.z), yaw: (inward * Math.PI) / 2 })
}
const aisles = enclosures(hall)
for (const e of aisles) units.push({ kind: 'aisle', face: new THREE.Vector3((e.x0 + e.x1) / 2, 0, e.z), yaw: 0 })
const racks = [...m.racks.values(), ...m.routers, ...m.spines.values(), ...m.ibRacks.values(), cdu]
const rows: Row[] = [...new Set(racks.map((r) => r.z))].map((z) => {
  const xs = racks.filter((r) => r.z === z).map((r) => r.x)
  return { minX: Math.min(...xs) - DIM.rackW / 2, maxX: Math.max(...xs) + DIM.rackW / 2, minZ: z - DIM.rackD / 2, maxZ: z + DIM.rackD / 2 }
})
const plan: HallPlan = { units, rows, room: m.room }

/** Where DataCenter3D puts the camera: selectUnit(), showWall() and watch() */
const look = (pos: THREE.Vector3, at: THREE.Vector3): Shot => ({ pos, target: at.clone().sub(pos).setLength(0.02).add(pos), fov: 68 })
function stop(topic: string, watch?: string, side = 1): Shot {
  const rack = watch ? m.racks.get(watch) : undefined
  if (rack) {
    const out = rack.front * side
    const along = rack.x > 0 ? -1 : 1
    return look(new THREE.Vector3(rack.x + along * 1.75, 1.65, rack.z + out * (DIM.rackD / 2 + (side > 0 ? 1.25 : 0.9))), new THREE.Vector3(rack.x, 1.15, rack.z + out * (DIM.rackD / 2 + 0.2)))
  }
  if (topic === 'aisle') return look(new THREE.Vector3(aisles[0].x1 + 1.9, 1.65, aisles[0].z), new THREE.Vector3(0, 1.55, aisles[0].z))
  const wall = m.wall.find((w) => w.id === watch || w.kind === topic)
  if (wall) return look(new THREE.Vector3(wall.x - Math.sign(wall.x) * 2.6, 1.65, wall.z + (wall.z < -1 ? 1 : -1) * DIM.rowPitch), new THREE.Vector3(wall.x, 1.15, wall.z))
  const { face, yaw } = units.filter((u) => u.kind === topic).sort((a, b) => Math.abs(a.face.y - 1.25) - Math.abs(b.face.y - 1.25))[0]
  const front = yaw ? -1 : 1
  return look(new THREE.Vector3(face.x + front * 0.35, THREE.MathUtils.clamp(face.y + 0.3, 0.9, 1.65), face.z + front * 0.84), face)
}

const still = () => new THREE.Vector3()
const FOV = 38
/** Somewhere a machine could be looked at from in its own view */
const open = (aspect: number): Shot => ({ pos: new THREE.Vector3(8, 8, 13).multiplyScalar(Math.max(1, 1.15 / aspect)), target: new THREE.Vector3(0, 2, 0), fov: FOV })

interface Hop { from: Level; to: Level; near?: Shot; focus?: THREE.Vector3; name: string }
/** What the camera was sent to look at */
function focusOf(topic: string, watch?: string) {
  const rack = watch ? m.racks.get(watch) : undefined
  if (rack) return new THREE.Vector3(rack.x, 1.15, rack.z + rack.front * 0.55)
  return units.find((u) => u.kind === topic && (topic === 'crah' || topic === 'pdu'))?.face ?? units.filter((u) => u.kind === topic).sort((a, b) => Math.abs(a.face.y - 1.25) - Math.abs(b.face.y - 1.25))[0].face
}
const seen = new Map<string, Hop>()
for (const j of [...JOURNEYS, ...INCIDENTS]) {
  j.scenes.forEach((b, i) => {
    const a = j.scenes[i - 1]
    if (!a) return
    const [from, to] = [a, b].map((s) => s.at.split(':')[0] as Level)
    if (from === to) return
    const spot = [a, b].find((s) => s.at.startsWith('hall'))
    const near = spot && stop(spot.at.split(':')[1], spot.trouble?.watch, spot.trouble?.from === 'rear' ? -1 : 1)
    const focus = spot && focusOf(spot.at.split(':')[1], spot.trouble?.watch)
    const name = `${a.at} to ${b.at}${spot?.trouble ? ` (${spot.trouble.watch})` : ''}`
    seen.set(name, { from, to, near, focus, name })
    // And the way back
    seen.set(`back ${name}`, { from: to, to: from, near, focus, name: `back ${name}` })
  })
}
const hops = [...seen.values()]

it('has a camera move for every change of place in every walkthrough and incident', () => {
  expect(hops.filter((h) => !wayBetween(h.from, h.to)).map((h) => h.name)).toEqual([])
  expect(hops.length).toBeGreaterThan(60)
})

function trip({ from, to, near, focus }: Hop, aspect: number) {
  if (wayBetween(from, to) === 'inside') {
    const end = (id: Machine, other: Machine): End => {
      if (around(other).includes(id)) return { kind: 'spot', shot: open(aspect) }
      const seat = seatInside(id, other, still)
      return { kind: 'machine', seat, front: portrait(seat, [], null, aspect, FOV), shot: open(aspect) }
    }
    return planTrip(end(from as Machine, to as Machine), end(to as Machine, from as Machine), null)
  }
  const end = (id: Level): End => {
    if (id === 'hall') return { kind: 'spot', shot: near! }
    if (id === 'internet') return { kind: 'sky', dive: (n) => divePath(scaleTo(m.room).toHall(wholeShot(aspect, FOV)), n, m.room, aspect) }
    const other = id === from ? to : from
    const seat = near || other === 'internet' || other === 'hall' ? seatInHall(id, { ...plan, focus }, near?.pos) : seatBeside(id, other, plan)
    return { kind: 'machine', seat, front: portrait(seat, rows, m.room, aspect), shot: open(aspect) }
  }
  return planTrip(end(from), end(to), rows)
}
/** As Dive flies it when nothing has to be waited for */
function seconds({ end, pace }: ReturnType<typeof trip>) {
  let [u, speed, t] = [0, 0, 0]
  for (; end - u > 0.003 && t < 60; t += 1 / 60) {
    speed = Math.min(THREE.MathUtils.damp(speed, pace(u), 5, 1 / 60), (end - u) * 4.5)
    u += speed / 60
  }
  return t
}
const gaze = (s: Shot) => s.target.clone().sub(s.pos).normalize()

describe.each([1.5, 0.55, 2.4])('at aspect %s', (aspect) => {
  it.each(hops.map((h) => [h.name, h] as const))('goes from %s without a jump or a crash', (_, hop) => {
    const { at, end, fades, pace } = trip(hop, aspect)
    const inHall = wayBetween(hop.from, hop.to) === 'hall'
    for (const [i, f] of fades.entries()) {
      expect(f.to).toBeGreaterThan(f.from)
      if (i) expect(f.from, 'one view at a time').toBeGreaterThanOrEqual(fades[i - 1].to)
    }
    /** When more than a trace of the hall can be seen */
    const shown: [number, number] = [hop.from === 'hall' ? 0 : fades[0].from + 0.08, hop.to === 'hall' ? end : fades[fades.length - 1].to - 0.08]
    /** Gathered first, since an expect() per step would take most of the time */
    const wrong: string[] = []
    let last = at(0)
    const n = end * 500
    for (let i = 1; i <= n; i++) {
      const u = (i / n) * end
      const s = at(u)
      const { x, z } = s.pos
      const say = (what: string) => wrong.push(`${what} at ${u.toFixed(3)} (${x.toFixed(2)}, ${z.toFixed(2)})`)
      if (s.pos.distanceTo(last.pos) / Math.max(1, last.pos.distanceTo(last.target)) > 0.07) say('jumps')
      // Four radians per second at most
      if (gaze(s).angleTo(gaze(last)) > 4 / 500 / pace(u)) say('spins')
      last = s
      if (!inHall || s.pos.y > 2.3 || u < shown[0] || u > shown[1]) continue
      if (racks.some((r) => Math.abs(x - r.x) < DIM.rackW / 2 + 0.04 && Math.abs(z - r.z) < DIM.rackD / 2 + 0.04)) say('inside a rack')
      for (const w of m.wall) if (Math.abs(x - w.x) < 0.5 && Math.abs(z - w.z) < w.width / 2) say(`inside ${w.id}`)
      for (const e of aisles) if ([e.x0, e.x1].some((door) => Math.abs(x - door) < 0.12) && Math.abs(z - e.z) < e.width / 2 + 0.3 && Math.abs(z - e.z) > e.leaf - 0.04) say('through a door frame')
    }
    expect(wrong.slice(0, 4)).toEqual([])
    expect(at(end).fov).toBe(hop.to === 'hall' ? 68 : FOV)
  })
})

it('never takes long enough to be a wait', () => {
  const slow = hops.map((h) => [h.name, seconds(trip(h, 1.5))] as const).sort((a, b) => b[1] - a[1])
  expect(slow.filter(([, t]) => t > 9)).toEqual([])
})

describe('where machines belong', () => {
  it('uses the one the hall is looking at', () => {
    const used = (id: Machine, topic: string, watch?: string) => seatInHall(id, { ...plan, focus: focusOf(topic, watch) }, stop(topic, watch).pos).middle.x
    expect(used('rack', 'server', 'SRV-9')).toBeCloseTo(m.racks.get('SRV-9')!.x)
    expect(used('switch', 'leaf', 'SRV-9')).toBeCloseTo(m.racks.get('SRV-9')!.x)
    expect(used('switch', 'spine')).toBeCloseTo(0)
    expect(used('gpu', 'gpu', 'GPU-2')).toBeCloseTo(m.racks.get('GPU-2')!.x)
  })
  const outers: Partial<Record<Machine, Exhibit>> = { server: buildServer(), gpu: buildGpu(), rack: buildRack() }
  it.each([['gpu', 'server'], ['block', 'gpu'], ['switch', 'rack'], ['node', 'rack']] as const)('puts the %s where the %s shows it', (inner, outer) => {
    const host = outers[outer]!
    const ids = host.parts.map((p) => p.id)
    for (const id of inTheWay(inner, outer)) expect(ids).toContain(id)
    const asked: string[] = []
    const seat = seatInside(inner, outer, (id) => { asked.push(id); return still() })
    const part = host.parts.find((p) => p.id === asked[0])!
    expect(new THREE.Box3().setFromObject(part.group).expandByScalar(0.06).containsPoint(seat.middle)).toBe(true)
  })
  // Otherwise the copper box on a GPU turns into something else on the way in
  it('draws the closed GPU in the server the same size as on its own', () => {
    const gpu = outers.gpu!
    gpu.update({ explode: 0, unboxed: 0, speed: 0, dt: 0, flows: [], faults: [] })
    const own = new THREE.Box3().setFromObject(gpu.root).applyMatrix4(seatInside('gpu', 'server', still).matrix)
    const around = new THREE.Box3()
    const size = new THREE.Vector3()
    // The copper, sticker and hoses: everything in the server that stands over this GPU's board
    const gpus = outers.server!.parts.find((p) => p.id === 'gpus')!.group
    gpus.updateWorldMatrix(true, true)
    const middle = seatInside('gpu', 'server', still).middle
    gpus.traverse((o) => {
      if (!(o instanceof THREE.InstancedMesh)) return
      for (let i = 0; i < o.count; i++) {
        const m = new THREE.Matrix4()
        o.getMatrixAt(i, m)
        o.geometry.computeBoundingBox()
        const b = o.geometry.boundingBox!.clone().applyMatrix4(m)
        if (Math.abs(b.getCenter(size).x - middle.x) < 0.9 && Math.abs(size.z - middle.z) < 0.48 && size.y > middle.y - 0.05) around.union(b)
      }
    })
    expect(around.max.x - around.min.x).toBeCloseTo(own.max.x - own.min.x, 1)
    expect(around.max.z - around.min.z).toBeLessThan(own.max.z - own.min.z + 0.02)
  })
  it('makes a core block the size of one on the die', () => {
    const size = new THREE.Box3().setFromObject(buildBlock().root).getSize(new THREE.Vector3()).multiplyScalar(seatInside('block', 'gpu', still).matrix.getMaxScaleOnAxis())
    expect(size.x).toBeCloseTo(BLOCK_SIZE[0], 3)
    expect(size.z).toBeCloseTo(BLOCK_SIZE[2], 3)
  })
  it('lands a machine in its own measures where it was asked to', () => {
    const seat = seatInHall('server', plan)
    const s = open(1.5)
    expect(moved(moved(s, seat.matrix), seat.matrix.clone().invert()).pos.distanceTo(s.pos)).toBeLessThan(1e-6)
  })
})

import * as THREE from 'three'
import { expect, it } from 'vitest'
import { enclosures } from '@/game3d/containment'
import { buildModel, DIM, ROUTER_Y } from '@/game3d/layout'
import type { Shot } from './dive'
import { learningHall } from './hall'
import { pullOutPath, routerShot } from './pullOut'

const hall = learningHall()
const m = buildModel(hall)
const racks = [...m.racks.values()]
const all = [...racks, ...m.routers, ...m.spines.values(), ...m.ibRacks.values()]
const router = m.routers[0]
const bay = {
  face: new THREE.Vector3(router.x, ROUTER_Y[1], router.z + 0.512),
  row: { minX: Math.min(...racks.map((r) => r.x)) - DIM.rackW / 2, maxX: Math.max(...racks.map((r) => r.x)) + DIM.rackW / 2, back: Math.min(...racks.map((r) => r.z)) - DIM.rackD / 2 },
}
/** In front of something in a rack, where showUnit() puts the camera */
const facing = (r: { x: number; z: number; front: number }, y: number): Shot => {
  const pos = new THREE.Vector3(r.x + r.front * 0.35, 1.65, r.z + r.front * 1.35)
  return { pos, target: new THREE.Vector3(r.x, y, r.z + r.front * 0.55).sub(pos).setLength(0.02).add(pos), fov: 68 }
}
const stops = { 'its own rack': facing(router, 1.39), 'the first leaf switch': facing(racks[0], DIM.leafY), 'the last leaf switch of that row': facing(m.racks.get('SRV-6')!, DIM.leafY) }

it.each(Object.entries(stops).flatMap(([name, shot]) => [1.5, 0.55, 2.4].map((aspect) => [name, aspect, shot] as const)))('goes between the router and %s without a jump or a crash at aspect %s', (_, aspect, near) => {
  const model = routerShot(aspect, 38)
  const { at, fade, toModel } = pullOutPath(model, near, bay, aspect)
  expect(toModel(at(0)).pos.distanceTo(model.pos)).toBeLessThan(1e-6)
  expect(toModel(at(0)).target.distanceTo(model.target)).toBeLessThan(1e-6)
  expect(at(1).pos.distanceTo(near.pos)).toBeLessThan(1e-6)
  expect(at(1).fov).toBe(near.fov)
  const gaze = (s: Shot) => s.target.clone().sub(s.pos).normalize()
  expect(gaze(at(1)).angleTo(gaze(near))).toBeLessThan(1e-4)
  const aisles = enclosures(hall)
  let last = at(0)
  for (let i = 1; i <= 600; i++) {
    const u = i / 600
    const s = at(u)
    expect(s.pos.distanceTo(last.pos), `step ${i}`).toBeLessThan(0.06)
    expect(gaze(s).angleTo(gaze(last)), `turn ${i}`).toBeLessThan(0.03)
    last = s
    // While any of the hall shows, the camera keeps clear of its racks and walks through doors, not frames
    if (u < fade[0]) continue
    for (const r of all) expect(Math.abs(s.pos.x - r.x) < DIM.rackW / 2 + 0.1 && Math.abs(s.pos.z - r.z) < DIM.rackD / 2 + 0.1, `inside a rack at ${u}`).toBe(false)
    for (const e of aisles) for (const x of [e.x0, e.x1]) {
      if (Math.abs(s.pos.x - x) < 0.12 && Math.abs(s.pos.z - e.z) < e.width / 2 + 0.3) expect(Math.abs(s.pos.z - e.z), `in the door at ${u}`).toBeLessThan(e.leaf - 0.1)
    }
  }
})

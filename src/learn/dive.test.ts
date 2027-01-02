import * as THREE from 'three'
import { expect, it } from 'vitest'
import { buildModel, DIM } from '@/game3d/layout'
import { divePath, scaleTo, wholeShot } from './dive'
import type { Shot } from './dive'
import { learningHall } from './hall'
import { DC_SIZE, DC_SPOT } from './internet'

const m = buildModel(learningHall())
const router = m.routers[0]
/** In front of a router, where showUnit() puts the camera */
const near: Shot = { pos: new THREE.Vector3(router.x + 0.35, 1.65, router.z + 1.35), target: new THREE.Vector3(router.x + 0.342, 1.65, router.z + 1.33), fov: 68 }

it('puts the hall inside the walls of the data center', () => {
  const { toModel, toHall } = scaleTo(m.room)
  for (const x of [m.room.minX, m.room.maxX]) for (const z of [m.room.minZ, m.room.maxZ]) {
    const { pos } = toModel({ pos: new THREE.Vector3(x, DIM.ceilingY, z), target: new THREE.Vector3(), fov: 38 })
    expect(Math.abs(pos.x - DC_SPOT[0])).toBeLessThanOrEqual(DC_SIZE[0] / 2 + 1e-6)
    expect(Math.abs(pos.z - DC_SPOT[1])).toBeLessThanOrEqual(DC_SIZE[2] / 2 + 1e-6)
    expect(pos.y).toBeLessThan(DC_SIZE[1] + 0.1)
  }
  expect(toHall(toModel(near)).pos.distanceTo(near.pos)).toBeLessThan(1e-9)
})

it.each([1.5, 0.9, 2.4])('flies in without a jump or a crash at aspect %s', (aspect) => {
  const far = scaleTo(m.room).toHall(wholeShot(aspect, 38))
  const { at, fade } = divePath(far, near, m.room, aspect)
  expect(at(0).pos.distanceTo(far.pos)).toBeLessThan(1e-6)
  expect(at(0).target.distanceTo(far.target)).toBeLessThan(1e-6)
  expect(at(1).pos.distanceTo(near.pos)).toBeLessThan(1e-6)
  expect(at(1).fov).toBe(near.fov)
  expect(fade[0]).toBeGreaterThan(0.1)
  expect(fade[1]).toBeLessThan(0.7)
  const rows = [...new Set([router.z, ...[...m.racks.values()].map((r) => r.z)])]
  let last = at(0)
  for (let i = 1; i <= 400; i++) {
    const s = at(i / 400)
    // Never further in one step than a small share of what is left to go
    const away = last.pos.distanceTo(last.target)
    expect(s.pos.distanceTo(last.pos) / away, `step ${i}`).toBeLessThan(0.05)
    // Once down among the cable trays it has to be between two rows
    if (s.pos.y < DIM.pipeY + 0.1) for (const z of rows) expect(Math.abs(s.pos.z - z), `height ${s.pos.y.toFixed(2)}`).toBeGreaterThan(DIM.rackD / 2)
    last = s
  }
})

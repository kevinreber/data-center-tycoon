import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { PersonKit } from './person'
import type { Activity } from './person'

/** Every joint angle and the body's offsets, so two frames can be compared */
function snapshot(group: THREE.Object3D): number[] {
  const out: number[] = []
  group.traverse((o) => {
    if (o instanceof THREE.Mesh) return
    out.push(o.rotation.x, o.rotation.y, o.rotation.z, o.position.x * 5, o.position.y * 5)
  })
  return out
}

/** Runs a sequence of activities at 60 frames a second and returns the largest change from one frame to the next */
function largestStep(sequence: [Activity, number][], id = 'tech-7') {
  const kit = new PersonKit()
  const person = kit.create({ id, role: 'electrician', title: null })
  const dt = 1 / 60
  let stride = 0
  let worst = 0
  let at = ''
  // Settle into the first activity before measuring, as the scene does when someone appears
  for (let i = 0; i < 20; i++) person.pose(0.05, sequence[0][0], 0)
  let last = snapshot(person.group)
  for (const [activity, seconds] of sequence) {
    for (let f = 0; f < seconds * 60; f++) {
      const walking = activity === 'walking' || activity === 'jogging'
      if (walking) stride += dt * 1.1 * 5
      person.pose(dt, activity, stride, 1.1)
      const now = snapshot(person.group)
      now.forEach((v, i) => {
        const d = Math.abs(v - last[i])
        if (d > worst) {
          worst = d
          at = `${activity} frame ${f}`
        }
      })
      last = now
    }
  }
  kit.dispose()
  return { worst, at }
}

describe('technician poses', () => {
  it('moves smoothly from kneeling to walking and back, never jumping in one frame', () => {
    const { worst, at } = largestStep([['kneeling', 1], ['walking', 1.5], ['kneeling', 1.5], ['walking', 1]])
    // A tenth of a radian, or two centimetres, a frame is a brisk but continuous movement at 60 fps
    expect(worst, at).toBeLessThan(0.1)
  })

  it('blends between every pair of standing activities', () => {
    const all: Activity[] = ['working', 'patching', 'scanning', 'typing', 'radio', 'talking', 'reading', 'kneeling', 'walking', 'jogging']
    // A jog moves its knees faster than that on its own; a change must never be quicker than the activity itself
    const own = Object.fromEntries(all.map((a) => [a, largestStep([[a, 3]]).worst]))
    for (const a of all) {
      for (const b of all) {
        if (a === b) continue
        const { worst, at } = largestStep([[a, 0.6], [b, 1.2]])
        expect(worst, `${a} to ${b}: ${at}`).toBeLessThan(Math.max(0.1, own[a] * 1.1, own[b] * 1.1))
      }
    }
  })

  it('turns between speaking and listening without snapping', () => {
    for (const id of ['tech-1', 'tech-2', 'tech-3', 'tech-4', 'tech-5', 'tech-6']) {
      const { worst, at } = largestStep([['talking', 12], ['radio', 22]], id)
      expect(worst, `${id}: ${at}`).toBeLessThan(0.1)
    }
  })
})

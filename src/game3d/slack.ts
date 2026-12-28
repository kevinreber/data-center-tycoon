// Cables as they hang in a real hall: the free spans between supports droop or bow a little, each
// rack keeps a coil of spare cable on its roof, and no two cables in a bundle are quite alike.
// The routes in layout.ts stay straight; this shapes them only for drawing.
import type { Vec3 } from './layout'
import { DIM } from './layout'

/** A steady number in [0, 1) for a cable, so it looks the same on every rebuild */
export function hash01(key: string, salt = 0): number {
  let h = 2166136261 ^ salt
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619)
  h = Math.imul(h ^ (h >>> 15), 2246822507)
  h = Math.imul(h ^ (h >>> 13), 3266489909)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** Deepest droop of a level span, kept well clear of the raceway wall the span crosses */
export const MAX_DROOP = 0.025
/** Furthest a hanging riser bows out from a straight line */
export const MAX_BOW = 0.05

/**
 * Bends the segments listed in `free` (segment i runs from point i to point i + 1): level spans droop
 * in the middle and upright ones bow outwards, away from the corners at their ends, as slack cable does.
 * Returns the new points and which of them were added, so corner rounding leaves those alone
 */
export function hang(points: Vec3[], free: number[] | undefined, key: string): { points: Vec3[]; added: Set<number> } {
  const added = new Set<number>()
  if (!free?.length) return { points, added }
  const out: Vec3[] = []
  const slackness = 0.6 + hash01(key, 1) * 0.6
  for (let i = 0; i < points.length; i++) {
    out.push(points[i])
    if (!free.includes(i) || i + 1 >= points.length) continue
    const a = points[i]
    const b = points[i + 1]
    const run = Math.hypot(b[0] - a[0], b[2] - a[2])
    const rise = Math.abs(b[1] - a[1])
    const len = Math.hypot(run, rise)
    if (len < 0.05) continue
    const steps = len > 0.5 ? 5 : 3
    let offset: (t: number) => Vec3
    if (rise < run * 0.2) {
      const droop = Math.min(MAX_DROOP, 0.07 * len * slackness)
      offset = (t) => [0, -4 * t * (1 - t) * droop, 0]
    } else {
      // Outwards is where the cable came from and away from where it goes next
      const before = points[i - 1] ?? a
      const after = points[i + 2] ?? b
      let ox = (a[0] - before[0]) - (after[0] - b[0])
      let oz = (a[2] - before[2]) - (after[2] - b[2])
      const n = Math.hypot(ox, oz)
      if (n < 1e-6) continue
      ox /= n
      oz /= n
      const bow = Math.min(MAX_BOW, 0.04 * len * slackness)
      offset = (t) => {
        const s = Math.sin(Math.PI * t) * bow
        return [ox * s, 0, oz * s]
      }
    }
    for (let s = 1; s < steps; s++) {
      const t = s / steps
      const d = offset(t)
      added.add(out.length)
      out.push([a[0] + (b[0] - a[0]) * t + d[0], a[1] + (b[1] - a[1]) * t + d[1], a[2] + (b[2] - a[2]) * t + d[2]])
    }
  }
  return { points: out, added }
}

/** Where a rack's spare coil lies on its roof: the front corner on the +x side, clear of the cables crossing the roof */
export function coilSpot(rack: { x: number; z: number; front: 1 | -1 }): { x: number; z: number; r: number } {
  return { x: rack.x + 0.15, z: rack.z + rack.front * 0.3, r: 0.085 }
}

/** A few loose turns of spare cable lying on a rack roof, its two ends tucked down through the roof */
export function serviceLoop(rack: { x: number; z: number; front: 1 | -1 }, key: string, thickness: number): Vec3[] {
  const { x, z, r } = coilSpot(rack)
  const turns = 2 + Math.floor(hash01(key, 2) * 2)
  const start = hash01(key, 3) * Math.PI * 2
  const roof = DIM.rackH + thickness
  const perTurn = 14
  const pts: Vec3[] = []
  const at = (k: number): Vec3 => {
    const a = start + (k / perTurn) * Math.PI * 2
    // Loose turns: each a little rounder or flatter than the last, and resting on the one below
    const turn = k / perTurn
    const wobble = 1 + 0.08 * Math.sin(turn * 2.3 + hash01(key, 4) * 6) + 0.04 * Math.sin(a * 2 + hash01(key, 5) * 6)
    const rr = r * wobble * (1 - 0.06 * turn)
    return [x + Math.cos(a) * rr, roof + Math.min(turn, turns - 0.5) * thickness * 1.6, z + Math.sin(a) * rr * 0.82]
  }
  const first = at(0)
  pts.push([first[0], DIM.rackH - 0.03, first[2]], [first[0], roof, first[2]])
  for (let k = 1; k <= turns * perTurn; k++) pts.push(at(k))
  const last = pts[pts.length - 1]
  pts.push([last[0], DIM.rackH - 0.03, last[2]])
  return pts
}

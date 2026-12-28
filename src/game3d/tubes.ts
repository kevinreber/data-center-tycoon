import { BufferAttribute, BufferGeometry, Color, Vector3 } from 'three'
import type { Vec3 } from './layout'

export interface TubeRange { start: number; count: number }

/** Polyline with its corners replaced by short bends, since cables have a minimum bend radius. Points listed in `keep` already lie on a curve and pass through as they are */
export function roundCorners(points: Vec3[], radius: number, steps = 4, keep?: Set<number>): Vector3[] {
  const raw = points.map((p) => new Vector3(...p))
  const kept: boolean[] = []
  const pts = raw.filter((p, i) => {
    const take = i === 0 || p.distanceToSquared(raw[i - 1]) > 1e-6
    if (take) kept.push(!!keep?.has(i))
    return take
  })
  if (pts.length < 3) return pts
  const out: Vector3[] = [pts[0]]
  for (let i = 1; i < pts.length - 1; i++) {
    if (kept[i]) {
      out.push(pts[i])
      continue
    }
    const toPrev = pts[i - 1].clone().sub(pts[i])
    const toNext = pts[i + 1].clone().sub(pts[i])
    const r = Math.min(radius, toPrev.length() * 0.45, toNext.length() * 0.45)
    const a = pts[i].clone().addScaledVector(toPrev.normalize(), r)
    const b = pts[i].clone().addScaledVector(toNext.normalize(), r)
    for (let s = 0; s <= steps; s++) {
      const t = s / steps
      out.push(a.clone().multiplyScalar((1 - t) ** 2).addScaledVector(pts[i], 2 * t * (1 - t)).addScaledVector(b, t * t))
    }
  }
  out.push(pts[pts.length - 1])
  return out
}

/** Merges many cables into one vertex-colored mesh; ranges let a single cable be recolored. `radius` may differ per cable */
export function buildTubes(paths: Vector3[][], radius: number | ((i: number) => number), sides = 5): { geometry: BufferGeometry; ranges: TubeRange[] } {
  const total = paths.reduce((n, p) => n + p.length * sides, 0)
  const position = new Float32Array(total * 3)
  const normal = new Float32Array(total * 3)
  const color = new Float32Array(total * 3).fill(1)
  const index: number[] = []
  const ranges: TubeRange[] = []
  const tangent = new Vector3()
  const n1 = new Vector3()
  const n2 = new Vector3()
  const dir = new Vector3()
  let v = 0
  paths.forEach((path, pi) => {
    const start = v
    const rad = typeof radius === 'number' ? radius : radius(pi)
    n1.set(0, 0, 0)
    path.forEach((p, i) => {
      tangent.copy(path[Math.min(i + 1, path.length - 1)]).sub(path[Math.max(i - 1, 0)]).normalize()
      if (i === 0) n1.set(Math.abs(tangent.x) < 0.9 ? 1 : 0, Math.abs(tangent.x) < 0.9 ? 0 : 1, 0)
      n1.addScaledVector(tangent, -n1.dot(tangent)).normalize()
      n2.crossVectors(tangent, n1)
      for (let s = 0; s < sides; s++) {
        const a = (s / sides) * Math.PI * 2
        dir.copy(n1).multiplyScalar(Math.cos(a)).addScaledVector(n2, Math.sin(a))
        dir.toArray(normal, v * 3)
        position[v * 3] = p.x + dir.x * rad
        position[v * 3 + 1] = p.y + dir.y * rad
        position[v * 3 + 2] = p.z + dir.z * rad
        if (i > 0) {
          const next = v - s + ((s + 1) % sides)
          index.push(v - sides, next - sides, v, v, next - sides, next)
        }
        v++
      }
    })
    ranges.push({ start, count: v - start })
  })
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(position, 3))
  geometry.setAttribute('normal', new BufferAttribute(normal, 3))
  geometry.setAttribute('color', new BufferAttribute(color, 3))
  geometry.setIndex(index)
  return { geometry, ranges }
}

export function paintTubes(geometry: BufferGeometry, ranges: TubeRange[], colorOf: (i: number) => Color) {
  const attr = geometry.getAttribute('color') as BufferAttribute
  ranges.forEach(({ start, count }, i) => {
    const c = colorOf(i)
    for (let v = start; v < start + count; v++) attr.setXYZ(v, c.r, c.g, c.b)
  })
  attr.needsUpdate = true
}

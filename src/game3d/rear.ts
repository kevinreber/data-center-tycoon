// Cabling at the back of a rack: power cords to the vertical strips, and management leads to a small switch.
// Pure geometry, so it can be unit tested.
import type { RackPos, TrunkSide, Vec3 } from './layout'

export type RearKind = 'server' | 'gpu' | 'switch'
export interface RearDevice { kind: RearKind; /** Bottom edge */ y: number; height: number }

/** Distances in meters. Depths are measured from the rack center towards its rear. */
export const REAR = {
  deviceZ: 0.33,
  psuX: 0.19,
  portX: 0.06,
  bundleX: 0.155,
  bundleZ: 0.41,
  stripX: 0.25,
  stripZ: 0.47,
  stripFrom: 0.12,
  stripTo: 1.88,
  /** Rear-facing management switch, between the top server and the leaf switch */
  switchY: 1.8,
  switchH: 0.044,
} as const

export interface Cord { feed: TrunkSide; points: Vec3[] }
export interface RearCabling { cords: Cord[]; leads: Vec3[][] }

/** Heights of the power supplies on each side, as fractions of the device */
const SUPPLIES: Record<RearKind, number[]> = { server: [0.5], gpu: [0.16, 0.39, 0.62], switch: [0.5] }

/** Feed A hangs on the same side as its busway tap-off */
export const feedSide = (feed: TrunkSide) => (feed === 'A' ? -1 : 1)

export function rearCabling(p: RackPos, devices: RearDevice[], feeds: TrunkSide[]): RearCabling {
  const back = (d: number) => p.z - p.front * d
  // Left and right as seen by someone standing behind the rack
  const across = (right: number) => p.x - p.front * right
  const cords: Cord[] = []
  for (const d of devices) {
    for (const part of SUPPLIES[d.kind]) {
      const y = d.y + d.height * part
      for (const feed of feeds) {
        const s = feedSide(feed)
        const socket = Math.min(REAR.stripTo - 0.14, y + 0.015)
        cords.push({
          feed,
          points: [
            [p.x + s * REAR.psuX, y, back(REAR.deviceZ)], [p.x + s * REAR.psuX, y, back(0.4)],
            [p.x + s * 0.205, socket - 0.02, back(0.53)], [p.x + s * REAR.stripX, socket, back(0.535)],
            [p.x + s * REAR.stripX, socket, back(REAR.stripZ + 0.03)],
          ],
        })
      }
    }
  }
  const managed = devices.filter((d) => d.kind !== 'switch')
  const leads = managed.map((d, i): Vec3[] => {
    const y = d.y + d.height * (d.kind === 'gpu' ? 0.82 : 0.28)
    const lane = across(REAR.bundleX + ((i % 4) - 1.5) * 0.007)
    const depth = back(REAR.bundleZ + Math.floor(i / 4) * 0.007)
    const port = across(0.12 - i * 0.0155)
    const top = REAR.switchY + REAR.switchH * 0.45
    return [
      [across(REAR.portX), y, back(REAR.deviceZ)], [across(REAR.portX), y, depth], [lane, y + 0.02, depth],
      [lane, REAR.switchY - 0.035, depth], [port, REAR.switchY - 0.02, back(0.4)], [port, top, back(0.375)], [port, top, back(REAR.deviceZ)],
    ]
  })
  return { cords, leads }
}

// Liquid cooling at the rack: rear-door heat exchangers, direct-to-chip manifolds and hoses,
// immersion tanks, and the coolant distribution unit at the row end. Pure geometry for tests.
import type { LiquidCoolingType } from '@/stores/types'
import { DIM } from './layout'
import type { RackPos, Vec3 } from './layout'
import type { MachineShape } from './machines'
import { REAR } from './rear'
import type { RearDevice } from './rear'

export type LiquidKey = 'painted' | 'steel' | 'coil' | 'coolant' | 'light' | 'cduFront'
export interface LiquidPart { key: LiquidKey; shape: MachineShape; pos: Vec3; size: Vec3; color?: string; rot?: Vec3; shadow?: boolean }
export interface Hose { points: Vec3[]; supply: boolean }
export interface LiquidBuild { parts: LiquidPart[]; hoses: Hose[] }

export const COOLANT = { supply: '#2a6fd6', return: '#d23c2c', hoseR: 0.009 } as const
/** Depth of a rear-door heat exchanger beyond the back of the rack */
export const RDHX_DEPTH = 0.12
export const TANK_H = 1.08

/** Rear door or manifolds for one rack; nothing for air-cooled and immersion racks */
export function rackLiquid(p: RackPos, type: LiquidCoolingType, devices: RearDevice[]): LiquidBuild {
  const out: LiquidBuild = { parts: [], hoses: [] }
  const f = p.front
  const back = (d: number) => p.z - f * d
  const faceRear: Vec3 = [0, f === 1 ? Math.PI : 0, 0]
  const rear = DIM.rackD / 2
  const floorPort = (x: number, d: number) => out.parts.push({ key: 'painted', shape: 'box', pos: [x, 0.004, back(d)], size: [0.07, 0.008, 0.07], color: '#141618', shadow: false })

  if (type === 'rear_door_hx') {
    const d = rear + RDHX_DEPTH / 2 + 0.005
    const h = DIM.rackH - 0.1
    out.parts.push({ key: 'painted', shape: 'box', pos: [p.x, 0.06 + h / 2, back(d)], size: [DIM.rackW - 0.01, h, RDHX_DEPTH], color: '#3a4146' })
    out.parts.push({ key: 'coil', shape: 'plane', pos: [p.x, 0.06 + h / 2, back(rear + RDHX_DEPTH + 0.007)], size: [DIM.rackW - 0.05, h - 0.04, 1], rot: faceRear, shadow: false })
    // Hinges on one side, latch handle on the other, as seen from the hot aisle
    const hinge = p.x + f * (DIM.rackW / 2 - 0.01)
    for (const y of [0.35, 1.0, 1.65]) out.parts.push({ key: 'steel', shape: 'cyl', pos: [hinge, y, back(rear + 0.01)], size: [0.02, 0.09, 0.02] })
    out.parts.push({ key: 'steel', shape: 'box', pos: [p.x - f * (DIM.rackW / 2 - 0.05), 1.05, back(rear + RDHX_DEPTH + 0.02)], size: [0.02, 0.22, 0.025] })
    // Flexible hoses from the bottom of the coil into the floor
    for (const [dx, supply] of [[-0.09, true], [0.09, false]] as const) {
      const x = p.x + dx
      // Straight down from the bottom of the coil into the floor below the door
      out.hoses.push({ supply, points: [[x, 0.06, back(rear + RDHX_DEPTH / 2)], [x, 0.0, back(rear + RDHX_DEPTH / 2)]] })
      floorPort(x, rear + RDHX_DEPTH / 2)
    }
    return out
  }

  if (type === 'direct_to_chip') {
    // Supply and return manifolds stand in the middle of the back, behind the servers
    const depth = 0.5
    const from = 0.14
    const to = REAR.switchY - 0.07
    const across = (right: number) => p.x - f * right
    for (const [side, supply] of [[-1, true], [1, false]] as const) {
      const x = across(side * 0.035)
      out.parts.push({ key: 'painted', shape: 'box', pos: [x, (from + to) / 2, back(depth)], size: [0.03, to - from, 0.03], color: '#a3adb4' })
      out.parts.push({ key: 'painted', shape: 'box', pos: [x, to + 0.015, back(depth)], size: [0.034, 0.03, 0.034], color: supply ? COOLANT.supply : COOLANT.return })
      out.hoses.push({ supply, points: [[x, from, back(depth)], [x, 0.0, back(depth)]] })
      floorPort(x, depth)
      for (const d of devices) {
        if (d.kind === 'switch') continue
        const y = d.y + d.height * (supply ? 0.45 : 0.6)
        const port = across(side * 0.1)
        out.parts.push({ key: 'steel', shape: 'cyl', pos: [x, y, back(depth - 0.024)], size: [0.018, 0.028, 0.018], rot: [Math.PI / 2, 0, 0] })
        out.hoses.push({ supply, points: [[x, y, back(depth - 0.03)], [x, y, back(0.44)], [port, y, back(0.39)], [port, y, back(REAR.deviceZ)]] })
      }
    }
  }
  return out
}

/** Single-phase immersion: the servers stand upright in a tank of dielectric fluid */
export function immersionTank(p: RackPos, servers: number): LiquidPart[] {
  const out: LiquidPart[] = []
  const f = p.front
  const w = DIM.rackW - 0.02
  const d = DIM.rackD - 0.02
  const H = TANK_H
  out.push({ key: 'painted', shape: 'box', pos: [p.x, 0.04, p.z], size: [w - 0.04, 0.08, d - 0.04], color: '#1b1f22' })
  out.push({ key: 'painted', shape: 'box', pos: [p.x, 0.08 + (H - 0.12) / 2, p.z], size: [w, H - 0.12, d], color: '#c9d0d5' })
  // Rim around the open top, and the fluid just below it
  for (const s of [-1, 1]) {
    out.push({ key: 'steel', shape: 'box', pos: [p.x + s * (w / 2 - 0.02), H - 0.03, p.z], size: [0.04, 0.03, d] })
    out.push({ key: 'steel', shape: 'box', pos: [p.x, H - 0.03, p.z + s * (d / 2 - 0.02)], size: [w, 0.03, 0.04] })
  }
  out.push({ key: 'coolant', shape: 'plane', pos: [p.x, H - 0.07, p.z], size: [w - 0.08, d - 0.08, 1], rot: [-Math.PI / 2, 0, 0], shadow: false })
  // Each game server is a sled of four boards, each with its lifting handle above the fluid
  const boards = Math.max(1, servers * 4)
  const pitch = (d - 0.16) / Math.max(boards, 8)
  for (let i = 0; i < boards; i++) {
    const z = p.z + f * (d / 2 - 0.1 - i * pitch)
    out.push({ key: 'painted', shape: 'box', pos: [p.x, H - 0.06, z], size: [w - 0.14, 0.05, 0.012], color: '#262b2f' })
    out.push({ key: 'steel', shape: 'box', pos: [p.x, H - 0.012, z], size: [0.12, 0.014, 0.01] })
  }
  // Level gauge and controller on the front
  out.push({ key: 'painted', shape: 'box', pos: [p.x, 0.75, p.z + f * (d / 2 + 0.012)], size: [0.22, 0.14, 0.024], color: '#15181a' })
  out.push({ key: 'light', shape: 'box', pos: [p.x, 0.77, p.z + f * (d / 2 + 0.025)], size: [0.18, 0.08, 0.002], color: '#2bd4c8', shadow: false })
  // Open frame above the tank carries the leaf switch at the front and power at the back
  for (const dx of [-1, 1]) for (const dz of [-1, 1]) {
    out.push({ key: 'steel', shape: 'box', pos: [p.x + dx * (w / 2 - 0.02), (H + DIM.rackH) / 2, p.z + dz * (d / 2 - 0.02)], size: [0.03, DIM.rackH - H, 0.03] })
  }
  for (const dz of [-1, 1]) out.push({ key: 'steel', shape: 'box', pos: [p.x, DIM.rackH - 0.015, p.z + dz * (d / 2 - 0.02)], size: [w, 0.03, 0.03] })
  for (const dx of [-1, 1]) out.push({ key: 'steel', shape: 'box', pos: [p.x + dx * (w / 2 - 0.02), DIM.rackH - 0.015, p.z], size: [0.03, 0.03, d] })
  out.push({ key: 'painted', shape: 'box', pos: [p.x, DIM.rackH - 0.06, p.z - f * 0.4], size: [0.44, 0.06, 0.12], color: '#24282c' })
  return out
}

/** Coolant distribution unit beside the end of a row: a rack-sized cabinet with pipes into the floor */
export function cduParts(x: number, z: number, front: 1 | -1): LiquidBuild {
  const out: LiquidBuild = { parts: [], hoses: [] }
  const h = DIM.rackH
  out.parts.push({ key: 'painted', shape: 'box', pos: [x, h / 2, z], size: [DIM.rackW, h, DIM.rackD], color: '#d5dade' })
  out.parts.push({ key: 'cduFront', shape: 'plane', pos: [x, h / 2, z + front * (DIM.rackD / 2 + 0.003)], size: [DIM.rackW - 0.02, h - 0.02, 1], rot: [0, front === 1 ? 0 : Math.PI, 0] })
  for (const [dx, supply] of [[-0.12, true], [0.12, false]] as const) {
    const px = x + dx
    const pz = z - front * (DIM.rackD / 2 + 0.07)
    out.parts.push({ key: 'painted', shape: 'box', pos: [px, 0.5, z - front * (DIM.rackD / 2 + 0.02)], size: [0.09, 0.09, 0.04], color: supply ? COOLANT.supply : COOLANT.return })
    out.hoses.push({ supply, points: [[px, 0.5, z - front * DIM.rackD / 2], [px, 0.5, pz], [px, 0.0, pz]] })
    out.parts.push({ key: 'painted', shape: 'box', pos: [px, 0.004, pz], size: [0.1, 0.008, 0.1], color: '#141618', shadow: false })
  }
  return out
}

// Cooling and power machines along the walls, built from simple parts plus one drawn front each
import type { Vec3, WallKind, WallUnit } from './layout'

export type MachineKey = 'painted' | 'steel' | 'light' | 'alarm' | 'polycarbonate' | 'coolant' | `${WallKind}Front`
export type MachineShape = 'box' | 'plane' | 'cyl' | 'drum'
export type PutPart = (key: MachineKey, shape: MachineShape, pos: Vec3, size: Vec3, opts?: { color?: string; rot?: Vec3; shadow?: boolean }) => void

export const WALL_STYLE: Record<WallKind, { h: number; d: number; color: string }> = {
  crac: { h: 1.95, d: 0.85, color: '#dfe3e6' },
  crah: { h: 2.1, d: 0.9, color: '#dfe3e6' },
  in_row: { h: 2, d: 0.7, color: '#2b3034' },
  immersion_pod: { h: 1.05, d: 0.95, color: '#c9d0d5' },
  pdu: { h: 2, d: 0.8, color: '#c3c8cc' },
  chiller: { h: 2.3, d: 1, color: '#5b6b76' },
}

const DARK = '#1b1f22'

export function buildMachine(put: PutPart, u: WallUnit) {
  const { h, d, color } = WALL_STYLE[u.kind]
  const inward = u.side === 'A' ? 1 : -1
  const w = u.width
  const half = d / 2
  /** Local position: out from the machine's centre towards the room, up, and along the wall to the viewer's right */
  const at = (out: number, up: number, along: number): Vec3 => [u.x + inward * out, up, u.z - inward * along]
  const box = (out: number, up: number, along: number, size: Vec3, tint: string) => put('painted', 'box', at(out, up, along), size, { color: tint })
  const alongWall: Vec3 = [Math.PI / 2, 0, 0]
  const facing: Vec3 = [0, (inward * Math.PI) / 2, 0]
  const lamp = (out: number, up: number, along: number) => {
    if (u.operational) put('light', 'box', at(out, up, along), [0.02, 0.05, 0.05], { color: '#2fe08a', shadow: false })
    else put('alarm', 'box', at(out, up, along), [0.03, 0.08, 0.08], { shadow: false })
  }
  /** Plinth, body, drawn front, seams down the sides and door handles */
  const cabinet = (handles: number[]) => {
    box(-0.02, 0.05, 0, [d - 0.06, 0.1, w - 0.04], DARK)
    box(0, 0.1 + (h - 0.1) / 2, 0, [d, h - 0.1, w], color)
    put(`${u.kind}Front`, 'plane', at(half + 0.003, 0.1 + (h - 0.1) / 2, 0), [w - 0.01, h - 0.11, 1], { rot: facing })
    for (const end of [-1, 1]) {
      box(0, h * 0.55, end * (w / 2 + 0.001), [0.008, h * 0.85, 0.004], '#6f787e')
      for (const y of [0.25, h - 0.15]) box(0, y, end * (w / 2 + 0.001), [d * 0.9, 0.006, 0.004], '#6f787e')
    }
    for (const z of handles) {
      put('steel', 'cyl', at(half + 0.04, 1.05, z), [0.02, 0.26, 0.02])
      for (const y of [0.94, 1.16]) put('steel', 'box', at(half + 0.02, y, z), [0.04, 0.014, 0.014])
    }
  }

  if (u.kind === 'crac' || u.kind === 'crah') {
    cabinet([-0.05, 0.05])
    // Blower hoods on the roof
    for (const z of [-w / 4, w / 4]) {
      box(-0.03, h + 0.05, z, [d * 0.72, 0.1, w * 0.4], '#aeb6bb')
      put('painted', 'drum', at(-0.03, h + 0.105, z), [0.46, 0.02, 0.46], { color: DARK })
      put('steel', 'drum', at(-0.03, h + 0.118, z), [0.14, 0.02, 0.14])
      for (const turn of [0, Math.PI / 3, (2 * Math.PI) / 3]) {
        put('steel', 'box', at(-0.03, h + 0.12, z), [0.46, 0.01, 0.018], { rot: [0, turn, 0] })
      }
    }
    lamp(half + 0.012, h - 0.12, w * 0.42)
  } else if (u.kind === 'in_row') {
    cabinet([-w * 0.42])
    lamp(half + 0.012, h - 0.08, w * 0.42)
  } else if (u.kind === 'pdu') {
    cabinet([-0.05, 0.05])
    // Conduits carry the feed up from the roof
    for (const [i, tint] of ['#c8372d', '#2d62c8', '#c8372d'].entries()) {
      put('steel', 'cyl', at(-0.15, h + 0.35, (i - 1) * 0.2), [0.07, 0.7, 0.07])
      put('painted', 'cyl', at(-0.15, h + 0.04, (i - 1) * 0.2), [0.11, 0.07, 0.11], { color: tint })
    }
    box(-0.15, h + 0.72, 0, [0.16, 0.1, w * 0.8], '#aab1b6')
    lamp(half + 0.012, h - 0.12, w * 0.42)
  } else if (u.kind === 'immersion_pod') {
    // Open tank with a glass lid: coolant glows over boards standing on edge
    put('immersion_podFront', 'plane', at(half + 0.003, 0.48, 0), [w - 0.01, 0.84, 1], { rot: facing })
    box(0, 0.05, 0, [d - 0.06, 0.1, w - 0.04], DARK)
    box(0, 0.43, 0, [d - 0.1, 0.7, w - 0.1], '#20282d')
    for (const side of [-1, 1]) {
      box(side * (half - 0.04), 0.5, 0, [0.08, 0.84, w], color)
      box(0, 0.5, side * (w / 2 - 0.04), [d, 0.84, 0.08], color)
    }
    put('coolant', 'box', at(0, 0.86, 0), [d - 0.16, 0.02, w - 0.16], { shadow: false })
    for (let z = -w / 2 + 0.16; z < w / 2 - 0.12; z += 0.09) {
      box(0, 0.83, z, [d - 0.3, 0.12, 0.03], '#39454c')
      put('light', 'box', at(half - 0.2, 0.895, z), [0.02, 0.006, 0.012], { color: '#4dffa0', shadow: false })
    }
    put('polycarbonate', 'box', at(0, 0.95, 0), [d - 0.04, 0.02, w - 0.04], { shadow: false })
    put('steel', 'cyl', at(half - 0.06, 0.99, 0), [0.025, w * 0.5, 0.025], { rot: alongWall })
    lamp(half + 0.012, 0.8, w * 0.42)
  } else {
    chiller()
  }

  /** Water-cooled chiller on a steel skid: two shell-and-tube barrels, a compressor and a control panel */
  function chiller() {
    const L = w - 0.1
    for (const out of [-0.36, 0.36]) box(out, 0.07, 0, [0.1, 0.14, w], '#2c3236')
    for (const z of [-L * 0.38, 0, L * 0.38]) box(0, 0.11, z, [0.74, 0.06, 0.08], '#2c3236')
    const barrel = (out: number, up: number, size: number, tint: string) => {
      put('painted', 'drum', at(out, up, 0), [size, L * 0.9, size], { rot: alongWall, color: tint })
      for (const end of [-1, 1]) {
        put('painted', 'drum', at(out, up, end * L * 0.45), [size + 0.07, 0.05, size + 0.07], { rot: alongWall, color: '#8b969d' })
        put('painted', 'drum', at(out, up, end * L * 0.475), [size - 0.04, 0.06, size - 0.04], { rot: alongWall, color: tint })
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2
          put('steel', 'cyl', at(out + Math.cos(a) * (size / 2 + 0.012), up + Math.sin(a) * (size / 2 + 0.012), end * L * 0.47), [0.02, 0.03, 0.02], { rot: alongWall })
        }
      }
      for (const z of [-L * 0.25, L * 0.25]) box(out, up - size / 2 - 0.03, z, [size * 0.75, 0.12, 0.06], '#2c3236')
    }
    // Evaporator (foam-insulated, black) below, condenser above
    barrel(-0.06, 0.52, 0.56, '#23292d')
    barrel(-0.06, 1.2, 0.5, color)
    // Compressor, its motor and the refrigerant lines
    put('painted', 'drum', at(-0.27, 1.72, -L * 0.14), [0.4, L * 0.3, 0.4], { rot: alongWall, color: '#4a5a66' })
    put('painted', 'drum', at(-0.27, 1.72, L * 0.13), [0.32, L * 0.26, 0.32], { rot: alongWall, color: '#78868f' })
    for (let i = 0; i < 6; i++) put('painted', 'drum', at(-0.27, 1.72, L * (0.04 + i * 0.035)), [0.36, 0.01, 0.36], { rot: alongWall, color: '#5f6c75' })
    put('painted', 'cyl', at(-0.27, 1.48, -L * 0.2), [0.14, 0.24, 0.14], { color: '#b06a3c' })
    put('painted', 'cyl', at(-0.34, 1.12, -L * 0.1), [0.1, 1.1, 0.1], { color: '#b06a3c' })
    box(-0.27, 1.97, 0, [0.4, 0.05, L * 0.75], '#39434a')
    // Chilled-water risers meet the overhead drops, which are offset the same way on both walls
    for (const [out, along, tint] of [[0, 0, '#2a7fc0'], [0.24, 0.24, '#2f9e78']] as const) {
      put('painted', 'cyl', at(out, 1.55, -inward * along), [0.1, 1.5, 0.1], { color: tint })
      for (const y of [1.5, 2.15]) put('steel', 'drum', at(out, y, -inward * along), [0.17, 0.03, 0.17])
    }
    // Control panel on the aisle side
    box(0.39, 1.12, -L * 0.22, [0.16, 0.95, L * 0.42], '#d9dee1')
    put('chillerFront', 'plane', at(0.473, 1.12, -L * 0.22), [L * 0.42 - 0.01, 0.94, 1], { rot: facing })
    for (const z of [-L * 0.4, -L * 0.04]) box(0.38, 0.4, z, [0.05, 0.56, 0.05], '#2c3236')
    // Pressure gauges on short stems from the shell: printed dials with a needle, not lamps
    for (const z of [L * 0.24, L * 0.36]) {
      put('steel', 'cyl', at(0.255, 1.2, z), [0.016, 0.03, 0.016], { rot: [0, 0, Math.PI / 2] })
      put('steel', 'drum', at(0.28, 1.2, z), [0.09, 0.022, 0.09], { rot: [0, 0, Math.PI / 2] })
      put('painted', 'drum', at(0.2915, 1.2, z), [0.074, 0.002, 0.074], { rot: [0, 0, Math.PI / 2], color: '#eceae3' })
      put('painted', 'box', at(0.2935, 1.205, z + 0.008), [0.002, 0.026, 0.003], { rot: [0.6, 0, 0], color: '#20262a' })
    }
    lamp(0.48, 1.54, -L * 0.4)
  }
}

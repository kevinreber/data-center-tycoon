// Cooling and power machines along the walls, modelled part by part: doors standing off the body,
// slatted grilles, screens in bezels, buttons and breakers. Only screens and print are textures.
import type { Vec3, WallKind, WallUnit } from './layout'

export type MachineKey = 'painted' | 'steel' | 'light' | 'alarm' | 'polycarbonate' | 'coolant' | 'screen' | 'hazard' | 'perf' | `${WallKind}Label`
export type MachineShape = 'box' | 'plane' | 'cyl' | 'drum' | 'ball'
export type PutPart = (key: MachineKey, shape: MachineShape, pos: Vec3, size: Vec3, opts?: { color?: string; rot?: Vec3; shadow?: boolean }) => void

export const WALL_STYLE: Record<WallKind, { h: number; d: number; color: string }> = {
  crac: { h: 1.95, d: 0.85, color: '#dfe3e6' },
  crah: { h: 2.1, d: 0.9, color: '#dfe3e6' },
  in_row: { h: 2, d: 0.7, color: '#2b3034' },
  immersion_pod: { h: 1.05, d: 0.95, color: '#c9d0d5' },
  pdu: { h: 2, d: 0.8, color: '#c3c8cc' },
  chiller: { h: 2.3, d: 1, color: '#5b6b76' },
}

/** Name printed on each machine; aspect is the label's width over its height */
export const MACHINE_LABELS: Record<WallKind, { text: string; aspect: number; ink: string }> = {
  crac: { text: 'CRAC', aspect: 3.2, ink: '#39434a' },
  crah: { text: 'CRAH', aspect: 3.2, ink: '#39434a' },
  in_row: { text: 'IN-ROW COOLER', aspect: 8, ink: '#c9d0d5' },
  immersion_pod: { text: 'IMMERSION', aspect: 5, ink: '#39434a' },
  pdu: { text: 'POWER DISTRIBUTION', aspect: 10, ink: '#39434a' },
  chiller: { text: 'CHILLER', aspect: 4, ink: '#39434a' },
}

const DARK = '#1b1f22'
const SEAM = '#2a3035'
const FRAME = '#a3abb1'
const SLAT = '#cfd5d9'
const DOOR = 0.02

export function buildMachine(put: PutPart, u: WallUnit) {
  const { h, d, color } = WALL_STYLE[u.kind]
  const inward = u.side === 'A' ? 1 : -1
  const w = u.width
  const W = w - 0.05
  const half = d / 2
  /** Local position: out from the machine's centre towards the room, up, and along the wall to the viewer's right */
  const at = (out: number, up: number, along: number): Vec3 => [u.x + inward * out, up, u.z - inward * along]
  const box = (out: number, up: number, along: number, size: Vec3, tint: string) => put('painted', 'box', at(out, up, along), size, { color: tint })
  /** A block standing t proud of the surface at o */
  const slab = (o: number, t: number, up: number, along: number, hgt: number, wid: number, tint: string) => box(o + t / 2, up, along, [t, hgt, wid], tint)
  const alongWall: Vec3 = [Math.PI / 2, 0, 0]
  const facing: Vec3 = [0, (inward * Math.PI) / 2, 0]
  /** Turns a drum or cylinder to point into the room */
  const outward: Vec3 = [0, 0, Math.PI / 2]
  const flat = (key: MachineKey, o: number, up: number, along: number, wid: number, hgt: number) =>
    put(key, 'plane', at(o + 0.0015, up, along), [wid, hgt, 1], { rot: facing, shadow: false })
  const label = (o: number, up: number, along: number, wid: number) => flat(`${u.kind}Label`, o, up, along, wid, wid / MACHINE_LABELS[u.kind].aspect)
  const hazard = (o: number, up: number, along: number) => flat('hazard', o, up, along, 0.075, 0.066)

  /** Door leaf over a dark shadow gap; returns the plane of its face */
  const leaf = (o: number, up: number, along: number, hgt: number, wid: number, tint = color) => {
    slab(o, 0.004, up, along, hgt + 0.012, wid + 0.012, SEAM)
    slab(o, DOOR, up, along, hgt, wid, tint)
    return o + DOOR
  }
  const hinges = (o: number, up: number, along: number, hgt: number) => {
    for (const y of [up - hgt * 0.38, up + hgt * 0.38]) put('steel', 'cyl', at(o - 0.006, y, along), [0.014, 0.08, 0.014])
  }
  /** Swing handle in a recessed pocket, with a key barrel below */
  const handle = (o: number, up: number, along: number) => {
    slab(o, 0.004, up, along, 0.17, 0.045, '#262b2f')
    put('steel', 'box', at(o + 0.012, up + 0.012, along), [0.016, 0.13, 0.022])
    put('steel', 'drum', at(o + 0.007, up - 0.1, along), [0.024, 0.014, 0.024], { rot: outward })
  }
  /** Intake grille: slanted slats in a frame over a dark opening */
  const grille = (o: number, up: number, along: number, hgt: number, wid: number) => {
    const rim = 0.028
    slab(o, 0.004, up, along, hgt, wid, '#101417')
    for (const s of [-1, 1]) {
      slab(o, 0.03, up + (s * (hgt - rim)) / 2, along, rim, wid, FRAME)
      slab(o, 0.03, up, along + (s * (wid - rim)) / 2, hgt - 2 * rim, rim, FRAME)
    }
    for (let y = up - hgt / 2 + rim + 0.014; y < up + hgt / 2 - rim - 0.008; y += 0.03) {
      put('painted', 'box', at(o + 0.017, y, along), [0.032, 0.0045, wid - 2 * rim], { color: SLAT, rot: [0, 0, -inward * 0.7] })
    }
  }
  /** Touchscreen sunk in a black bezel behind glass */
  const display = (o: number, up: number, along: number, sw: number, sh: number) => {
    const b = 0.022
    slab(o, 0.006, up, along, sh + 2 * b, sw + 2 * b, '#111416')
    for (const s of [-1, 1]) {
      slab(o, 0.016, up + (s * (sh + b)) / 2, along, b, sw + 2 * b, '#1a1e21')
      slab(o, 0.016, up, along + (s * (sw + b)) / 2, sh, b, '#1a1e21')
    }
    flat('screen', o + 0.006, up, along, sw, sh)
    put('polycarbonate', 'box', at(o + 0.0165, up, along), [0.002, sh, sw], { shadow: false })
  }
  /** Panel indicator: a lens in a chrome bezel, dark when the machine is down */
  const pilot = (o: number, up: number, along: number, tint: string) => {
    put('steel', 'drum', at(o + 0.005, up, along), [0.036, 0.01, 0.036], { rot: outward })
    if (u.operational) put('light', 'drum', at(o + 0.013, up, along), [0.024, 0.012, 0.024], { rot: outward, color: tint, shadow: false })
    else put('painted', 'drum', at(o + 0.013, up, along), [0.024, 0.012, 0.024], { rot: outward, color: '#3a3f43' })
  }
  /** Status light: green while running, a large red one when down */
  const lamp = (o: number, up: number, along: number) => {
    if (u.operational) pilot(o, up, along, '#2fe08a')
    else put('alarm', 'drum', at(o + 0.012, up, along), [0.05, 0.024, 0.05], { rot: outward, shadow: false })
  }
  const estop = (o: number, up: number, along: number) => {
    slab(o, 0.006, up, along, 0.09, 0.09, '#f2c200')
    put('painted', 'drum', at(o + 0.016, up, along), [0.042, 0.02, 0.042], { rot: outward, color: '#1b1d1f' })
    put('painted', 'ball', at(o + 0.03, up, along), [0.03, 0.06, 0.06], { color: '#d1221a' })
  }
  /** Plinth, body, and seams down the sides */
  const body = () => {
    box(-0.02, 0.05, 0, [d - 0.06, 0.1, w - 0.04], DARK)
    box(0, 0.1 + (h - 0.1) / 2, 0, [d, h - 0.1, w], color)
    for (const end of [-1, 1]) {
      box(0, h * 0.55, end * (w / 2 + 0.001), [0.008, h * 0.85, 0.004], '#6f787e')
      for (const y of [0.25, h - 0.15]) box(0, y, end * (w / 2 + 0.001), [d * 0.9, 0.006, 0.004], '#6f787e')
    }
  }
  /** Controller panel across the top: returns its centre height and face */
  const header = (depth: number) => {
    const top = h - 0.04
    const split = h - depth
    const hy = (top + split) / 2
    return { hy, hh: top - split - 0.012, face: leaf(half, hy, 0, top - split - 0.012, W), split }
  }

  if (u.kind === 'crac' || u.kind === 'crah') {
    body()
    const { hy, hh, face, split } = header(0.44)
    label(face, hy + hh * 0.22, -W / 2 + 0.22, 0.32)
    slab(face, 0.002, split + 0.05, 0, 0.016, W - 0.06, u.kind === 'crac' ? '#4b98c9' : '#2fa7c9')
    display(face, hy + 0.01, W * 0.16, 0.24, 0.15)
    const lights = Math.min(W / 2 - 0.06, W * 0.16 + 0.2)
    lamp(face, hy + 0.045, lights)
    pilot(face, hy - 0.03, lights, '#ffb547')
    // Twin access doors, each with an intake grille
    const y0 = 0.12
    const y1 = split - 0.012
    const ly = (y0 + y1) / 2
    const lh = y1 - y0
    const lw = W / 2 - 0.006
    for (const s of [-1, 1]) {
      const c = s * (lw / 2 + 0.006)
      const f = leaf(half, ly, c, lh, lw)
      grille(f, ly - 0.1, c, lh - 0.42, lw - 0.16)
      handle(f, ly + lh / 2 - 0.16, s * 0.04)
      hinges(f, ly, s * (lw + 0.006), lh)
      if (s === -1) hazard(f, ly + lh / 2 - 0.16, c)
    }
    // Blower hoods on the roof
    for (const z of [-w / 4, w / 4]) {
      box(-0.03, h + 0.05, z, [d * 0.72, 0.1, w * 0.4], '#aeb6bb')
      put('painted', 'drum', at(-0.03, h + 0.105, z), [0.46, 0.02, 0.46], { color: DARK })
      put('steel', 'drum', at(-0.03, h + 0.118, z), [0.14, 0.02, 0.14])
      for (const turn of [0, Math.PI / 3, (2 * Math.PI) / 3]) {
        put('steel', 'box', at(-0.03, h + 0.12, z), [0.46, 0.01, 0.018], { rot: [0, turn, 0] })
      }
    }
  } else if (u.kind === 'in_row') {
    body()
    const { hy, face, split } = header(0.36)
    display(face, hy + 0.02, -W * 0.12, 0.22, 0.11)
    label(face, hy - 0.11, -W * 0.12, 0.3)
    const lights = Math.min(W / 2 - 0.06, W * 0.3)
    lamp(face, hy + 0.05, lights)
    pilot(face, hy - 0.03, lights, '#5ab4ff')
    // Perforated door over a stack of fans
    const y0 = 0.12
    const y1 = split - 0.012
    const dy = (y0 + y1) / 2
    const dh = y1 - y0
    const depth = 0.028
    const cols = W > 0.95 ? 2 : 1
    const rows = 3
    const r = Math.min(0.2, W / cols / 2 - 0.06, dh / rows / 2 - 0.05)
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      const cy = y0 + ((i + 0.5) / rows) * dh
      const ca = ((j + 0.5) / cols - 0.5) * W
      put('painted', 'drum', at(half + 0.004, cy, ca), [2 * r + 0.04, 0.008, 2 * r + 0.04], { rot: outward, color: '#0b0d0e' })
      put('painted', 'drum', at(half + 0.014, cy, ca), [r * 0.42, 0.02, r * 0.42], { rot: outward, color: '#3a4146' })
      for (let k = 0; k < 7; k++) {
        const phi = (k / 7) * Math.PI * 2
        put('painted', 'box', at(half + 0.014, cy + Math.cos(phi) * r * 0.56, ca + Math.sin(phi) * r * 0.56), [0.005, r * 0.72, r * 0.4], {
          rot: [-inward * phi, 0.5, 0], color: '#4a5359',
        })
      }
    }
    for (const s of [-1, 1]) {
      slab(half, depth, dy + (s * (dh - 0.04)) / 2, 0, 0.04, W, color)
      slab(half, depth, dy, (s * (W - 0.04)) / 2, dh - 0.08, 0.04, color)
    }
    flat('perf', half + depth - 0.006, dy, 0, W - 0.07, dh - 0.07)
    handle(half + depth, dy, -W / 2 + 0.028)
    hinges(half + depth, dy, W / 2, dh)
  } else if (u.kind === 'pdu') {
    body()
    const { hy, face, split } = header(0.38)
    display(face, hy + 0.02, -W * 0.28, 0.24, 0.13)
    const x0 = -W * 0.28 + 0.2
    ;['#ff6a5a', '#ffd25a', '#5ab4ff'].forEach((tint, i) => pilot(face, hy + 0.06, x0 + i * 0.055, tint))
    label(face, hy - 0.05, x0 + 0.17, 0.4)
    hazard(face, hy + 0.04, Math.min(W / 2 - 0.08, x0 + 0.29))
    lamp(face, hy + 0.06, Math.min(W / 2 - 0.05, W * 0.42))
    // Glazed doors over the breaker panels
    const y0 = 0.36
    const y1 = split - 0.012
    const ly = (y0 + y1) / 2
    const lh = y1 - y0
    const lw = W / 2 - 0.006
    let n = 0
    for (const s of [-1, 1]) {
      const c = s * (lw / 2 + 0.006)
      slab(half, 0.004, ly, c, lh + 0.012, lw + 0.012, SEAM)
      slab(half, 0.006, ly, c, lh - 0.06, lw - 0.06, '#1f2428')
      for (const t of [-1, 1]) {
        slab(half, 0.026, ly + (t * (lh - 0.05)) / 2, c, 0.05, lw, color)
        slab(half, 0.026, ly, c + (t * (lw - 0.05)) / 2, lh - 0.1, 0.05, color)
      }
      const colW = lw * 0.34
      for (let y = ly - lh / 2 + 0.085; y < ly + lh / 2 - 0.08; y += 0.055) {
        for (const k of [-1, 1]) {
          const cx = c + k * lw * 0.2
          slab(half + 0.006, 0.012, y, cx, 0.038, colW, '#343a3f')
          slab(half + 0.018, 0.009, y, cx - colW * 0.3, 0.014, 0.022, '#0d0f10')
          slab(half + 0.018, 0.001, y, cx + colW * 0.08, 0.012, colW * 0.36, '#e9ecee')
          const on = u.operational && (n++ * 7) % 9 !== 0
          put(on ? 'light' : 'painted', 'box', at(half + 0.0195, y, cx + colW * 0.38), [0.002, 0.008, 0.008], { color: on ? '#39e07f' : '#23292d', shadow: false })
        }
      }
      put('polycarbonate', 'box', at(half + 0.022, ly, c), [0.002, lh - 0.1, lw - 0.1], { shadow: false })
      handle(half + 0.026, ly + 0.1, s * 0.031)
      hinges(half + 0.026, ly, s * (lw + 0.006), lh)
    }
    grille(half, 0.235, 0, 0.19, W - 0.04)
    // Conduits carry the feed up from the roof
    for (const [i, tint] of ['#c8372d', '#2d62c8', '#c8372d'].entries()) {
      put('steel', 'cyl', at(-0.15, h + 0.35, (i - 1) * 0.2), [0.07, 0.7, 0.07])
      put('painted', 'cyl', at(-0.15, h + 0.04, (i - 1) * 0.2), [0.11, 0.07, 0.11], { color: tint })
    }
    box(-0.15, h + 0.72, 0, [0.16, 0.1, w * 0.8], '#aab1b6')
  } else if (u.kind === 'immersion_pod') {
    // Open tank with a glass lid: coolant glows over boards standing on edge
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
    // Controls on the front wall of the tank, and a sight glass showing the coolant level
    display(half, 0.62, W * 0.24, 0.22, 0.13)
    slab(half, 0.012, 0.38, W * 0.24, 0.07, 0.27, FRAME)
    flat('coolant', half + 0.012, 0.38, W * 0.24, 0.24, 0.045)
    label(half, 0.76, -W * 0.2, 0.3)
    hazard(half, 0.62, -W * 0.42 + 0.05)
    grille(half, 0.34, -W * 0.2, 0.26, 0.44)
    lamp(half, 0.8, W * 0.42)
    // Drain valve with its lever
    put('steel', 'cyl', at(half + 0.02, 0.17, W * 0.4), [0.03, 0.04, 0.03], { rot: outward })
    box(half + 0.042, 0.17, W * 0.4, [0.012, 0.022, 0.11], '#c8372d')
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
    // Control panel on the aisle side: a hinged door with the screen, indicators and an emergency stop
    const pa = -L * 0.22
    const pw = L * 0.42
    box(0.39, 1.12, pa, [0.16, 0.95, pw], '#d9dee1')
    const df = leaf(0.47, 1.12, pa, 0.92, pw - 0.03, '#d9dee1')
    hinges(df, 1.12, pa - pw / 2 + 0.015, 0.92)
    handle(df, 0.95, pa + pw / 2 - 0.05)
    display(df, 1.38, pa, pw - 0.16, 0.2)
    ;['#39e07f', '#39e07f', '#5ab4ff'].forEach((tint, i) => pilot(df, 1.2, pa - pw / 2 + 0.08 + i * 0.06, tint))
    lamp(df, 1.2, pa - pw / 2 + 0.26)
    estop(df, 1.2, pa + pw / 2 - 0.12)
    put('steel', 'drum', at(df + 0.008, 1.06, pa - pw / 2 + 0.08), [0.03, 0.016, 0.03], { rot: outward })
    box(df + 0.02, 1.06, pa - pw / 2 + 0.08, [0.008, 0.024, 0.006], '#c9a227')
    label(df, 0.78, pa - pw / 2 + 0.13, 0.2)
    hazard(df, 0.78, pa + pw / 2 - 0.12)
    for (const z of [-L * 0.4, -L * 0.04]) box(0.38, 0.4, z, [0.05, 0.56, 0.05], '#2c3236')
    // Pressure gauges on short stems from the shell: printed dials with a needle, not lamps
    for (const z of [L * 0.24, L * 0.36]) {
      put('steel', 'cyl', at(0.255, 1.2, z), [0.016, 0.03, 0.016], { rot: [0, 0, Math.PI / 2] })
      put('steel', 'drum', at(0.28, 1.2, z), [0.09, 0.022, 0.09], { rot: [0, 0, Math.PI / 2] })
      put('painted', 'drum', at(0.2915, 1.2, z), [0.074, 0.002, 0.074], { rot: [0, 0, Math.PI / 2], color: '#eceae3' })
      put('painted', 'box', at(0.2935, 1.205, z + 0.008), [0.002, 0.026, 0.003], { rot: [0.6, 0, 0], color: '#20262a' })
    }
  }
}

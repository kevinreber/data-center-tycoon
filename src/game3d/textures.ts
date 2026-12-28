// Procedural canvas textures for the 3D view (the game ships no image assets)
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three'

type Draw = (ctx: CanvasRenderingContext2D, w: number, h: number) => void

/** Scale of textures without text; phones and tablets draw them at half size */
let detail = 1

export function setTextureDetail(scale: number) { detail = scale }
export const textureDetail = () => detail

/** Normal maps for the equipment faces; phones and tablets go without */
let relief = true

export function setTextureRelief(on: boolean) { relief = on }

/** Drawn in w by h units either way; `full` keeps text and per-pixel maps at full size */
function canvasTexture(w: number, h: number, draw: Draw, srgb = true, full = false): CanvasTexture {
  const k = full ? 1 : detail
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(w * k))
  canvas.height = Math.max(1, Math.round(h * k))
  const ctx = canvas.getContext('2d')
  if (ctx && k !== 1) ctx.scale(k, k)
  if (ctx) draw(ctx, w, h)
  const tex = new CanvasTexture(canvas)
  if (srgb) tex.colorSpace = SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

/** Text stays sharp at any detail: rack names, rail numbers, signs and screens must stay readable */
function textTexture(w: number, h: number, draw: Draw): CanvasTexture {
  return canvasTexture(w, h, draw, true, true)
}

/** Small deterministic generator so textures look the same on every load */
function seeded(seed: number) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return s / 2147483647
  }
}

/**
 * blink marks which lights flicker: red, green and blue are three independent groups, black stays lit.
 * normal is the face's relief, so holes, bays and handles catch the light
 */
export interface FaceMaps { map: CanvasTexture; emissiveMap: CanvasTexture; blink?: CanvasTexture; normal?: CanvasTexture }

/** height draws the face's relief at half size: white stands proud, black is a hole */
function facePair(w: number, h: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number, lights: boolean) => void, blink?: Draw, height?: Draw, strength = 4): FaceMaps {
  return {
    normal: relief && height ? normalMap(w, h, height, strength, 0.5, false) : undefined,
    map: canvasTexture(w, h, (c, cw, ch) => draw(c, cw, ch, false)),
    emissiveMap: canvasTexture(w, h, (c, cw, ch) => {
      c.fillStyle = '#000'
      c.fillRect(0, 0, cw, ch)
      draw(c, cw, ch, true)
    }),
    blink: blink && canvasTexture(w / 2, h / 2, (c) => {
      c.fillStyle = '#000'
      c.fillRect(0, 0, w, h)
      c.scale(0.5, 0.5)
      blink(c, w, h)
    }, false),
  }
}

const BLINK_GROUPS = ['#f00', '#0f0', '#00f']

/** Top-lit metal: light along the upper edge, shade along the lower one */
function bevel(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string, depth = 2) {
  c.fillStyle = color
  c.fillRect(x, y, w, h)
  c.fillStyle = 'rgba(255,255,255,0.22)'
  c.fillRect(x, y, w, depth)
  c.fillStyle = 'rgba(0,0,0,0.45)'
  c.fillRect(x, y + h - depth, w, depth)
}

function screw(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
  c.fillStyle = '#5c6368'
  c.beginPath()
  c.arc(x, y, r, 0, 7)
  c.fill()
  c.fillStyle = '#c3c9cd'
  c.beginPath()
  c.arc(x, y - r * 0.15, r * 0.75, 0, 7)
  c.fill()
  c.fillStyle = '#3a3f43'
  c.fillRect(x - r * 0.5, y - r * 0.3, r, r * 0.3)
}

/** 2U server: 24 slim drive carriers, or 12 large ones for storage nodes */
export function serverFace(drives: 24 | 12): FaceMaps {
  const cols = drives === 24 ? 24 : 4
  const rows = drives === 24 ? 1 : 3
  const bayAt = (i: number, w: number, h: number) => {
    const bw = (w - 108) / cols
    const bh = (h - 20) / rows
    return { x: 54 + (i % cols) * bw, y: 10 + Math.floor(i / cols) * bh, bw: bw - 3, bh: bh - 3 }
  }
  return facePair(1024, 192, (c, w, h, lights) => {
    const rnd = seeded(7)
    if (!lights) {
      c.fillStyle = '#1b1d20'
      c.fillRect(0, 0, w, h)
      for (const x of [0, w - 48]) {
        bevel(c, x, 2, 48, h - 4, '#6d747a', 3)
        screw(c, x + 24, 26, 9)
        screw(c, x + 24, h - 26, 9)
      }
      // Asset sticker on the left ear
      c.fillStyle = '#e8eaeb'
      c.fillRect(8, 78, 32, 36)
      c.fillStyle = '#22262a'
      for (let i = 0; i < 9; i++) c.fillRect(11 + i * 3, 82, i % 3 ? 1 : 2, 20)
    }
    for (let i = 0; i < drives; i++) {
      const { x, y, bw, bh } = bayAt(i, w, h)
      const slim = drives === 24
      if (!lights) {
        c.fillStyle = '#070809'
        c.fillRect(x - 1, y, bw + 2, bh)
        bevel(c, x + 1, y + 2, bw - 2, bh - 4, '#4a5157')
        c.fillStyle = '#16191b'
        if (slim) {
          // Honeycomb vent, then the release latch
          for (let r = 0; r < 11; r++) for (let q = 0; q < 3; q++) c.fillRect(x + 6 + q * 8 + (r % 2) * 3, y + 12 + r * 8, 5, 5)
          bevel(c, x + 5, y + 106, bw - 10, 26, '#7c858c')
          c.fillStyle = '#b5482c'
          c.fillRect(x + 5, y + 128, bw - 10, 4)
        } else {
          for (let q = 0; q < 20; q++) for (let r = 0; r < 4; r++) c.fillRect(x + 12 + q * 8, y + 10 + r * 9, 5, 5)
          bevel(c, x + bw - 46, y + 8, 38, bh - 16, '#7c858c')
          c.fillStyle = '#b5482c'
          c.fillRect(x + bw - 46, y + bh - 14, 38, 4)
        }
      }
      c.fillStyle = rnd() > 0.25 ? '#37ff8b' : '#4aa8ff'
      c.fillRect(x + 7, y + bh - 16, 6, 6)
      if (rnd() > 0.3) c.fillRect(x + 20, y + bh - 16, 6, 6)
    }
    // Power button ring, identify light and USB port on the right ear
    c.strokeStyle = c.fillStyle = '#4dff9a'
    c.lineWidth = 3
    c.beginPath()
    c.arc(w - 24, 66, 8, 0, 7)
    c.stroke()
    c.fillStyle = '#4aa8ff'
    c.fillRect(w - 29, 92, 10, 6)
    if (!lights) {
      c.fillStyle = '#0a0b0c'
      c.fillRect(w - 33, 112, 18, 30)
    }
  }, (c, w, h) => {
    const rnd = seeded(91)
    for (let i = 0; i < drives; i++) {
      const { x, y, bw, bh } = bayAt(i, w, h)
      for (const [from, to, share] of [[0, 16, 0.35], [16, bw, 0.95]]) {
        if (rnd() > share) continue
        c.fillStyle = BLINK_GROUPS[Math.floor(rnd() * 3)]
        c.fillRect(x + from, y + bh - 34, to - from, 34)
      }
    }
  }, (c, w, h) => {
    c.fillStyle = '#707070'
    c.fillRect(0, 0, w, h)
    for (const x of [0, w - 48]) {
      raised(c, x, 2, 48, h - 4, 0xc0)
      for (const y of [26, h - 26]) dimple(c, x + 24, y, 9, 0xe8)
    }
    for (let i = 0; i < drives; i++) {
      const { x, y, bw, bh } = bayAt(i, w, h)
      // The gap round each carrier, the carrier, its vent holes and its latch
      c.fillStyle = '#101010'
      c.fillRect(x - 1, y, bw + 2, bh)
      raised(c, x + 1, y + 2, bw - 2, bh - 4, 0xa0)
      c.fillStyle = '#383838'
      if (drives === 24) {
        for (let r = 0; r < 11; r++) for (let q = 0; q < 3; q++) c.fillRect(x + 6 + q * 8 + (r % 2) * 3, y + 12 + r * 8, 5, 5)
        raised(c, x + 5, y + 106, bw - 10, 26, 0xe0)
      } else {
        for (let q = 0; q < 20; q++) for (let r = 0; r < 4; r++) c.fillRect(x + 12 + q * 8, y + 10 + r * 9, 5, 5)
        raised(c, x + bw - 46, y + 8, 38, bh - 16, 0xe0)
      }
    }
    dimple(c, w - 24, 66, 10, 0x30)
    c.fillStyle = '#101010'
    c.fillRect(w - 33, 112, 18, 30)
  })
}

/** 8U GPU system: a perforated bezel over the fans, drive bays below, and small status lights */
export function gpuFace(): FaceMaps {
  return facePair(1024, 640, (c, w, h, lights) => {
    if (!lights) {
      c.fillStyle = '#1b1d20'
      c.fillRect(0, 0, w, h)
      c.fillStyle = '#a38b4f'
      c.fillRect(40, 30, w - 80, h - 170)
      c.fillStyle = '#17181a'
      for (let y = 44; y < h - 154; y += 20) {
        for (let x = 52 + (y % 40 ? 10 : 0); x < w - 60; x += 20) {
          c.beginPath()
          c.arc(x, y, 7, 0, 7)
          c.fill()
        }
      }
      c.fillStyle = '#4b5157'
      for (let i = 0; i < 8; i++) c.fillRect(48 + i * 118, h - 118, 106, 84)
    }
    c.fillStyle = '#8dff5a'
    // Power and health lights at the corner of the bezel, and one per drive bay
    for (const x of [w - 96, w - 74]) c.fillRect(x, h - 134, 12, 6)
    for (let i = 0; i < 8; i++) c.fillRect(58 + i * 118, h - 50, 12, 6)
  }, (c, _w, h) => {
    for (let i = 0; i < 8; i++) {
      c.fillStyle = BLINK_GROUPS[(i * 2) % 3]
      c.fillRect(48 + i * 118, h - 80, 106, 60)
    }
  }, (c, w, h) => {
    c.fillStyle = '#606060'
    c.fillRect(0, 0, w, h)
    // The bezel stands proud of the chassis; each hole has a rounded rim down to the fan space behind
    raised(c, 40, 30, w - 80, h - 170, 0xd0)
    for (let y = 44; y < h - 154; y += 20) {
      for (let x = 52 + (y % 40 ? 10 : 0); x < w - 60; x += 20) {
        dimple(c, x, y, 7.5, 0x70)
        dimple(c, x, y, 5.5, 0x10)
      }
    }
    for (let i = 0; i < 8; i++) {
      c.fillStyle = '#282828'
      c.fillRect(48 + i * 118, h - 118, 106, 84)
      raised(c, 52 + i * 118, h - 114, 98, 76, 0x90)
      raised(c, 60 + i * 118, h - 60, 82, 14, 0xd8)
    }
  }, 5)
}

/** Port rows for leaf switches (1U) and spine line cards */
export function switchFace(rows: number, light: string): FaceMaps {
  return facePair(1024, rows * 48, (c, w, h, lights) => {
    const rnd = seeded(31)
    if (!lights) {
      c.fillStyle = '#3a4047'
      c.fillRect(0, 0, w, h)
    }
    for (let r = 0; r < rows; r++) {
      for (let i = 0; i < 30; i++) {
        const x = 46 + i * 31 + Math.floor(i / 6) * 4
        const y = r * 48 + 10
        if (!lights) {
          c.fillStyle = '#a7aeb5'
          c.fillRect(x, y, 27, 30)
          c.fillStyle = '#08090a'
          c.fillRect(x + 3, y + 8, 21, 19)
        }
        if (rnd() > 0.2) {
          c.fillStyle = light
          c.fillRect(x + 4, y + 1, 8, 5)
        }
      }
      if (!lights) {
        c.fillStyle = '#1d2124'
        c.fillRect(0, r * 48 + 45, w, 3)
      }
    }
  }, (c, _w, h) => {
    // Link lights: nearly every port is carrying traffic
    const rnd = seeded(57)
    for (let r = 0; r * 48 < h; r++) {
      for (let i = 0; i < 30; i++) {
        if (rnd() > 0.85) continue
        c.fillStyle = BLINK_GROUPS[Math.floor(rnd() * 3)]
        c.fillRect(44 + i * 31 + Math.floor(i / 6) * 4, r * 48 + 4, 29, 16)
      }
    }
  }, (c, w, h) => {
    c.fillStyle = '#808080'
    c.fillRect(0, 0, w, h)
    for (let r = 0; r < rows; r++) {
      for (let i = 0; i < 30; i++) {
        const x = 46 + i * 31 + Math.floor(i / 6) * 4
        const y = r * 48 + 10
        raised(c, x, y, 27, 30, 0xb8)
        c.fillStyle = '#080808'
        c.fillRect(x + 3, y + 8, 21, 19)
      }
      c.fillStyle = '#303030'
      c.fillRect(0, r * 48 + 45, w, 3)
    }
  })
}

/** 2U filler panel: keeps cold air from leaking through empty rack space */
export function blankPanel(): CanvasTexture {
  return canvasTexture(512, 96, (c, w, h) => {
    bevel(c, 0, 1, w, h - 2, '#24282b', 3)
    for (const x of [14, w - 14]) for (const y of [20, h - 20]) screw(c, x, y, 5)
    c.fillStyle = '#0c0e0f'
    for (let y = 26; y < h - 20; y += 12) for (let x = 60; x < w - 60; x += 28) c.fillRect(x, y, 20, 5)
  })
}

/** Relief of the filler panel: its vent slots and screws */
export function blankPanelNormal(): CanvasTexture | undefined {
  if (!relief) return undefined
  return normalMap(512, 96, (c, w, h) => {
    c.fillStyle = '#909090'
    c.fillRect(0, 0, w, h)
    raised(c, 0, 1, w, h - 2, 0xa0)
    for (const x of [14, w - 14]) for (const y of [20, h - 20]) dimple(c, x, y, 5, 0xe0)
    c.fillStyle = '#202020'
    for (let y = 26; y < h - 20; y += 12) for (let x = 60; x < w - 60; x += 28) c.fillRect(x, y, 20, 5)
  }, 4, 0.5, false)
}

/** Rack mounting rail, full height: three square holes per unit, numbered 1 to 42 */
export function rackRail(): CanvasTexture {
  return textTexture(48, 2016, (c, w, h) => {
    c.fillStyle = '#3d4348'
    c.fillRect(0, 0, w, h)
    c.textAlign = 'center'
    c.font = 'bold 15px monospace'
    for (let u = 0; u < 42; u++) {
      const y = h - (u + 1) * 48
      c.fillStyle = '#08090a'
      for (const hole of [4, 20, 36]) c.fillRect(6, y + hole, 10, 10)
      c.fillStyle = '#cfd5d9'
      c.fillText(String(u + 1), 33, y + 30)
      c.fillStyle = 'rgba(0,0,0,0.5)'
      c.fillRect(0, y, w, 1)
    }
  })
}

export function freeSlot(): CanvasTexture {
  return textTexture(512, 400, (c, w, h) => {
    c.fillStyle = 'rgba(40,255,140,0.26)'
    c.fillRect(0, 0, w, h)
    c.strokeStyle = '#4dffa0'
    c.lineWidth = 14
    c.setLineDash([42, 22])
    c.strokeRect(14, 14, w - 28, h - 28)
    c.fillStyle = '#d8ffe9'
    c.font = 'bold 76px monospace'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText('FREE SLOT', w / 2, h / 2)
  })
}

// ── Fronts of the machines along the walls ──────────────────────

type Lit = (color: string, x: number, y: number, w: number, h: number) => void

function machineFace(w: number, h: number, body: string, draw: (c: CanvasRenderingContext2D, w: number, h: number, lit: Lit, lights: boolean) => void, blinking: [x: number, y: number, w: number, h: number][]): FaceMaps {
  return facePair(w, h, (c, cw, ch, lights) => {
    if (!lights) {
      c.fillStyle = body
      c.fillRect(0, 0, cw, ch)
      const rnd = seeded(5)
      for (let i = 0; i < 500; i++) {
        c.fillStyle = `rgba(0,0,0,${rnd() * 0.035})`
        c.fillRect(rnd() * cw, rnd() * ch, 2 + rnd() * 60, 1)
      }
    }
    draw(c, cw, ch, (color, x, y, rw, rh) => {
      c.fillStyle = color
      c.fillRect(x, y, rw, rh)
    }, lights)
  }, (c) => blinking.forEach(([x, y, rw, rh], i) => {
    c.fillStyle = BLINK_GROUPS[i % 3]
    c.fillRect(x, y, rw, rh)
  }))
}

function door(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  c.strokeStyle = 'rgba(20,26,30,0.85)'
  c.lineWidth = 4
  c.strokeRect(x, y, w, h)
  c.strokeStyle = 'rgba(255,255,255,0.4)'
  c.lineWidth = 2
  c.strokeRect(x + 4, y + 4, w - 8, h - 8)
}

/** Slanted intake slats, each with a lit lip and the dark gap below it */
function louvers(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  c.fillStyle = '#1a1e21'
  c.fillRect(x, y, w, h)
  for (let yy = y + 4; yy < y + h - 10; yy += 18) {
    const g = c.createLinearGradient(0, yy, 0, yy + 12)
    g.addColorStop(0, '#e3e7ea')
    g.addColorStop(1, '#6f787e')
    c.fillStyle = g
    c.fillRect(x + 6, yy, w - 12, 11)
  }
  c.strokeStyle = '#6b747a'
  c.lineWidth = 5
  c.strokeRect(x, y, w, h)
}

/** Touchscreen with a trend line and readouts */
function screen(c: CanvasRenderingContext2D, lit: Lit, lights: boolean, x: number, y: number, w: number, h: number) {
  if (!lights) {
    c.fillStyle = '#0b0d0f'
    c.fillRect(x - 10, y - 10, w + 20, h + 20)
  }
  lit('#0c3550', x, y, w, h)
  lit('#1c6d9c', x, y, w, h * 0.18)
  c.strokeStyle = '#5ff0c0'
  c.lineWidth = 3
  c.beginPath()
  for (let i = 0; i <= 20; i++) c.lineTo(x + 8 + (i / 20) * (w - 16), y + h * (0.48 + Math.sin(i * 0.9) * 0.1))
  c.stroke()
  for (let i = 0; i < 3; i++) lit(i === 1 ? '#ffd27a' : '#bfe9ff', x + 8 + (i * (w - 8)) / 3, y + h * 0.74, w / 3 - 14, h * 0.14)
}

function warning(c: CanvasRenderingContext2D, x: number, y: number, s: number) {
  c.fillStyle = '#f5c518'
  c.beginPath()
  c.moveTo(x, y - s)
  c.lineTo(x + s, y + s * 0.8)
  c.lineTo(x - s, y + s * 0.8)
  c.fill()
  c.fillStyle = '#15181a'
  c.font = `bold ${Math.round(s * 1.3)}px sans-serif`
  c.textAlign = 'center'
  c.fillText('!', x, y + s * 0.65)
}

function caption(c: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string) {
  c.fillStyle = color
  c.font = `bold ${size}px sans-serif`
  c.textAlign = 'left'
  c.fillText(text, x, y)
}

/** Controller touchscreen on a machine door; the whole screen is lit */
export function controllerScreen(): FaceMaps {
  const draw = (c: CanvasRenderingContext2D, w: number, h: number) => {
    c.fillStyle = '#0c3550'
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#1c6d9c'
    c.fillRect(0, 0, w, h * 0.16)
    c.fillStyle = '#d6efff'
    c.font = 'bold 22px sans-serif'
    c.textAlign = 'left'
    c.fillText('UNIT 01   AUTO', 14, 28)
    c.textAlign = 'right'
    c.fillText('22.4\u00b0C', w - 14, 28)
    // Supply and return temperature trends over a faint grid
    c.strokeStyle = 'rgba(160,210,240,0.16)'
    c.lineWidth = 1
    for (let x = 14; x < w - 10; x += 32) { c.beginPath(); c.moveTo(x, h * 0.22); c.lineTo(x, h * 0.66); c.stroke() }
    for (const [color, base, amp] of [['#5ff0c0', 0.36, 0.06], ['#ffb35a', 0.52, 0.04]] as const) {
      c.strokeStyle = color
      c.lineWidth = 3
      c.beginPath()
      for (let i = 0; i <= 40; i++) c.lineTo(14 + (i / 40) * (w - 28), h * (base + Math.sin(i * 0.55) * amp + Math.sin(i * 1.7) * amp * 0.3))
      c.stroke()
    }
    const tiles: [string, string, string][] = [['SUPPLY', '18.2', '#bfe9ff'], ['RETURN', '31.6', '#ffd27a'], ['FAN', '64%', '#bfe9ff']]
    tiles.forEach(([name, value, color], i) => {
      const x = 14 + (i * (w - 28)) / 3
      const tw = (w - 28) / 3 - 10
      c.fillStyle = 'rgba(255,255,255,0.08)'
      c.fillRect(x, h * 0.72, tw, h * 0.24)
      c.fillStyle = '#8fb9d3'
      c.font = '15px sans-serif'
      c.textAlign = 'left'
      c.fillText(name, x + 8, h * 0.72 + 20)
      c.fillStyle = color
      c.font = 'bold 26px sans-serif'
      c.fillText(value, x + 8, h * 0.72 + 50)
    })
  }
  return { map: textTexture(384, 256, draw), emissiveMap: textTexture(384, 256, draw) }
}

/** Maker's name printed on a machine door, on a clear background */
export function machineLabel(text: string, aspect: number, ink: string): CanvasTexture {
  const w = 512
  const h = Math.round(w / aspect)
  return textTexture(w, h, (c) => {
    c.clearRect(0, 0, w, h)
    c.fillStyle = ink
    let size = h * 0.78
    c.font = `bold ${size}px sans-serif`
    while (c.measureText(text).width > w * 0.98 && size > 8) c.font = `bold ${(size -= 2)}px sans-serif`
    c.textAlign = 'left'
    c.textBaseline = 'middle'
    c.fillText(text, 2, h / 2)
  })
}

/** Yellow electrical hazard sticker */
export function hazardSticker(): CanvasTexture {
  return canvasTexture(128, 112, (c, w, h) => {
    c.clearRect(0, 0, w, h)
    const tri = (inset: number, color: string) => {
      c.fillStyle = color
      c.beginPath()
      c.moveTo(w / 2, 4 + inset * 1.6)
      c.lineTo(w - 4 - inset * 1.4, h - 4 - inset * 0.8)
      c.lineTo(4 + inset * 1.4, h - 4 - inset * 0.8)
      c.closePath()
      c.fill()
    }
    tri(0, '#15181a')
    tri(7, '#f5c518')
    // Lightning bolt
    c.fillStyle = '#15181a'
    c.beginPath()
    for (const [x, y] of [[0.56, 0.3], [0.42, 0.62], [0.52, 0.62], [0.44, 0.86], [0.62, 0.52], [0.51, 0.52], [0.6, 0.3]]) c.lineTo(x * w, y * h)
    c.fill()
  })
}

/** Perforated steel door sheet: round holes in a staggered grid, cut out of the alpha */
export function perforatedSheet(): CanvasTexture {
  const tex = canvasTexture(64, 64, (c, w, h) => {
    c.fillStyle = '#2f3539'
    c.fillRect(0, 0, w, h)
    c.globalCompositeOperation = 'destination-out'
    for (const [x, y] of [[16, 16], [48, 16], [0, 48], [32, 48], [64, 48]]) {
      c.beginPath()
      c.arc(x, y, 11, 0, 7)
      c.fill()
    }
  })
  tex.wrapS = tex.wrapT = RepeatWrapping
  return tex
}

/** KVM console on the crash cart: a terminal session over a server's serial port */
export function consoleScreen(): CanvasTexture {
  return textTexture(512, 300, (c, w, h) => {
    c.fillStyle = '#0a1014'
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#1f3440'
    c.fillRect(0, 0, w, 22)
    c.fillStyle = '#cfe3ee'
    c.font = 'bold 14px monospace'
    c.fillText('KVM  [03] rack-c07  serial 115200', 10, 16)
    const lines: [string, string][] = [
      ['#8fd18f', 'admin@leaf-07:~$ show interface status'],
      ['#cfd8dc', 'Port   Name        Status     Vlan  Speed'],
      ['#cfd8dc', 'Et1    srv-c07-01  connected  110   100G'],
      ['#cfd8dc', 'Et2    srv-c07-02  connected  110   100G'],
      ['#ffcf6a', 'Et3    srv-c07-03  errdisabled 110  100G'],
      ['#cfd8dc', 'Et49   spine-1     connected  routed 400G'],
      ['#cfd8dc', 'Et50   spine-2     connected  routed 400G'],
      ['#8fd18f', 'admin@leaf-07:~$ clear counters Et3'],
      ['#8fd18f', 'admin@leaf-07:~$ \u2588'],
    ]
    c.font = '15px monospace'
    lines.forEach(([color, text], i) => {
      c.fillStyle = color
      c.fillText(text, 10, 48 + i * 26)
    })
  })
}

/** One 600 mm floor tile: laminate for a raised floor, sealed concrete otherwise */
export function floorTile(raised: boolean, perforated = false): CanvasTexture {
  const tex = canvasTexture(256, 256, (c, w, h) => {
    const rnd = seeded(raised ? 11 : 23)
    c.fillStyle = raised ? '#bfc3c6' : '#a3a7aa'
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 1400; i++) {
      c.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(40,46,52,0.07)'
      c.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 3, 1 + rnd() * 2)
    }
    if (perforated) {
      c.fillStyle = '#30363b'
      for (let y = 26; y < h - 16; y += 15) {
        for (let x = 26; x < w - 16; x += 15) {
          c.beginPath()
          c.arc(x, y, 4, 0, 7)
          c.fill()
        }
      }
    }
    if (raised) {
      c.strokeStyle = '#7d858b'
      c.lineWidth = 4
      c.strokeRect(0, 0, w, h)
    }
  })
  tex.wrapS = tex.wrapT = RepeatWrapping
  return tex
}

export function plate(text: string, accent: string): CanvasTexture {
  return textTexture(256, 40, (c, w, h) => {
    c.fillStyle = '#e9ecee'
    c.fillRect(0, 0, w, h)
    c.fillStyle = accent
    c.fillRect(0, 0, 18, h)
    c.fillStyle = '#15181a'
    c.font = 'bold 26px monospace'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(text.toUpperCase(), w / 2 + 8, h / 2 + 2)
  })
}

/** Illuminated sign over a containment door */
export function aisleSign(text: string, accent: string): CanvasTexture {
  return textTexture(576, 128, (c, w, h) => {
    c.fillStyle = '#12171a'
    c.fillRect(0, 0, w, h)
    c.fillStyle = accent
    c.fillRect(0, 0, 20, h)
    c.fillRect(w - 20, 0, 20, h)
    c.fillStyle = '#f6f9fa'
    c.font = 'bold 62px monospace'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(text.toUpperCase(), w / 2, h * 0.4)
    c.fillStyle = '#b9c2c7'
    c.font = 'bold 26px monospace'
    c.fillText('AUTHORIZED PERSONNEL ONLY', w / 2, h * 0.8)
  })
}

/** Removable rack side panel: two halves, key latches, an earth stud and a maker's badge */
export function rackSide(light = false): CanvasTexture {
  return textTexture(256, 480, (c, w, h) => {
    c.fillStyle = light ? '#cfd3d6' : '#2e3337'
    c.fillRect(0, 0, w, h)
    const half = (y0: number, y1: number) => {
      c.strokeStyle = '#15181a'
      c.lineWidth = 3
      c.strokeRect(6, y0, w - 12, y1 - y0)
      c.strokeStyle = 'rgba(255,255,255,0.07)'
      c.lineWidth = 1
      c.strokeRect(9, y0 + 3, w - 18, y1 - y0 - 6)
      // Recessed quarter-turn latch near the top of each half
      c.fillStyle = '#1b1e21'
      c.fillRect(w / 2 - 14, y0 + 14, 28, 18)
      c.fillStyle = '#80888e'
      c.beginPath()
      c.arc(w / 2, y0 + 23, 5, 0, 7)
      c.fill()
      c.fillStyle = '#1b1e21'
      c.fillRect(w / 2 - 1, y0 + 19, 2, 8)
    }
    half(6, h / 2 - 2)
    half(h / 2 + 2, h - 6)
    c.fillStyle = '#7f878d'
    c.beginPath()
    c.arc(w - 22, h - 26, 4, 0, 7)
    c.fill()
    c.fillStyle = '#3d4348'
    c.fillRect(w / 2 - 30, h - 52, 60, 14)
    c.fillStyle = '#9aa3a9'
    c.font = 'bold 10px monospace'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(light ? 'NORTHLINE' : 'FABRIC 42U', w / 2, h - 45)
  })
}

/** Egg-crate return grille in a ceiling tile */
export function returnGrille(): CanvasTexture {
  return canvasTexture(128, 128, (c, w, h) => {
    c.fillStyle = '#e3e6e8'
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#2b3034'
    const n = 10
    const cell = (w - 12) / n
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) c.fillRect(6 + x * cell + 1.5, 6 + y * cell + 1.5, cell - 3, cell - 3)
  })
}

/** Floor arrow showing which way air moves */
export function airflowArrow(): CanvasTexture {
  return canvasTexture(128, 256, (c) => {
    c.strokeStyle = '#fff'
    c.lineWidth = 16
    c.lineCap = c.lineJoin = 'round'
    for (const y of [40, 110, 180]) {
      c.beginPath()
      c.moveTo(26, y + 38)
      c.lineTo(64, y)
      c.lineTo(102, y + 38)
      c.stroke()
    }
  })
}

type Ctx = CanvasRenderingContext2D

function vents(c: Ctx, x: number, y: number, w: number, h: number) {
  c.fillStyle = '#0b0d0e'
  for (let r = 0; r * 11 < h - 6; r++) for (let q = 0; q * 12 < w - 12; q++) c.fillRect(x + q * 12 + (r % 2) * 5, y + r * 11, 7, 7)
}

/** Hot-swap power supply: fan grille, handle, inlet and status light */
function supply(c: Ctx, x: number, y: number, w: number, h: number, lights: boolean) {
  if (!lights) {
    bevel(c, x, y, w, h, '#8a9299', 3)
    vents(c, x + 8, y + 10, w - 10, h * 0.28)
    c.fillStyle = '#101214'
    c.fillRect(x + w / 2 - 30, y + h / 2 - 22, 60, 44)
    c.fillStyle = '#2f7fd1'
    c.fillRect(x + 8, y + h - 30, 34, 12)
  }
  c.fillStyle = '#37ff8b'
  c.fillRect(x + w - 24, y + h - 28, 10, 10)
}

function jack(c: Ctx, x: number, y: number, lights: boolean, color = '#37ff8b') {
  if (!lights) {
    c.fillStyle = '#b4bbc0'
    c.fillRect(x, y, 34, 32)
    c.fillStyle = '#08090a'
    c.fillRect(x + 4, y + 9, 26, 20)
  }
  c.fillStyle = color
  c.fillRect(x + 4, y + 2, 8, 5)
  c.fillRect(x + 22, y + 2, 8, 5)
}

/** Relief of a hot-swap supply: a raised module with a recessed fan grille and handle */
function supplyHeight(c: Ctx, x: number, y: number, w: number, h: number) {
  raised(c, x, y, w, h, 0xc0)
  ventHoles(c, x + 8, y + 10, w - 10, h * 0.28)
  c.fillStyle = '#282828'
  c.fillRect(x + w / 2 - 30, y + h / 2 - 22, 60, 44)
}

function ventHoles(c: Ctx, x: number, y: number, w: number, h: number) {
  c.fillStyle = '#202020'
  for (let r = 0; r * 11 < h - 6; r++) for (let q = 0; q * 12 < w - 12; q++) c.fillRect(x + q * 12 + (r % 2) * 5, y + r * 11, 7, 7)
}

function jackHeight(c: Ctx, x: number, y: number) {
  raised(c, x, y, 34, 32, 0xc8)
  c.fillStyle = '#080808'
  c.fillRect(x + 4, y + 9, 26, 20)
}

/** Back of a 2U server: a power supply on each side, expansion slots and network ports between them */
export function serverRear(): FaceMaps {
  return facePair(1024, 192, (c, w, h, lights) => {
    if (!lights) {
      c.fillStyle = '#6b7278'
      c.fillRect(0, 0, w, h)
      for (let i = 0; i < 3; i++) {
        const x = 216 + i * 198
        bevel(c, x, 12, 188, 34, '#9aa2a8')
        bevel(c, x, 52, 188, 34, '#9aa2a8')
        vents(c, x + 12, 19, 170, 26)
        vents(c, x + 12, 59, 170, 26)
      }
      vents(c, 226, 102, 90, 80)
      c.fillStyle = '#2455a8'
      c.fillRect(700, 138, 62, 26)
      c.fillStyle = '#0b0d0e'
      for (const y of [112, 132, 152]) c.fillRect(780, y, 26, 10)
    }
    for (const x of [48, 826]) supply(c, x, 8, 150, h - 16, lights)
    for (const x of [350, 390, 440, 480]) jack(c, x, 124, lights)
    jack(c, 618, 120, lights, '#ffb347')
  }, (c) => {
    for (const [i, x] of [350, 390, 440, 480, 618].entries()) {
      c.fillStyle = BLINK_GROUPS[i % 3]
      c.fillRect(x, 118, 34, 14)
    }
  }, (c, w, h) => {
    c.fillStyle = '#707070'
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 3; i++) {
      const x = 216 + i * 198
      for (const y of [12, 52]) raised(c, x, y, 188, 34, 0xa8)
      ventHoles(c, x + 12, 19, 170, 26)
      ventHoles(c, x + 12, 59, 170, 26)
    }
    ventHoles(c, 226, 102, 90, 80)
    for (const x of [48, 826]) supplyHeight(c, x, 8, 150, h - 16)
    for (const x of [350, 390, 440, 480, 618]) jackHeight(c, x, x === 618 ? 120 : 124)
  })
}

/** Back of an 8U GPU system: a wall of fans between two stacks of power supplies */
export function gpuRear(): FaceMaps {
  return facePair(1024, 768, (c, w, h, lights) => {
    if (!lights) {
      c.fillStyle = '#5d646a'
      c.fillRect(0, 0, w, h)
      for (let i = 0; i < 6; i++) {
        const x = 318 + (i % 3) * 194
        const y = 330 + Math.floor(i / 3) * 210
        bevel(c, x - 92, y - 98, 184, 196, '#3a4046')
        c.fillStyle = '#0b0d0e'
        c.beginPath()
        c.arc(x, y, 84, 0, 7)
        c.fill()
        c.strokeStyle = '#8a9299'
        c.lineWidth = 4
        for (const r of [24, 44, 64, 84]) {
          c.beginPath()
          c.arc(x, y, r, 0, 7)
          c.stroke()
        }
      }
      bevel(c, 216, 16, 592, 196, '#9aa2a8')
      vents(c, 236, 34, 340, 70)
    }
    // Centers match the cord heights in rear.ts, which count from the bottom
    for (const part of [0.16, 0.39, 0.62]) for (const x of [48, 826]) supply(c, x, h * (1 - part) - 82, 150, 164, lights)
    for (let i = 0; i < 8; i++) jack(c, 240 + i * 42, 140, lights)
    jack(c, 618, h * 0.18 - 16, lights, '#ffb347')
  }, (c) => {
    for (let i = 0; i < 8; i++) {
      c.fillStyle = BLINK_GROUPS[i % 3]
      c.fillRect(240 + i * 42, 134, 36, 14)
    }
  }, (c, w, h) => {
    c.fillStyle = '#707070'
    c.fillRect(0, 0, w, h)
    // Fan guards: concentric wire rings standing over the dark fan opening
    for (let i = 0; i < 6; i++) {
      const x = 318 + (i % 3) * 194
      const y = 330 + Math.floor(i / 3) * 210
      raised(c, x - 92, y - 98, 184, 196, 0x98)
      dimple(c, x, y, 84, 0x18)
      c.strokeStyle = '#d8d8d8'
      c.lineWidth = 5
      for (const r of [24, 44, 64, 84]) {
        c.beginPath()
        c.arc(x, y, r, 0, 7)
        c.stroke()
      }
    }
    raised(c, 216, 16, 592, 196, 0xb0)
    ventHoles(c, 236, 34, 340, 70)
    for (const part of [0.16, 0.39, 0.62]) for (const x of [48, 826]) supplyHeight(c, x, h * (1 - part) - 82, 150, 164)
    for (let i = 0; i < 8; i++) jackHeight(c, 240 + i * 42, 140)
    jackHeight(c, 618, h * 0.18 - 16)
  })
}

/** Back of a switch: fan trays between its two power supplies */
export function switchRear(): FaceMaps {
  return facePair(1024, 128, (c, w, h, lights) => {
    if (!lights) {
      c.fillStyle = '#4b5157'
      c.fillRect(0, 0, w, h)
      for (let i = 0; i < 5; i++) {
        const x = 216 + i * 119
        bevel(c, x, 8, 112, h - 16, '#7a8288')
        vents(c, x + 12, 18, 94, h - 40)
        c.fillStyle = '#b5482c'
        c.fillRect(x + 36, h - 22, 40, 8)
      }
    }
    for (const x of [48, 826]) supply(c, x, 6, 150, h - 12, lights)
  }, undefined, (c, w, h) => {
    c.fillStyle = '#707070'
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 5; i++) {
      const x = 216 + i * 119
      raised(c, x, 8, 112, h - 16, 0xb0)
      ventHoles(c, x + 12, 18, 94, h - 40)
    }
    for (const x of [48, 826]) supplyHeight(c, x, 6, 150, h - 12)
  })
}

/** Vertical rack power strip: a load display over a column of outlets */
export function powerStrip(): FaceMaps {
  return facePair(64, 2048, (c, w, h, lights) => {
    if (!lights) {
      c.fillStyle = '#24282c'
      c.fillRect(0, 0, w, h)
      c.fillStyle = '#0a0c0d'
      for (let y = 190; y < h - 40; y += 46) {
        c.fillRect(12, y, 40, 32)
        c.fillStyle = '#5a6167'
        for (const [x, dy] of [[20, 16], [40, 16], [30, 6]]) c.fillRect(x, y + dy, 4, 9)
        c.fillStyle = '#0a0c0d'
      }
      c.fillRect(8, 40, 48, 84)
    }
    c.fillStyle = '#5dffb0'
    c.font = 'bold 24px monospace'
    c.textAlign = 'center'
    c.fillText('ON', w / 2, 90)
  })
}

/** Grayscale blotches for roughness maps, so painted metal and tiles are not evenly shiny */
export function grime(seed: number, base: number, spread: number): CanvasTexture {
  const tex = canvasTexture(256, 256, (c, w, h) => {
    const rnd = seeded(seed)
    const v = (n: number) => Math.round(Math.max(0, Math.min(1, n)) * 255)
    c.fillStyle = `rgb(${v(base)},${v(base)},${v(base)})`
    c.fillRect(0, 0, w, h)
    // Wide soft patches, then fine speckle; drawn three times over so the tile edges wrap
    for (let i = 0; i < 90; i++) {
      const x = rnd() * w, y = rnd() * h, r = 12 + rnd() * 40, g = v(base + (rnd() - 0.5) * spread)
      const grad = c.createRadialGradient(x, y, 0, x, y, r)
      grad.addColorStop(0, `rgba(${g},${g},${g},0.55)`)
      grad.addColorStop(1, `rgba(${g},${g},${g},0)`)
      c.fillStyle = grad
      for (const [dx, dy] of [[0, 0], [-w, 0], [0, -h], [-w, -h], [w, 0], [0, h]]) c.fillRect(x + dx - r, y + dy - r, r * 2, r * 2)
    }
    for (let i = 0; i < 2500; i++) {
      const g = v(base + (rnd() - 0.5) * spread * 1.6)
      c.fillStyle = `rgba(${g},${g},${g},0.5)`
      c.fillRect(rnd() * w, rnd() * h, 1, 1)
    }
  }, false)
  tex.wrapS = tex.wrapT = RepeatWrapping
  return tex
}

/**
 * Turns a height drawing (white is high) into a tangent-space normal map. Computed per pixel, so it
 * ignores the detail setting; `scale` draws it smaller. Tiling maps wrap at their edges, faces clamp.
 */
function normalMap(w: number, h: number, draw: Draw, strength: number, scale = 1, tile = true): CanvasTexture {
  const pw = Math.round(w * scale)
  const ph = Math.round(h * scale)
  const src = document.createElement('canvas')
  src.width = pw
  src.height = ph
  const sc = src.getContext('2d')
  const tex = canvasTexture(pw, ph, (c) => {
    if (!sc) return
    sc.scale(scale, scale)
    draw(sc, w, h)
    const height = sc.getImageData(0, 0, pw, ph).data
    const out = c.createImageData(pw, ph)
    const at = tile
      ? (x: number, y: number) => height[(((y + ph) % ph) * pw + ((x + pw) % pw)) * 4] / 255
      : (x: number, y: number) => height[(Math.min(ph - 1, Math.max(0, y)) * pw + Math.min(pw - 1, Math.max(0, x))) * 4] / 255
    for (let y = 0; y < ph; y++) {
      for (let x = 0; x < pw; x++) {
        const dx = (at(x - 1, y) - at(x + 1, y)) * strength
        const dy = (at(x, y + 1) - at(x, y - 1)) * strength
        const len = Math.hypot(dx, dy, 1)
        const i = (y * pw + x) * 4
        out.data[i] = (dx / len * 0.5 + 0.5) * 255
        out.data[i + 1] = (dy / len * 0.5 + 0.5) * 255
        out.data[i + 2] = (1 / len * 0.5 + 0.5) * 255
        out.data[i + 3] = 255
      }
    }
    c.putImageData(out, 0, 0)
  }, false, true)
  if (tile) tex.wrapS = tex.wrapT = RepeatWrapping
  return tex
}

/** A raised panel for a height drawing: a plateau whose edges slope down over a few pixels */
function raised(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, level: number) {
  for (let i = 0; i < 3; i++) {
    const v = Math.round(level * (0.55 + i * 0.15))
    c.fillStyle = `rgb(${v},${v},${v})`
    c.fillRect(x + i, y + i, w - i * 2, h - i * 2)
  }
  c.fillStyle = `rgb(${level},${level},${level})`
  c.fillRect(x + 3, y + 3, w - 6, h - 6)
}

/** A round hole or boss for a height drawing, with a soft rim */
function dimple(c: CanvasRenderingContext2D, x: number, y: number, r: number, level: number) {
  const g = c.createRadialGradient(x, y, r * 0.55, x, y, r)
  g.addColorStop(0, `rgba(${level},${level},${level},1)`)
  g.addColorStop(1, `rgba(${level},${level},${level},0)`)
  c.fillStyle = g
  c.beginPath()
  c.arc(x, y, r, 0, 7)
  c.fill()
}

/** Bevelled edges of a 600 mm raised-floor panel, and the dimples of a perforated one */
export function floorNormal(perforated = false): CanvasTexture {
  return normalMap(256, 256, (c, w, h) => {
    c.fillStyle = '#fff'
    c.fillRect(0, 0, w, h)
    // A dark joint between panels, then the trim edge rounding up onto the panel face
    for (let i = 0; i < 6; i++) {
      const v = i < 1 ? 0 : 70 + i * 34
      c.strokeStyle = `rgb(${v},${v},${v})`
      c.lineWidth = 2
      c.strokeRect(i, i, w - i * 2, h - i * 2)
    }
    if (perforated) {
      c.fillStyle = '#000'
      for (let y = 26; y < h - 16; y += 15) {
        for (let x = 26; x < w - 16; x += 15) {
          c.beginPath()
          c.arc(x, y, 4, 0, 7)
          c.fill()
        }
      }
    }
  }, 3)
}

/** Suspended ceiling: 600 mm mineral-fibre tiles in a white metal grid */
export function ceilingTile(): { map: CanvasTexture; normalMap: CanvasTexture } {
  const fissures = (c: CanvasRenderingContext2D, w: number, h: number, dark: string) => {
    const rnd = seeded(41)
    c.strokeStyle = dark
    c.lineWidth = 1
    for (let i = 0; i < 260; i++) {
      const x = 8 + rnd() * (w - 16), y = 8 + rnd() * (h - 16), a = rnd() * Math.PI
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x + Math.cos(a) * (2 + rnd() * 5), y + Math.sin(a) * (2 + rnd() * 5))
      c.stroke()
    }
  }
  const map = canvasTexture(256, 256, (c, w, h) => {
    c.fillStyle = '#c9ccce'
    c.fillRect(0, 0, w, h)
    fissures(c, w, h, 'rgba(90,96,100,0.35)')
    c.strokeStyle = '#e8eaeb'
    c.lineWidth = 6
    c.strokeRect(0, 0, w, h)
  })
  map.wrapS = map.wrapT = RepeatWrapping
  const normal = normalMap(256, 256, (c, w, h) => {
    c.fillStyle = '#bbb'
    c.fillRect(0, 0, w, h)
    fissures(c, w, h, '#555')
    // The grid hangs below the tiles
    c.strokeStyle = '#fff'
    c.lineWidth = 6
    c.strokeRect(0, 0, w, h)
  }, 2)
  return { map, normalMap: normal }
}

// ── Life safety, liquid cooling and effects ─────────────────────

/** Lit exit sign: running figure, arrow and the word, white on green */
export function exitSign(): CanvasTexture {
  return textTexture(256, 96, (c, w, h) => {
    c.fillStyle = '#0b9a45'
    c.fillRect(0, 0, w, h)
    c.strokeStyle = '#f4fff7'
    c.fillStyle = '#f4fff7'
    c.lineWidth = 7
    c.lineCap = 'round'
    // Running figure heading through a doorway
    c.strokeRect(14, 14, 40, h - 28)
    c.beginPath()
    c.arc(84, 24, 8, 0, 7)
    c.fill()
    c.beginPath()
    c.moveTo(82, 36); c.lineTo(76, 58); c.lineTo(62, 76)
    c.moveTo(76, 58); c.lineTo(92, 66); c.lineTo(96, 82)
    c.moveTo(80, 44); c.lineTo(96, 50)
    c.moveTo(80, 44); c.lineTo(66, 48)
    c.stroke()
    c.font = 'bold 50px sans-serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText('EXIT', 172, h / 2 + 2)
  })
}

/** Small wall notice: a title band and one line below */
export function notice(title: string, sub: string, band: string, ink = '#ffffff'): CanvasTexture {
  return textTexture(256, 112, (c, w, h) => {
    c.fillStyle = '#f3f4f2'
    c.fillRect(0, 0, w, h)
    c.fillStyle = band
    c.fillRect(0, 0, w, 62)
    c.fillStyle = ink
    c.font = 'bold 30px sans-serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(title, w / 2, 32, w - 16)
    c.fillStyle = '#20252a'
    c.font = 'bold 20px sans-serif'
    c.fillText(sub, w / 2, 88, w - 16)
  })
}

/** Rear-door heat exchanger: a finned coil behind a perforated guard, with a status badge */
export function coilDoor(): CanvasTexture {
  return canvasTexture(256, 768, (c, w, h) => {
    c.fillStyle = '#3a4146'
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#8f989e'
    c.fillRect(16, 40, w - 32, h - 120)
    // Thin aluminium fins with copper tubes running across them
    for (let x = 18; x < w - 18; x += 3) {
      c.fillStyle = x % 6 ? '#aab3b8' : '#6f777c'
      c.fillRect(x, 40, 1, h - 120)
    }
    for (let y = 60; y < h - 90; y += 42) {
      c.fillStyle = '#b46a3c'
      c.fillRect(16, y, w - 32, 5)
    }
    c.strokeStyle = '#22272a'
    c.lineWidth = 8
    c.strokeRect(16, 40, w - 32, h - 120)
    c.fillStyle = '#1b1f22'
    c.fillRect(w / 2 - 50, h - 62, 100, 34)
    c.fillStyle = '#5ff0c0'
    c.font = 'bold 18px monospace'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText('18.4°C', w / 2, h - 45)
    c.fillStyle = '#d7dce0'
    c.font = 'bold 16px sans-serif'
    c.fillText('REAR DOOR HX', w / 2, 22)
  })
}

/** Coolant distribution unit: pumps and plate heat exchanger behind a louvred door */
export function cduFace(): FaceMaps {
  return machineFace(512, 1600, '#d5dade', (c, w, h, lit, lights) => {
    if (!lights) {
      door(c, 10, 10, w - 20, h - 20)
      caption(c, 'CDU', 50, 420, 64, '#39434a')
      c.fillStyle = '#39434a'
      c.font = 'bold 24px sans-serif'
      c.fillText('COOLANT DISTRIBUTION', 50, 470)
      louvers(c, 50, 560, w - 100, 820)
      warning(c, w - 90, h - 120, 30)
    }
    screen(c, lit, lights, 50, 90, w - 100, 220)
    for (let i = 0; i < 3; i++) lit(['#39e07f', '#5ab4ff', '#39e07f'][i], 60 + i * 70, 340, 30, 30)
  }, [[110, 334, 42, 42]])
}

/** Welded wire mesh with see-through gaps, for the spares cage */
export function wireMesh(): CanvasTexture {
  const tex = canvasTexture(128, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h)
    c.strokeStyle = '#d4d9dc'
    c.lineWidth = 3
    for (let i = 0; i <= w; i += 16) {
      c.beginPath(); c.moveTo(i, 0); c.lineTo(i, h); c.stroke()
      c.beginPath(); c.moveTo(0, i); c.lineTo(w, i); c.stroke()
    }
  })
  tex.wrapS = tex.wrapT = RepeatWrapping
  return tex
}

/** Soft round puff for smoke and gas fog; white so it can be tinted */
export function puff(): CanvasTexture {
  return canvasTexture(128, 128, (c, w, h) => {
    const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2)
    g.addColorStop(0, 'rgba(255,255,255,0.9)')
    g.addColorStop(0.45, 'rgba(255,255,255,0.45)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    c.fillStyle = g
    c.fillRect(0, 0, w, h)
  })
}

/** Wavy streaks of hot air, scrolled upwards behind an overheating rack */
export function shimmer(): CanvasTexture {
  const tex = canvasTexture(128, 256, (c, w, h) => {
    c.clearRect(0, 0, w, h)
    const rnd = seeded(41)
    for (let i = 0; i < 26; i++) {
      const x0 = rnd() * w
      c.strokeStyle = `rgba(255,255,255,${0.15 + rnd() * 0.35})`
      c.lineWidth = 1 + rnd() * 3
      c.beginPath()
      for (let y = 0; y <= h; y += 8) c.lineTo(x0 + Math.sin(y / 18 + i) * 6, y)
      c.stroke()
    }
  })
  tex.wrapS = tex.wrapT = RepeatWrapping
  return tex
}

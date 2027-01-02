// One core block as a tile on the chip. From afar its color says what the block is doing. Up close it turns into
// a small picture of the model in block.ts, so that the step from one to the other shows the same thing twice.
import * as THREE from 'three'
import { box, paint, range } from './kit'
import type { V } from './kit'

/** Colors of the chip's areas, also used by the key beside the model */
export const CHIP_COLORS = { busy: '#1fc977', idle: '#123a35', off: '#8a2430', cache: '#7650e8', memory: '#1f86c9', nvlink: '#dc9417', pcie: '#d1503c' }
/** Half the space taken by the shared cache across the middle, and by the links along an edge */
const STRIP = [0.13, 0.16]
/** Room for one block: 12 by 12 on a chip of 2.5 by 3.26 cm */
export const SPACE = [(2.5 - 0.42) / 12, (3.26 / 2 - STRIP[0] - STRIP[1]) / 6]
export const BLOCK_SIZE: V = [SPACE[0] * 0.86, 0.007, SPACE[1] * 0.86]
/** The block that the core block lesson opens up (`INSIDE.block` in fits.ts). Always at work */
export const OPENED = 91
/** Width of the model in block.ts */
const WIDE = 10.8
/** How far away the small pictures begin to show, and where they have taken over */
const SHOWS = [3.2, 1.3]

/** A symbol: four quarters and the memory they share */
const symbol = () => paint(256, 256, (g) => {
  g.scale(2, 2)
  g.fillStyle = '#8a8a8a'
  g.fillRect(0, 0, 128, 128)
  for (const x of [6, 67]) for (const y of [6, 56]) {
    g.fillStyle = '#ffffff'
    g.fillRect(x, y, 55, 44)
    g.fillStyle = '#9d9d9d'
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) g.fillRect(x + 4 + i * 8, y + 5 + j * 9, 5, 6)
    g.fillRect(x + 38, y + 5, 13, 34)
  }
  g.fillStyle = '#cfcfcf'
  g.fillRect(6, 106, 116, 16)
})
export const blockSkin = () => new THREE.MeshBasicMaterial({ color: '#ffffff', map: symbol(), toneMapped: false })

/** The model in block.ts from above, in its own measures and in the colors it has under the studio's lights */
const picture = () => {
  const deep = (WIDE * BLOCK_SIZE[2]) / BLOCK_SIZE[0]
  const px = 80
  return paint(Math.round(WIDE * px), Math.round(deep * px), (g) => {
    g.scale(px, px)
    g.translate(WIDE / 2, deep / 2)
    const rect = (color: string, x: number, z: number, w: number, d: number) => {
      g.fillStyle = color
      g.fillRect(x - w / 2, z - d / 2, w, d)
    }
    rect('#3a4046', 0, 0, WIDE, deep)
    rect('#c08846', 0, -4.25, 9.9, 0.62)
    for (const x of [-2.55, 2.55]) for (const z of [-1.95, 1.55]) {
      rect('#4b535b', x, z, 4.85, 3.3)
      for (const i of range(24)) rect('#b8864a', x - 2.2 + i * 0.19, z + 0.1, 0.025, 3)
      rect('#59636d', x, z - 1.4, 4.6, 0.34)
      for (const i of range(12)) rect(i === 10 ? '#2bff9a' : i % 11 ? '#a8661c' : '#2f9bff', x - 2.06 + i * 0.275, z - 1.4, 0.2, 0.2)
      rect('#3b86b4', x, z - 0.85, 4.6, 0.55)
      for (const i of range(32)) for (const o of [-0.13, 0.13]) rect('#86c6e2', x - 2.17 + i * 0.14, z - 0.85 + o, 0.1, 0.2)
      for (const i of range(32)) rect('#1fc977', x - 2.13 + (i % 8) * 0.235, z - 0.3 + Math.floor(i / 8) * 0.46, 0.18, 0.38)
      for (const i of range(16)) rect('#d27bab', x - 0.18 + (i % 4) * 0.2, z - 0.3 + Math.floor(i / 4) * 0.46, 0.15, 0.38)
      rect('#5a3c9c', x + 1.38, z + 0.39, 1.42, 1.84)
      for (const i of range(64)) rect('#47307c', x + 1.38 + ((i % 8) - 3.5) * 0.165, z + 0.39 + (Math.floor(i / 8) - 3.5) * 0.215, 0.13, 0.175)
      for (const i of range(8)) rect('#48a99c', x + 2.24, z - 0.4 + i * 0.225, 0.18, 0.17)
    }
    rect('#7a58cc', 0, 3.85, 9.9, 0.8)
    for (const i of range(64)) for (const o of [-0.2, 0.2]) if (Math.abs(-4.76 + i * 0.151) > 2.1) rect('#b193e6', -4.76 + i * 0.151, 3.85 + o, 0.11, 0.32)
    for (const i of range(4)) rect('#7d8a93', -3.75 + i * 2.5, 4.6, 2.3, 0.36)
    g.fillStyle = '#ffffff'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = 'bold 0.25px monospace'
    g.fillText('INSTRUCTION CACHE', 0, -4.25)
    g.font = 'bold 0.3px monospace'
    g.fillText('256 KB SHARED MEMORY', 0, 3.85)
  })
}
const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
const pictureSkin = () => new THREE.MeshBasicMaterial({ color: '#ffffff', map: picture(), toneMapped: false, transparent: true })

/** The small pictures over all blocks that are in use. They fade in as the camera comes close */
export function closeUp(used: number[]) {
  const material = pictureSkin()
  material.depthWrite = false
  material.opacity = 0
  const mesh = new THREE.InstancedMesh(flat, material, used.length)
  const slot = new Map(used.map((i, n) => [i, n]))
  const matrix = new THREE.Matrix4()
  const color = new THREE.Color()
  const opened = new THREE.Vector3()
  const eye = new THREE.Vector3()
  mesh.onBeforeRender = (_, __, camera) => {
    mesh.getMatrixAt(slot.get(OPENED)!, matrix)
    const away = eye.setFromMatrixPosition(camera.matrixWorld).distanceTo(opened.setFromMatrixPosition(matrix).applyMatrix4(mesh.matrixWorld))
    material.opacity = 1 - THREE.MathUtils.smoothstep(away, SHOWS[1], SHOWS[0])
  }
  return {
    mesh,
    put: (i: number, x: number, y: number, z: number) => {
      if (slot.has(i)) mesh.setMatrixAt(slot.get(i)!, matrix.makeScale(BLOCK_SIZE[0], 1, BLOCK_SIZE[2]).setPosition(x, y + 0.0006, z))
    },
    /** 0 is idle, 1 is hard at work */
    light: (i: number, busy: number) => {
      if (!slot.has(i)) return
      mesh.setColorAt(slot.get(i)!, color.setScalar(0.3 + 0.7 * busy))
      mesh.instanceColor!.needsUpdate = true
    },
  }
}

/** The tile up close, as large as the model it stands for and with its underside at 0. The lesson fades it out over that */
export function closedBlock() {
  const skins = [blockSkin(), pictureSkin()]
  const size = WIDE / BLOCK_SIZE[0]
  const [w, h, d] = BLOCK_SIZE.map((n) => n * size)
  const tile = new THREE.Mesh(box, skins[0])
  tile.scale.set(w, h, d)
  tile.position.y = h / 2
  const top = new THREE.Mesh(flat, skins[1])
  top.scale.set(w, 1, d)
  top.position.y = h + 0.02
  const group = new THREE.Group().add(tile, top)
  skins[0].color.set(CHIP_COLORS.busy)
  for (const m of skins) {
    m.transparent = true
    // Seen from far away in the lesson's own measures, where the haze would pale it
    m.fog = false
  }
  return {
    group,
    fade: (gone: number) => {
      group.visible = gone < 1
      for (const m of skins) m.opacity = 1 - gone
      // Only the picture on top fades, or the green would shine through
      tile.visible = gone === 0
    },
  }
}

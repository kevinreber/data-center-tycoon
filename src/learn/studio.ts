// The room the exhibits stand in: a bright equipment hall like the game's own, with rows of ceiling
// lights for metal to reflect, and the floor the machine would really stand on.
import * as THREE from 'three'
import { floorMirror } from '@/game3d/quality'
import { floorNormal, floorTile, grime } from '@/game3d/textures'
import { dice, paint } from './kit'

/** Raised floor tiles in the hall, a concrete slab under or outside it, and a workbench for what is small enough to lift */
export type Ground = { kind: 'tiles' | 'concrete' | 'bench'; /** Length of one 60 cm tile in the exhibit's own units */ tile: number }

const WALL = '#949ba0'
const FLOOR = { tiles: '#b9bdc0', concrete: '#90959a', bench: '#a3a9ad' }
/** In a walkthrough the room steps back, so the parts at work stand out */
const DIMMED = 0.3

/** A fine, even speckle that repeats without showing it */
const speckle = (seed: number, strength: number) => paint(512, 512, (g) => {
  const r = dice(seed)
  g.fillStyle = '#e4e6e7'
  g.fillRect(0, 0, 512, 512)
  for (let n = 0; n < 15000; n++) {
    const light = r() < 0.5
    g.fillStyle = `rgba(${light ? '255,255,255' : '60,66,72'},${strength * (0.3 + r() * 0.7)})`
    const size = 1 + r() * 1.6
    g.fillRect(r() * 512, r() * 512, size, size)
  }
})

/** What shiny parts reflect: pale walls, strips of light overhead, and racks along two sides to give metal its dark edges */
export function studioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const room = new THREE.Scene()
  const slab = (color: string, power: number, pos: [number, number, number], size: [number, number, number]) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }))
    m.position.set(...pos)
    room.add(m)
  }
  slab('#8b9399', 1, [0, 4, 0], [34, 16, 34])
  slab('#a4a9ad', 1, [0, -3.9, 0], [33.8, 0.1, 33.8])
  slab('#b9bfc3', 1, [0, 11.8, 0], [33.8, 0.1, 33.8])
  for (const x of [-10, -3.3, 3.3, 10]) for (const z of [-9, 0, 9]) slab('#fff8ee', 9, [x, 11.6, z], [1.5, 0.1, 6.4])
  for (const s of [-1, 1]) {
    slab('#1d2226', 1, [s * 14.5, -0.2, -1], [2, 7.4, 22])
    slab('#e9f1fa', 3.2, [s * 16.6, 7.4, 2], [0.1, 3, 20])
  }
  slab('#23292e', 1, [-2, -0.6, -15], [18, 6.6, 2])
  const pmrem = new THREE.PMREMGenerator(renderer)
  const target = pmrem.fromScene(room, 0.015)
  pmrem.dispose()
  room.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    o.geometry.dispose()
    ;(o.material as THREE.Material).dispose()
  })
  return target.texture
}

export interface Room {
  /** Brightness of the room around the machine, from 0 (stepped back) to 1 */
  light: (level: number) => void
  /** Takes the floor's reflection off again */
  unpolish: () => void
}

/** Key and rim lights, the floor, and its reflection when `polished` */
export function furnish(scene: THREE.Scene, floorY: number, shadowSize: number, polished: boolean, ground: Ground): Room {
  const wall = new THREE.Color(WALL)
  const background = wall.clone()
  const fog = new THREE.Fog(WALL, 24, 62)
  scene.background = background
  scene.fog = fog
  const sky = new THREE.HemisphereLight('#f6f9ff', '#8b9196', 0.35)
  const key = new THREE.DirectionalLight('#fff4e6', 1.9)
  key.position.set(7, 15, 9)
  key.castShadow = true
  key.shadow.mapSize.setScalar(shadowSize)
  Object.assign(key.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 40 })
  key.shadow.bias = -0.0004
  key.shadow.normalBias = 0.02
  key.shadow.radius = 5
  const rim = new THREE.DirectionalLight('#dbe9ff', 0.7)
  rim.position.set(-9, 7, -10)
  scene.add(sky, key, rim)

  const SIZE = 130
  const tiles = ground.kind === 'tiles'
  const fit = (t: THREE.Texture, size: number) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.setScalar(SIZE / size)
    return t
  }
  const color = new THREE.Color(FLOOR[ground.kind])
  const material = new THREE.MeshStandardMaterial({ color, roughness: tiles ? 0.55 : 0.7, envMapIntensity: 0.6 })
  if (tiles) {
    material.map = fit(floorTile(true), ground.tile)
    material.roughnessMap = fit(grime(17, 0.72, 0.5), ground.tile * 2.7)
    material.normalMap = fit(floorNormal(), ground.tile)
  } else {
    const grain = speckle(17, ground.kind === 'concrete' ? 0.3 : 0.14)
    if (grain) material.map = fit(grain, ground.tile * 0.45)
  }
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE), material)
  floor.rotation.x = -Math.PI / 2
  floor.position.y = floorY
  floor.receiveShadow = true
  scene.add(floor)
  const full = color.clone()
  const light = (level: number) => {
    const k = DIMMED + (1 - DIMMED) * level
    material.color.copy(full).multiplyScalar(k)
    background.copy(wall).multiplyScalar(k)
    fog.color.copy(background)
  }
  if (!polished) return { light, unpolish: () => {} }
  const mirror = floorMirror()
  mirror.scale.setScalar(SIZE)
  mirror.position.y = floorY + 0.004
  ;(mirror.material as THREE.ShaderMaterial).uniforms.strength.value = tiles ? 0.5 : 0.28
  scene.add(mirror)
  return {
    light,
    unpolish: () => {
      scene.remove(mirror)
      mirror.dispose()
    },
  }
}

// The room the exhibits are photographed in: large soft lights around a dark studio, which is what
// gives real metal its long clean highlights, and a polished table that picks up a faint reflection.
import * as THREE from 'three'
import { floorMirror } from '@/game3d/quality'

const BACKDROP = '#10161e'

function softbox(scene: THREE.Scene, color: string, power: number, pos: [number, number, number], w: number, h: number) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }))
  m.position.set(...pos)
  m.lookAt(0, 0, 0)
  scene.add(m)
}

/** What shiny parts reflect */
export function studioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const room = new THREE.Scene()
  room.add(new THREE.Mesh(new THREE.SphereGeometry(20, 24, 12), new THREE.MeshBasicMaterial({ color: '#3a444f', side: THREE.BackSide })))
  const table = new THREE.Mesh(new THREE.CircleGeometry(18, 32), new THREE.MeshBasicMaterial({ color: '#141a21' }))
  table.rotation.x = -Math.PI / 2
  table.position.y = -4
  room.add(table)
  softbox(room, '#fff6ea', 5, [2, 11, 1], 9, 6)
  softbox(room, '#e8f1ff', 4, [-11, 5, 4], 3, 9)
  softbox(room, '#fff1df', 4, [11, 4, 5], 2.4, 8)
  softbox(room, '#dcebff', 4, [0, 4, -12], 14, 2)
  const pmrem = new THREE.PMREMGenerator(renderer)
  const target = pmrem.fromScene(room, 0.02)
  pmrem.dispose()
  room.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    o.geometry.dispose()
    ;(o.material as THREE.Material).dispose()
  })
  return target.texture
}

/** Key and rim lights, the table, and its reflection when `polished`. Returns a way to take the reflection off again */
export function furnish(scene: THREE.Scene, floorY: number, shadowSize: number, polished: boolean): () => void {
  scene.background = new THREE.Color(BACKDROP)
  scene.fog = new THREE.Fog(BACKDROP, 30, 62)
  const key = new THREE.DirectionalLight('#fff1de', 2.1)
  key.position.set(7, 15, 9)
  key.castShadow = true
  key.shadow.mapSize.setScalar(shadowSize)
  Object.assign(key.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 40 })
  key.shadow.bias = -0.0004
  key.shadow.normalBias = 0.02
  key.shadow.radius = 5
  const rim = new THREE.DirectionalLight('#9cc4ff', 1.1)
  rim.position.set(-9, 7, -10)
  scene.add(key, rim)
  const floor = new THREE.Mesh(new THREE.CircleGeometry(64, 48), new THREE.MeshStandardMaterial({ color: '#1a222c', roughness: 0.9, envMapIntensity: 0.35 }))
  floor.rotation.x = -Math.PI / 2
  floor.position.y = floorY
  floor.receiveShadow = true
  scene.add(floor)
  if (!polished) return () => {}
  const mirror = floorMirror()
  mirror.scale.setScalar(130)
  mirror.position.y = floorY + 0.004
  ;(mirror.material as THREE.ShaderMaterial).uniforms.strength.value = 0.45
  scene.add(mirror)
  return () => {
    scene.remove(mirror)
    mirror.dispose()
  }
}

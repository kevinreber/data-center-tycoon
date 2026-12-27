// Light from the ceiling fixtures, baked from above into one small texture: bright pools under each
// fixture and a darker floor where the racks stand. Every lit material reads it once per pixel, so
// the hall gets local light without a light per fixture.
import * as THREE from 'three'

/** Where the hall is, and how strongly the pools and the ambient light show */
export interface HallLightUniforms {
  hallPool: { value: THREE.Texture | null }
  hallOrigin: { value: THREE.Vector2 }
  hallScale: { value: THREE.Vector2 }
  hallLight: { value: number }
}

/** Ambient light and pool strength at a mood from 0 (Overview: even and readable) to 1 (Walk and Look up: lit from the fixtures) */
export function moodLevels(mood: number) {
  const k = Math.min(1, Math.max(0, mood))
  const mix = (a: number, b: number) => a + (b - a) * k
  return { sun: mix(1.5, 0.65), sky: mix(0.55, 0.28), env: mix(1, 0.6), pools: mix(0.3, 2.6), ceiling: mix(0.6, 0.45) }
}

/** The camera presets seen from inside the hall get the darker, fixture-lit mood */
export const moodFor = (preset: string) => (preset === 'walk' || preset === 'ceiling' ? 1 : 0)

/** Pixels per meter of the baked texture; the pools are soft, so this is plenty */
const PPM = 10

const VERTEX = `#include <project_vertex>
  vec4 hallAt = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
    hallAt = instanceMatrix * hallAt;
  #endif
  vHallPos = ( modelMatrix * hallAt ).xyz;`

// Floors and roofs face the fixtures and walls and rack faces see them from the side, sampled a little
// out from the surface, so a rack front takes the light of the aisle it faces. Undersides get none,
// apart from the ceiling tiles right round a fixture. Near the floor, the racks' shade (green) darkens it
const FRAGMENT = `#include <lights_fragment_end>
  {
    vec3 hallN = inverseTransformDirection( normal, viewMatrix );
    vec2 hallQ = vHallPos.xz + hallN.xz * 0.8;
    vec2 pool = texture2D( hallPool, ( hallQ - hallOrigin ) * hallScale ).rg;
    float shade = mix( 1.0 - pool.g, 1.0, smoothstep( 0.15, 1.6, vHallPos.y ) );
    float facing = max( hallN.y, 0.0 ) * 0.8 + ( 1.0 - abs( hallN.y ) ) * 0.75 + max( -hallN.y, 0.0 ) * 0.14 * smoothstep( 3.3, 3.95, vHallPos.y );
    reflectedLight.indirectDiffuse += vec3( 1.0, 0.97, 0.92 ) * pool.r * shade * facing * hallLight * BRDF_Lambert( material.diffuseColor );
  }`

export class HallLight {
  readonly uniforms: HallLightUniforms
  private canvas = document.createElement('canvas')
  private texture = new THREE.CanvasTexture(this.canvas)
  private room = { minX: 0, maxX: 1, minZ: 0, maxZ: 1 }
  private racks: { x: number; z: number; w: number; d: number }[] = []

  constructor() {
    this.texture.flipY = false
    this.texture.colorSpace = THREE.NoColorSpace
    this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter
    this.texture.generateMipmaps = false
    this.uniforms = {
      hallPool: { value: this.texture },
      hallOrigin: { value: new THREE.Vector2() },
      hallScale: { value: new THREE.Vector2(1, 1) },
      hallLight: { value: 0 },
    }
  }

  /** A new hall: its floor area and the footprints that shade the floor */
  setHall(room: { minX: number; maxX: number; minZ: number; maxZ: number }, racks: { x: number; z: number; w: number; d: number }[]) {
    this.room = room
    this.racks = racks
    this.canvas.width = Math.max(2, Math.ceil((room.maxX - room.minX) * PPM))
    this.canvas.height = Math.max(2, Math.ceil((room.maxZ - room.minZ) * PPM))
    this.uniforms.hallOrigin.value.set(room.minX, room.minZ)
    this.uniforms.hallScale.value.set(1 / (room.maxX - room.minX), 1 / (room.maxZ - room.minZ))
    // A new canvas size needs a new texture on the GPU
    this.texture.dispose()
  }

  /** Redraws the pools for the fixtures at these positions, each at its own brightness from 0 to 1 */
  bake(spots: THREE.Vector3[], levels: number[]) {
    const c = this.canvas.getContext('2d')
    if (!c) return
    const { minX, minZ } = this.room
    const at = (x: number, z: number): [number, number] => [(x - minX) * PPM, (z - minZ) * PPM]
    c.globalCompositeOperation = 'source-over'
    c.fillStyle = '#000'
    c.fillRect(0, 0, this.canvas.width, this.canvas.height)
    c.globalCompositeOperation = 'lighter'
    spots.forEach((spot, i) => {
      const level = levels[i] ?? 1
      if (level <= 0.01) return
      const [x, y] = at(spot.x, spot.z)
      // Long along the strip, narrower across it
      c.save()
      c.translate(x, y)
      c.scale(1.7 * PPM, 1.05 * PPM)
      const g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
      g.addColorStop(0, `rgba(255,0,0,${0.78 * level})`)
      g.addColorStop(0.35, `rgba(255,0,0,${0.36 * level})`)
      g.addColorStop(1, 'rgba(255,0,0,0)')
      c.fillStyle = g
      c.fillRect(-1, -1, 2, 2)
      c.restore()
    })
    // The floor around each rack's base is in its shade: a footprint softened by rings around it
    for (const r of this.racks) {
      for (let ring = 0; ring < 4; ring++) {
        const grow = ring * 0.09
        const [x, y] = at(r.x - r.w / 2 - grow, r.z - r.d / 2 - grow)
        c.fillStyle = `rgba(0,255,0,${ring ? 0.1 : 0.45})`
        c.fillRect(x, y, (r.w + grow * 2) * PPM, (r.d + grow * 2) * PPM)
      }
    }
    this.texture.needsUpdate = true
  }

  /** Lets a material take the fixtures' light; harmless to call again */
  light(mat: THREE.Material) {
    if (!(mat instanceof THREE.MeshStandardMaterial) || mat.userData.hallLit) return
    mat.userData.hallLit = true
    const before = mat.onBeforeCompile
    const uniforms = this.uniforms
    mat.onBeforeCompile = function (shader, renderer) {
      before.call(this, shader, renderer)
      Object.assign(shader.uniforms, uniforms)
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vHallPos;')
        .replace('#include <project_vertex>', VERTEX)
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vHallPos;\nuniform sampler2D hallPool;\nuniform vec2 hallOrigin;\nuniform vec2 hallScale;\nuniform float hallLight;')
        .replace('#include <lights_fragment_end>', FRAGMENT)
    }
    // Materials whose own shader changes differ must not share a compiled program. The default key reads
    // onBeforeCompile, which is now the wrapper, so it stands in with the original's source
    const own = Object.prototype.hasOwnProperty.call(mat, 'customProgramCacheKey') ? mat.customProgramCacheKey.bind(mat) : null
    const key = before.toString()
    mat.customProgramCacheKey = () => `${own ? own() : key}|hall`
    mat.needsUpdate = true
  }

  dispose() {
    this.texture.dispose()
  }
}

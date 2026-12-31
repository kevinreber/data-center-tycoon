// High-quality rendering for the 3D view: soft contact shadows, glowing lights, and a vignette
import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js'
import { Reflector } from 'three/examples/jsm/objects/Reflector.js'

export type Quality3D = 'high' | 'standard'

const STORAGE_KEY = 'dct-3d-quality'

/** Phones and tablets: anything without a fine pointer on a wide screen */
export function handheld(): boolean {
  return typeof window.matchMedia === 'function' && !window.matchMedia('(pointer: fine) and (min-width: 64rem)').matches
}

/** High on desktops, standard on phones and tablets, unless the player chose */
export function savedQuality(): Quality3D {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === 'high' || saved === 'standard') return saved
  } catch { /* storage blocked */ }
  return handheld() ? 'standard' : 'high'
}

export function saveQuality(q: Quality3D) {
  try { localStorage.setItem(STORAGE_KEY, q) } catch { /* storage blocked */ }
}

const AO_SCALE = 0.75

/** Glass, highlights and other see-through things would otherwise cast contact shadows */
class OpaqueGTAOPass extends GTAOPass {
  private hidden: THREE.Object3D[] = []

  /** Contact shadows are soft, so they are worked out on about half the pixels and stretched over the image. Much smaller and thin cables turn speckled */
  override setSize(w: number, h: number) {
    super.setSize(Math.max(1, Math.round(w * AO_SCALE)), Math.max(1, Math.round(h * AO_SCALE)))
  }

  override render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget, deltaTime: number, maskActive: boolean) {
    this.scene.traverseVisible((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined
      if (m && !Array.isArray(m) && (m.transparent || !m.depthTest || (m as THREE.MeshBasicMaterial).isMeshBasicMaterial)) this.hidden.push(o)
    })
    for (const o of this.hidden) o.visible = false
    super.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive)
    for (const o of this.hidden) o.visible = true
    this.hidden.length = 0
  }
}

const VignetteShader = {
  uniforms: { tDiffuse: { value: null }, strength: { value: 0.28 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float strength; varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      vec2 d = vUv - 0.5;
      c.rgb *= 1.0 - strength * smoothstep(0.25, 0.85, dot(d, d) * 2.2);
      gl_FragColor = c;
    }`,
}

export class PostFX {
  private composer: EffectComposer
  private ao: OpaqueGTAOPass
  private bloom: UnrealBloomPass
  private smaa: SMAAPass

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, glow = { strength: 0.32, threshold: 1.05 }) {
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 })
    this.composer = new EffectComposer(renderer, target)
    this.composer.addPass(new RenderPass(scene, camera))
    this.ao = new OpaqueGTAOPass(scene, camera, 1, 1)
    this.ao.updateGtaoMaterial({ radius: 1.1, distanceExponent: 2, thickness: 2.5, scale: 1.5, samples: 16 })
    this.ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 })
    this.ao.blendIntensity = 0.9
    this.composer.addPass(this.ao)
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), glow.strength, 0.45, glow.threshold)
    this.composer.addPass(this.bloom)
    this.composer.addPass(new OutputPass())
    // Contact shadows come from depth and normals drawn without multisampling, so their edges are
    // stepped on top of the smooth image; this smooths them again, after tone mapping as SMAA expects
    this.smaa = new SMAAPass()
    this.composer.addPass(this.smaa)
    this.composer.addPass(new ShaderPass(VignetteShader))
  }

  setSize(w: number, h: number, pixelRatio: number) {
    // Effects at full retina resolution cost four times as much for little gain
    this.composer.setPixelRatio(Math.min(pixelRatio, 1.5))
    this.composer.setSize(w, h)
  }

  render() {
    this.composer.render()
  }

  dispose() {
    this.ao.dispose()
    this.bloom.dispose()
    this.smaa.dispose()
    this.composer.dispose()
  }
}

/** Glossy raised-floor tiles: a blurred mirror that strengthens at grazing angles */
const FloorShader = {
  name: 'FloorReflection',
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, strength: { value: 1 } },
  vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vWorld;
    void main() {
      vUv = textureMatrix * vec4(position, 1.0);
      vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float strength; varying vec4 vUv; varying vec3 vWorld;
    void main() {
      vec3 reflected = texture2D(tDiffuse, vUv.xy / vUv.w, 2.5).rgb;
      float facing = clamp(normalize(cameraPosition - vWorld).y, 0.0, 1.0);
      float fresnel = 0.04 + 0.96 * pow(1.0 - facing, 5.0);
      gl_FragColor = vec4(reflected, mix(0.16, 0.62, fresnel) * strength);
    }`,
}

/** The mirror draws the whole hall again, so it only does when stale; otherwise it shows its last picture */
export class FloorMirror extends Reflector {
  stale = true
}

export function floorMirror(): FloorMirror {
  const mirror = new FloorMirror(new THREE.PlaneGeometry(1, 1), { shader: FloorShader, multisample: 0, textureWidth: 512, textureHeight: 512 })
  const tex = mirror.getRenderTarget().texture
  tex.generateMipmaps = true
  tex.minFilter = THREE.LinearMipmapLinearFilter
  const mat = mirror.material as THREE.ShaderMaterial
  mat.transparent = true
  mat.depthWrite = false
  mirror.rotation.x = -Math.PI / 2
  const reflect = mirror.onBeforeRender
  mirror.onBeforeRender = (...args) => { if (mirror.stale) reflect.apply(mirror, args) }
  return mirror
}

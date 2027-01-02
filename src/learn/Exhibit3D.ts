// Shows one machine on its own: pull it apart, click its parts, watch what moves through it.
// A render target like DataCenter3D: React pushes state in and hears about clicks.
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { drawDue, mirrorDue } from '@/game3d/pace'
import type { Stir } from '@/game3d/pace'
import { FloorMirror, handheld, PostFX, savedQuality } from '@/game3d/quality'
import { buildAisle } from './aisle'
import { buildCrac, buildCrah } from './air'
import { buildBackup } from './backup'
import { buildBlock } from './block'
import type { Flyer } from './dive'
import type { Shot } from './trip'
import { buildCdu } from './cdu'
import { buildChiller } from './chiller'
import { buildGpu } from './gpu'
import { buildIb } from './ib'
import { buildInternet } from './internet'
import { buildNode } from './node'
import { buildRack } from './rack'
import { buildRouter } from './router'
import { buildServer } from './server'
import { furnish, studioEnvironment } from './studio'
import type { Ground, Room } from './studio'
import { buildSwitch } from './switch'
import { FaultMarks } from './faultMarks'
import { buildTeam } from './team'
import { still, travel } from './travel'
import type { Pose, Stop } from './travel'
import { easeSpin, weather } from './kit'
import type { Exhibit, Part, Spin } from './kit'
import type { Flow, Machine } from './content'

const BUILD: Record<Machine, () => Exhibit> = {
  internet: buildInternet, team: buildTeam, server: buildServer, gpu: buildGpu, block: buildBlock, node: buildNode, switch: buildSwitch, ib: buildIb, router: buildRouter,
  rack: buildRack, aisle: buildAisle, crah: buildCrah, crac: buildCrac, cdu: buildCdu, chiller: buildChiller, backup: buildBackup,
}
const FLOOR_Y: Record<Machine, number> = { internet: -0.44, team: -0.02, server: -0.05, gpu: -0.53, block: -0.22, node: -0.05, switch: -0.05, ib: -0.05, router: 0, rack: 0, aisle: 0, crah: 0, crac: 0, cdu: 0, chiller: 0, backup: 0 }
const HALL = (tile: number): Ground => ({ kind: 'tiles', tile })
const SLAB = (tile: number): Ground => ({ kind: 'concrete', tile })
const BENCH: Ground = { kind: 'bench', tile: 9 }
const GROUND: Record<Machine, Ground> = {
  internet: BENCH, team: BENCH, server: BENCH, gpu: BENCH, block: BENCH, node: BENCH, switch: BENCH, ib: BENCH,
  router: HALL(6), rack: HALL(3), cdu: HALL(3), aisle: SLAB(6), crah: SLAB(6), crac: SLAB(6), chiller: SLAB(6), backup: SLAB(6),
}
export interface ExhibitView {
  explode: number
  selected: string | null
  flows: Flow[]
  /** 0 to 1: how busy the machine is */
  speed: number
  /** 0 to 1: how fast coolant moves */
  coolant: number
  /** Parts taken out of the way so the ones below show */
  hidden: string[]
  /** In a walkthrough: the parts at work. They stay lit and named while everything else dims */
  active?: string[]
  /** What is broken: marked in red, and acted out by the model */
  faults?: string[]
  /** In a walkthrough: what a part is holding, written under its name */
  shows?: Record<string, string>
}

/** Slower than about 22 frames a second is not worth the extra polish */
const SLOW_MS = 45
const GLOW = new THREE.Color('#00c8ff')
/** Seconds for a part to dissolve, and how far it rises as it goes */
const DISSOLVE_S = 0.5
const RISE = 1.1

/** Lets everything in a part fade out grain by grain. Unlike real transparency it needs no sorting and no second shader */
function dissolvable(part: Part): { value: number } {
  const gone = { value: 0 }
  part.group.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    for (const m of [o.material].flat() as THREE.Material[]) {
      m.onBeforeCompile = (shader) => {
        if (m.userData.worn) weather(shader, m.userData.wear)
        shader.uniforms.gone = gone
        shader.fragmentShader = `uniform float gone;\n${shader.fragmentShader}`.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
          if (gone > 0.0 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) < gone) discard;`)
      }
      m.customProgramCacheKey = () => (m.userData.worn ? `dissolve worn ${m.userData.wear ?? 1}` : 'dissolve')
    }
  })
  return gone
}
const smooth = (t: number) => t * t * (3 - 2 * t)

export class Exhibit3D implements Stop {
  onSelect: (id: string | null) => void = () => {}
  readonly host: HTMLElement
  private readonly id: Machine
  readonly ready: Promise<unknown>
  private container: HTMLElement
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200)
  private controls: OrbitControls
  private env: THREE.Texture
  private fx: PostFX | null = null
  private room: Room
  /** Brightness of the room, which steps back in a walkthrough */
  private roomLight = 1
  /** Frame times at high quality, until there are enough to judge by */
  private pace: number[] = []
  private exhibit: Exhibit
  private markers = new Map<string, HTMLButtonElement>()
  private markerRoot = document.createElement('div')
  private dots: { mesh: THREE.InstancedMesh; from: THREE.Color; to: THREE.Color }[] = []
  private faults: FaultMarks
  private observer: ResizeObserver
  private view: ExhibitView = { explode: 0, selected: null, flows: [], speed: 1, coolant: 1, hidden: [] }
  private explode = 0
  private unboxed = 0
  /** Where the example's label is, so that other names keep off it */
  private taken: { x: number; y: number; w: number; h: number } | null = null
  private hovered: string | null = null
  /** Swings around the target, so going from front to back never cuts through the machine */
  private tween: { t: number; seconds: number; from: THREE.Spherical; to: THREE.Spherical; fromTarget: THREE.Vector3; toTarget: THREE.Vector3 } | null = null
  /** Just arrived: shown whole and closed until there has been time to recognize it */
  private closed = false
  /** Where to look once it opens */
  private next: (() => void) | null = null
  private gone = new Map<string, { value: number }>()
  private paint = new Map<THREE.MeshStandardMaterial, { color: THREE.Color; glow: number }>()
  private disposed = false
  /** Flown from outside. Its place on the page may be gone by then, so it is only thrown away on landing */
  private flight: { seen: boolean; orphaned: boolean; /** Comes apart before the camera has arrived */ unfolded: boolean; /** Parts put away meanwhile */ clear: string[] } | null = null
  private compiled: Promise<unknown> = Promise.resolve()
  private down: { x: number; y: number } | null = null
  private calm = window.matchMedia('(prefers-reduced-motion: reduce)')
  private frame = 0
  private last = 0
  private clock = 0
  private coolantClock = 0
  private frames = 0
  /** The camera, the machine's shape or what is picked out changed, so the next frame should follow soon */
  private dirty = true
  /** Why this frame is being drawn */
  private stir: Stir = 'view'
  /** Parts moved, so their shadows did too */
  private reshaped = true
  private mirror: FloorMirror | undefined
  private mirrorAt = -Infinity
  private shadowAt = -Infinity
  private rotors: { rotation: THREE.Euler; spin: Spin; was: number }[] = []
  private colors = new Map<THREE.Material, THREE.Color>()
  /** Parts whose marker point is behind another part */
  private covered = new Set<string>()

  constructor(container: HTMLElement, id: Machine, names: { id: string; name: string }[]) {
    this.container = container
    this.host = container
    this.id = id
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    this.renderer.shadowMap.autoUpdate = false
    const canvas = this.renderer.domElement
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none'
    this.markerRoot.style.cssText = 'position:absolute;inset:0;overflow:hidden;pointer-events:none;transition:opacity .35s'
    container.append(canvas, this.markerRoot)

    // Contact shadows, glow and a polished table on computers; the plain renderer on phones and tablets
    const high = savedQuality() === 'high'
    this.env = studioEnvironment(this.renderer)
    this.scene.environment = this.env
    this.scene.environmentIntensity = 0.85
    this.room = furnish(this.scene, FLOOR_Y[id], handheld() ? 1024 : 4096, high, GROUND[id])
    this.mirror = this.scene.children.find((o) => o instanceof FloorMirror)
    if (high) this.fx = new PostFX(this.renderer, this.scene, this.camera, { strength: 0.1, threshold: 2 })

    this.exhibit = BUILD[id]()
    this.scene.add(this.exhibit.root)
    this.exhibit.root.traverse(({ rotation, userData }) => {
      const spin = userData.spin as Spin | undefined
      if (spin) this.rotors.push({ rotation, spin, was: rotation[spin.axis] })
    })
    for (const p of this.exhibit.parts) for (const m of p.materials) {
      this.colors.set(m, m.color.clone())
      // Or the first moments would be lit up in the color of a chosen part
      m.emissiveIntensity = 0
    }
    for (const p of this.exhibit.parts) this.gone.set(p.id, dissolvable(p))

    for (const f of this.exhibit.flows) {
      const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(f.size / 2, 8, 6), new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, opacity: 0 }), f.count)
      mesh.frustumCulled = false
      mesh.visible = false
      this.scene.add(mesh)
      this.dots.push({ mesh, from: new THREE.Color(f.color[0]), to: new THREE.Color(f.color[1]) })
    }

    this.faults = new FaultMarks(this.exhibit.faults ?? {}, this.scene, this.markerRoot)

    names.forEach(({ id: partId, name }, i) => {
      const el = document.createElement('button')
      el.type = 'button'
      // The parts list beside the canvas is the keyboard and screen reader route to the same thing
      el.tabIndex = -1
      el.setAttribute('aria-hidden', 'true')
      el.dataset.part = partId
      el.style.cssText = 'position:absolute;left:0;top:0;display:flex;align-items:center;gap:6px;min-height:22px;padding:4px 8px;border-radius:11px;font:bold 11px/1.2 monospace;white-space:nowrap;cursor:pointer;pointer-events:auto;border:1px solid rgba(255,255,255,.35);transition:opacity .3s,background-color .2s'
      const label = document.createElement('span')
      const holds = document.createElement('span')
      holds.dataset.holds = ''
      holds.style.cssText = 'display:none;margin-top:3px;font-size:12px;color:#ffd166'
      label.append(name, holds)
      const number = document.createElement('span')
      number.textContent = String(i + 1)
      el.append(number, label)
      el.addEventListener('click', () => this.onSelect(partId))
      el.addEventListener('pointerenter', () => this.setHover(partId))
      el.addEventListener('pointerleave', () => this.setHover(null))
      this.markers.set(partId, el)
      this.markerRoot.append(el)
    })

    this.controls = new OrbitControls(this.camera, canvas)
    this.controls.enableDamping = true
    this.controls.enablePan = false
    this.controls.minDistance = 2
    this.controls.maxDistance = 34
    this.controls.maxPolarAngle = Math.PI * 0.49
    this.controls.addEventListener('change', () => { this.dirty = true })
    this.controls.addEventListener('start', () => {
      this.tween = null
      // Taking hold of it means they have seen enough of the closed machine
      this.next = null
      this.open()
    })
    canvas.addEventListener('pointerdown', (e) => { this.down = { x: e.clientX, y: e.clientY } })
    canvas.addEventListener('pointerup', (e) => {
      const d = this.down
      this.down = null
      if (d && e.button === 0 && Math.hypot(e.clientX - d.x, e.clientY - d.y) <= 5) this.onSelect(this.pick(e))
    })
    canvas.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && !e.buttons) this.setHover(this.pick(e)) })
    canvas.addEventListener('pointerleave', () => this.setHover(null))
    this.observer = new ResizeObserver(() => this.resize())
    this.observer.observe(container)
    this.resize()
    this.lookFrom('whole', false)
    if (travel.pose) this.takePose(travel.pose)
    else this.closed = !!travel.move && !this.calm.matches
    this.markerRoot.style.opacity = this.closed ? '0' : '1'
    this.paintParts()
    this.ready = this.warmUp().then(() => {
      if (!this.disposed) this.frame = requestAnimationFrame(this.loop)
    })
  }

  /** Prepares the shaders off to the side where the browser can, instead of freezing on the first frame */
  private async warmUp() {
    // The effects draw into a float buffer, which needs its own versions of the shaders
    const target = this.fx ? new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }) : null
    this.renderer.setRenderTarget(target)
    this.compiled = this.renderer.compileAsync(this.scene, this.camera).catch(() => {})
    this.renderer.setRenderTarget(null)
    await Promise.race([this.compiled, new Promise((done) => setTimeout(done, 2500))])
    target?.dispose()
  }

  /** Comes apart and shows its workings, after arriving closed */
  open = () => {
    if (!this.closed || this.disposed) return
    this.closed = false
    this.markerRoot.style.opacity = '1'
    this.paintParts()
    const next = this.next
    this.next = null
    next?.()
  }

  snapshot() {
    this.draw()
    return still(this.renderer.domElement)
  }

  pose(): Pose {
    return { pos: this.camera.position.toArray(), target: this.controls.target.toArray(), explode: this.explode, hidden: this.exhibit.parts.filter((p) => !p.group.visible).map((p) => p.id) }
  }

  /** Lets the camera be flown over from another view, or to it */
  get flyer(): Flyer {
    const { fov, near } = this.camera
    const { minDistance, maxDistance } = this.controls
    return {
      canvas: this.renderer.domElement,
      redraw: () => {
        this.draw()
        return this.renderer.domElement
      },
      takeOff: (role, clear) => {
        this.flight = { seen: true, orphaned: false, unfolded: false, clear }
        this.controls.enabled = false
        // A flight may come closer than a hand should, such as up to one block of a chip
        this.controls.minDistance = 0
        this.controls.maxDistance = Infinity
        this.markerRoot.style.opacity = '0'
        const arriving = this.closed
        if (arriving && role !== 'far') {
          // Straight to the view it was going to open on
          this.closed = false
          const next = this.next
          this.next = null
          next?.()
          if (this.tween) this.moveTo(this.tween.toTarget.clone().add(new THREE.Vector3().setFromSpherical(this.tween.to)), this.tween.toTarget, false)
        }
        this.tween = null
        // A machine goes back into its place in one piece, and comes out of it so too. One with another inside stays open
        if (role === 'guest') this.closed = true
        else if (role === 'host' && arriving) {
          this.explode = this.view.explode
          this.unboxed = 1
          for (const p of this.exhibit.parts) if (this.hides(p.id)) this.gone.get(p.id)!.value = 1
        }
        // Everything lights up, for the look back over the whole way
        this.paintParts()
      },
      shot: () => ({ pos: this.camera.position.clone(), target: this.controls.target.clone(), fov: this.camera.fov }),
      fly: (shot) => this.fly(shot),
      lift: (part) => this.exhibit.parts.find((p) => p.id === part)!.lift.clone().multiplyScalar(this.view.explode),
      unfold: () => { if (this.flight) this.flight.unfolded = true },
      land: () => {
        const orphaned = this.flight?.orphaned
        this.flight = null
        this.controls.enabled = true
        Object.assign(this.controls, { minDistance, maxDistance })
        this.camera.near = near
        this.setFov(fov, true)
        if (this.renderer.domElement.parentElement !== this.container) this.container.prepend(this.renderer.domElement)
        if (!this.closed) this.markerRoot.style.opacity = '1'
        this.paintParts()
        if (orphaned) this.dispose()
      },
    }
  }

  private fly(shot: Shot | null) {
    if (!this.flight) return
    this.flight.seen = !!shot
    if (!shot) return
    this.camera.position.copy(shot.pos)
    this.controls.target.copy(shot.target)
    // Right up to something small
    this.camera.near = Math.min(0.1, shot.pos.distanceTo(shot.target) * 0.1)
    this.setFov(shot.fov, true)
    this.dirty = true
  }

  private setFov(fov: number, always = false) {
    if (this.camera.fov === fov && !always) return
    this.camera.fov = fov
    this.camera.updateProjectionMatrix()
  }

  private takePose({ pos, target, explode, hidden }: Pose) {
    this.camera.position.set(...pos)
    this.controls.target.set(...target)
    this.explode = explode
    this.unboxed = 1
    for (const id of hidden) this.gone.get(id)!.value = 1
  }

  spot(part: string): [number, number] | null {
    const p = this.exhibit.parts.find((x) => x.id === part)
    if (!p) return null
    this.camera.lookAt(this.controls.target)
    this.camera.updateMatrixWorld()
    const at = p.anchor.clone().add(p.group.position).project(this.camera)
    return [THREE.MathUtils.clamp((at.x + 1) / 2, 0, 1), THREE.MathUtils.clamp((1 - at.y) / 2, 0, 1)]
  }

  /** In one piece, or on its way to being so */
  private get shut() { return this.closed && !this.flight?.unfolded }

  /** The cover comes off before anything else moves, and goes back on once the rest is together */
  private uncover(dt: number) {
    const seconds = this.exhibit.unbox ?? 0
    const goal = this.shut ? 0 : 1
    if (this.unboxed === goal || (!goal && this.explode > 0.12)) return
    this.dirty = this.reshaped = true
    const step = this.calm.matches || !seconds ? 1 : dt / (goal ? seconds : seconds / 3)
    this.unboxed = goal ? Math.min(1, this.unboxed + step) : Math.max(0, this.unboxed - step)
  }

  private hides(id: string) {
    if (this.flight?.clear.includes(id)) return true
    // Which walls stand is what the aisles are about, so that shows from the start
    return ((!this.shut && this.unboxed === 1) || this.id === 'aisle') && this.view.hidden.includes(id)
  }

  setView(view: ExhibitView) {
    this.view = view
    this.paintParts()
  }

  lookFrom(name: string, animate = true) {
    if (this.closed) {
      this.next = () => this.lookFrom(name)
      return
    }
    const view = this.exhibit.views[name] ?? this.exhibit.views.whole
    const target = new THREE.Vector3(...view.target)
    // A tall, narrow screen needs to stand further back to fit the same width
    const back = Math.max(1, 1.15 / this.camera.aspect)
    this.moveTo(new THREE.Vector3(...view.pos).sub(target).multiplyScalar(back).add(target), target, animate)
  }

  /** Moves in on some parts, from the side they are seen best */
  lookAtParts(ids: string[]) {
    if (this.closed) {
      this.next = () => this.lookAtParts(ids)
      return
    }
    const parts = this.exhibit.parts.filter((p) => ids.includes(p.id))
    if (!parts.length) return
    // Some parts are seen best from one particular spot
    if (ids.length === 1 && this.exhibit.views[ids[0]]) {
      this.lookFrom(ids[0])
      return
    }
    // Measured where the parts are heading, not where they are on the way there
    const bounds = new THREE.Box3()
    for (const p of parts) bounds.union(new THREE.Box3().setFromObject(p.group).translate(p.lift.clone().multiplyScalar(this.view.explode).sub(p.group.position)))
    const ball = bounds.getBoundingSphere(new THREE.Sphere())
    const half = THREE.MathUtils.degToRad(this.camera.fov / 2)
    const far = (ball.radius * 0.95) / Math.sin(half) / Math.min(1, this.camera.aspect)
    const back = parts.every((p) => p.anchor.z < -2.2)
    const from = new THREE.Vector3(0.5, 0.62, back ? -1 : 1).setLength(THREE.MathUtils.clamp(far, 4, this.controls.maxDistance))
    this.moveTo(ball.center.clone().add(from), ball.center, true)
  }

  private moveTo(pos: THREE.Vector3, target: THREE.Vector3, animate: boolean) {
    this.dirty = true
    if (animate && !this.calm.matches) {
      const from = new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(this.controls.target))
      const to = new THREE.Spherical().setFromVector3(pos.clone().sub(target))
      // The short way round
      to.theta = from.theta + THREE.MathUtils.euclideanModulo(to.theta - from.theta + Math.PI, Math.PI * 2) - Math.PI
      const turn = Math.abs(to.theta - from.theta) + Math.abs(to.phi - from.phi)
      const zoom = Math.abs(Math.log(to.radius / from.radius))
      const seconds = THREE.MathUtils.clamp(0.9 + turn * 0.35 + zoom * 0.35, 0.9, 1.9)
      this.tween = { t: 0, seconds, from, to, fromTarget: this.controls.target.clone(), toTarget: target }
    } else {
      this.tween = null
      this.camera.position.copy(pos)
      this.controls.target.copy(target)
    }
  }

  dispose() {
    if (this.flight) {
      this.flight.orphaned = true
      return
    }
    this.disposed = true
    cancelAnimationFrame(this.frame)
    this.observer.disconnect()
    this.controls.dispose()
    this.renderer.domElement.remove()
    this.markerRoot.remove()
    // Three.js keeps checking on shaders it is still preparing, so they have to outlive that
    void this.compiled.then(() => this.release())
  }

  private release() {
    this.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      if (o instanceof THREE.InstancedMesh) o.dispose()
      o.geometry.dispose()
      for (const m of [o.material].flat() as THREE.Material[]) m.dispose()
    })
    this.env.dispose()
    this.fx?.dispose()
    this.room.unpolish()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }

  private pick(e: PointerEvent): string | null {
    const ndc = new THREE.Vector2((e.offsetX / this.container.clientWidth) * 2 - 1, 1 - (e.offsetY / this.container.clientHeight) * 2)
    const ray = new THREE.Raycaster()
    ray.setFromCamera(ndc, this.camera)
    const shown = this.exhibit.parts.filter((p) => p.group.visible && !this.hides(p.id)).map((p) => p.group)
    for (const { object } of ray.intersectObjects(shown, true)) {
      // See-through panels are there to be looked and clicked through
      if (((object as THREE.Mesh).material as THREE.Material).transparent) continue
      for (let o: THREE.Object3D | null = object; o; o = o.parent) if (o.userData.part) return o.userData.part as string
    }
    return null
  }

  private setHover(id: string | null) {
    if (id === this.hovered) return
    this.hovered = id
    this.renderer.domElement.style.cursor = id ? 'pointer' : ''
    this.paintParts()
  }

  /** The chosen part glows; its marker and the hovered one show their names */
  private paintParts() {
    this.dirty = true
    const { selected, active } = this.flight ? { selected: null, active: undefined } : this.view
    for (const p of this.exhibit.parts) {
      const working = active?.includes(p.id)
      const level = p.id === selected ? 0.15 : p.id === this.hovered || working ? 0.08 : 0
      for (const m of p.materials) {
        const color = this.colors.get(m)!.clone().multiplyScalar(active?.length && !working && !this.closed ? 0.22 : 1)
        this.paint.set(m, { color, glow: this.closed ? 0 : level })
      }
      const el = this.markers.get(p.id)
      if (!el) continue
      const on = p.id === selected
      const named = on || working || p.id === this.hovered
      ;(el.firstElementChild as HTMLElement).style.display = active ? 'none' : ''
      el.style.opacity = active && !named ? '0' : '1'
      el.style.pointerEvents = active && !named ? 'none' : 'auto'
      el.style.background = on ? '#00c8ff' : 'rgba(9,16,26,.88)'
      el.style.color = on ? '#04141d' : '#e8f2fa'
      const holds = el.querySelector<HTMLElement>('[data-holds]')!
      const text = this.view.shows?.[p.id]
      holds.textContent = text ?? ''
      holds.style.display = text ? 'block' : 'none'
      el.style.zIndex = text ? '3' : named ? '2' : '1'
      ;(el.lastElementChild as HTMLElement).style.display = named ? '' : 'none'
    }
  }

  private draw() {
    // The table's reflection and the shadows each draw the whole machine again, so they only do when it is time
    const stir = this.dirty ? 'view' : this.stir
    if (this.mirror) {
      this.mirror.stale = mirrorDue(stir, this.last - this.mirrorAt)
      if (this.mirror.stale) this.mirrorAt = this.last
    }
    // The light stays put, so turning the camera leaves the shadows as they are
    if (mirrorDue(this.reshaped ? 'view' : 'life', this.last - this.shadowAt)) {
      this.renderer.shadowMap.needsUpdate = true
      this.shadowAt = this.last
      this.reshaped = false
    }
    if (this.fx) this.fx.render()
    else this.renderer.render(this.scene, this.camera)
  }

  /** Eases brightness, glow and dissolving parts towards where they should be */
  private settle(dt: number) {
    const k = this.calm.matches ? 1 : 1 - Math.exp(-7 * dt)
    for (const [m, goal] of this.paint) {
      m.color.lerp(goal.color, k)
      if (m.userData.shines !== undefined) {
        // Status lights and lit panels shine on their own, a little more when picked out
        const lit = m.userData.shines as number
        if (m.emissiveMap) m.emissive.setScalar(m.color.g)
        else m.emissive.copy(m.color)
        m.emissiveIntensity = lit * (1 + goal.glow * 2)
        continue
      }
      // Mostly its own color, so copper still reads as copper
      m.emissive.copy(m.color).lerp(GLOW, 0.3)
      m.emissiveIntensity += (goal.glow - m.emissiveIntensity) * k
    }
    const light = this.view.active?.length && !this.closed && !this.flight ? 0 : 1
    if (light !== this.roomLight) {
      this.roomLight = Math.abs(light - this.roomLight) < 0.005 ? light : this.roomLight + (light - this.roomLight) * k
      this.room.light(this.roomLight)
    }
    for (const p of this.exhibit.parts) {
      const gone = this.gone.get(p.id)!
      const goal = this.hides(p.id) ? 1 : 0
      const step = this.calm.matches ? 1 : dt / DISSOLVE_S
      if (gone.value !== goal) this.reshaped = this.dirty = true
      gone.value = goal > gone.value ? Math.min(goal, gone.value + step) : Math.max(goal, gone.value - step)
      p.group.visible = gone.value < 1
      p.group.position.copy(p.lift).multiplyScalar(this.explode)
      p.group.position.y += smooth(gone.value) * RISE
    }
  }

  private resize() {
    const w = this.container.clientWidth
    const h = this.container.clientHeight
    if (!w || !h) return
    this.renderer.setSize(w, h, false)
    this.fx?.setSize(w, h, this.renderer.getPixelRatio())
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.dirty = true
  }

  private findCovered() {
    this.covered.clear()
    const groups = this.exhibit.parts.filter((p) => p.group.visible && !this.hides(p.id))
    const ray = new THREE.Raycaster()
    for (const p of groups) {
      const to = p.anchor.clone().add(p.group.position).sub(this.camera.position)
      ray.far = to.length() - 0.25
      ray.set(this.camera.position, to.normalize())
      const hits = ray.intersectObjects(groups.filter((g) => g !== p).map((g) => g.group), true)
      if (hits.some((h) => !((h.object as THREE.Mesh).material as THREE.Material).transparent)) this.covered.add(p.id)
    }
  }

  private place(p: Part) {
    const el = this.markers.get(p.id)
    if (!el) return
    const at = p.anchor.clone().add(p.group.position).project(this.camera)
    const seen = p.group.visible && !this.hides(p.id) && (!this.covered.has(p.id) || p.id === this.view.selected || this.view.active?.includes(p.id)) && at.z < 1 && Math.abs(at.x) < 1 && Math.abs(at.y) < 1
    el.style.visibility = seen ? 'visible' : 'hidden'
    if (!seen) return
    const wide = this.container.clientWidth
    let x = ((at.x + 1) / 2) * wide
    let y = ((1 - at.y) / 2) * this.container.clientHeight
    if (this.view.active) {
      // Names stay whole at the edges and clear of the caption, and give way to the one that carries the example
      const w = el.offsetWidth / 2 + 6
      const h = el.offsetHeight / 2 + 4
      const example = this.view.shows?.[p.id] !== undefined
      if (example) y = Math.max(y - h - 4, h)
      x = wide > w * 2 ? THREE.MathUtils.clamp(x, w, wide - w) : wide / 2
      const caption = this.container.parentElement?.querySelector<HTMLElement>('[data-caption]')
      if (caption && caption.offsetTop < h * 2 && x - w < caption.offsetLeft + caption.offsetWidth) y = Math.max(y, caption.offsetTop + caption.offsetHeight + h)
      if (example) this.taken = { x, y, w, h }
      else if (this.taken && Math.abs(x - this.taken.x) < w + this.taken.w - 8 && Math.abs(y - this.taken.y) < h + this.taken.h - 6) el.style.visibility = 'hidden'
    }
    el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`
  }

  private moveDots(dt: number) {
    const matrix = new THREE.Matrix4()
    const color = new THREE.Color()
    this.exhibit.flows.forEach((f, i) => {
      const { mesh, from, to } = this.dots[i]
      const dots = mesh.material as THREE.MeshBasicMaterial
      const goal = !this.closed && !this.flight && this.view.flows.includes(f.flow) && (f.on?.() ?? true) ? 1 : 0
      dots.opacity = this.calm.matches ? goal : THREE.MathUtils.damp(dots.opacity, goal, 6, dt)
      mesh.visible = dots.opacity > 0.02
      if (!mesh.visible) return
      const pts = f.points()
      const lengths = pts.slice(1).map((p, n) => p.distanceTo(pts[n]))
      const total = lengths.reduce((a, b) => a + b, 0)
      const travelled = f.flow === 'coolant' ? this.coolantClock : this.clock
      for (let n = 0; n < f.count; n++) {
        const share = (n / f.count + i * 0.137 + travelled / total) % 1
        let left = share * total
        let s = 0
        while (s < lengths.length - 1 && left > lengths[s]) left -= lengths[s++]
        const p = pts[s].clone().lerp(pts[s + 1], lengths[s] ? left / lengths[s] : 0)
        mesh.setMatrixAt(n, matrix.makeTranslation(p))
        mesh.setColorAt(n, color.copy(from).lerp(to, share))
      }
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    })
  }

  /** Drops the contact shadows, glow and reflection for good if this computer can't draw them quickly */
  private keepUp(elapsed: number) {
    // Frames are far apart on purpose in a window in the background, and when nothing moves
    if (this.calm.matches || !document.hasFocus()) return
    // The first frames compile shaders, so they say nothing about the rest
    if (!this.fx || this.closed || this.frames < 10 || this.pace.length >= 40) return
    if (this.pace.push(elapsed) < 40) return
    if ([...this.pace].sort((a, b) => a - b)[20] < SLOW_MS) return
    this.fx.dispose()
    this.fx = null
    this.room.unpolish()
  }

  private loop = (time: number) => {
    this.frame = requestAnimationFrame(this.loop)
    if (this.flight && !this.flight.seen) return
    const elapsed = time - this.last
    // Fans and flows always move, except for people who asked for less motion
    if (!this.dirty && this.calm.matches) return
    this.stir = this.dirty ? 'view' : 'life'
    if (!drawDue(this.stir, elapsed, document.hasFocus())) return
    this.dirty = false
    const dt = Math.min(0.05, elapsed / 1000)
    this.last = time
    // Reduced motion keeps every marker, color and position but stops the movement
    const live = this.calm.matches ? 0 : dt
    this.clock += live * (0.6 + this.view.speed * 4)
    this.coolantClock += live * (0.4 + this.view.coolant * 5)
    this.uncover(dt)
    const apart = this.shut || this.unboxed < 0.5 ? 0 : this.view.explode
    if (this.explode !== apart) this.reshaped = this.dirty = true
    this.explode = this.calm.matches || Math.abs(apart - this.explode) < 1e-4 ? apart : THREE.MathUtils.damp(this.explode, apart, this.flight && !apart ? 7 : 4.5, dt)
    this.settle(dt)
    const faults = this.closed ? [] : this.view.faults ?? []
    this.faults.show(faults)
    this.exhibit.update({ explode: this.explode, unboxed: this.unboxed, speed: this.view.speed, dt: live, flows: this.view.flows, faults })
    this.moveDots(dt)
    for (const r of this.rotors) r.was = r.rotation[r.spin.axis] = r.was + easeSpin(r.rotation[r.spin.axis] - r.was, live, r.spin.most)
    if (this.tween) {
      this.dirty = true
      const tw = this.tween
      tw.t = Math.min(1, tw.t + dt / tw.seconds)
      const e = smooth(tw.t)
      const mix = (a: number, b: number) => a + (b - a) * e
      this.controls.target.lerpVectors(tw.fromTarget, tw.toTarget, e)
      this.camera.position.setFromSphericalCoords(mix(tw.from.radius, tw.to.radius), mix(tw.from.phi, tw.to.phi), mix(tw.from.theta, tw.to.theta)).add(this.controls.target)
      if (tw.t === 1) this.tween = null
    }
    this.controls.update()
    this.faults.update(this.calm.matches ? null : time / 1000)
    if (!this.flight) this.keepUp(elapsed)
    this.draw()
    if (this.flight) return
    if (this.frames++ % 6 === 0) this.findCovered()
    // Before coming to rest, look once more at which parts are covered
    else if (this.calm.matches) this.dirty = true
    this.taken = null
    const example = (p: Part) => this.view.shows?.[p.id] !== undefined
    for (const p of this.exhibit.parts) if (example(p)) this.place(p)
    for (const p of this.exhibit.parts) if (!example(p)) this.place(p)
    this.faults.place(this.camera, this.container.clientWidth, this.container.clientHeight, this.taken)
  }
}

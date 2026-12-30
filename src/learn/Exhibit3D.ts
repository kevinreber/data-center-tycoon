// Shows one machine on its own: pull it apart, click its parts, watch what moves through it.
// A render target like DataCenter3D: React pushes state in and hears about clicks.
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { handheld, PostFX, savedQuality } from '@/game3d/quality'
import { buildAisle } from './aisle'
import { buildCrac, buildCrah } from './air'
import { buildBackup } from './backup'
import { buildBlock } from './block'
import { buildCdu } from './cdu'
import { buildChiller } from './chiller'
import { buildGpu } from './gpu'
import { buildNode } from './node'
import { buildRack } from './rack'
import { buildRouter } from './router'
import { buildServer } from './server'
import { furnish, studioEnvironment } from './studio'
import { buildSwitch } from './switch'
import { FaultMarks } from './faultMarks'
import type { Exhibit, Part } from './kit'
import type { Flow, Machine } from './content'

const BUILD: Record<Machine, () => Exhibit> = {
  server: buildServer, gpu: buildGpu, block: buildBlock, node: buildNode, switch: buildSwitch, router: buildRouter,
  rack: buildRack, aisle: buildAisle, crah: buildCrah, crac: buildCrac, cdu: buildCdu, chiller: buildChiller, backup: buildBackup,
}
const FLOOR_Y: Record<Machine, number> = { server: -0.05, gpu: -0.53, block: -0.22, node: -0.05, switch: -0.05, router: 0, rack: 0, aisle: 0, crah: 0, crac: 0, cdu: 0, chiller: 0, backup: 0 }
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
}

/** Slower than about 22 frames a second is not worth the extra polish */
const SLOW_MS = 45
const GLOW = new THREE.Color('#00c8ff')

export class Exhibit3D {
  onSelect: (id: string | null) => void = () => {}
  private container: HTMLElement
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200)
  private controls: OrbitControls
  private env: THREE.Texture
  private fx: PostFX | null = null
  private unfurnish: () => void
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
  private hovered: string | null = null
  private tween: { t: number; from: [THREE.Vector3, THREE.Vector3]; to: [THREE.Vector3, THREE.Vector3] } | null = null
  private down: { x: number; y: number } | null = null
  private calm = window.matchMedia('(prefers-reduced-motion: reduce)')
  private frame = 0
  private last = 0
  private clock = 0
  private coolantClock = 0
  private frames = 0
  private colors = new Map<THREE.Material, THREE.Color>()
  /** Parts whose marker point is behind another part */
  private covered = new Set<string>()

  constructor(container: HTMLElement, id: Machine, names: { id: string; name: string }[]) {
    this.container = container
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    const canvas = this.renderer.domElement
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none'
    this.markerRoot.style.cssText = 'position:absolute;inset:0;overflow:hidden;pointer-events:none'
    container.append(canvas, this.markerRoot)

    // Contact shadows, glow and a polished table on computers; the plain renderer on phones and tablets
    const high = savedQuality() === 'high'
    this.env = studioEnvironment(this.renderer)
    this.scene.environment = this.env
    this.scene.environmentIntensity = 0.8
    this.unfurnish = furnish(this.scene, FLOOR_Y[id], handheld() ? 1024 : 4096, high)
    if (high) this.fx = new PostFX(this.renderer, this.scene, this.camera, { strength: 0.1, threshold: 2 })

    this.exhibit = BUILD[id]()
    this.scene.add(this.exhibit.root)
    for (const p of this.exhibit.parts) for (const m of p.materials) this.colors.set(m, m.color.clone())

    for (const f of this.exhibit.flows) {
      const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(f.size / 2, 8, 6), new THREE.MeshBasicMaterial({ toneMapped: false }), f.count)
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
      el.style.cssText = 'position:absolute;left:0;top:0;display:flex;align-items:center;gap:6px;height:22px;padding:0 7px;border-radius:11px;font:bold 11px/1 monospace;white-space:nowrap;cursor:pointer;pointer-events:auto;border:1px solid rgba(255,255,255,.35)'
      const label = document.createElement('span')
      label.textContent = name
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
    this.controls.addEventListener('start', () => { this.tween = null })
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
    this.paintParts()
    this.frame = requestAnimationFrame(this.loop)
  }

  setView(view: ExhibitView) {
    this.view = view
    for (const p of this.exhibit.parts) p.group.visible = !view.hidden.includes(p.id)
    this.faults.show(view.faults ?? [])
    this.paintParts()
  }

  lookFrom(name: string, animate = true) {
    const view = this.exhibit.views[name] ?? this.exhibit.views.whole
    const target = new THREE.Vector3(...view.target)
    // A tall, narrow screen needs to stand further back to fit the same width
    const back = Math.max(1, 1.15 / this.camera.aspect)
    this.moveTo(new THREE.Vector3(...view.pos).sub(target).multiplyScalar(back).add(target), target, animate)
  }

  /** Moves in on some parts, from the side they are seen best */
  lookAtParts(ids: string[]) {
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
    if (animate && !this.calm.matches) this.tween = { t: 0, from: [this.camera.position.clone(), this.controls.target.clone()], to: [pos, target] }
    else {
      this.camera.position.copy(pos)
      this.controls.target.copy(target)
    }
  }

  dispose() {
    cancelAnimationFrame(this.frame)
    this.observer.disconnect()
    this.controls.dispose()
    this.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      if (o instanceof THREE.InstancedMesh) o.dispose()
      o.geometry.dispose()
      for (const m of [o.material].flat() as THREE.Material[]) m.dispose()
    })
    this.env.dispose()
    this.fx?.dispose()
    this.unfurnish()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
    this.renderer.domElement.remove()
    this.markerRoot.remove()
  }

  private pick(e: PointerEvent): string | null {
    const ndc = new THREE.Vector2((e.offsetX / this.container.clientWidth) * 2 - 1, 1 - (e.offsetY / this.container.clientHeight) * 2)
    const ray = new THREE.Raycaster()
    ray.setFromCamera(ndc, this.camera)
    const shown = this.exhibit.parts.filter((p) => p.group.visible).map((p) => p.group)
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
    const { selected, active } = this.view
    for (const p of this.exhibit.parts) {
      const working = active?.includes(p.id)
      const level = p.id === selected ? 0.15 : p.id === this.hovered || working ? 0.08 : 0
      for (const m of p.materials) {
        m.color.copy(this.colors.get(m)!).multiplyScalar(active?.length && !working ? 0.22 : 1)
        // Mostly its own color, so copper still reads as copper
        m.emissive.copy(m.color).lerp(GLOW, 0.3)
        m.emissiveIntensity = level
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
      el.style.zIndex = named ? '2' : '1'
      ;(el.lastElementChild as HTMLElement).style.display = named ? '' : 'none'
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
  }

  private findCovered() {
    this.covered.clear()
    const groups = this.exhibit.parts.filter((p) => p.group.visible)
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
    const seen = p.group.visible && (!this.covered.has(p.id) || p.id === this.view.selected || this.view.active?.includes(p.id)) && at.z < 1 && Math.abs(at.x) < 1 && Math.abs(at.y) < 1
    el.style.visibility = seen ? 'visible' : 'hidden'
    if (!seen) return
    const x = ((at.x + 1) / 2) * this.container.clientWidth
    const y = ((1 - at.y) / 2) * this.container.clientHeight
    el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`
  }

  private moveDots() {
    const matrix = new THREE.Matrix4()
    const color = new THREE.Color()
    this.exhibit.flows.forEach((f, i) => {
      const { mesh, from, to } = this.dots[i]
      mesh.visible = this.view.flows.includes(f.flow) && (f.on?.() ?? true)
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
    // The first frames compile shaders, so they say nothing about the rest
    if (!this.fx || this.frames < 10 || this.pace.length >= 40) return
    if (this.pace.push(elapsed) < 40) return
    if ([...this.pace].sort((a, b) => a - b)[20] < SLOW_MS) return
    this.fx.dispose()
    this.fx = null
    this.unfurnish()
  }

  private loop = (time: number) => {
    this.frame = requestAnimationFrame(this.loop)
    const elapsed = time - this.last
    const dt = Math.min(0.05, elapsed / 1000)
    this.last = time
    // Reduced motion keeps every marker, color and position but stops the movement
    const live = this.calm.matches ? 0 : dt
    this.clock += live * (0.6 + this.view.speed * 4)
    this.coolantClock += live * (0.4 + this.view.coolant * 5)
    this.explode = this.calm.matches ? this.view.explode : THREE.MathUtils.damp(this.explode, this.view.explode, 6, dt)
    for (const p of this.exhibit.parts) p.group.position.copy(p.lift).multiplyScalar(this.explode)
    this.exhibit.update({ explode: this.explode, speed: this.view.speed, dt: live, flows: this.view.flows, faults: this.view.faults ?? [] })
    this.moveDots()
    if (this.tween) {
      const tw = this.tween
      tw.t = Math.min(1, tw.t + dt / 0.9)
      const e = 1 - (1 - tw.t) ** 3
      this.camera.position.lerpVectors(tw.from[0], tw.to[0], e)
      this.controls.target.lerpVectors(tw.from[1], tw.to[1], e)
      if (tw.t === 1) this.tween = null
    }
    this.controls.update()
    this.faults.update(this.calm.matches ? null : time / 1000)
    this.keepUp(elapsed)
    if (this.fx) this.fx.render()
    else this.renderer.render(this.scene, this.camera)
    if (this.frames++ % 12 === 0) this.findCovered()
    for (const p of this.exhibit.parts) this.place(p)
    this.faults.place(this.camera, this.container.clientWidth, this.container.clientHeight)
  }
}

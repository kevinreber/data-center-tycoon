// Shows one machine on its own: pull it apart, click its parts, watch what moves through it.
// A render target like DataCenter3D: React pushes state in and hears about clicks.
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { handheld } from '@/game3d/quality'
import { buildBlock } from './block'
import { buildGpu } from './gpu'
import { buildServer } from './server'
import type { Exhibit, Part } from './kit'
import type { Flow } from './content'

export type ExhibitId = 'server' | 'gpu' | 'block'
const BUILD = { server: buildServer, gpu: buildGpu, block: buildBlock }
const FLOOR_Y = { server: -0.05, gpu: -0.53, block: -0.22 }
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
}

const GLOW = new THREE.Color('#00c8ff')

export class Exhibit3D {
  onSelect: (id: string | null) => void = () => {}
  private container: HTMLElement
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200)
  private controls: OrbitControls
  private env: THREE.Texture
  private exhibit: Exhibit
  private markers = new Map<string, HTMLButtonElement>()
  private markerRoot = document.createElement('div')
  private dots: { mesh: THREE.InstancedMesh; from: THREE.Color; to: THREE.Color }[] = []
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
  /** Parts whose marker point is behind another part */
  private covered = new Set<string>()

  constructor(container: HTMLElement, id: ExhibitId, names: { id: string; name: string }[]) {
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

    const pmrem = new THREE.PMREMGenerator(this.renderer)
    this.env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    pmrem.dispose()
    this.scene.environment = this.env
    this.scene.environmentIntensity = 0.75
    this.scene.background = new THREE.Color('#141c26')
    const sun = new THREE.DirectionalLight('#fff4e6', 2.2)
    sun.position.set(6, 16, 8)
    sun.castShadow = true
    sun.shadow.mapSize.setScalar(handheld() ? 1024 : 2048)
    Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 40 })
    sun.shadow.bias = -0.0005
    sun.shadow.normalBias = 0.02
    this.scene.add(sun)

    this.exhibit = BUILD[id]()
    this.scene.add(this.exhibit.root)
    const floor = new THREE.Mesh(new THREE.CircleGeometry(60, 48), new THREE.MeshStandardMaterial({ color: '#1b2531', roughness: 0.95 }))
    floor.rotation.x = -Math.PI / 2
    floor.position.y = FLOOR_Y[id]
    floor.receiveShadow = true
    this.scene.add(floor)
    this.scene.fog = new THREE.Fog('#141c26', 28, 60)

    for (const f of this.exhibit.flows) {
      const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(f.size / 2, 8, 6), new THREE.MeshBasicMaterial({ toneMapped: false }), f.count)
      mesh.frustumCulled = false
      mesh.visible = false
      this.scene.add(mesh)
      this.dots.push({ mesh, from: new THREE.Color(f.color[0]), to: new THREE.Color(f.color[1]) })
    }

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
      el.append(String(i + 1), label)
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
    this.paintParts()
  }

  lookFrom(name: string, animate = true) {
    const view = this.exhibit.views[name] ?? this.exhibit.views.whole
    const target = new THREE.Vector3(...view.target)
    // A tall, narrow screen needs to stand further back to fit the same width
    const back = Math.max(1, 1.15 / this.camera.aspect)
    this.moveTo(new THREE.Vector3(...view.pos).sub(target).multiplyScalar(back).add(target), target, animate)
  }

  /** Moves in on one part, from the side it is seen best */
  lookAtPart(id: string) {
    const part = this.exhibit.parts.find((p) => p.id === id)
    if (!part) return
    // Measured where the part is heading, not where it is on the way there
    const ball = new THREE.Box3().setFromObject(part.group).getBoundingSphere(new THREE.Sphere())
    ball.center.sub(part.group.position).addScaledVector(part.lift, this.view.explode)
    const half = THREE.MathUtils.degToRad(this.camera.fov / 2)
    const far = (ball.radius * 0.95) / Math.sin(half) / Math.min(1, this.camera.aspect)
    const from = new THREE.Vector3(0.5, 0.62, part.anchor.z < -2.8 ? -1 : 1).setLength(Math.max(far, 4))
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
    const { selected } = this.view
    for (const p of this.exhibit.parts) {
      const level = p.id === selected ? 0.15 : p.id === this.hovered ? 0.08 : 0
      for (const m of p.materials) {
        // Mostly its own color, so copper still reads as copper
        m.emissive.copy(m.color).lerp(GLOW, 0.3)
        m.emissiveIntensity = level
      }
      const el = this.markers.get(p.id)
      if (!el) continue
      const on = p.id === selected
      const named = on || p.id === this.hovered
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
    const seen = p.group.visible && (!this.covered.has(p.id) || p.id === this.view.selected) && at.z < 1 && Math.abs(at.x) < 1 && Math.abs(at.y) < 1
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
      mesh.visible = this.view.flows.includes(f.flow)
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

  private loop = (time: number) => {
    this.frame = requestAnimationFrame(this.loop)
    const dt = Math.min(0.05, (time - this.last) / 1000)
    this.last = time
    // Reduced motion keeps every marker, color and position but stops the movement
    const live = this.calm.matches ? 0 : dt
    this.clock += live * (0.6 + this.view.speed * 4)
    this.coolantClock += live * (0.4 + this.view.coolant * 5)
    this.explode = this.calm.matches ? this.view.explode : THREE.MathUtils.damp(this.explode, this.view.explode, 6, dt)
    for (const p of this.exhibit.parts) p.group.position.copy(p.lift).multiplyScalar(this.explode)
    this.exhibit.update({ explode: this.explode, speed: this.view.speed, dt: live, flows: this.view.flows })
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
    this.renderer.render(this.scene, this.camera)
    if (this.frames++ % 12 === 0) this.findCovered()
    for (const p of this.exhibit.parts) this.place(p)
  }
}

// What the hall shows when something goes wrong: smoke and a fire glow, the suppression
// discharge, strobes, amber fault lights, unplugged InfiniBand cables and hot exhaust.
import * as THREE from 'three'
import type { SuppressionType } from '@/stores/types'
import { DIM } from './layout'
import type { Model3D, Vec3 } from './layout'
import { buildTubes, roundCorners } from './tubes'
import { puff, shimmer } from './textures'

export interface HallEvents {
  /** Rack where a fire is burning */
  fire: string | null
  suppression: SuppressionType
  /** Racks with a failed part: a steady amber light on the front */
  faults: string[]
  /** InfiniBand links that are down: the cable hangs unplugged */
  downLinks: string[]
  /** InfiniBand links that keep dropping: the port light flashes */
  flapping: string[]
  /** Racks hot enough to throttle: shimmering exhaust at the back */
  hot: string[]
}

export const NO_EVENTS: HallEvents = { fire: null, suppression: 'none', faults: [], downLinks: [], flapping: [], hot: [] }

/** Seconds from the alarm to the discharge, and how long each part of it lasts */
export const DISCHARGE = { delay: 1, water: 7, gas: 3.5, alarm: 14, smokeAfter: 6 } as const

interface Particle { pos: THREE.Vector3; vel: THREE.Vector3; age: number; life: number; size: number; grow: number }

/** Camera-facing soft puffs with their own fade, drawn as one instanced mesh */
class Cloud {
  readonly mesh: THREE.InstancedMesh
  private alpha: THREE.InstancedBufferAttribute
  private list: Particle[] = []
  private m = new THREE.Matrix4()
  private s = new THREE.Vector3()
  private cap: number
  private settle: (p: Particle, dt: number) => void

  constructor(cap: number, color: string, opacity: number, settle: (p: Particle, dt: number) => void) {
    this.cap = cap
    this.settle = settle
    const geometry = new THREE.PlaneGeometry(1, 1)
    this.alpha = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1)
    geometry.setAttribute('aAlpha', this.alpha)
    const material = new THREE.MeshBasicMaterial({ map: puff(), color, transparent: true, opacity, depthWrite: false })
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aAlpha;\nvarying float vAlpha;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlpha = aAlpha;')
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vAlpha;')
        .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a *= vAlpha;')
    }
    this.mesh = new THREE.InstancedMesh(geometry, material, cap)
    this.mesh.count = 0
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 2
  }

  get alive() { return this.list.length > 0 }

  spawn(pos: THREE.Vector3, vel: THREE.Vector3, life: number, size: number, grow: number) {
    if (this.list.length >= this.cap) return
    this.list.push({ pos: pos.clone(), vel: vel.clone(), age: 0, life, size, grow })
  }

  clear() { this.list = []; this.mesh.count = 0 }

  update(dt: number, camera: THREE.Camera) {
    this.list = this.list.filter((p) => (p.age += dt) < p.life)
    this.list.forEach((p, i) => {
      this.settle(p, dt)
      p.pos.addScaledVector(p.vel, dt)
      const t = p.age / p.life
      const size = p.size + p.grow * p.age
      this.mesh.setMatrixAt(i, this.m.compose(p.pos, camera.quaternion, this.s.set(size, size, size)))
      // Fade in quickly, out slowly
      this.alpha.setX(i, Math.min(1, t * 5) * Math.sqrt(1 - t))
    })
    this.mesh.count = this.list.length
    this.mesh.instanceMatrix.needsUpdate = true
    this.alpha.needsUpdate = true
  }

  dispose() {
    this.mesh.geometry.dispose()
    const mat = this.mesh.material as THREE.MeshBasicMaterial
    mat.map?.dispose()
    mat.dispose()
    this.mesh.dispose()
  }
}

export class HallEffects {
  readonly root = new THREE.Group()
  private model: Model3D | null = null
  private heads: Vec3[] = []
  private events: HallEvents = NO_EVENTS
  private steady = new THREE.Group()
  private smoke: Cloud
  private fog: Cloud
  private drops: THREE.InstancedMesh
  private dropList: { pos: THREE.Vector3; vel: THREE.Vector3 }[] = []
  private glow: THREE.Mesh
  private strobes: THREE.InstancedMesh | null = null
  private strobeMat = new THREE.MeshBasicMaterial({ color: '#cfd3d6', toneMapped: false })
  private blinkMat = new THREE.MeshBasicMaterial({ color: '#ff2a1a', toneMapped: false })
  private shimmerMat: THREE.MeshBasicMaterial
  private fireAt: THREE.Vector3 | null = null
  private fireTime = 0
  private fireFront: 1 | -1 = 1
  private alarmLeft = 0
  private dischargeLeft = 0
  private discharged = false
  private time = 0
  private shimmerStep = -1
  private wasLit = true
  /** Fractional particles carried between frames, so spawn rates don't depend on frame rate */
  private owed = { smoke: 0, fog: 0, drops: 0 }
  private m = new THREE.Matrix4()
  private calm: () => boolean

  constructor(calm: () => boolean) {
    this.calm = calm
    const ceiling = DIM.ceilingY - 0.12
    this.smoke = new Cloud(240, '#3d4145', 1, (p, dt) => {
      // Hot smoke rises, then spreads out under the ceiling
      if (p.pos.y > ceiling) { p.vel.y = 0; p.vel.x *= 1 + dt * 0.4; p.vel.z *= 1 + dt * 0.4 }
    })
    this.fog = new Cloud(220, '#eef2f4', 0.16, (p, dt) => {
      p.vel.multiplyScalar(Math.max(0, 1 - dt * 1.1))
      if (p.pos.y < 0.4) p.vel.y = Math.abs(p.vel.y) * 0.2
    })
    this.drops = new THREE.InstancedMesh(new THREE.BoxGeometry(0.012, 0.24, 0.012), new THREE.MeshBasicMaterial({ color: '#d8eeff', transparent: true, opacity: 0.6, depthWrite: false }), 600)
    this.drops.count = 0
    this.drops.frustumCulled = false
    this.glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: puff(), color: new THREE.Color('#ff7a1a').multiplyScalar(2.2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }))
    this.glow.visible = false
    const tex = shimmer()
    this.shimmerMat = new THREE.MeshBasicMaterial({ map: tex, color: '#ffc995', transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
    this.root.add(this.steady, this.smoke.mesh, this.fog.mesh, this.drops, this.glow)
  }

  /** Called whenever the hall is rebuilt */
  setScene(model: Model3D, heads: Vec3[], strobes: { pos: Vec3; rotY: number }[]) {
    this.model = model
    this.heads = heads
    if (this.strobes) { this.root.remove(this.strobes); this.strobes.dispose() }
    this.strobes = null
    if (strobes.length) {
      const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 0.05, 0.012), this.strobeMat, strobes.length)
      strobes.forEach((s, i) => mesh.setMatrixAt(i, this.m.compose(new THREE.Vector3(...s.pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, s.rotY, 0)), new THREE.Vector3(1, 1, 1))))
      this.strobes = mesh
      this.root.add(mesh)
    }
    this.rebuildSteady()
  }

  setEvents(events: HallEvents) {
    const started = events.fire && events.fire !== this.events.fire
    this.events = events
    if (started) {
      this.fireTime = 0
      this.alarmLeft = DISCHARGE.alarm
      this.discharged = false
    }
    this.rebuildSteady()
  }

  /** Fire or its alarm: every light comes on */
  get alarming() { return !!this.events.fire || this.alarmLeft > 0 }

  get active() {
    return !!this.events.fire || this.alarmLeft > 0 || this.smoke.alive || this.fog.alive || this.dropList.length > 0 || this.events.hot.length > 0 || this.events.flapping.length > 0 || this.events.downLinks.length > 0
  }

  /** Advances the animation; true when anything moved and the frame must be drawn */
  update(dt: number, camera: THREE.Camera): boolean {
    if (!this.active) return false
    this.time += dt
    const m = this.model
    const fire = this.events.fire && m?.racks.get(this.events.fire)
    if (fire) {
      this.fireAt = new THREE.Vector3(fire.x, DIM.rackH, fire.z)
      this.fireFront = fire.front
    }
    const burning = !!fire
    if (burning) this.fireTime += dt
    this.alarmLeft = Math.max(0, this.alarmLeft - dt)
    // The system discharges a second after the alarm, even if the fire is already out by then
    if (!this.discharged && this.alarmLeft > 0 && DISCHARGE.alarm - this.alarmLeft > DISCHARGE.delay && this.events.suppression !== 'none') {
      this.discharged = true
      this.dischargeLeft = this.events.suppression === 'gas_suppression' ? DISCHARGE.gas : DISCHARGE.water
    }
    const discharging = this.dischargeLeft > 0
    this.dischargeLeft = Math.max(0, this.dischargeLeft - dt)

    // Smoke pours from the top and back of the burning rack, and keeps coming for a while after
    const smoking = burning || (this.alarmLeft > DISCHARGE.alarm - DISCHARGE.smokeAfter && this.fireAt)
    const due = (kind: keyof HallEffects['owed'], perSecond: number) => {
      this.owed[kind] += perSecond * dt
      const n = Math.floor(this.owed[kind])
      this.owed[kind] -= n
      return n
    }
    if (smoking && this.fireAt) {
      for (let i = due('smoke', 30); i > 0; i--) {
        const p = this.fireAt.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.5, -Math.random() * 0.6, (Math.random() - 0.5) * 1))
        this.smoke.spawn(p, new THREE.Vector3((Math.random() - 0.5) * 0.15, 0.45 + Math.random() * 0.3, (Math.random() - 0.5) * 0.15), 5 + Math.random() * 3, 0.5, 0.4)
      }
    }
    this.glow.visible = burning
    if (burning && this.fireAt) {
      const flicker = 0.85 + Math.sin(this.time * 23) * 0.08 + Math.random() * 0.12
      // Seen through the perforated door, just in front of the burning servers
      this.glow.position.set(this.fireAt.x, 1.1, this.fireAt.z + this.fireFront * (DIM.rackD / 2 + 0.06))
      this.glow.quaternion.copy(camera.quaternion)
      this.glow.scale.setScalar(1.6 * flicker)
    }

    if (discharging && this.fireAt) {
      const gas = this.events.suppression === 'gas_suppression'
      // Gas floods the whole room from every nozzle; sprinklers open only over the fire
      const near = gas ? this.heads : this.heads.filter((h) => Math.hypot(h[0] - this.fireAt!.x, h[2] - this.fireAt!.z) < 3.2)
      const each = near.length ? due(gas ? 'fog' : 'drops', gas ? 60 : near.length * 260) : 0
      for (let k = 0; k < each; k++) {
        const at = new THREE.Vector3(...near[Math.floor(Math.random() * near.length)])
        if (gas) {
          const dir = new THREE.Vector3(Math.random() - 0.5, -0.4 - Math.random() * 0.6, Math.random() - 0.5).normalize()
          this.fog.spawn(at, dir.multiplyScalar(2.2 + Math.random() * 1.5), 7 + Math.random() * 3, 0.3, 0.55)
        } else if (this.dropList.length < 600) {
          const a = Math.random() * Math.PI * 2
          const r = Math.random() * 1.6
          this.dropList.push({ pos: at.clone(), vel: new THREE.Vector3(Math.cos(a) * r, -3.5 - Math.random() * 1.5, Math.sin(a) * r) })
        }
      }
    }
    // Falling water, stretched along its fall
    this.dropList = this.dropList.filter((d) => {
      d.vel.y -= 9.8 * dt
      d.pos.addScaledVector(d.vel, dt)
      return d.pos.y > 0.02
    })
    const up = new THREE.Vector3(0, 1, 0)
    const q = new THREE.Quaternion()
    this.dropList.forEach((d, i) => {
      q.setFromUnitVectors(up, d.vel.clone().normalize())
      this.drops.setMatrixAt(i, this.m.compose(d.pos, q, new THREE.Vector3(1, 1, 1)))
    })
    this.drops.count = this.dropList.length
    this.drops.instanceMatrix.needsUpdate = true

    this.smoke.update(dt, camera)
    this.fog.update(dt, camera)

    // Strobes flash once a second while the alarm sounds; with reduced motion they just stay lit
    const alarm = burning || this.alarmLeft > 0
    const flash = alarm && (this.calm() || this.time % 1 < 0.1)
    this.strobeMat.color.set(flash ? '#ffffff' : '#cfd3d6').multiplyScalar(flash ? 6 : 1)
    const lit = this.calm() || this.time % 0.5 < 0.25
    this.blinkMat.color.set(lit ? '#ff2a1a' : '#3a0a06')
    // Shimmer steps at a low rate, so a hot rack alone doesn't redraw the hall every frame
    const step = Math.floor(this.time * 8)
    const shimmering = this.events.hot.length > 0 && !this.calm() && step !== this.shimmerStep
    this.shimmerStep = step
    if (shimmering && this.shimmerMat.map) this.shimmerMat.map.offset.y = -step / 8 * 0.35
    const moving = this.smoke.alive || this.fog.alive || this.dropList.length > 0 || burning || alarm
    const changed = moving || shimmering || lit !== this.wasLit
    this.wasLit = lit
    return changed
  }

  private clearSteady() {
    for (const o of this.steady.children) {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose()
        if (o.material !== this.blinkMat && o.material !== this.shimmerMat) (o.material as THREE.Material).dispose()
      }
    }
    this.steady.clear()
  }

  /** Lights, loose cables and shimmer that only change when the events do */
  private rebuildSteady() {
    this.clearSteady()
    const m = this.model
    if (!m) return
    const e = this.events
    const amber = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffa21a').multiplyScalar(2.5), toneMapped: false })
    for (const id of e.faults) {
      const p = m.racks.get(id)
      if (!p) continue
      // On the lowest chassis, where the fault would be
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.026, 0.006), amber)
      led.position.set(p.x + 0.2, 0.42, p.z + p.front * (DIM.rackD / 2 - 0.03))
      this.steady.add(led)
      const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.03), amber)
      beacon.position.set(p.x - 0.2, DIM.rackH + 0.02, p.z + p.front * (DIM.rackD / 2 - 0.08))
      this.steady.add(beacon)
    }
    const routes = new Map(m.ib.map((r) => [r.id, r]))
    const loose: THREE.Vector3[][] = []
    for (const id of [...e.downLinks, ...e.flapping]) {
      const r = routes.get(id)
      const rack = r && m.racks.get(r.cabinetId)
      if (!r || !rack) continue
      const [port, out] = r.points
      // Ports face the way the cable leaves them
      const f = Math.sign(out[2] - port[2]) || rack.front
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.014, 0.004), this.blinkMat)
      led.position.set(port[0] + 0.02, port[1] + 0.025, port[2] + f * 0.034)
      this.steady.add(led)
      if (!e.downLinks.includes(id)) continue
      // The pulled plug hangs a little below its empty port
      loose.push(roundCorners([
        [port[0], port[1], port[2] + f * 0.06], [port[0] + 0.02, port[1] - 0.02, port[2] + f * 0.1],
        [port[0] + 0.05, port[1] - 0.35, port[2] + f * 0.13], [port[0] + 0.09, port[1] - 0.5, port[2] + f * 0.09],
      ], 0.05, 4))
    }
    if (loose.length) {
      const { geometry } = buildTubes(loose, 0.008, 6)
      const jacket = new THREE.MeshStandardMaterial({ color: '#6c46a8', roughness: 0.5 })
      this.steady.add(new THREE.Mesh(geometry, jacket))
    }
    for (const id of e.hot) {
      const p = m.racks.get(id)
      if (!p) continue
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(DIM.rackW - 0.06, DIM.rackH * 0.9), this.shimmerMat)
      plane.position.set(p.x, DIM.rackH * 0.55, p.z - p.front * (DIM.rackD / 2 + 0.09))
      this.steady.add(plane)
    }
  }

  clear() {
    this.smoke.clear()
    this.fog.clear()
    this.dropList = []
    this.drops.count = 0
    this.alarmLeft = this.dischargeLeft = 0
  }

  dispose() {
    this.clearSteady()
    this.smoke.dispose()
    this.fog.dispose()
    this.drops.geometry.dispose()
    ;(this.drops.material as THREE.Material).dispose()
    this.drops.dispose()
    this.glow.geometry.dispose()
    ;(this.glow.material as THREE.MeshBasicMaterial).map?.dispose()
    ;(this.glow.material as THREE.Material).dispose()
    this.strobes?.dispose()
    this.strobes?.geometry.dispose()
    this.strobeMat.dispose()
    this.blinkMat.dispose()
    this.shimmerMat.map?.dispose()
    this.shimmerMat.dispose()
  }
}

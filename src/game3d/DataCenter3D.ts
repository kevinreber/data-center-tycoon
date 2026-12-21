// Realistic 3D view of the data hall. Like the Phaser scene it is a render
// target only: React pushes state in, and it reports clicks through callbacks.
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { floorMirror, PostFX, savedQuality, type Quality3D } from './quality'
import type { TrafficLink } from '@/stores/types'
import { buildModel, DIM, freeSlots } from './layout'
import type { TrunkSide, Input3D, Model3D, RackPos, Vec3, WallKind } from './layout'
import { buildTubes, paintTubes, roundCorners } from './tubes'
import type { TubeRange } from './tubes'
import { ROLE_LABELS, staffColor } from '@/game/staff'
import { PersonKit } from './person'
import type { Person } from './person'
import { cabinetGuide, GUIDE_COLORS, openSlots, rowGuide, tileAt, tileCenter } from './placement'
import type { Guide, Placement3D, Tile } from './placement'
import { REAR, feedSide, rearCabling } from './rear'
import type { Cord, RearDevice } from './rear'
import { jobFor, PASS_STEP, pickStop, standAt, steer, stopFor, talkSpot, walkPath } from './techs'
import type { FloorPoint, Job, Spot, Stop, TechInput } from './techs'
import { AISLE_COLORS, buildDoorLeaf, buildEnclosure, ENCLOSURE, enclosures } from './containment'
import type { Enclosure, EnclosureKey, PutEnclosure } from './containment'
import { buildMachine, MACHINE_LABELS, WALL_STYLE } from './machines'
import type { MachineShape, PutPart } from './machines'
import {
  airflowArrow, aisleSign, blankPanel, consoleScreen, controllerScreen, floorTile, freeSlot, gpuFace, gpuRear, hazardSticker, machineLabel, perforatedSheet, plate, powerStrip, rackRail, serverFace, serverRear, switchFace, switchRear,
  grime, floorNormal, ceilingTile, rackSide, returnGrille, exitSign, notice, coilDoor, cduFace, wireMesh,
} from './textures'
import { buildFixtures } from './fixtures'
import type { Part, Sign, SignKind } from './fixtures'
import { cduParts, COOLANT, immersionTank, rackLiquid, TANK_H } from './liquid'
import type { Hose, LiquidPart } from './liquid'
import { HallEffects } from './effects'
import type { HallEvents } from './effects'
import type { FaceMaps } from './textures'

export type Layer3D = 'fiber' | 'infiniband' | 'copper' | 'power' | 'cooling'
export type CablePaint = 'jacket' | 'spine' | 'load'
export type CameraPreset = 'overview' | 'ceiling' | 'walk' | 'top'

export interface Display3D {
  layers: Record<Layer3D, boolean>
  paint: CablePaint
  labels: boolean
  ghostRacks: boolean
  /** Hides the slab, lights and everything hanging from them */
  hideCeiling: boolean
  freeSlots: boolean
  heatMap: boolean
  selectedCabinetId: string | null
  selectedSpineId: string | null
  selectedWallId: string | null
  /** Racks covered by the selected wall machine */
  servedCabinetIds: string[]
}

export const LAYER_COLORS: Record<Layer3D, string> = {
  fiber: '#f2c018',
  infiniband: '#a35cf0',
  copper: '#3f7fe0',
  power: '#e0483e',
  cooling: '#2fa7c9',
}
export const SPINE_PALETTE = ['#f2c018', '#26b8c4', '#ef6a3a', '#6fc24a', '#d95fb0', '#5b8def', '#e9e4d4', '#a9743f']

/** Reserved for traced cables, so it never matches a layer or spine color */
const TRACE_COLOR = '#00f0c8'

interface CableMesh { mesh: THREE.Mesh; ranges: TubeRange[]; cabinetIds: string[]; spineIds: string[] }
interface PickData { cabinetId?: string; spineId?: string; wallId?: string; name: string }
interface Tech {
  input: TechInput
  group: THREE.Group
  person: Person
  tag: HTMLDivElement
  path: FloorPoint[]
  stop: Stop | null
  incident: string | null
  wait: number
  stride: number
  job: Job | null
  /** Where the route has them; the body stands `dodge` to one side of it to let others by */
  base: FloorPoint
  heading: FloorPoint
  dodge: number
  huddle: Huddle | null
  speed: number
  /** Own walking pace: some people are brisker than others */
  pace: number
  passSide: number
  passHold: number
  /** Seconds spent held up, and how long they then go on regardless so nobody waits forever */
  waited: number
  pushing: number
}
/** People stopped to talk: the first is the one the others walked over to */
interface Huddle { members: Tech[]; until: number; active: boolean }
interface Label { el: HTMLDivElement; pos: THREE.Vector3; layer: Layer3D | null; /** Hidden along with the racks, and at eye level where the door signs say the same */ isAisle: boolean }
/** A pair of sliding doors at one end of a contained aisle */
/** Hung parts reaching above this height would show through or crowd a light fixture */
const LIGHT_CLEAR = 2.95
/** Lights stay full within this distance of anyone on the floor, and dim further away */
const MOTION_RANGE = 5
const LIGHT_IDLE = 0.18
const SIGN_TEXT: Record<SignKind, () => THREE.Texture> = {
  exit: exitSign,
  extinguisher: () => notice('FIRE', 'EXTINGUISHER', '#c62f24'),
  epo: () => notice('EMERGENCY', 'POWER OFF', '#c62f24'),
  agent: () => notice('CLEAN AGENT', 'DO NOT ENTER WHEN ALARM SOUNDS', '#c62f24'),
  valve: () => notice('SPRINKLER', 'PRE-ACTION VALVE', '#c62f24'),
  vesda: () => notice('VESDA', 'SMOKE DETECTION', '#2b3034'),
  spares: () => notice('SPARES', 'SIGN OUT EVERY PART', '#f0b90b', '#15181a'),
}
/** Small deterministic hash so the same rack always gets the same quirks */
const quirk = (id: string, n: number) => [...id].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7) % n

interface Doorway { x: number; z: number; halfWidth: number; leaf: number; leaves: THREE.Group[]; open: number }
type Batch = Map<string, { material: THREE.Material; geometry: THREE.BufferGeometry; items: { matrix: THREE.Matrix4; color?: string }[]; shadow: boolean }>

const EYE_HEIGHT = 1.65
const WALK_SPEED = 1.15
/** Leg phase per meter walked, in radians: about 0.7 m per step */
const STRIDE_PER_METER = 4.4
const WALL_NAMES: Record<WallKind, string> = {
  crac: 'CRAC: air conditioner',
  crah: 'CRAH: chilled-water air handler',
  in_row: 'In-row cooler',
  immersion_pod: 'Immersion cooling pod',
  pdu: 'PDU: power distribution',
  chiller: 'Chiller plant: makes cold water',
}
const TAG_STYLE = 'position:absolute;left:0;top:0;padding:3px 8px;border-radius:4px;font:bold 12px/1.4 monospace;white-space:nowrap;display:none;will-change:transform'
/** How often activity lights may change, per second */
const BLINK_RATE = 6

/** The twelve edges of a box, as solid bars */
function frameBars(p: Vec3, size: Vec3, bar: number): { pos: Vec3; size: Vec3 }[] {
  const out: { pos: Vec3; size: Vec3 }[] = []
  for (let axis = 0; axis < 3; axis++) {
    for (const a of [-0.5, 0.5]) {
      for (const b of [-0.5, 0.5]) {
        const pos: Vec3 = [...p]
        pos[(axis + 1) % 3] += a * size[(axis + 1) % 3]
        pos[(axis + 2) % 3] += b * size[(axis + 2) % 3]
        const edge: Vec3 = [bar, bar, bar]
        edge[axis] = size[axis] + bar
        out.push({ pos, size: edge })
      }
    }
  }
  return out
}

type DeviceKind = 'server' | 'storage' | 'gpu' | 'leaf' | 'spine' | 'ib'
interface RearCables { cords: Cord[]; inlets: Cord[]; leads: Vec3[][] }

export class DataCenter3D {
  onSelectCabinet: (id: string | null) => void = () => {}
  onSelectSpine: (id: string) => void = () => {}
  onSelectWall: (id: string) => void = () => {}
  /** While placing: the floor tile under the pointer, a confirmed tile, or a confirmed rack */
  onTileHover: (tile: Tile | null) => void = () => {}
  onTilePlace: (tile: Tile) => void = () => {}
  onRackInstall: (cabinetId: string) => void = () => {}

  private container: HTMLElement
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(50, 1, 0.05, 120)
  private controls: OrbitControls
  private sun = new THREE.DirectionalLight('#fff8ee', 1.5)
  private world = new THREE.Group()
  private layerGroups: Record<Layer3D, THREE.Group>
  private rackGroup = new THREE.Group()
  private ceilingGroup = new THREE.Group()
  private slotGroup = new THREE.Group()
  private slots = new Map<string, number>()
  private blinkStep = { value: 0 }
  private calm = window.matchMedia('(prefers-reduced-motion: reduce)')
  private heatGroup = new THREE.Group()
  private traceGroup = new THREE.Group()
  private selectMarker = new THREE.Group()
  private hoverMarker = new THREE.Group()
  private servedMarker = new THREE.Group()
  private selectTag = document.createElement('div')
  private hoverTag = document.createElement('div')
  private tagRoot = document.createElement('div')
  private hovered: THREE.Mesh | null = null
  private people = new PersonKit()
  private input: Input3D | null = null
  private placement: Placement3D | null = null
  private tile: Tile | null = null
  private guide: Guide | null = null
  private guideGroup = new THREE.Group()
  private guideTags: { el: HTMLDivElement; pos: THREE.Vector3 }[] = []
  private techs: Tech[] = []
  private huddles: Huddle[] = []
  private techClock = 0
  /** The crash cart and doors, for rounds */
  private spots: Spot[] = []
  private doorways: Doorway[] = []
  /** Everything hung high enough to clash with a light fixture, gathered while the hall is built */
  private overheadParts: THREE.Box3[] = []
  /** Return grilles wait until the rods are known, so none is pierced */
  private grilles: Parameters<PutEnclosure>[] = []
  private effects = new HallEffects(() => this.calm.matches)
  /** The diffusers, with a brightness each so empty zones can dim */
  private lightMesh: THREE.InstancedMesh | null = null
  private lightSpots: THREE.Vector3[] = []
  private lightLevels: number[] = []
  private timeStopped = false
  private techGroup = new THREE.Group()
  private incidentIds: string[] = []
  private pulses: THREE.InstancedMesh
  private pulsePaths: THREE.CatmullRomCurve3[] = []
  private labelRoot = document.createElement('div')
  private labels: Label[] = []
  /** Where labels were drawn this frame, so name tags can stay clear of them */
  private labelBoxes: { x: number; y: number; w: number; h: number }[] = []
  private pickables: THREE.Mesh[] = []
  private heatShells = new Map<string, THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>>()
  private fiber: CableMesh | null = null
  private ib: CableMesh | null = null
  private copper: CableMesh | null = null
  private model: Model3D | null = null
  private display: Display3D | null = null
  private traffic = new Map<string, TrafficLink>()
  private mats: ReturnType<DataCenter3D['makeMaterials']>
  private faces: Record<'server' | 'storage' | 'gpu' | 'leaf' | 'spine' | 'ib' | 'serverRear' | 'gpuRear' | 'switchRear' | 'strip' | 'mgmt', FaceMaps>
  private paintGrime = grime(7, 1, 0.5)
  private floorGrime = grime(13, 1, 0.6)
  private unitBox = new THREE.BoxGeometry(1, 1, 1)
  private unitPlane = new THREE.PlaneGeometry(1, 1)
  private unitCylinder = new THREE.CylinderGeometry(0.5, 0.5, 1, 10)
  private unitDrum = new THREE.CylinderGeometry(0.5, 0.5, 1, 32)
  private unitBall = new THREE.SphereGeometry(0.5, 20, 14)
  private env: THREE.Texture
  /** Reflections of this hall, captured from inside it; only in high quality */
  private hallEnv: THREE.Texture | null = null
  private fx: PostFX | null = null
  private mirror = floorMirror()
  quality: Quality3D = 'standard'
  private ceilingMaps = ceilingTile()
  private observer: ResizeObserver
  private frame = 0
  private dirty = true
  private lastTime = 0
  private walking = false
  private preset: CameraPreset = 'overview'
  private roomKey = ''
  private keys = new Set<string>()
  private tween: { t: number; fromPos: THREE.Vector3; toPos: THREE.Vector3; fromTarget: THREE.Vector3; toTarget: THREE.Vector3 } | null = null
  private down: { x: number; y: number } | null = null

  constructor(container: HTMLElement) {
    this.container = container
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 0.95
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    this.renderer.shadowMap.autoUpdate = false
    const canvas = this.renderer.domElement
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none'
    this.labelRoot.style.cssText = 'position:absolute;inset:0;overflow:hidden;pointer-events:none'
    this.tagRoot.style.cssText = this.labelRoot.style.cssText
    this.selectTag.style.cssText = `${TAG_STYLE};background:${TRACE_COLOR};color:#04201b`
    this.hoverTag.style.cssText = `${TAG_STYLE};background:#f4f7f8;color:#12181b`
    this.tagRoot.append(this.selectTag, this.hoverTag)
    container.append(canvas, this.labelRoot, this.tagRoot)

    const pmrem = new THREE.PMREMGenerator(this.renderer)
    this.env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    pmrem.dispose()
    this.scene.environment = this.env
    this.scene.environmentIntensity = 0.42
    this.scene.background = new THREE.Color('#1b2126')
    this.scene.add(new THREE.HemisphereLight('#f4f9ff', '#8b9196', 0.55))
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(4096, 4096)
    this.sun.shadow.bias = -0.0004
    this.sun.shadow.normalBias = 0.02
    this.scene.add(this.sun, this.sun.target, this.world)

    this.faces = {
      server: serverFace(24), storage: serverFace(12), gpu: gpuFace(), leaf: switchFace(2, '#37d7ff'), spine: switchFace(3, '#ffa04a'), ib: switchFace(2, '#b98bff'),
      serverRear: serverRear(), gpuRear: gpuRear(), switchRear: switchRear(), strip: powerStrip(), mgmt: switchFace(1, '#4aa8ff'),
    }
    this.mats = this.makeMaterials()
    this.mats.ceiling.map = this.ceilingMaps.map
    this.mats.ceiling.normalMap = this.ceilingMaps.normalMap
    this.layerGroups = { fiber: new THREE.Group(), infiniband: new THREE.Group(), copper: new THREE.Group(), power: new THREE.Group(), cooling: new THREE.Group() }
    this.pulses = new THREE.InstancedMesh(new THREE.SphereGeometry(0.022, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), 64)
    this.pulses.frustumCulled = false
    this.pulses.count = 0
    this.scene.add(this.pulses, this.traceGroup, this.servedMarker, this.hoverMarker, this.selectMarker, this.techGroup, this.guideGroup, this.effects.root)

    this.controls = new OrbitControls(this.camera, canvas)
    this.controls.enableDamping = true
    this.controls.dampingFactor = 0.12
    this.controls.addEventListener('change', this.invalidate)
    this.controls.addEventListener('start', this.cancelTween)

    canvas.addEventListener('pointerdown', this.onPointerDown)
    canvas.addEventListener('pointerup', this.onPointerUp)
    canvas.addEventListener('pointermove', this.onPointerMove)
    canvas.addEventListener('pointerleave', this.onPointerLeave)
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    window.addEventListener('blur', this.clearKeys)
    this.observer = new ResizeObserver(() => this.resize())
    this.observer.observe(container)
    this.resize()
    this.mirror.visible = false
    this.scene.add(this.mirror)
    this.setQuality(savedQuality())
    this.frame = requestAnimationFrame(this.loop)
  }

  setQuality(q: Quality3D) {
    this.quality = q
    this.fx?.dispose()
    this.fx = q === 'high' ? new PostFX(this.renderer, this.scene, this.camera) : null
    this.renderer.toneMappingExposure = q === 'high' ? 0.88 : 0.95
    this.resize()
    this.captureHall()
    this.dirty = true
  }

  /** Floors, racks and glass reflect the real light strips and trays around them, not a generic studio */
  private captureHall() {
    this.hallEnv?.dispose()
    this.hallEnv = null
    const s = this.input
    if (this.quality === 'high' && this.model && s) {
      const aisle = s.layout.aisles[Math.floor(s.layout.aisles.length / 2)]
      const z = aisle ? this.rowZ(s, aisle.gridRow + (aisle.width - 1) / 2) : 0
      this.mirror.visible = false
      const pmrem = new THREE.PMREMGenerator(this.renderer)
      this.hallEnv = pmrem.fromScene(this.scene, 0.02, 0.1, 60, { size: 256, position: new THREE.Vector3(0, DIM.rackH + 0.35, z) }).texture
      pmrem.dispose()
    }
    // Only raised floors are polished; a slab is matte
    this.mirror.visible = !!this.hallEnv && s?.raisedFloorTier !== 'none'
    this.scene.environment = this.hallEnv ?? this.env
    this.scene.environmentIntensity = this.hallEnv ? 1.1 : 0.42
  }

  dispose() {
    cancelAnimationFrame(this.frame)
    this.observer.disconnect()
    this.controls.dispose()
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    window.removeEventListener('blur', this.clearKeys)
    this.clearWorld()
    this.clearTrace()
    this.setTechs([])
    this.people.dispose()
    this.setPlacement(null)
    for (const f of Object.values(this.faces)) { f.map.dispose(); f.emissiveMap.dispose(); f.blink?.dispose() }
    for (const m of Object.values(this.mats)) {
      m.map?.dispose()
      m.alphaMap?.dispose()
      m.dispose()
    }
    for (const g of [this.unitBox, this.unitPlane, this.unitCylinder, this.unitDrum, this.unitBall, this.pulses.geometry]) g.dispose()
    ;(this.pulses.material as THREE.Material).dispose()
    this.pulses.dispose()
    this.sun.shadow.map?.dispose()
    this.paintGrime.dispose()
    this.floorGrime.dispose()
    this.env.dispose()
    this.hallEnv?.dispose()
    this.fx?.dispose()
    this.mirror.getRenderTarget().dispose()
    this.mirror.dispose()
    this.ceilingMaps.map.dispose()
    this.ceilingMaps.normalMap.dispose()
    this.effects.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
    this.renderer.domElement.remove()
    this.labelRoot.remove()
    this.tagRoot.remove()
  }

  // ── Public API ────────────────────────────────────────────────

  /** Rebuilds the hall. Call only when equipment or layout changes, not every tick. */
  setWorld(input: Input3D): Model3D {
    this.clearWorld()
    const model = buildModel(input)
    this.model = model
    this.input = input
    this.buildRoom(model, input)
    this.buildRacks(model, input)
    const contained = enclosures(input)
    this.buildContainment(contained)
    this.buildOverhead(model, input)
    this.buildWallUnits(model, input)
    const safety = this.buildSafety(model, input)
    this.buildCeilingFixtures(model, input)
    this.effects.setScene(model, safety.heads, safety.strobes)
    this.buildLabels(model, contained)
    this.world.add(this.rackGroup, this.slotGroup, this.ceilingGroup, this.heatGroup, ...Object.values(this.layerGroups))

    const { room } = model
    const size = Math.max(room.maxX - room.minX, room.maxZ - room.minZ)
    this.sun.position.set(size * 0.22, 16, size * 0.3)
    const cam = this.sun.shadow.camera
    cam.left = cam.bottom = -size * 0.72
    cam.right = cam.top = size * 0.72
    cam.near = 1
    cam.far = 40
    cam.updateProjectionMatrix()
    this.renderer.shadowMap.needsUpdate = true
    this.controls.maxDistance = size * 4
    // Reframe on first load and whenever the hall itself changes size, but not for new equipment
    const roomKey = Object.values(room).map((n) => n.toFixed(2)).join()
    if (roomKey !== this.roomKey) {
      this.setCamera(this.preset, false)
      // Old floor positions may now be inside a rack
      this.huddles = []
      for (const t of this.techs) {
        t.huddle = null
        t.incident = null
        const stop = pickStop(model, t.input.role, Math.random, this.spots, this.taken(t))
        if (stop) this.place(t, stop)
        t.path = []
      }
    }
    this.roomKey = roomKey
    this.updateGuide()
    this.applyDisplay()
    this.captureHall()
    return model
  }

  setTraffic(links: TrafficLink[]) {
    this.traffic = new Map(links.map((l) => [`${l.leafCabinetId}|${l.spineId}`, l]))
    if (this.display?.paint === 'load') this.paintCables()
  }

  setHeat(cabinets: { id: string; heatLevel: number }[]) {
    for (const c of cabinets) {
      const shell = this.heatShells.get(c.id)
      if (!shell) continue
      const t = THREE.MathUtils.clamp((c.heatLevel - 22) / 63, 0, 1)
      shell.material.color.setHSL(0.6 * (1 - t), 0.95, 0.5)
    }
    if (this.display?.heatMap) this.dirty = true
  }

  setDisplay(display: Display3D) {
    this.display = display
    this.applyDisplay()
  }

  /** Shows where the chosen item can go; null returns to normal selection */
  setPlacement(placement: Placement3D | null) {
    this.placement = placement
    this.tile = null
    this.setHover(null)
    this.updateGuide()
    this.applyDisplay()
  }

  setCamera(preset: CameraPreset, animate = true) {
    const m = this.model
    if (!m) return
    const { room } = m
    const w = room.maxX - room.minX
    const d = room.maxZ - room.minZ
    const halfFov = Math.tan(THREE.MathUtils.degToRad(45 / 2))
    const narrow = Math.min(1, this.camera.aspect)
    this.preset = preset
    const cz = (room.minZ + room.maxZ) / 2
    const pos = new THREE.Vector3()
    const target = new THREE.Vector3()
    // The first gap between rows is the cold aisle when it exists
    const aisleZ = m.rows.length > 1 ? (m.rows[0].z + m.rows[1].z) / 2 : (m.rows[0]?.z ?? 0) + DIM.rowPitch
    this.walking = preset === 'walk' || preset === 'ceiling'
    if (preset === 'overview') {
      target.set(0, 1, cz)
      pos.set(0.3, 0.52, 0.74).setLength((Math.hypot(w, d) / 2 / halfFov / narrow) * 0.78).add(target)
    } else if (preset === 'top') {
      pos.set(0, DIM.ceilingY + (Math.max(d, w / this.camera.aspect) / 2 / halfFov) * 1.05, cz + 0.01)
      target.set(0, 0, cz)
    } else {
      pos.set(-m.rowHalfW + 0.5, EYE_HEIGHT, aisleZ)
      // Orbiting a point just ahead of the eye behaves like turning your head
      target.copy(pos).add(new THREE.Vector3(1, preset === 'ceiling' ? 0.5 : 0.1, preset === 'ceiling' ? -0.12 : 0).setLength(0.02))
    }
    this.controls.enableZoom = this.controls.enablePan = !this.walking
    this.controls.rotateSpeed = this.walking ? -0.45 : 1
    this.controls.minDistance = this.walking ? 0 : 1.5
    this.controls.maxPolarAngle = this.walking ? Math.PI - 0.05 : Math.PI * 0.495
    this.camera.fov = this.walking ? 68 : 45
    this.camera.updateProjectionMatrix()
    if (animate) {
      this.tween = { t: 0, fromPos: this.camera.position.clone(), toPos: pos, fromTarget: this.controls.target.clone(), toTarget: target }
      this.controls.enabled = false
    } else {
      this.camera.position.copy(pos)
      this.controls.target.copy(target)
      this.controls.update()
    }
    this.dirty = true
  }

  // ── Materials and building helpers ────────────────────────────

  private makeMaterials() {
    const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(p)
    const basic = (p: THREE.MeshBasicMaterialParameters) => new THREE.MeshBasicMaterial({ toneMapped: false, ...p })
    const face = (f: FaceMaps, on: boolean) => {
      const mat = std({
        map: f.map, roughness: 0.55, metalness: 0.35,
        ...(on ? { emissive: '#ffffff', emissiveMap: f.emissiveMap, emissiveIntensity: 1.6 } : { color: '#8a8a8a' }),
      })
      if (on && f.blink) this.blinkLights(mat, f.blink)
      return mat
    }
    const front = (f: FaceMaps) => std({ map: f.map, roughness: 0.5, metalness: 0.15, emissive: '#ffffff', emissiveMap: f.emissiveMap, emissiveIntensity: 0.9 })
    const machine = (f: FaceMaps) => {
      const mat = front(f)
      // Plant indicators change every second or so, not like busy network ports
      if (f.blink) this.blinkLights(mat, f.blink, 5)
      return mat
    }
    return {
      marker: basic({ color: TRACE_COLOR }),
      markerHidden: basic({ color: TRACE_COLOR, transparent: true, opacity: 0.75, depthTest: false }),
      markerFill: basic({ color: TRACE_COLOR, transparent: true, opacity: 0.22, depthWrite: false }),
      served: basic({ color: '#ffb547' }),
      servedFill: basic({ color: '#ffb547', transparent: true, opacity: 0.16, depthWrite: false }),
      hover: basic({ color: '#ffffff' }),
      guide: basic({ transparent: true, opacity: 0.4, depthWrite: false }),
      // Repeated faintly through racks, so a tile behind a row can still be seen
      guideHidden: basic({ transparent: true, opacity: 0.22, depthWrite: false, depthTest: false }),
      guideFaint: basic({ transparent: true, opacity: 0.3, depthWrite: false }),
      guideLine: basic({}),
      arrow: basic({ map: airflowArrow(), transparent: true, depthWrite: false }),
      arrowFaint: basic({ map: airflowArrow(), transparent: true, opacity: 0.4, depthWrite: false }),
      alarm: basic({ color: '#ff3b30' }),
      painted: std({ roughness: 0.62, metalness: 0.15, roughnessMap: this.paintGrime }),
      steel: std({ color: '#b9c0c5', roughness: 0.36, metalness: 0.85, roughnessMap: this.paintGrime }),
      // Tinted per rack, so a second vendor's racks can stand among the first's
      rack: std({ color: '#ffffff', roughness: 0.55, metalness: 0.3, roughnessMap: this.paintGrime }),
      rackSide: std({ map: rackSide(), roughness: 0.55, metalness: 0.3, roughnessMap: this.paintGrime }),
      grille: std({ map: returnGrille(), roughness: 0.6, metalness: 0.2 }),
      rackSideLight: std({ map: rackSide(true), roughness: 0.5, metalness: 0.25, roughnessMap: this.paintGrime }),
      coil: std({ map: coilDoor(), roughness: 0.45, metalness: 0.6 }),
      cduFront: machine(cduFace()),
      mesh: std({ map: (() => { const t = wireMesh(); t.repeat.set(6, 6); return t })(), color: '#cdd3d7', metalness: 0.7, roughness: 0.4, alphaTest: 0.4, side: THREE.DoubleSide }),
      raceway: std({ color: '#f0b90b', roughness: 0.48, transparent: true, opacity: 0.9 }),
      ibRaceway: std({ color: '#6c46a8', roughness: 0.5 }),
      polycarbonate: std({ color: '#cfe8f2', roughness: 0.15, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide }),
      frame: std({ color: '#cdd4d9', roughness: 0.45, metalness: 0.35 }),
      glassHot: std({ color: '#ff9d73', roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.2, depthWrite: false }),
      glassCold: std({ color: '#9fd6ff', roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.18, depthWrite: false }),
      // Frosted polycarbonate, so the chimney reads as a wall but the trays still show through
      chimney: std({ color: '#ffb092', roughness: 0.35, metalness: 0.05, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide }),
      floorHot: basic({ color: '#ff6a3d', transparent: true, opacity: 0.16, depthWrite: false }),
      floorCold: basic({ color: '#35a8ff', transparent: true, opacity: 0.13, depthWrite: false }),
      // Brighter than white, so high quality makes the diffusers glow
      light: basic({ color: new THREE.Color('#f4f8ff').multiplyScalar(3) }),
      lightHousing: std({ color: '#e4e7ea', roughness: 0.4, metalness: 0.6 }),
      trace: basic({ color: TRACE_COLOR }),
      // Same cables again, faintly, where racks or trays hide them
      traceHidden: basic({ color: TRACE_COLOR, transparent: true, opacity: 0.45, depthTest: false }),
      wall: std({ color: '#b4babe', roughness: 0.9, roughnessMap: this.paintGrime }),
      ceiling: std({ roughness: 0.95, emissive: '#2b3034', emissiveIntensity: 0.6 }),
      ...(Object.fromEntries(Object.entries(MACHINE_LABELS).map(([kind, l]) => [
        `${kind}Label`, std({ map: machineLabel(l.text, l.aspect, l.ink), transparent: true, roughness: 0.5, depthWrite: false }),
      ])) as Record<`${WallKind}Label`, THREE.MeshStandardMaterial>),
      screen: (() => { const f = controllerScreen(); return std({ map: f.map, emissive: '#ffffff', emissiveMap: f.emissiveMap, emissiveIntensity: 0.85, roughness: 0.18, metalness: 0.1 }) })(),
      console: basic({ map: consoleScreen(), color: new THREE.Color('#ffffff').multiplyScalar(1.15) }),
      hazard: std({ map: hazardSticker(), transparent: true, roughness: 0.45, depthWrite: false }),
      perf: std({ map: (() => { const t = perforatedSheet(); t.repeat.set(26, 44); return t })(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.5 }),
      coolant: basic({ color: '#2bd4c8', transparent: true, opacity: 0.55 }),
      blank: std({ map: blankPanel(), roughness: 0.6, metalness: 0.3 }),
      rail: std({ map: rackRail(), roughness: 0.5, metalness: 0.5 }),
      slot: basic({ map: freeSlot(), transparent: true, depthWrite: false }),
      slotTop: basic({ color: '#35e88c', transparent: true, opacity: 0.6, depthWrite: false }),
      storageOn: face(this.faces.storage, true), storageOff: face(this.faces.storage, false),
      serverOn: face(this.faces.server, true), serverOff: face(this.faces.server, false),
      gpuOn: face(this.faces.gpu, true), gpuOff: face(this.faces.gpu, false),
      leafOn: face(this.faces.leaf, true), leafOff: face(this.faces.leaf, false),
      spineOn: face(this.faces.spine, true), spineOff: face(this.faces.spine, false),
      serverRearOn: face(this.faces.serverRear, true), serverRearOff: face(this.faces.serverRear, false),
      gpuRearOn: face(this.faces.gpuRear, true), gpuRearOff: face(this.faces.gpuRear, false),
      switchRearOn: face(this.faces.switchRear, true), switchRearOff: face(this.faces.switchRear, false),
      stripOn: face(this.faces.strip, true), stripOff: face(this.faces.strip, false),
      mgmtOn: face(this.faces.mgmt, true), mgmtOff: face(this.faces.mgmt, false),
      ibOn: face(this.faces.ib, true), ibOff: face(this.faces.ib, false),
    }
  }

  /** Flickers a face's lights in the shader, so hundreds of devices cost one changing number */
  private blinkLights(mat: THREE.MeshStandardMaterial, mask: THREE.Texture, pace = 1) {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.blinkStep = this.blinkStep
      shader.uniforms.blinkMask = { value: mask }
      shader.uniforms.blinkPace = { value: pace }
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nflat varying float vSeed;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vSeed = 0.0;
          #ifdef USE_INSTANCING
            vSeed = fract(sin(dot(instanceMatrix[3].xyz, vec3(12.99, 78.23, 37.72))) * 43758.55);
          #endif`)
      // Each device has its own seed, and each of its three light groups its own pace
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nflat varying float vSeed;\nuniform float blinkStep;\nuniform float blinkPace;\nuniform sampler2D blinkMask;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          vec3 beat = floor(blinkStep / (blinkPace * vec3(1.0, 2.0, 3.0)) + vSeed * 3.0);
          vec3 dark = step(0.6, fract(sin(beat * 12.9898 + vSeed * vec3(78.2, 39.4, 151.7)) * 4375.85));
          totalEmissiveRadiance *= 1.0 - 0.94 * dot(texture2D(blinkMask, vEmissiveMapUv).rgb, dark);`)
    }
  }

  private put(batch: Batch, key: keyof typeof this.mats, shape: MachineShape, pos: Vec3, size: Vec3, opts: { color?: string; rot?: [number, number, number]; shadow?: boolean } = {}) {
    const id = `${key}:${shape}`
    let entry = batch.get(id)
    if (!entry) {
      const geometry = shape === 'box' ? this.unitBox : shape === 'plane' ? this.unitPlane : shape === 'cyl' ? this.unitCylinder : shape === 'ball' ? this.unitBall : this.unitDrum
      entry = { material: this.mats[key], geometry, items: [], shadow: opts.shadow ?? true }
      batch.set(id, entry)
    }
    const matrix = new THREE.Matrix4().compose(
      new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(opts.rot ?? [0, 0, 0]))), new THREE.Vector3(...size),
    )
    entry.items.push({ matrix, color: opts.color })
    if (key !== 'light' && key !== 'lightHousing') {
      const g = entry.geometry
      if (!g.boundingBox) g.computeBoundingBox()
      const box = g.boundingBox!.clone().applyMatrix4(matrix)
      if (box.max.y > LIGHT_CLEAR) this.overheadParts.push(box)
    }
  }

  private flush(batch: Batch, group: THREE.Group) {
    const c = new THREE.Color()
    for (const { material, geometry, items, shadow } of batch.values()) {
      const mesh = new THREE.InstancedMesh(geometry, material, items.length)
      const tinted = items.some((i) => i.color)
      items.forEach((it, i) => {
        mesh.setMatrixAt(i, it.matrix)
        if (tinted) mesh.setColorAt(i, c.set(it.color ?? '#ffffff'))
      })
      mesh.castShadow = mesh.receiveShadow = shadow
      group.add(mesh)
    }
  }

  private clearWorld() {
    const shared = new Set<THREE.BufferGeometry>([this.unitBox, this.unitPlane, this.unitCylinder, this.unitDrum, this.unitBall])
    const sharedMats = new Set<THREE.Material>(Object.values(this.mats))
    this.world.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      if (o instanceof THREE.InstancedMesh) o.dispose()
      if (!shared.has(o.geometry)) o.geometry.dispose()
      const m = o.material as THREE.MeshStandardMaterial
      if (!sharedMats.has(m)) { m.map?.dispose(); m.normalMap?.dispose(); m.dispose() }
    })
    for (const g of [this.rackGroup, this.slotGroup, this.ceilingGroup, this.heatGroup, ...Object.values(this.layerGroups)]) g.clear()
    this.world.clear()
    this.pickables = []
    this.doorways = []
    this.overheadParts = []
    this.grilles = []
    this.lightMesh = null
    this.lightSpots = []
    this.lightLevels = []
    this.setHover(null)
    this.heatShells.clear()
    this.fiber = this.ib = this.copper = null
    this.labelRoot.replaceChildren()
    this.labels = []
  }

  // ── Room ──────────────────────────────────────────────────────

  private buildRoom(m: Model3D, s: Input3D) {
    const { minX, maxX, minZ, maxZ } = m.room
    const w = maxX - minX
    const d = maxZ - minZ
    const cx = (minX + maxX) / 2
    const cz = (minZ + maxZ) / 2
    const raised = s.raisedFloorTier !== 'none'

    const tex = floorTile(raised)
    tex.repeat.set(w / 0.6, d / 0.6)
    const normal = floorNormal()
    normal.repeat.copy(tex.repeat)
    this.floorGrime.repeat.set(w / 2.4, d / 2.4)
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: tex, roughness: raised ? 0.34 : 0.6, metalness: 0.02, roughnessMap: this.floorGrime, ...(raised && { normalMap: normal, normalScale: new THREE.Vector2(0.6, 0.6) }) }))
    floor.rotation.x = -Math.PI / 2
    floor.position.set(cx, 0, cz)
    floor.receiveShadow = true
    this.world.add(floor)
    this.mirror.position.set(cx, 0.006, cz)
    this.mirror.scale.set(w, d, 1)

    if (raised) {
      // Perforated tiles only in cold aisles, where the racks breathe in
      for (const aisle of s.layout.aisles.filter((a) => a.type === 'cold')) {
        const t = floorTile(true, true)
        const len = s.cols * DIM.colPitch
        t.repeat.set(Math.round(len / 0.6), 1)
        const n = floorNormal(true)
        n.repeat.copy(t.repeat)
        const strip = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.6), new THREE.MeshStandardMaterial({ map: t, roughness: 0.4, roughnessMap: this.floorGrime, normalMap: n, normalScale: new THREE.Vector2(0.6, 0.6) }))
        strip.rotation.x = -Math.PI / 2
        strip.position.set(0, 0.004, this.rowZ(s, aisle.gridRow + (aisle.width - 1) / 2))
        strip.receiveShadow = true
        this.world.add(strip)
      }
    }

    // Walls and ceiling are single-sided, so they vanish when seen from outside the room
    const plane = (pw: number, ph: number, pos: Vec3, rot: Vec3, mat: THREE.Material, group = this.world) => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), mat)
      mesh.position.set(...pos)
      mesh.rotation.set(...rot)
      mesh.receiveShadow = true
      group.add(mesh)
    }
    const h = DIM.ceilingY
    plane(w, h, [cx, h / 2, minZ], [0, 0, 0], this.mats.wall)
    plane(w, h, [cx, h / 2, maxZ], [0, Math.PI, 0], this.mats.wall)
    plane(d, h, [minX, h / 2, cz], [0, Math.PI / 2, 0], this.mats.wall)
    plane(d, h, [maxX, h / 2, cz], [0, -Math.PI / 2, 0], this.mats.wall)
    plane(w, d, [cx, h, cz], [Math.PI / 2, 0, 0], this.mats.ceiling, this.ceilingGroup)
    this.ceilingMaps.map.repeat.set(w / 0.6, d / 0.6)
    this.ceilingMaps.normalMap.repeat.set(w / 0.6, d / 0.6)

  }

  /**
   * Light strips over every aisle and corridor, laid out last: each one slides along its row,
   * or is left out, so that no rod, grille, fan or chimney panel passes through it.
   */
  private buildCeilingFixtures(m: Model3D, s: Input3D) {
    const batch: Batch = new Map()
    const free = (box: THREE.Box3) => !this.overheadParts.some((p) => p.intersectsBox(box))
    // Trays crossing under a light at right angles look fine; only parts running along it count
    const inLine = (box: THREE.Box3) => this.overheadParts.some((p) => p.max.z - p.min.z < 0.6 && p.intersectsBox(box))
    const { minX, maxX } = m.room
    const h = DIM.ceilingY
    const half = 0.8
    const aisleZs = s.layout.aisles.map((a) => this.rowZ(s, a.gridRow + (a.width - 1) / 2))
    const lines = [this.rowZ(s, 0), ...aisleZs, this.rowZ(s, s.layout.totalGridRows - 1)]
    for (const z of lines) {
      for (let x = minX + 1.4; x < maxX - 1; x += 2.2) {
        // The fixture itself, and a wider space below it: from the floor, anything hung in line
        // with a light and ending near it looks as if it runs into the fixture
        const zone = (cx: number, cz: number) => new THREE.Box3(new THREE.Vector3(cx - half, LIGHT_CLEAR + 0.35, cz - 0.12), new THREE.Vector3(cx + half, h, cz + 0.12))
        const below = (cx: number, cz: number) => new THREE.Box3(new THREE.Vector3(cx - half - 0.4, LIGHT_CLEAR, cz - 0.3), new THREE.Vector3(cx + half + 0.4, LIGHT_CLEAR + 0.35, cz + 0.3))
        // Slide along the line first; failing that, step beside whatever holds it
        const spots = [0, 0.35, -0.35].flatMap((dz) => [0, -0.2, 0.2, -0.4, 0.4, -0.6, 0.6, -0.8, 0.8, -1, 1].map((dx): [number, number] => [x + dx, z + dz]))
        const spot = spots.find(([cx, cz]) => cx - half > minX + 0.3 && cx + half < maxX - 0.3 && free(zone(cx, cz)) && !inLine(below(cx, cz)))
        if (!spot) continue
        const [at, lz] = spot
        this.overheadParts.push(zone(at, lz))
        this.put(batch, 'lightHousing', 'box', [at, h - 0.035, lz], [1.56, 0.07, 0.18], { shadow: false })
        this.lightSpots.push(new THREE.Vector3(at, h - 0.072, lz))
      }
    }
    // Return grilles take the ceiling tiles the lights and rods leave free
    for (const args of this.grilles) {
      const [, , pos, size] = args
      const box = new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(...pos), new THREE.Vector3(...size).addScalar(0.04))
      if (!free(box)) continue
      this.put(batch, ...(args as [EnclosureKey, MachineShape, Vec3, Vec3]), args[4])
      this.overheadParts.push(box)
    }
    // Spot smoke detectors between the lights, wherever a tile is free
    for (const z of lines) {
      for (let x = minX + 2.5; x < maxX - 1.5; x += 4.4) {
        const spot = [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9].map((dx) => x + dx).find((cx) => free(new THREE.Box3(new THREE.Vector3(cx - 0.08, h - 0.06, z - 0.08), new THREE.Vector3(cx + 0.08, h, z + 0.08))))
        if (spot === undefined) continue
        this.put(batch, 'painted', 'drum', [spot, h - 0.02, z], [0.11, 0.04, 0.11], { color: '#f1f2f0', shadow: false })
        this.put(batch, 'light', 'box', [spot + 0.03, h - 0.041, z], [0.008, 0.003, 0.008], { color: '#ff3b30', shadow: false })
      }
    }
    this.flush(batch, this.ceilingGroup)
    // One mesh for every diffuser, each with its own brightness for motion-sensed zones
    const n = this.lightSpots.length
    if (!n) return
    const mesh = new THREE.InstancedMesh(this.unitPlane, this.mats.light, n)
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0))
    const size = new THREE.Vector3(1.5, 0.12, 1)
    const white = new THREE.Color('#ffffff')
    this.lightSpots.forEach((spot, i) => {
      mesh.setMatrixAt(i, new THREE.Matrix4().compose(spot, turn, size))
      mesh.setColorAt(i, white)
    })
    this.lightLevels = this.lightSpots.map(() => 1)
    this.lightMesh = mesh
    this.ceilingGroup.add(mesh)
  }

  /**
   * Halls light only the zones people are in. Everyone on the floor, and the viewer when walking,
   * keeps the lights near them full; the rest dim. With nobody about, or an alarm, all are full.
   */
  private updateLights(dt: number) {
    const mesh = this.lightMesh
    if (!mesh) return
    const who = this.techs.map((t) => t.group.position)
    if (this.walking) who.push(this.camera.position)
    const all = !who.length || this.effects.alarming
    const c = new THREE.Color()
    let changed = false
    this.lightSpots.forEach((spot, i) => {
      const want = all || who.some((p) => Math.hypot(p.x - spot.x, p.z - spot.z) < MOTION_RANGE) ? 1 : LIGHT_IDLE
      const now = this.lightLevels[i]
      if (now === want) return
      const next = want > now ? Math.min(want, now + dt * 3) : Math.max(want, now - dt * 0.8)
      this.lightLevels[i] = next
      mesh.setColorAt(i, c.setScalar(next))
      changed = true
    })
    if (!changed) return
    mesh.instanceColor!.needsUpdate = true
    this.dirty = true
  }

  private rowZ(s: Input3D, row: number) {
    return (row - (s.layout.totalGridRows - 1) / 2) * DIM.rowPitch
  }

  // ── Racks ─────────────────────────────────────────────────────

  /** light: the second vendor's pale grey racks; brush: a sealed cable cutout in a raised floor */
  private rackShell(batch: Batch, p: RackPos, opts: { light?: boolean; brush?: boolean } = {}) {
    const { rackW: w, rackD: d, rackH: h } = DIM
    const f = p.front
    const color = opts.light ? '#d3d7da' : '#33383d'
    this.put(batch, 'rack', 'box', [p.x, h - 0.02, p.z], [w, 0.04, d], { color })
    this.put(batch, 'rack', 'box', [p.x, 0.04, p.z], [w, 0.08, d], { color })
    for (const side of [-1, 1]) {
      this.put(batch, opts.light ? 'rackSideLight' : 'rackSide', 'box', [p.x + side * (w / 2 - 0.012), h / 2, p.z], [0.024, h, d])
      this.put(batch, 'rack', 'box', [p.x + side * (w / 2 - 0.045), h / 2, p.z + f * (d / 2 - 0.05)], [0.045, h, 0.03], { color })
    }
    if (opts.brush) {
      // Brush grommet where cables enter from the floor void, so cold air stays under the floor
      this.put(batch, 'painted', 'box', [p.x, 0.083, p.z - f * 0.4], [w * 0.55, 0.008, 0.13], { color: '#0d0e0f', shadow: false })
      this.put(batch, 'painted', 'box', [p.x, 0.088, p.z - f * 0.4], [w * 0.5, 0.004, 0.012], { color: '#3a3d40', shadow: false })
    }
    // Numbered mounting rails, and the cable entry in the roof
    for (const side of [-1, 1]) {
      this.put(batch, 'rail', 'plane', [p.x + side * (w / 2 - 0.036), h / 2, p.z + f * (d / 2 - 0.034)], [0.026, h - 0.16, 1], { rot: [0, f === 1 ? 0 : Math.PI, 0], shadow: false })
    }
    this.put(batch, 'painted', 'box', [p.x, h + 0.002, p.z - f * 0.35], [w * 0.6, 0.006, 0.26], { color: '#0b0d0e' })
    this.put(batch, 'painted', 'box', [p.x, h + 0.002, p.z + f * 0.3], [w * 0.6, 0.006, 0.1], { color: '#0b0d0e' })
    // The rear is open, so its rails show too
    for (const side of [-1, 1]) {
      this.put(batch, 'rail', 'plane', [p.x + side * (w / 2 - 0.036), h / 2, p.z - f * 0.335], [0.026, h - 0.16, 1], { rot: [0, f === 1 ? Math.PI : 0, 0], shadow: false })
    }
  }

  private device(batch: Batch, p: RackPos, kind: DeviceKind, on: boolean, y: number, height: number): RearDevice {
    const f = p.front
    const faceZ = p.z + f * (DIM.rackD / 2 - 0.04)
    const state = on ? 'On' : 'Off'
    const rear = kind === 'gpu' ? 'gpu' : kind === 'server' || kind === 'storage' ? 'server' : 'switch'
    const bodyFront = 0.39
    this.put(batch, 'painted', 'box', [p.x, y + height / 2, p.z + f * (bodyFront - REAR.deviceZ) / 2], [0.49, height - 0.008, bodyFront + REAR.deviceZ - 0.004], { color: '#4b5055' })
    this.put(batch, `${kind}${state}`, 'plane', [p.x, y + height / 2, faceZ], [0.5, height - 0.006, 1], { rot: [0, f === 1 ? 0 : Math.PI, 0] })
    this.put(batch, `${rear}Rear${state}`, 'plane', [p.x, y + height / 2, p.z - f * REAR.deviceZ], [0.49, height - 0.006, 1], { rot: [0, f === 1 ? Math.PI : 0, 0], shadow: false })
    return { kind: rear, y, height }
  }

  /** Power strips, plugs and the management switch at the back of a rack; cables go to the shared lists */
  private rearSide(batch: Batch, p: RackPos, devices: RearDevice[], feeds: TrunkSide[], on: boolean, cables: RearCables, uplink?: Vec3) {
    const f = p.front
    const back = (d: number) => p.z - f * d
    const turned: [number, number, number] = [0, f === 1 ? Math.PI : 0, 0]
    const { stripFrom, stripTo, stripX, stripZ } = REAR
    const height = stripTo - stripFrom
    for (const feed of feeds) {
      const x = p.x + feedSide(feed) * stripX
      const color = feed === 'A' ? '#c8372d' : '#2d62c8'
      this.put(batch, 'painted', 'box', [x, stripFrom + height / 2, back(stripZ)], [0.046, height, 0.05], { color: '#24282c', shadow: false })
      this.put(batch, on ? 'stripOn' : 'stripOff', 'plane', [x, stripFrom + height / 2, back(stripZ + 0.026)], [0.046, height, 1], { rot: turned, shadow: false })
      for (const y of [stripFrom, stripTo]) this.put(batch, 'painted', 'box', [x, y, back(stripZ)], [0.05, 0.03, 0.056], { color, shadow: false })
      // From the busway whip in the roof to the top of the strip
      cables.inlets.push({ feed, points: [[p.x + feedSide(feed) * 0.13, DIM.rackH - 0.01, back(0.4)], [p.x + feedSide(feed) * 0.14, DIM.rackH - 0.07, back(0.42)], [x, DIM.rackH - 0.09, back(stripZ)], [x, stripTo, back(stripZ)]] })
    }
    const { cords, leads } = rearCabling(p, devices, feeds)
    for (const c of cords) {
      const [inlet, socket] = [c.points[0], c.points[c.points.length - 1]]
      this.put(batch, 'painted', 'box', [inlet[0], inlet[1], inlet[2] - f * 0.016], [0.026, 0.02, 0.034], { color: '#131517', shadow: false })
      this.put(batch, 'painted', 'box', [socket[0], socket[1], socket[2] - f * 0.012], [0.026, 0.02, 0.026], { color: '#131517', shadow: false })
    }
    cables.cords.push(...cords)
    cables.leads.push(...leads)
    if (!leads.length) return
    const y = REAR.switchY + REAR.switchH / 2
    this.put(batch, 'painted', 'box', [p.x, y, back(REAR.deviceZ - 0.12)], [0.44, REAR.switchH - 0.004, 0.236], { color: '#3a4047', shadow: false })
    this.put(batch, on ? 'mgmtOn' : 'mgmtOff', 'plane', [p.x, y, back(REAR.deviceZ)], [0.44, REAR.switchH, 1], { rot: turned, shadow: false })
    // Hook-and-loop ties keep the bundle together
    const low = leads[0][0][1]
    for (let ty = low + 0.2; ty < REAR.switchY - 0.08; ty += 0.3) {
      this.put(batch, 'painted', 'box', [p.x - f * REAR.bundleX, ty, back(REAR.bundleZ + 0.01)], [0.036, 0.014, 0.036], { color: '#16181a', shadow: false })
    }
    if (uplink) {
      const x = p.x + f * 0.19
      cables.leads.push([[x, y, back(REAR.deviceZ)], [x, y, back(0.4)], [x, DIM.rackH - 0.09, back(0.4)], [uplink[0], DIM.rackH - 0.06, back(0.3)], uplink])
    }
  }

  /** Blanking panels over an empty span; skip leaves one out, as a busy tech sometimes does */
  private blank(batch: Batch, p: RackPos, y0: number, y1: number, skip = -1) {
    if (y1 - y0 < 0.02) return
    const n = Math.max(1, Math.round((y1 - y0) / 0.089))
    const each = (y1 - y0) / n
    for (let i = 0; i < n; i++) {
      if (i === skip && n > 2) continue
      this.put(batch, 'blank', 'box', [p.x, y0 + (i + 0.5) * each, p.z + p.front * (DIM.rackD / 2 - 0.05)], [0.5, each - 0.003, 0.01])
    }
  }

  private putParts(batch: Batch, parts: (Part | LiquidPart)[]) {
    for (const part of parts) this.put(batch, part.key, part.shape, part.pos, part.size, { color: part.color, rot: part.rot, shadow: part.shadow })
  }

  private addSign(sign: Sign, group: THREE.Group, textures: Map<SignKind, THREE.Texture>) {
    let map = textures.get(sign.kind)
    if (!map) textures.set(sign.kind, (map = SIGN_TEXT[sign.kind]()))
    // Exit signs are lit from inside; the rest are printed notices
    const mat = sign.kind === 'exit'
      ? new THREE.MeshBasicMaterial({ map, color: new THREE.Color('#ffffff').multiplyScalar(1.6), toneMapped: false })
      : new THREE.MeshStandardMaterial({ map, roughness: 0.7 })
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(...sign.size), mat)
    mesh.position.set(...sign.pos)
    mesh.rotation.y = sign.rotY
    group.add(mesh)
  }

  private namePlate(p: RackPos, text: string, accent: string) {
    const mat = new THREE.MeshStandardMaterial({ map: plate(text, accent), roughness: 0.6 })
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.04), mat)
    mesh.position.set(p.x, DIM.rackH - 0.022, p.z + p.front * (DIM.rackD / 2 + 0.002))
    mesh.rotation.y = p.front === 1 ? 0 : Math.PI
    this.rackGroup.add(mesh)
  }

  private pickBox(p: { x: number; z: number }, data: PickData, size: Vec3 = [DIM.rackW, DIM.rackH, DIM.rackD]) {
    const mesh = new THREE.Mesh(this.unitBox, this.mats.rack)
    mesh.scale.set(...size)
    mesh.position.set(p.x, size[1] / 2, p.z)
    mesh.updateMatrixWorld()
    mesh.userData = data
    this.pickables.push(mesh)
  }

  private buildRacks(m: Model3D, s: Input3D) {
    const batch: Batch = new Map()
    const slotB: Batch = new Map()
    this.slots = freeSlots(s.cabinets)
    const patches: THREE.Vector3[][] = []
    const rear: RearCables = { cords: [], inlets: [], leads: [] }
    const uplinks = new Map(m.copper.map((r) => [r.cabinetId, r.points[0]]))
    const accents = { production: '#1f9d63', lab: '#8a56d6', management: '#2f7fd1' }
    const hoses: Hose[] = []
    const raised = s.raisedFloorTier !== 'none'
    for (const c of s.cabinets) {
      const p = m.racks.get(c.id)!
      const on = c.powerStatus
      const tank = c.liquidCooling === 'single_phase_immersion'
      if (tank) this.putParts(batch, immersionTank(p, c.serverCount))
      // Lab racks came from a second vendor, in pale grey
      else this.rackShell(batch, p, { light: c.environment === 'lab', brush: raised })
      this.namePlate(p, c.id, accents[c.environment])
      this.pickBox(p, { cabinetId: c.id, name: c.id })

      // One game server stands for a full chassis: four 2U nodes, or one 8U GPU system
      const gpu = c.density !== 'standard'
      const slot = 0.4
      let y = 0.12
      const devices: RearDevice[] = []
      for (let i = 0; i < (tank ? 0 : c.serverCount); i++) {
        if (gpu) devices.push(this.device(batch, p, 'gpu', on, y, slot - 0.02))
        else {
          for (let n = 0; n < 4; n++) {
            const kind = n === 0 && (i + c.col) % 2 === 0 ? 'storage' : 'server'
            devices.push(this.device(batch, p, kind, on, y + n * 0.095, 0.092))
          }
        }
        if (c.hasLeafSwitch) {
          // Patch leads from the leaf switch run down the side of the rack to each server
          const z = p.z + p.front * (DIM.rackD / 2 - 0.035)
          const out = (n: number) => z + p.front * n
          for (let n = 0; n < 2; n++) {
            // Inside the side panel, which is 24 mm thick
            const side = p.x + p.front * (0.255 + n * 0.01)
            const port = p.x + p.front * (0.12 + i * 0.03 + n * 0.015)
            const to = y + 0.05 + n * 0.19
            patches.push(roundCorners([[port, DIM.leafY, z], [port, DIM.leafY - 0.01, out(0.035)], [side, DIM.leafY - 0.06, out(0.03 + i * 0.006)], [side, to, out(0.03 + i * 0.006)], [p.x + p.front * 0.235, to, z]], 0.03, 2))
          }
        }
        y += slot
      }
      if (!tank) this.blank(batch, p, y, DIM.leafY - 0.03, quirk(c.id, 6) === 0 ? 1 : -1)
      for (let i = c.serverCount; i < (tank ? 0 : c.serverCount + (this.slots.get(c.id) ?? 0)); i++) {
        this.put(slotB, 'slot', 'plane', [p.x, 0.12 + (i + 0.5) * slot, p.z + p.front * (DIM.rackD / 2 - 0.02)], [0.5, slot - 0.02, 1], { rot: [0, p.front === 1 ? 0 : Math.PI, 0], shadow: false })
      }
      if (this.slots.has(c.id)) this.put(slotB, 'slotTop', 'box', [p.x, DIM.rackH + 0.015, p.z], [DIM.rackW - 0.04, 0.02, DIM.rackD - 0.04], { shadow: false })
      if (c.hasLeafSwitch) devices.push(this.device(batch, p, 'leaf', on, DIM.leafY - 0.025, 0.055))
      if (!tank) {
        this.rearSide(batch, p, devices, m.feeds, on, rear, uplinks.get(c.id))
        const liquid = rackLiquid(p, c.liquidCooling, devices)
        this.putParts(batch, liquid.parts)
        hoses.push(...liquid.hoses)
      }

      const shell = new THREE.Mesh(this.unitBox, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.5, depthWrite: false }))
      const shellH = tank ? TANK_H : DIM.rackH
      shell.scale.set(DIM.rackW + 0.01, shellH + 0.02, DIM.rackD + 0.03)
      shell.position.set(p.x, shellH / 2, p.z)
      this.heatShells.set(c.id, shell)
      this.heatGroup.add(shell)
    }

    s.spineSwitches.forEach((sp, i) => {
      const p = m.spines.get(sp.id)!
      this.rackShell(batch, p)
      this.namePlate(p, sp.id, SPINE_PALETTE[i % SPINE_PALETTE.length])
      this.pickBox(p, { spineId: sp.id, name: sp.id })
      this.blank(batch, p, 0.1, 1.05)
      const cards = Array.from({ length: 5 }, (_, n) => this.device(batch, p, 'spine', sp.powerStatus, 1.08 + n * 0.15, 0.142))
      this.rearSide(batch, p, cards, m.feeds, sp.powerStatus, rear)
      this.blank(batch, p, 1.84, 1.98)
    })

    for (const [podId, p] of m.ibRacks) {
      this.rackShell(batch, p)
      this.namePlate(p, `IB ${podId}`, LAYER_COLORS.infiniband)
      const switches = s.ibSwitches.filter((sw) => sw.podId === podId)
      const devices = switches.map((sw, i) => this.device(batch, p, 'ib', sw.operational, 1.86 - i * 0.12, 0.09))
      this.rearSide(batch, p, devices, m.feeds, true, rear)
      this.blank(batch, p, 0.1, Math.max(0.1, 1.84 - (switches.length - 1) * 0.12))
    }
    // A coolant distribution unit beside each row with direct-to-chip racks, at the end nearer them
    const byId = new Map(s.cabinets.map((c) => [c.id, c]))
    for (const row of m.rows) {
      const cooled = row.cabinetIds.filter((id) => byId.get(id)?.liquidCooling === 'direct_to_chip').map((id) => m.racks.get(id)!)
      if (!cooled.length) continue
      const side = cooled.reduce((a, p) => a + p.x, 0) >= 0 ? 1 : -1
      const cdu = cduParts(side * (m.rowHalfW + 0.42), row.z, row.front)
      this.putParts(batch, cdu.parts)
      hoses.push(...cdu.hoses)
    }
    this.flush(batch, this.rackGroup)
    // Row number on the outer side panel at each end of a row
    const ends = new Map<number, { min: RackPos; max: RackPos }>()
    for (const c of s.cabinets) {
      const p = m.racks.get(c.id)!
      const row = s.layout.cabinetRows.find((r) => r.gridRow === c.row)
      if (!row) continue
      const e = ends.get(row.id)
      if (!e) ends.set(row.id, { min: p, max: p })
      else {
        if (p.x < e.min.x) e.min = p
        if (p.x > e.max.x) e.max = p
      }
    }
    for (const [row, { min, max }] of ends) {
      for (const [p, side] of [[min, -1], [max, 1]] as const) {
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.05), new THREE.MeshStandardMaterial({ map: plate(`Row ${row + 1}`, '#f0b90b'), roughness: 0.6 }))
        mesh.position.set(p.x + side * (DIM.rackW / 2 + 0.002), 1.8, p.z)
        mesh.rotation.y = (side * Math.PI) / 2
        this.rackGroup.add(mesh)
      }
    }
    // Each row is bonded to a copper ground bar on its end rack, by a green conductor over the roofs
    const earth: Vec3[][] = []
    const lugs: Batch = new Map()
    for (const [, { min, max }] of ends) {
      const f = min.front
      const z = min.z - f * 0.16
      const y = DIM.rackH + 0.008
      const outer = max.x + DIM.rackW / 2 + 0.014
      const bar = outer + 0.012
      earth.push([[min.x - 0.2, y, z], [max.x + DIM.rackW / 2 - 0.02, y, z], [bar + 0.008, y - 0.02, z], [bar + 0.008, 1.955, z]])
      // Rack ground bar: a thin copper strip on two insulators, at the top rear of the end panel
      this.put(lugs, 'painted', 'box', [bar, 1.93, z], [0.005, 0.03, 0.2], { color: '#c98a52' })
      for (const dz of [-0.075, 0.075]) this.put(lugs, 'painted', 'box', [outer + 0.005, 1.93, z + dz], [0.011, 0.02, 0.02], { color: '#1b1d1f' })
      this.put(lugs, 'painted', 'box', [bar + 0.005, 1.93, z], [0.005, 0.014, 0.022], { color: '#b87333' })
      for (const id of s.cabinets.filter((c) => m.racks.get(c.id)?.z === min.z).map((c) => c.id)) {
        const p = m.racks.get(id)!
        this.put(lugs, 'painted', 'box', [p.x, DIM.rackH + 0.006, z], [0.022, 0.012, 0.03], { color: '#b87333' })
      }
    }
    this.flush(lugs, this.rackGroup)
    // Grid positions on the ceiling over each rack, letter for the row and number for the column
    const rowLetters = new Map([...s.layout.cabinetRows].sort((a, b) => a.gridRow - b.gridRow).map((r, i) => [r.gridRow, String.fromCharCode(65 + (i % 26))]))
    for (const c of s.cabinets) {
      const p = m.racks.get(c.id)!
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.04), new THREE.MeshStandardMaterial({ map: plate(`${rowLetters.get(c.row) ?? '?'}${String(c.col + 1).padStart(2, '0')}`, '#2f7fd1'), roughness: 0.7 }))
      mesh.position.set(p.x, DIM.ceilingY - 0.003, p.z + p.front * 0.42)
      // Facing down, read from the aisle in front of the rack
      mesh.rotation.set(Math.PI / 2, 0, p.front === 1 ? Math.PI : 0)
      this.ceilingGroup.add(mesh)
    }
    this.flush(slotB, this.slotGroup)
    const jackets = ['#2f6fd0', '#d8dde0', '#1fa8a0'].map((c) => new THREE.Color(c))
    const feedColor = { A: new THREE.Color('#8e2b24'), B: new THREE.Color('#234b96') }
    const bend = (points: Vec3[]) => roundCorners(points, 0.03, 2)
    const add = (paths: THREE.Vector3[][], radius: number, colorOf: (i: number) => THREE.Color) => {
      if (!paths.length) return
      const { geometry, ranges } = buildTubes(paths, radius, 4)
      paintTubes(geometry, ranges, colorOf)
      const mesh = this.cableMesh(geometry)
      mesh.castShadow = false
      this.rackGroup.add(mesh)
    }
    add(patches, 0.0032, (i) => jackets[(i >> 1) % jackets.length])
    add(rear.leads.map(bend), 0.0034, (i) => jackets[i % 5 === 4 ? 1 : 0])
    add(rear.cords.map((c) => bend(c.points)), 0.0045, (i) => feedColor[rear.cords[i].feed])
    add(rear.inlets.map((c) => bend(c.points)), 0.012, (i) => feedColor[rear.inlets[i].feed])
    const coolant = { supply: new THREE.Color(COOLANT.supply), return: new THREE.Color(COOLANT.return) }
    add(hoses.map((h) => roundCorners(h.points, 0.035, 3)), COOLANT.hoseR, (i) => (hoses[i].supply ? coolant.supply : coolant.return))
    add(earth.map((e) => roundCorners(e, 0.02, 2)), 0.005, () => new THREE.Color('#3f9e3a'))
  }

  // ── Fire protection, doors and the gear by them ─────────────────

  private buildSafety(m: Model3D, s: Input3D) {
    const clear = (min: Vec3, max: Vec3) => {
      const box = new THREE.Box3(new THREE.Vector3(...min), new THREE.Vector3(...max))
      return !this.overheadParts.some((p) => p.intersectsBox(box))
    }
    const fx = buildFixtures(m, { suppression: s.suppression ?? 'none', raisedFloor: s.raisedFloorTier !== 'none' }, clear)
    this.spots = fx.spots
    const high: Batch = new Map()
    const low: Batch = new Map()
    this.putParts(high, fx.overhead)
    this.putParts(low, fx.room)
    this.flush(high, this.ceilingGroup)
    this.flush(low, this.world)
    const textures = new Map<SignKind, THREE.Texture>()
    for (const sign of fx.signs) this.addSign(sign, this.world, textures)
    return fx
  }

  // ── Aisle containment ─────────────────────────────────────────

  private buildContainment(contained: Enclosure[]) {
    const batch: Batch = new Map()
    const high: Batch = new Map()
    const into = (b: Batch): PutEnclosure => (key, shape, pos, size, opts) => this.put(b, key, shape, pos, size, opts)
    const toCeiling: PutEnclosure = (...args) => (args[0] === 'grille' ? this.grilles.push(args) : into(high)(...args))
    for (const e of contained) {
      buildEnclosure(e, into(batch), toCeiling)
      for (const side of [-1, 1] as const) {
        const x = (side === 1 ? e.x1 : e.x0) + side * 0.025
        for (const face of [-1, 1]) {
          const h = ENCLOSURE.signH
          const sign = new THREE.Mesh(new THREE.PlaneGeometry(h * 3.6, h), new THREE.MeshBasicMaterial({ map: aisleSign(e.name, AISLE_COLORS[e.type]), toneMapped: false }))
          sign.position.set(x + face * 0.037, ENCLOSURE.signY, e.z)
          sign.rotation.y = (face * Math.PI) / 2
          this.rackGroup.add(sign)
        }
        const leaves = ([-1, 1] as const).map((hinge) => {
          const leaf = new THREE.Group()
          const parts: Batch = new Map()
          buildDoorLeaf(e, hinge, into(parts))
          this.flush(parts, leaf)
          leaf.position.set(x + side * ENCLOSURE.doorOut, 0, e.z + (hinge * e.leaf) / 2)
          this.rackGroup.add(leaf)
          return leaf
        })
        this.doorways.push({ x, z: e.z, halfWidth: e.width / 2, leaf: e.leaf, leaves, open: 0 })
        // Badge reader on the jamb beside each doorway
        const rz = e.z + e.leaf + (e.width / 2 - e.leaf) / 2
        this.put(batch, 'painted', 'box', [x + side * 0.034, 1.2, rz], [0.016, 0.12, 0.07], { color: '#16191c', shadow: false })
        this.put(batch, 'light', 'box', [x + side * 0.043, 1.245, rz], [0.002, 0.012, 0.012], { color: '#2fe08a', shadow: false })
      }
    }
    this.flush(batch, this.rackGroup)
    this.flush(high, this.ceilingGroup)
    this.updateDoors(1)
  }

  /** Slides doors apart for staff passing through, and for the viewer when walking */
  private updateDoors(dt: number) {
    const eye = this.camera.position
    for (const d of this.doorways) {
      const near = (x: number, z: number, reach: number) => Math.abs(x - d.x) < reach && Math.abs(z - d.z) < d.halfWidth + 0.2
      const wanted = (this.walking && near(eye.x, eye.z, 1.3))
        // Someone working beside the door doesn't hold it open
        || this.techs.some(({ group: { position: p }, path }) => near(p.x, p.z, path.length ? 1 : 0.35))
      const open = THREE.MathUtils.clamp(d.open + (wanted ? dt : -dt) * 2.5, 0, 1)
      if (open === d.open) continue
      d.open = open
      const slide = open * open * (3 - 2 * open) * (d.leaf - 0.03)
      d.leaves.forEach((leaf, i) => { leaf.position.z = d.z + (i ? 1 : -1) * (d.leaf / 2 + slide) })
      this.dirty = true
    }
  }

  // ── Overhead: raceways, ladder rack, busway and cables ────────

  private buildOverhead(m: Model3D, s: Input3D) {
    const fiberB: Batch = new Map()
    const ibB: Batch = new Map()
    const copperB: Batch = new Map()
    const powerB: Batch = new Map()
    const steelB: Batch = new Map()
    const { trunkX, rowHalfW: hw, networkZ } = m
    const lastZ = m.rows.length ? m.rows[m.rows.length - 1].z : networkZ

    // U-shaped trough: base plus two lips
    // U-shaped trough: base plus two lips. A trunk's lip on the side the rows join from has an
    // opening at each junction, as a tee fitting does, so the cables don't pass through it.
    const W = DIM.racewayW
    const trough = (b: Batch, key: 'raceway' | 'ibRaceway', axis: 'x' | 'z', at: number, from: number, to: number, y: number, open?: { side: 1 | -1; at: number[] }) => {
      const span = (a: number, c: number, across: number, h: number, off: number, py: number) => {
        const len = c - a
        if (len <= 0.005) return
        const mid = (a + c) / 2
        this.put(b, key, 'box', axis === 'x' ? [mid, py, at + off] : [at + off, py, mid], axis === 'x' ? [len, h, across] : [across, h, len])
      }
      const [lo, hi] = [Math.min(from, to), Math.max(from, to)]
      span(lo, hi, W, 0.01, 0, y - 0.006)
      for (const side of [-1, 1]) {
        let start = lo
        if (open?.side === side) {
          for (const g of [...open.at].sort((a, c) => a - c)) {
            span(start, g - W / 2 - 0.01, 0.01, 0.1, side * W / 2, y + 0.045)
            start = Math.max(start, g + W / 2 + 0.01)
          }
        }
        span(start, hi, 0.01, 0.1, side * W / 2, y + 0.045)
      }
    }
    const ladder = (b: Batch, axis: 'x' | 'z', at: number, from: number, to: number, y: number) => {
      const len = Math.abs(to - from)
      const mid = (from + to) / 2
      for (const side of [-1, 1]) {
        this.put(b, 'steel', 'box', axis === 'x' ? [mid, y, at + side * 0.15] : [at + side * 0.15, y, mid], axis === 'x' ? [len, 0.04, 0.012] : [0.012, 0.04, len])
      }
      // Along a row, rungs sit at half the rack pitch, so every rack's cables drop between two
      const pitch = axis === 'x' ? DIM.colPitch / 2 : 0.24
      const lo = Math.min(from, to)
      const first = axis === 'x' ? -hw + pitch / 2 + Math.ceil((lo + hw - pitch / 2) / pitch) * pitch : lo + 0.12
      for (let t = first; t < Math.max(from, to); t += pitch) {
        this.put(b, 'steel', 'box', axis === 'x' ? [t, y, at] : [at, y, t], axis === 'x' ? [0.02, 0.015, 0.3] : [0.3, 0.015, 0.02])
      }
    }
    // Trapeze hanger: a strut below the trays held by two threaded rods from the slab
    const hanger = (x: number, z: number, span: number, axis: 'x' | 'z', y: number, also: number[] = []) => {
      for (const sy of [y, ...also]) this.put(steelB, 'steel', 'box', [x, sy, z], axis === 'z' ? [0.04, 0.04, span] : [span, 0.04, 0.04])
      for (const side of [-1, 1]) {
        const off = side * (span / 2 - 0.03)
        this.put(steelB, 'steel', 'cyl', [axis === 'z' ? x : x + off, (y + DIM.ceilingY) / 2, axis === 'z' ? z + off : z], [0.012, DIM.ceilingY - y, 0.012])
      }
    }

    const hasTrunk = { A: m.fiber.some((f) => f.trunk === 'A'), B: m.fiber.some((f) => f.trunk === 'B') }
    const rowsWithNetwork = [
      ...m.rows,
      ...(m.spines.size + m.ibRacks.size > 0 ? [{ gridRow: -1, z: networkZ, front: 1 as const, hasFiber: m.fiber.length > 0, hasIB: m.ib.length > 0, cabinetIds: [] }] : []),
    ]
    for (const row of rowsWithNetwork) {
      const fz = row.z + row.front * DIM.fiberOffset
      const lz = row.z + row.front * DIM.ladderOffset
      if (row.hasFiber) {
        trough(fiberB, 'raceway', 'x', fz, hasTrunk.A ? trunkX.A + W / 2 : -hw, hasTrunk.B ? trunkX.B - W / 2 : hw, DIM.fiberY)
        // Hook-and-loop straps hold the bundle down at each rack seam, over the highest layer of cable
        const xs = row.cabinetIds.map((id) => m.racks.get(id)?.x).filter((x): x is number => x !== undefined && s.cabinets.some((c) => c.hasLeafSwitch && m.racks.get(c.id)?.x === x && m.racks.get(c.id)?.z === row.z))
        if (xs.length) {
          const top = DIM.fiberY + 0.06 + (s.spineSwitches.length - 1) * 0.022 + 0.012
          for (let x = Math.min(...xs) + DIM.colPitch / 2; x < Math.max(...xs); x += DIM.colPitch) {
            this.put(fiberB, 'painted', 'box', [x, top, fz], [0.02, 0.004, W * 0.86], { color: '#1a1c1e', shadow: false })
            for (const side of [-1, 1]) this.put(fiberB, 'painted', 'box', [x, (DIM.fiberY + top) / 2, fz + side * W * 0.43], [0.02, top - DIM.fiberY, 0.004], { color: '#1a1c1e', shadow: false })
          }
        }
      }
      if (row.hasIB) trough(ibB, 'ibRaceway', 'x', fz, -hw, m.ibTrunkX - W / 2, DIM.ibY)
      const copperHere = m.copper.length > 0 && (row.gridRow >= 0 || m.spines.has(m.copperTarget ?? ''))
      if (copperHere) ladder(copperB, 'x', lz, m.ladderTrunkX - 0.15, hw, DIM.ladderY)
      // Each tray hangs from its own pair of rods, clear of the trays and busway beside it
      // On the seams between racks, where no cable drops; the network row's racks stand elsewhere
      const network = row.gridRow < 0 ? [...m.spines.values(), ...m.ibRacks.values()].map((p) => p.x) : []
      for (let x = -hw + DIM.colPitch; x < hw - 0.1; x += DIM.colPitch * 3) {
        if (network.some((nx) => Math.abs(nx - x) < 0.35)) continue
        if (row.hasFiber || row.hasIB) hanger(x, fz, 0.42, 'z', row.hasFiber ? DIM.fiberY - 0.04 : DIM.ibY - 0.04, row.hasFiber && row.hasIB ? [DIM.ibY - 0.04] : [])
        const cx = x + DIM.colPitch * 2
        if (copperHere && cx < hw - 0.1) hanger(cx, lz, 0.42, 'z', DIM.ladderY - 0.04)
      }
    }

    const trunkFrom = networkZ - 0.1
    for (const side of ['A', 'B'] as const) {
      const used = hasTrunk[side] || (side === 'B' && m.ib.length > 0)
      const joins = rowsWithNetwork.filter((r) => r.hasFiber).map((r) => r.z + r.front * DIM.fiberOffset)
      if (hasTrunk[side]) trough(fiberB, 'raceway', 'z', trunkX[side], trunkFrom, lastZ + 0.5, DIM.fiberY, { side: side === 'A' ? 1 : -1, at: joins })
      if (used) for (let z = networkZ + 0.9; z < lastZ; z += 2.4) hanger(trunkX[side], z, 0.5, 'x', DIM.fiberY - 0.04)
    }
    if (m.ib.length) trough(ibB, 'ibRaceway', 'z', m.ibTrunkX, trunkFrom, lastZ + 0.5, DIM.ibY, { side: -1, at: rowsWithNetwork.filter((r) => r.hasIB).map((r) => r.z + r.front * DIM.fiberOffset) })
    if (m.copper.some((c) => Math.abs(c.points[0][2] - c.points[c.points.length - 1][2]) > 0.5)) {
      ladder(copperB, 'z', m.ladderTrunkX, trunkFrom, lastZ + 0.2, DIM.ladderY)
      for (let z = networkZ + 0.9; z < lastZ; z += 2.4) hanger(m.ladderTrunkX, z, 0.5, 'x', DIM.ladderY - 0.04)
    }
    // Player-placed cable trays bridge the aisle they stand in
    const chimneys = enclosures(s).filter((e) => e.type === 'hot')
    for (const tray of s.cableTrays) {
      const z = this.rowZ(s, tray.row)
      const x = (tray.col - (s.cols - 1) / 2) * DIM.colPitch
      const [z0, z1] = [z - DIM.rowPitch + 0.1, z + DIM.rowPitch - 0.1]
      ladder(copperB, 'z', x, z0, z1, DIM.crossTrayY)
      for (const z of [z0 + 0.1, z1 - 0.1]) hanger(x, z, 0.44, 'x', DIM.crossTrayY - 0.04)
      // Where it passes through a chimney wall, a sealed collar closes the gap around it
      for (const e of chimneys.filter((c) => x > c.x0 && x < c.x1)) {
        for (const side of [-1, 1]) {
          const wz = e.z + side * (e.width / 2 - 0.09)
          if (wz > z0 && wz < z1) this.put(copperB, 'frame', 'box', [x, DIM.crossTrayY, wz], [0.38, 0.1, 0.05])
        }
      }
    }

    // Busway along every row with a tap-off box and whip per rack; feed B only with redundant power
    const whips: THREE.Vector3[][] = []
    const whipColors: string[] = []
    for (const row of m.rows) {
      const z = row.z + row.front * DIM.busOffset
      m.feeds.forEach((feed) => {
        const y = feed === 'A' ? DIM.busAY : DIM.busBY
        const tint = feed === 'A' ? '#c8372d' : '#2d62c8'
        // The two feeds come in from opposite ends of the row, short of the fiber trunks, so
        // neither riser passes through the other busway
        const end = feed === 'A' ? hw + 0.1 : -hw - 0.1
        const mid = (end - Math.sign(end) * hw) / 2
        const len = hw + Math.abs(end)
        this.put(powerB, 'painted', 'box', [mid, y, z], [len, 0.11, 0.07], { color: '#c3c8cc' })
        this.put(powerB, 'painted', 'box', [mid, y - 0.058, z], [len, 0.008, 0.05], { color: tint })
        this.put(powerB, 'painted', 'box', [end, y, z], [0.22, 0.26, 0.18], { color: tint })
        this.put(powerB, 'steel', 'cyl', [end, (y + DIM.ceilingY) / 2, z], [0.06, DIM.ceilingY - y, 0.06])
        if (feed === 'A') {
          for (let x = -hw + 0.93; x < hw - 0.2; x += 1.86) {
            this.put(steelB, 'steel', 'box', [x, DIM.busAY - 0.07, z], [0.04, 0.025, 0.2])
            for (const side of [-1, 1]) this.put(steelB, 'steel', 'cyl', [x, (DIM.busAY - 0.07 + DIM.ceilingY) / 2, z + side * 0.08], [0.012, DIM.ceilingY - DIM.busAY + 0.07, 0.012])
          }
        } else {
          for (let x = -hw + 0.93; x < hw - 0.2; x += 1.86) this.put(steelB, 'steel', 'box', [x, DIM.busBY - 0.07, z], [0.04, 0.025, 0.2])
        }
        for (const id of row.cabinetIds) {
          const p = m.racks.get(id)!
          const x = p.x + (feed === 'A' ? -0.13 : 0.13)
          this.put(powerB, 'painted', 'box', [x, y - 0.1, z], [0.14, 0.13, 0.12], { color: tint })
          // Feed B hangs above feed A, so its whips step in front of the lower busway and its
          // hangers instead of passing through them
          const below = feed === 'B'
            ? [[x, DIM.busAY + 0.12, z], [x, DIM.busAY + 0.1, z + row.front * 0.13], [x, DIM.busAY - 0.1, z + row.front * 0.13], [x, DIM.rackH + 0.12, z + row.front * 0.1]] as Vec3[]
            : [[x + 0.04, (y + DIM.rackH) / 2 - 0.05, z - row.front * 0.06]] as Vec3[]
          whips.push(roundCorners([[x, y - 0.15, z], ...below, [x, DIM.rackH - 0.02, z]], 0.06))
          whipColors.push(tint)
        }
      })
    }
    for (const bus of s.busways) {
      const x = (bus.col - (s.cols - 1) / 2) * DIM.colPitch
      const z = this.rowZ(s, bus.row)
      this.put(powerB, 'painted', 'box', [x, 3.05, z], [DIM.colPitch * 4, 0.18, 0.12], { color: '#aeb5ba' })
      this.put(powerB, 'painted', 'box', [x, 2.95, z], [DIM.colPitch * 4, 0.012, 0.1], { color: '#c8372d' })
      for (const side of [-1, 1]) this.put(powerB, 'steel', 'cyl', [x + side, (3.05 + DIM.ceilingY) / 2, z], [0.012, DIM.ceilingY - 3.05, 0.012])
    }
    // Cross-connects become patch enclosures hung above the aisle
    for (const cc of s.crossConnects) {
      const x = (cc.col - (s.cols - 1) / 2) * DIM.colPitch
      const z = this.rowZ(s, cc.row)
      this.put(fiberB, 'painted', 'box', [x, 2.75, z], [0.55, 0.16, 0.4], { color: '#e7e9ea' })
      this.put(fiberB, 'steel', 'cyl', [x, (2.8 + DIM.ceilingY) / 2, z], [0.012, DIM.ceilingY - 2.8, 0.012])
    }

    this.flush(steelB, this.ceilingGroup)
    this.flush(fiberB, this.layerGroups.fiber)
    this.flush(ibB, this.layerGroups.infiniband)
    this.flush(copperB, this.layerGroups.copper)
    this.flush(powerB, this.layerGroups.power)
    if (whips.length) {
      const { geometry, ranges } = buildTubes(whips, 0.014, 6)
      paintTubes(geometry, ranges, (i) => new THREE.Color(whipColors[i]).multiplyScalar(0.55))
      this.layerGroups.power.add(this.cableMesh(geometry))
    }

    this.fiber = this.addCables('fiber', m.fiber, 0.0055, m.fiber.map((f) => f.spineId))
    this.ib = this.addCables('infiniband', m.ib, 0.008, [])
    this.copper = this.addCables('copper', m.copper, 0.011, [])
  }

  private cableMesh(geometry: THREE.BufferGeometry) {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }))
    mesh.castShadow = mesh.receiveShadow = true
    return mesh
  }

  private addCables(layer: Layer3D, routes: { cabinetId: string; points: Vec3[] }[], radius: number, spineIds: string[]): CableMesh | null {
    if (!routes.length) return null
    const { geometry, ranges } = buildTubes(routes.map((r) => roundCorners(r.points, 0.07)), radius)
    const mesh = this.cableMesh(geometry)
    this.layerGroups[layer].add(mesh)
    return { mesh, ranges, cabinetIds: routes.map((r) => r.cabinetId), spineIds }
  }

  // ── Plant along the walls ─────────────────────────────────────

  private buildWallUnits(m: Model3D, s: Input3D) {
    const batch: Batch = new Map()
    const pipes: Batch = new Map()
    const fans: Batch = new Map()
    const put: PutPart = (...part) => this.put(batch, ...part)
    for (const u of m.wall) {
      const st = WALL_STYLE[u.kind]
      this.pickBox(u, { wallId: u.id, name: WALL_NAMES[u.kind] }, [st.d, st.h, u.width])
      buildMachine(put, u)
    }
    for (const side of ['A', 'B'] as const) {
      const wet = m.wall.filter((u) => u.side === side && (u.kind === 'crah' || u.kind === 'chiller' || u.kind === 'immersion_pod' || (u.kind === 'in_row' && s.coolingType === 'water')))
      if (!wet.length) continue
      const len = m.room.maxZ - m.room.minZ
      const cz = (m.room.maxZ + m.room.minZ) / 2
      ;[['#2a7fc0', 0], ['#2f9e78', 0.24]].forEach(([color, off]) => {
        const x = wet[0].x + (side === 'A' ? 1 : -1) * (off as number)
        this.put(pipes, 'painted', 'cyl', [x, DIM.pipeY, cz], [0.16, len, 0.16], { rot: [Math.PI / 2, 0, 0], color: color as string })
        for (const u of wet) {
          const h = DIM.pipeY - WALL_STYLE[u.kind].h
          this.put(pipes, 'painted', 'cyl', [x, DIM.pipeY - h / 2, u.z + (off as number)], [0.08, h, 0.08], { color: color as string })
        }
      })
    }
    for (const fan of s.coolingUnits.filter((u) => u.type === 'fan_tray')) {
      const x = (fan.col - (s.cols - 1) / 2) * DIM.colPitch
      const z = this.rowZ(s, fan.row)
      this.put(fans, 'painted', 'box', [x, 3.3, z], [0.6, 0.14, 0.6], { color: '#39414a' })
      this.put(fans, 'steel', 'drum', [x, 3.22, z], [0.5, 0.03, 0.5])
      // Hung from four threaded rods, like any overhead unit
      for (const dx of [-0.26, 0.26]) for (const dz of [-0.26, 0.26]) this.put(fans, 'steel', 'cyl', [x + dx, (3.37 + DIM.ceilingY) / 2, z + dz], [0.012, DIM.ceilingY - 3.37, 0.012])
    }
    this.flush(batch, this.world)
    this.flush(fans, this.ceilingGroup)
    this.flush(pipes, this.layerGroups.cooling)
  }

  // ── Labels ────────────────────────────────────────────────────

  private buildLabels(m: Model3D, contained: Enclosure[]) {
    const add = (text: string, pos: Vec3, layer: Layer3D | null, accent = '#e6eaec', isAisle = false) => {
      const el = document.createElement('div')
      el.textContent = text
      const color = layer ? LAYER_COLORS[layer] : accent
      el.style.cssText = `position:absolute;left:0;top:0;padding:2px 7px;border-radius:3px;background:rgba(12,16,19,.86);color:#f1f4f5;font:11px/1.4 monospace;white-space:nowrap;border-left:3px solid ${color};will-change:transform`
      this.labelRoot.append(el)
      this.labels.push({ el, pos: new THREE.Vector3(...pos), layer, isAisle })
    }
    for (const e of contained) add(`${e.name}: contained`, [e.x1, ENCLOSURE.signY + 0.2, e.z], null, AISLE_COLORS[e.type], true)
    const last = m.rows[m.rows.length - 1]
    if (last?.hasFiber) add('Fiber raceway', [0, DIM.fiberY + 0.12, last.z + last.front * DIM.fiberOffset], 'fiber')
    const midZ = last ? (m.networkZ + last.z) / 2 : 0
    for (const side of ['A', 'B'] as const) {
      if (m.fiber.some((f) => f.trunk === side)) add(`Fiber trunk ${side}`, [m.trunkX[side], DIM.fiberY + 0.12, midZ], 'fiber')
    }
    if (m.copper.length && last) add('Ladder rack: management copper', [-m.rowHalfW * 0.75, DIM.ladderY + 0.1, last.z + last.front * DIM.ladderOffset], 'copper')
    if (last) {
      m.feeds.forEach((feed) => add(`Busway, feed ${feed}`, [(feed === 'A' ? 1 : -1) * (m.rowHalfW + 0.1), (feed === 'A' ? DIM.busAY : DIM.busBY) + 0.1, last.z + last.front * DIM.busOffset], 'power'))
    }
    if (m.ib.length) add('InfiniBand raceway', [m.ibTrunkX, DIM.ibY + 0.12, (m.networkZ + midZ) / 2], 'infiniband')
    if (m.spines.size) add('Spine switches', [0, DIM.rackH + 0.1, m.networkZ + 0.55], null)
    if (this.layerGroups.cooling.children.length) add('Chilled water supply and return', [m.wall.find((u) => u.kind === 'crah' || u.kind === 'chiller')?.x ?? m.room.minX, DIM.pipeY + 0.15, midZ - 1.5], 'cooling')
  }

  private placeLabels() {
    const show = this.display?.labels ?? false
    const w = this.container.clientWidth
    const h = this.container.clientHeight
    const v = new THREE.Vector3()
    const ray = new THREE.Raycaster()
    const origin = this.camera.position
    const taken: typeof this.labelBoxes = this.labelBoxes = []
    for (const { el, pos, layer, isAisle } of this.labels) {
      v.copy(pos).project(this.camera)
      let visible = show && (!layer || this.layerShown(layer)) && !(isAisle && (this.walking || this.display!.ghostRacks)) && v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1
      if (visible && !this.display!.ghostRacks) {
        ray.set(origin, pos.clone().sub(origin).normalize())
        ray.far = origin.distanceTo(pos)
        visible = ray.intersectObjects(this.pickables, false).length === 0
      }
      el.style.display = visible ? '' : 'none'
      if (!visible) continue
      let y = (-v.y * 0.5 + 0.5) * h - 22
      const ew = el.offsetWidth
      const x = Math.min((v.x * 0.5 + 0.5) * w, w - ew - 4)
      while (taken.some((t) => Math.abs(t.y - y) < 20 && x < t.x + t.w + 4 && t.x < x + ew + 4)) y -= 21
      taken.push({ x, y, w: ew, h: 20 })
      el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`
    }
  }

  // ── Display state ─────────────────────────────────────────────

  private applyDisplay() {
    const d = this.display
    if (!d) return
    for (const key of Object.keys(this.layerGroups) as Layer3D[]) this.layerGroups[key].visible = this.layerShown(key)
    this.heatGroup.visible = d.heatMap
    this.rackGroup.visible = !d.ghostRacks
    this.ceilingGroup.visible = !d.hideCeiling
    this.slotGroup.visible = d.freeSlots || this.placement?.kind === 'server'
    this.renderer.shadowMap.needsUpdate = true
    this.paintCables()
    this.updateTrace()
    this.updateSelection()
    this.dirty = true
  }

  private layerShown(key: Layer3D) {
    return !!this.display && this.display.layers[key] && !this.display.hideCeiling
  }

  private paintCables() {
    const d = this.display
    if (!d || !this.model) return
    const { selectedCabinetId: cab, selectedSpineId: spine } = d
    const tracing = !!cab || !!spine
    const spineIndex = new Map([...this.model.spines.keys()].map((id, i) => [id, i]))
    const out = new THREE.Color()
    const paint = (cable: CableMesh | null, base: string, colorOf?: (i: number) => string) => {
      if (!cable) return
      paintTubes(cable.mesh.geometry, cable.ranges, (i) => {
        const hit = !tracing || (cab ? cable.cabinetIds[i] === cab : cable.spineIds[i] === spine)
        out.set(hit ? colorOf?.(i) ?? base : '#4a5054')
        return out
      })
    }
    paint(this.fiber, LAYER_COLORS.fiber, d.paint === 'jacket' ? undefined : (i) => {
      const f = this.fiber!
      if (d.paint === 'spine') return SPINE_PALETTE[(spineIndex.get(f.spineIds[i]) ?? 0) % SPINE_PALETTE.length]
      const link = this.traffic.get(`${f.cabinetIds[i]}|${f.spineIds[i]}`)
      if (!link) return '#6b7378'
      return link.utilization > 0.8 ? '#f0402f' : link.utilization > 0.5 ? '#f5b020' : '#3fc46a'
    })
    paint(this.ib, LAYER_COLORS.infiniband)
    paint(this.copper, LAYER_COLORS.copper)
    this.dirty = true
  }

  private clearTrace() {
    for (const o of this.traceGroup.children) (o as THREE.Mesh).geometry.dispose()
    this.traceGroup.clear()
  }

  /** Light pulses run along the selected rack's or spine's cables */
  private updateTrace() {
    const d = this.display
    this.pulsePaths = []
    this.clearTrace()
    if (d && this.model && (d.selectedCabinetId || d.selectedSpineId)) {
      const { selectedCabinetId: cab, selectedSpineId: spine } = d
      const routes = [
        ...(this.layerShown('fiber') ? this.model.fiber.filter((f) => (cab ? f.cabinetId === cab : f.spineId === spine)) : []),
        ...(this.layerShown('infiniband') ? this.model.ib.filter((f) => f.cabinetId === cab) : []),
        ...(this.layerShown('copper') ? this.model.copper.filter((f) => f.cabinetId === cab) : []),
      ]
      if (routes.length) {
        const { geometry } = buildTubes(routes.map((r) => roundCorners(r.points, 0.07)), 0.012)
        const hidden = new THREE.Mesh(geometry, this.mats.traceHidden)
        hidden.renderOrder = 1
        this.traceGroup.add(new THREE.Mesh(geometry, this.mats.trace), hidden)
      }
    }
    if (d?.layers.fiber && this.model && (d.selectedCabinetId || d.selectedSpineId)) {
      this.pulsePaths = this.model.fiber
        .filter((f) => (d.selectedCabinetId ? f.cabinetId === d.selectedCabinetId : f.spineId === d.selectedSpineId))
        .slice(0, 32)
        .map((f) => new THREE.CatmullRomCurve3(roundCorners(f.points, 0.07), false, 'centripetal'))
    }
    this.pulses.count = this.pulsePaths.length * 2
  }

  // ── Input and frame loop ──────────────────────────────────────

  private invalidate = () => { this.dirty = true }
  private cancelTween = () => { this.tween = null }
  private clearKeys = () => { this.keys.clear() }

  private onKeyDown = (e: KeyboardEvent) => {
    const el = e.target as HTMLElement | null
    if (e.metaKey || e.ctrlKey || e.altKey || el?.closest?.('input, textarea, select, [contenteditable]')) return
    if (e.code === 'Escape' && this.display?.selectedWallId) this.onSelectCabinet(null)
    if (/^(Key[WASD]|Arrow(Up|Down|Left|Right))$/.test(e.code)) {
      this.keys.add(e.code)
      if (e.code.startsWith('Arrow')) e.preventDefault()
    }
  }
  private onKeyUp = (e: KeyboardEvent) => { this.keys.delete(e.code) }

  private onPointerDown = (e: PointerEvent) => { this.down = { x: e.clientX, y: e.clientY } }
  private onPointerUp = (e: PointerEvent) => {
    const start = this.down
    this.down = null
    if (!start || e.button !== 0 || Math.hypot(e.clientX - start.x, e.clientY - start.y) > 5) return
    const rect = this.renderer.domElement.getBoundingClientRect()
    const [x, y] = [e.clientX - rect.left, e.clientY - rect.top]
    const data = this.pick(x, y)?.userData as PickData | undefined
    if (this.placement?.kind === 'server' || this.placement?.kind === 'leaf') {
      if (data?.cabinetId && this.canInstall(data.cabinetId)) this.onRackInstall(data.cabinetId)
      return
    }
    if (this.placement) {
      const tile = this.pickTile(x, y)
      const previewed = !!tile && tile.col === this.tile?.col && tile.row === this.tile.row
      this.setTile(tile)
      // Touch has no hover, so the first tap shows the guidance and the second one builds
      if (tile && this.guide?.ok && (previewed || e.pointerType !== 'touch')) this.onTilePlace(tile)
      return
    }
    if (data?.spineId) this.onSelectSpine(data.spineId)
    else if (data?.wallId) this.onSelectWall(data.wallId)
    else this.onSelectCabinet(data?.cabinetId ?? null)
  }
  private onPointerMove = (e: PointerEvent) => {
    // Touch has no hover, and a drag is turning the camera
    if (e.pointerType === 'touch' || e.buttons) return
    if (this.placement?.kind === 'cabinet' || this.placement?.kind === 'row') this.setTile(this.pickTile(e.offsetX, e.offsetY))
    else this.setHover(this.pick(e.offsetX, e.offsetY))
  }
  private onPointerLeave = (e: PointerEvent) => {
    this.setHover(null)
    // Lifting a finger also leaves, but its preview must stay for the second tap
    if (e.pointerType !== 'touch') this.setTile(null)
  }

  private rayAt(x: number, y: number) {
    const ray = new THREE.Raycaster()
    const ndc = new THREE.Vector2((x / this.container.clientWidth) * 2 - 1, -(y / this.container.clientHeight) * 2 + 1)
    ray.setFromCamera(ndc, this.camera)
    return ray
  }

  private pick(x: number, y: number): THREE.Mesh | null {
    return (this.rayAt(x, y).intersectObjects(this.pickables, false)[0]?.object as THREE.Mesh | undefined) ?? null
  }

  // ── Building ──────────────────────────────────────────────────

  /** The floor tile under the pointer, or the tile of the rack in front of it */
  private pickTile(x: number, y: number): Tile | null {
    if (!this.input) return null
    const ray = this.rayAt(x, y)
    const floor = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3())
    const hit = ray.intersectObjects(this.pickables, false)[0]
    if (hit && (!floor || hit.distance < ray.ray.origin.distanceTo(floor))) {
      // Neighbors hide the floor of a gap between racks, so also accept pointing into the gap itself
      let gap: Tile | null = null
      let deepest = 0
      for (const t of this.placement?.kind === 'cabinet' ? openSlots(this.input) : []) {
        const c = tileCenter(this.input, t)
        const space = new THREE.Box3(new THREE.Vector3(c.x - DIM.colPitch / 2, 0, c.z - DIM.rackD / 2), new THREE.Vector3(c.x + DIM.colPitch / 2, DIM.rackH, c.z + DIM.rackD / 2))
        const entry = ray.ray.intersectBox(space, new THREE.Vector3())
        const distance = entry ? ray.ray.origin.distanceTo(entry) : Infinity
        if (distance < hit.distance && distance > deepest) [gap, deepest] = [t, distance]
      }
      if (gap) return gap
      const cab = this.input.cabinets.find((c) => c.id === (hit.object.userData as PickData).cabinetId)
      return cab ? { col: cab.col, row: cab.row } : null
    }
    return floor && tileAt(this.input, floor.x, floor.z)
  }

  private setTile(tile: Tile | null) {
    if (tile?.col === this.tile?.col && tile?.row === this.tile?.row) return
    this.tile = tile
    this.updateGuide()
    this.onTileHover(tile)
  }

  private canInstall(cabinetId: string): boolean {
    if (this.placement?.kind === 'server') return this.slots.has(cabinetId)
    return !this.input?.cabinets.find((c) => c.id === cabinetId)?.hasLeafSwitch
  }

  private updateGuide() {
    for (const o of this.guideGroup.children) (o as THREE.InstancedMesh).dispose()
    this.guideGroup.clear()
    for (const t of this.guideTags) t.el.remove()
    this.guideTags = []
    this.guide = null
    this.dirty = true
    const { placement, input: f, model } = this
    if (!placement || !f || !model) return
    const batch: Batch = new Map()
    const pad = (t: Tile, key: 'guide' | 'guideFaint' | 'guideHidden', color: string, y: number, gap = 0.05) => {
      const { x, z } = tileCenter(f, t)
      this.put(batch, key, 'box', [x, y, z], [DIM.colPitch - gap, 0.004, DIM.rowPitch - gap], { color, shadow: false })
    }
    const tag = (text: string, color: string, pos: Vec3) => {
      const el = document.createElement('div')
      el.textContent = text
      el.style.cssText = `${TAG_STYLE};background:rgba(12,16,19,.92);color:${color};border:1px solid ${color}`
      this.tagRoot.append(el)
      this.guideTags.push({ el, pos: new THREE.Vector3(...pos) })
    }

    if (placement.kind === 'server' || placement.kind === 'leaf') {
      const color = placement.kind === 'server' ? GUIDE_COLORS.open : '#37d7ff'
      for (const [id, p] of model.racks) {
        if (!this.canInstall(id)) continue
        const size: Vec3 = [DIM.rackW + 0.02, DIM.rackH + 0.02, DIM.rackD + 0.02]
        this.put(batch, 'guideFaint', 'box', [p.x, DIM.rackH / 2, p.z], size, { color, shadow: false })
        for (const bar of frameBars([p.x, DIM.rackH / 2, p.z], size, 0.016)) this.put(batch, 'guideLine', 'box', bar.pos, bar.size, { color, shadow: false })
        if (placement.kind === 'leaf') {
          this.put(batch, 'guide', 'box', [p.x, DIM.leafY, p.z + p.front * (DIM.rackD / 2 + 0.015)], [0.5, 0.1, 0.02], { color, shadow: false })
        }
      }
    } else {
      const row = placement.kind === 'row'
      const open = row
        ? Array.from({ length: f.layout.totalGridRows }, (_, r) => r).filter((r) => rowGuide(f, r, placement.facing).ok)
          .flatMap((r) => Array.from({ length: f.cols }, (_, col) => ({ col, row: r })))
        : openSlots(f)
      for (const t of open) pad(t, 'guideFaint', GUIDE_COLORS.open, 0.012)
      if (this.tile) {
        const guide = this.guide = row ? rowGuide(f, this.tile.row, placement.facing) : cabinetGuide(f, this.tile)
        for (const t of guide.tiles) {
          const { x, z } = tileCenter(f, t)
          if (!t.faint) {
            pad(t, 'guide', t.color, 0.02, row ? 0 : 0.03)
            pad(t, 'guideHidden', t.color, 0.02, row ? 0 : 0.03)
          }
          if (t.flow) this.put(batch, t.faint ? 'arrowFaint' : 'arrow', 'plane', [x, 0.03, z], [0.4, 0.85, 1], { rot: [-Math.PI / 2, 0, t.flow === 1 ? Math.PI : 0], color: t.color, shadow: false })
          if (t.label) tag(t.label, t.color, [x, 0.05, z])
        }
        const { x, z } = tileCenter(f, this.tile)
        if (!row && guide.ok) {
          // See-through rack standing where the new one would go
          const size: Vec3 = [DIM.rackW, DIM.rackH, DIM.rackD]
          this.put(batch, 'guideFaint', 'box', [x, DIM.rackH / 2, z], size, { color: guide.color, shadow: false })
          for (const bar of frameBars([x, DIM.rackH / 2, z], size, 0.02)) this.put(batch, 'guideLine', 'box', bar.pos, bar.size, { color: guide.color, shadow: false })
          this.put(batch, 'guide', 'box', [x, DIM.rackH / 2, z + guide.front * DIM.rackD / 2], [DIM.rackW - 0.08, DIM.rackH - 0.1, 0.01], { color: guide.color, shadow: false })
        }
        tag(guide.status, guide.color, [row ? 0 : x, !row && guide.ok ? DIM.rackH + 0.08 : 0.3, z])
      }
      this.renderer.domElement.style.cursor = !this.tile ? '' : this.guide?.ok ? 'pointer' : 'not-allowed'
    }
    this.flush(batch, this.guideGroup)
    for (const o of this.guideGroup.children as THREE.InstancedMesh[]) if (!(o.material as THREE.Material).depthTest) o.renderOrder = 3
  }

  // ── Selection and hover markers ───────────────────────────────

  /** Solid bars rather than lines: WebGL lines are always one pixel wide */
  private outline(group: THREE.Group, target: THREE.Mesh, bar: number, mats: THREE.Material[]) {
    const { position: p, scale: s } = target
    const bars = frameBars(p.toArray(), [s.x + 0.04, s.y + 0.04, s.z + 0.04], bar)
    for (const mat of mats) {
      for (const { pos, size } of bars) {
        const mesh = new THREE.Mesh(this.unitBox, mat)
        mesh.position.set(...pos)
        mesh.scale.set(...size)
        if (!mat.depthTest) mesh.renderOrder = 2
        group.add(mesh)
      }
    }
  }

  private tint(group: THREE.Group, target: THREE.Mesh, mat: THREE.Material) {
    const mesh = new THREE.Mesh(this.unitBox, mat)
    mesh.position.copy(target.position)
    mesh.scale.copy(target.scale).addScalar(0.03)
    group.add(mesh)
  }

  private selectedTarget(): THREE.Mesh | undefined {
    const d = this.display
    return this.pickables.find(({ userData: u }) => (
      (!!d?.selectedCabinetId && u.cabinetId === d.selectedCabinetId)
      || (!!d?.selectedSpineId && u.spineId === d.selectedSpineId)
      || (!!d?.selectedWallId && u.wallId === d.selectedWallId)
    ))
  }

  private updateSelection() {
    this.selectMarker.clear()
    this.servedMarker.clear()
    const target = this.selectedTarget()
    this.labelRoot.style.opacity = target ? '0.35' : '1'
    this.selectTag.textContent = target ? this.nameOf(target) : ''
    if (!target) return
    this.outline(this.selectMarker, target, 0.035, [this.mats.marker, this.mats.markerHidden])
    this.tint(this.selectMarker, target, this.mats.markerFill)
    const pad = new THREE.Mesh(this.unitPlane, this.mats.markerFill)
    pad.rotation.x = -Math.PI / 2
    pad.position.set(target.position.x, 0.012, target.position.z)
    pad.scale.set(target.scale.x + 0.5, target.scale.z + 0.5, 1)
    this.selectMarker.add(pad)
    for (const id of this.display!.servedCabinetIds) {
      const rack = this.pickables.find((m) => m.userData.cabinetId === id)
      if (!rack) continue
      this.outline(this.servedMarker, rack, 0.014, [this.mats.served])
      this.tint(this.servedMarker, rack, this.mats.servedFill)
    }
  }

  private nameOf(target: THREE.Mesh) {
    const { name, cabinetId } = target.userData as PickData
    if (cabinetId && this.placement) {
      if (this.placement.kind === 'server') {
        const gpu = this.input?.cabinets.find((c) => c.id === cabinetId)?.density !== 'standard'
        return this.canInstall(cabinetId) ? `${name}: add a ${gpu ? 'GPU server' : 'server'} here` : `${name}: full, pick a green rack`
      }
      return this.canInstall(cabinetId) ? `${name}: add a leaf switch here` : `${name}: already has a leaf switch`
    }
    const free = this.display?.freeSlots && cabinetId ? this.slots.get(cabinetId) ?? 0 : 0
    return free ? `${name}: ${free} free slot${free === 1 ? '' : 's'}` : name
  }

  private setHover(target: THREE.Mesh | null) {
    if (target === this.hovered) return
    this.hovered = target
    this.hoverMarker.clear()
    this.hoverTag.textContent = target ? this.nameOf(target) : ''
    this.renderer.domElement.style.cursor = target ? 'pointer' : ''
    // Thinner up close, or the bars of a rack beside you would fill the screen
    const bar = target ? THREE.MathUtils.clamp(this.camera.position.distanceTo(target.position) * 0.003, 0.004, 0.016) : 0
    if (target) this.outline(this.hoverMarker, target, bar, [this.mats.hover])
    this.dirty = true
  }

  /** Puts a tag above a point. `taken` holds boxes it must stay clear of, and gains its own. */
  private placeTag(el: HTMLDivElement, pos: THREE.Vector3 | null, taken?: { x: number; y: number; w: number; h: number }[]) {
    const v = pos?.clone().project(this.camera)
    if (!v || v.z >= 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) {
      el.style.display = 'none'
      return
    }
    el.style.display = 'block'
    const w = this.container.clientWidth
    const x = THREE.MathUtils.clamp((v.x * 0.5 + 0.5) * w - el.offsetWidth / 2, 4, w - el.offsetWidth - 4)
    let y = Math.max(4, (-v.y * 0.5 + 0.5) * this.container.clientHeight - el.offsetHeight - 6)
    if (taken) {
      const [tw, h] = [el.offsetWidth, el.offsetHeight]
      // Lowest first, so moving up past one tag can't land on another already checked
      for (const b of [...taken].sort((a, c) => c.y - a.y)) {
        if (x < b.x + b.w && x + tw > b.x && y < b.y + b.h && y + h > b.y) y = b.y - h - 2
      }
      taken.push({ x, y, w: tw, h })
    }
    el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`
  }

  private placeTags() {
    const above = (m: THREE.Mesh | null | undefined) => m ? m.position.clone().setY(m.scale.y + 0.08) : null
    const selected = this.selectedTarget()
    this.placeTag(this.selectTag, above(selected))
    this.placeTag(this.hoverTag, this.hovered === selected ? null : above(this.hovered))
    for (const t of this.guideTags) this.placeTag(t.el, t.pos)
    const ray = new THREE.Raycaster()
    const taken = [...this.labelBoxes]
    for (const t of this.techs) {
      const head = t.group.position.clone().setY(1.85)
      const away = head.clone().sub(this.camera.position)
      ray.set(this.camera.position, away.clone().normalize())
      ray.far = away.length()
      // At eye level a rack hides the person and the tag; from above the tag helps find them
      const shown = !!this.display?.labels && (!this.walking || this.display.ghostRacks || ray.intersectObjects(this.pickables, false).length === 0)
      this.labelTech(t)
      this.placeTag(t.tag, shown ? head : null, taken)
    }
  }

  // ── Technicians ───────────────────────────────────────────────

  /** Staff to show on the floor; an empty list hides them all */
  setTechs(list: TechInput[]) {
    const key = (t: TechInput) => JSON.stringify([t.id, t.name, t.role, t.title, t.look])
    const keep = new Set(list.map(key))
    for (const t of this.techs) {
      if (keep.has(key(t.input))) continue
      this.leaveHuddle(t)
      this.techGroup.remove(t.group)
      t.tag.remove()
    }
    this.techs = this.techs.filter((t) => keep.has(key(t.input)))
    for (const input of list) {
      if (!this.techs.some((t) => t.input.id === input.id)) this.techs.push(this.makeTech(input))
    }
    this.dirty = true
  }

  /** Staff stand still while the game is paused */
  setTimeStopped(stopped: boolean) { this.timeStopped = stopped }

  /** Fires, faults and overheating shown in the hall; changing them does not rebuild it */
  setEvents(events: HallEvents) {
    this.effects.setEvents(events)
    this.dirty = true
  }

  /** Equipment ids with an active incident; the nearest free tech goes to each */
  setIncidents(ids: string[]) { this.incidentIds = ids }

  private makeTech(input: TechInput): Tech {
    const person = this.people.create(input)
    const { group } = person
    this.techGroup.add(group)
    const tag = document.createElement('div')
    tag.style.cssText = `${TAG_STYLE};font-weight:normal;font-size:11px;background:rgba(12,16,19,.86);color:#f1f4f5;border-left:3px solid #${staffColor(input).toString(16).padStart(6, '0')}`
    this.tagRoot.prepend(tag)
    const tech: Tech = {
      input, group, person, tag, path: [], stop: null, incident: null, wait: Math.random() * 2, stride: 0,
      job: null, base: [0, 0], heading: [0, 1], dodge: 0, huddle: null, speed: 0, pace: 0.88 + quirk(input.id, 25) / 100, passSide: 1, passHold: 0, waited: 0, pushing: 0,
    }
    const start = this.model && pickStop(this.model, input.role, Math.random, this.spots, this.taken(tech))
    if (start) this.place(tech, start)
    this.labelTech(tech)
    // Settle into a standing pose at once, in case the game is paused
    for (let i = 0; i < 20; i++) person.pose(0.05, tech.job?.pose ?? 'reading', 0)
    return tech
  }

  /** Stands someone at a stop straight away, already at work */
  private place(t: Tech, stop: Stop) {
    const [x, z] = standAt(stop)
    t.base = [x, z]
    t.group.position.set(x, 0, z)
    t.stop = stop
    t.path = []
    t.dodge = 0
    t.job = jobFor(t.input.role, stop, false, Math.random)
  }

  /** Where everyone else is standing, or is on the way to */
  private taken(except: Tech): FloorPoint[] {
    return this.techs.filter((o) => o !== except).map((o) => o.path[o.path.length - 1] ?? o.base)
  }

  private labelTech(t: Tech) {
    // From above, full titles would bury the hall
    const title = this.walking || t.incident ? `, ${t.input.title ?? ROLE_LABELS[t.input.role]}` : ''
    const others = t.huddle?.members.filter((o) => o !== t).map((o) => o.input.name.split(' ')[0]) ?? []
    const doing = t.path.length ? '' : t.huddle?.active ? `talking with ${others.join(' and ')}` : t.job?.doing ?? ''
    const job = t.incident ? `: ${t.path.length ? 'heading to' : 'working on'} ${t.incident}` : this.walking && doing ? `: ${doing}` : ''
    const text = t.input.name + title + job
    if (t.tag.textContent !== text) t.tag.textContent = text
  }

  private sendTech(t: Tech, stop: Stop | null) {
    if (!stop || !this.model) return
    const [x, z] = t.base
    // Leaving a machine means stepping back out to the walkway first
    const prev = t.stop
    const backOut = !!prev?.step && Math.abs(z - prev.step[1]) < 0.05 && (x - prev.at[0]) * (x - prev.step[0]) <= 1e-6
    const from: FloorPoint = backOut ? prev!.at : [x, z]
    t.path = [...(backOut ? [prev!.at] : []), ...walkPath(this.model, from, stop.at), ...(stop.step ? [stop.step] : [])]
    t.stop = stop
    t.job = null
    this.labelTech(t)
  }

  /** Walks over to someone who is free, or joins a conversation already going */
  private startTalk(t: Tech): boolean {
    const m = this.model
    if (!m) return false
    const open = this.huddles.filter((h) => h.members.length < 3)
    // Only with someone out of the rack aisles, which are too narrow to pass a group standing in them
    const free = this.techs.filter((o) => o !== t && !o.incident && !o.huddle && !o.path.length && o.stop && o.stop.kind !== 'rack' && o.stop.kind !== 'spine')
    const joining = open.length && Math.random() < 0.5
    const host = joining ? open[Math.floor(Math.random() * open.length)].members[0] : free[Math.floor(Math.random() * free.length)]
    if (!host?.stop) return false
    let h = host.huddle
    if (!h) {
      h = { members: [host], until: Infinity, active: false }
      this.huddles.push(h)
      host.huddle = h
    }
    const anchor = host.stop.at
    const spot = talkSpot(m, anchor, t.base, this.taken(t))
    const len = Math.hypot(anchor[0] - spot[0], anchor[1] - spot[1]) || 1
    h.members.push(t)
    t.huddle = h
    this.sendTech(t, { id: `talk-${host.input.id}`, at: spot, face: [(anchor[0] - spot[0]) / len, (anchor[1] - spot[1]) / len], kind: 'talk' })
    return true
  }

  private leaveHuddle(t: Tech) {
    const h = t.huddle
    if (!h) return
    t.huddle = null
    h.members = h.members.filter((o) => o !== t)
    if (h.members.length < 2) this.endHuddle(h)
    else for (const o of h.members) this.labelTech(o)
  }

  private endHuddle(h: Huddle) {
    this.huddles = this.huddles.filter((x) => x !== h)
    for (const o of h.members) {
      o.huddle = null
      o.wait = 0.4 + Math.random() * 1.6
      this.labelTech(o)
    }
    h.members = []
  }

  private updateTechs(dt: number) {
    const m = this.model
    if (!m || !this.techs.length) return
    this.techClock += dt
    for (const t of this.techs) {
      if (t.incident && !this.incidentIds.includes(t.incident)) {
        t.incident = null
        t.wait = 1
        this.labelTech(t)
      }
    }
    for (const id of this.incidentIds) {
      if (this.techs.some((t) => t.incident === id)) continue
      const stop = stopFor(m, id)
      if (!stop) continue
      const idle = this.techs.filter((t) => !t.incident)
      if (!idle.length) break
      // Security only covers equipment when nobody else is free
      const skilled = idle.filter((t) => t.input.role !== 'security_officer')
      const free = skilled.length ? skilled : idle
      const dist = (t: Tech) => Math.hypot(t.group.position.x - stop.at[0], t.group.position.z - stop.at[1])
      const nearest = free.reduce((a, b) => (dist(b) < dist(a) ? b : a))
      this.leaveHuddle(nearest)
      nearest.incident = id
      this.sendTech(nearest, stop)
    }
    // A conversation starts once everyone in it has arrived, and runs for a while
    for (const h of [...this.huddles]) {
      if (!h.active && h.members.every((o) => !o.path.length)) {
        h.active = true
        h.until = this.techClock + 7 + Math.random() * 7
        for (const o of h.members) this.labelTech(o)
      }
      if (this.techClock > h.until) this.endHuddle(h)
    }

    for (const t of this.techs) {
      const next = t.path[0]
      let face: FloorPoint | null = t.stop?.face ?? null
      let offset: FloorPoint = t.stop?.face ?? [0, 0]
      let want = 0
      if (next) {
        const dx = next[0] - t.base[0]
        const dz = next[1] - t.base[1]
        const left = Math.hypot(dx, dz)
        const dir: FloorPoint = left > 1e-6 ? [dx / left, dz / left] : t.heading
        let remaining = left
        for (let i = 1; i < t.path.length; i++) remaining += Math.hypot(t.path[i][0] - t.path[i - 1][0], t.path[i][1] - t.path[i - 1][1])
        // Keep out of everyone's way, except the people being walked over to
        const others = this.techs
          .filter((o) => o !== t && !(t.huddle && o.huddle === t.huddle && remaining < 1.5))
          .map((o) => ({
            pos: [o.group.position.x, o.group.position.z] as FloorPoint, heading: o.heading, walking: o.path.length > 0, speed: o.speed,
            face: o.huddle ? undefined : o.stop?.face, first: o.input.id < t.input.id,
          }))
        const way = steer([t.group.position.x, t.group.position.z], dir, t.dodge, others, Math.max(t.speed, 0.6))
        // Keep the step aside until well past, so nobody drifts back into them
        if (way.give) {
          t.passSide = Math.sign(way.give)
          t.passHold = 1.2
        } else t.passHold -= dt
        want = t.passHold > 0 ? t.passSide * PASS_STEP : 0
        // Back on the route before a corner or the stop, where a sideways step would reach into a rack
        const tight = (t.path.length > 1 && left < 0.9) || remaining < 0.9
        // Near a corner or the stop people keep to the route, except to let someone coming the other way by
        if (tight && !way.meet) want = 0
        offset = [-dir[1], dir[0]]
        t.heading = dir
        // With no room to step round someone standing, wait for them to move
        const held = way.blocked || (tight && (way.inTheWay || way.yields))
        t.waited = held ? t.waited + dt : 0
        if (t.waited > 1.6 + t.pace) {
          t.pushing = 2.5
          t.waited = 0
        }
        if (t.pushing > 0) {
          t.pushing -= dt
          if (way.give) want = t.passSide * PASS_STEP
        }
        // Squeezing by someone is done slowly
        const target = held ? (t.pushing > 0 ? 0.45 : 0) : WALK_SPEED * t.pace * (t.incident ? 1.6 : 1)
        t.speed += Math.max(-dt * 3, Math.min(dt * 2.2, target - t.speed))
        const step = t.speed * dt
        if (left <= step) {
          t.base = [next[0], next[1]]
          t.path.shift()
          if (!t.path.length) {
            t.wait = 3 + Math.random() * 5
            if (t.stop) t.job = jobFor(t.input.role, t.stop, !!t.incident, Math.random)
            this.labelTech(t)
          }
        } else if (step > 0) {
          t.base = [t.base[0] + dir[0] * step, t.base[1] + dir[1] * step]
        }
      } else {
        t.speed = 0
        t.passHold = 0
        t.waited = 0
        t.pushing = 0
        if (!t.incident && !t.huddle && (t.wait -= dt) <= 0) {
          t.wait = 2
          if (Math.random() < 0.22 && this.startTalk(t)) continue
          this.sendTech(t, pickStop(m, t.input.role, Math.random, this.spots, this.taken(t)))
          continue
        }
        // Lean in to the rack while someone squeezes past behind
        const passing = this.techs.some((o) => o !== t && o.path.length && Math.hypot(o.group.position.x - t.group.position.x, o.group.position.z - t.group.position.z) < 1.2)
        want = passing && !t.huddle && (t.stop?.kind === 'rack' || t.stop?.kind === 'spine') ? 0.2 : 0
        if (t.huddle?.active) {
          // Face the middle of the group
          const others = t.huddle.members.filter((o) => o !== t)
          const cx = others.reduce((sum, o) => sum + o.base[0], 0) / others.length - t.base[0]
          const cz = others.reduce((sum, o) => sum + o.base[1], 0) / others.length - t.base[1]
          const len = Math.hypot(cx, cz)
          if (len > 0.05) face = [cx / len, cz / len]
        }
      }
      // The sideways step eases in and out at a walking pace
      t.dodge += Math.max(-dt * 0.55, Math.min(dt * 0.55, want - t.dodge))
      const p = t.group.position
      const [fromX, fromZ] = [p.x, p.z]
      // The body trails its route point a little, which rounds off any change of direction
      const follow = Math.min(1, dt * 7)
      p.x += (t.base[0] + offset[0] * t.dodge - p.x) * follow
      p.z += (t.base[1] + offset[1] * t.dodge - p.z) * follow
      const moved = Math.hypot(p.x - fromX, p.z - fromZ)
      const walking = !!next && t.speed > 0.12
      // Face where the body is actually going, and while standing, the work
      const heading: FloorPoint | null = walking && moved > 1e-4 ? [(p.x - fromX) / moved, (p.z - fromZ) / moved] : walking ? t.heading : face
      if (heading) {
        const yaw = Math.atan2(heading[0], heading[1])
        const turn = Math.atan2(Math.sin(yaw - t.group.rotation.y), Math.cos(yaw - t.group.rotation.y))
        t.group.rotation.y += turn * Math.min(1, dt * (walking ? 5 : 4))
      }
      t.stride += moved * STRIDE_PER_METER
      const pose = walking ? 'walking' : t.huddle?.active ? 'talking' : t.job?.pose ?? (t.incident ? 'working' : 'reading')
      t.person.pose(dt, pose, t.stride, t.speed)
    }
    this.dirty = true
  }

  private move(dt: number) {
    if (!this.keys.size || !this.model) return
    const pressed = (...codes: string[]) => (codes.some((c) => this.keys.has(c)) ? 1 : 0)
    const forward = new THREE.Vector3()
    this.camera.getWorldDirection(forward).setY(0)
    if (forward.lengthSq() < 1e-4) forward.set(0, 0, -1)
    forward.normalize()
    const right = new THREE.Vector3(-forward.z, 0, forward.x)
    const step = forward.multiplyScalar(pressed('KeyW', 'ArrowUp') - pressed('KeyS', 'ArrowDown'))
      .addScaledVector(right, pressed('KeyD', 'ArrowRight') - pressed('KeyA', 'ArrowLeft'))
    if (!step.lengthSq()) return
    this.cancelTween()
    this.controls.enabled = true
    step.setLength(dt * (this.walking ? 2.2 : 6))
    if (this.walking) {
      const { room } = this.model
      const p = this.camera.position
      step.x = THREE.MathUtils.clamp(p.x + step.x, room.minX + 0.2, room.maxX - 0.2) - p.x
      step.z = THREE.MathUtils.clamp(p.z + step.z, room.minZ + 0.2, room.maxZ - 0.2) - p.z
    }
    this.camera.position.add(step)
    this.controls.target.add(step)
    this.dirty = true
  }

  private resize() {
    const w = this.container.clientWidth
    const h = this.container.clientHeight
    if (!w || !h) return
    this.renderer.setSize(w, h, false)
    this.fx?.setSize(w, h, this.renderer.getPixelRatio())
    this.mirror.getRenderTarget().setSize(Math.round(w * 0.75), Math.round(h * 0.75))
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.dirty = true
  }

  private loop = (time: number) => {
    this.frame = requestAnimationFrame(this.loop)
    const dt = Math.min(0.05, (time - this.lastTime) / 1000)
    this.lastTime = time
    this.move(dt)
    if (!this.timeStopped) this.updateTechs(dt)
    this.updateDoors(dt)
    this.updateLights(dt)
    if (this.effects.update(dt, this.camera)) this.dirty = true
    if (this.tween) {
      const tw = this.tween
      tw.t = Math.min(1, tw.t + dt / 0.9)
      const e = 1 - (1 - tw.t) ** 3
      this.camera.position.lerpVectors(tw.fromPos, tw.toPos, e)
      this.controls.target.lerpVectors(tw.fromTarget, tw.toTarget, e)
      if (tw.t === 1) this.tween = null
      this.dirty = true
    }
    if (!this.tween) this.controls.enabled = true
    this.controls.update()
    if (this.pulsePaths.length) {
      const matrix = new THREE.Matrix4()
      const p = new THREE.Vector3()
      this.pulsePaths.forEach((path, i) => {
        for (let n = 0; n < 2; n++) {
          path.getPoint((time / 5000 + i * 0.037 + n * 0.5) % 1, p)
          this.pulses.setMatrixAt(i * 2 + n, matrix.makeTranslation(p))
        }
      })
      this.pulses.instanceMatrix.needsUpdate = true
      this.dirty = true
    }
    const step = Math.floor((time / 1000) * BLINK_RATE) % 600
    if (step !== this.blinkStep.value && !this.calm.matches) {
      this.blinkStep.value = step
      // A failed machine's lamp flashes once a second
      this.mats.alarm.color.set(step % BLINK_RATE < BLINK_RATE / 2 ? '#ff3b30' : '#4a0f0c')
      this.dirty = true
    }
    // Apart from the lights nothing moves in an idle hall, so only draw when something changed
    if (!this.dirty) return
    this.dirty = false
    if (this.fx) this.fx.render()
    else this.renderer.render(this.scene, this.camera)
    this.placeLabels()
    this.placeTags()
  }
}

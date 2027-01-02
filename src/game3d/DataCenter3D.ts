// Realistic 3D view of the data hall. Like the Phaser scene it is a render
// target only: React pushes state in, and it reports clicks through callbacks.
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { floorMirror, handheld, PostFX, savedQuality, type Quality3D } from './quality'
import { drawDue, mirrorDue } from './pace'
import type { TrafficLink } from '@/stores/types'
import { ROUTER_ID } from '@/stores/constants'
import { buildModel, DIM, freeSlots, ROUTER_H, ROUTER_Y } from './layout'
import type { TrunkSide, Input3D, Model3D, RackPos, Vec3, WallKind } from './layout'
import { buildTubes, paintTubes, roundCorners } from './tubes'
import { hang, hash01, serviceLoop } from './slack'
import type { TubeRange } from './tubes'
import { ROLE_LABELS, staffColor } from '@/game/staff'
import { PersonKit } from './person'
import type { Person, ScreenData } from './person'
import { cabinetGuide, GUIDE_COLORS, openSlots, rowGuide, tileAt, tileCenter } from './placement'
import type { Guide, Placement3D, Tile } from './placement'
import { REAR, feedSide, rearCabling } from './rear'
import type { Cord, RearDevice } from './rear'
import { nearestRack } from './techs'
import type { Spot, TechInput } from './techs'
import type { IncidentCall } from '@/stores/incidentCalls'
import { Crowd } from './crowd'
import type { Member } from './crowd'
import { AISLE_COLORS, buildDoorLeaf, buildEnclosure, ENCLOSURE, enclosures } from './containment'
import type { Enclosure, EnclosureKey, PutEnclosure } from './containment'
import { buildMachine, MACHINE_LABELS, WALL_STYLE } from './machines'
import type { MachineShape, PutPart } from './machines'
import {
  airflowArrow, aisleSign, blankPanel, consoleScreen, controllerScreen, floorTile, freeSlot, gpuFace, gpuRear, hazardSticker, machineLabel, perforatedSheet, plate, powerStrip, rackRail, serverFace, serverRear, switchFace, switchRear,
  grime, floorNormal, ceilingTile, rackSide, returnGrille, exitSign, notice, coilDoor, cduFace, wireMesh, setTextureDetail, setTextureRelief, blankPanelNormal,
} from './textures'
import { buildFixtures } from './fixtures'
import type { Part, Sign, SignKind } from './fixtures'
import { cduParts, COOLANT, immersionTank, rackLiquid, TANK_H } from './liquid'
import type { Hose, LiquidPart } from './liquid'
import { HallEffects } from './effects'
import { HallLight, moodFor, moodLevels } from './hallLight'
import type { HallEvents } from './effects'
import type { FaceMaps } from './textures'
import { slowReason, usesSoftwareRenderer } from './slow'
import type { SlowReason } from './slow'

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

const ROUTER_COLOR = '#e8c33a'

/** The fiber that belongs to one rack, one spine or the routers */
function fiberOf(m: Model3D, cabinetId?: string | null, spineId?: string | null): { points: Vec3[] }[] {
  if (cabinetId) return m.fiber.filter((f) => f.cabinetId === cabinetId)
  if (spineId === ROUTER_ID) return [...m.uplinks, ...m.outside.map((points) => ({ points }))]
  return [...m.fiber, ...m.uplinks].filter((f) => f.spineId === spineId)
}

interface CableMesh { mesh: THREE.Mesh; ranges: TubeRange[]; cabinetIds: string[]; spineIds: string[]; /** Per cable, so a bundle's jackets differ slightly in shade */ keys: string[] }
type DeviceKind = 'server' | 'storage' | 'gpu' | 'leaf' | 'spine' | 'ib'
/** One device in a rack, clickable on its own in the Learning Hall */
export type UnitKind = DeviceKind | 'router' | 'cdu' | 'aisle'
interface PickData { cabinetId?: string; spineId?: string; wallId?: string; unit?: UnitKind; /** Which way a unit's front faces */ front?: 1 | -1; /** Where to stand to see it, when that isn't in front of a rack */ stand?: Vec3; name: string }
const UNIT_NAMES: Record<UnitKind, string> = { server: 'Server', storage: 'Storage server', gpu: 'GPU server', leaf: 'Leaf switch', spine: 'Spine switch', ib: 'InfiniBand switch', router: 'Router', cdu: 'CDU: coolant distribution', aisle: 'Contained aisle' }
/** Someone on the floor: what the crowd decides for them, and their body and name tag */
interface Tech { m: Member; group: THREE.Group; person: Person; tag: HTMLDivElement; /** The callout their screen shows */ duty?: string | null }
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
/** With follow cursor on, how far the view turns when the cursor reaches the side and the top or bottom edge, in radians */
const FOLLOW_YAW = 0.7
const FOLLOW_PITCH = 0.45
/** Past this share of the half-width the view keeps turning, fastest at the very edge (radians a second) */
const FOLLOW_EDGE = 0.75
const FOLLOW_EDGE_SPEED = 1.1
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

interface RearCables { cords: Cord[]; inlets: Cord[]; leads: Vec3[][] }

export class DataCenter3D {
  onSelectCabinet: (id: string | null) => void = () => {}
  onSelectSpine: (id: string) => void = () => {}
  onSelectWall: (id: string) => void = () => {}
  /** Set before the first setWorld() to make every device in a rack clickable on its own */
  pickUnits = false
  onSelectUnit: (unit: UnitKind, cabinetId: string | null) => void = () => {}
  private selectedUnit: THREE.Mesh | null = null
  private active = true
  private disposed = false
  /** Flown from outside, whether or not anything else covers the hall */
  private flight: { seen: boolean } | null = null
  /** While placing: the floor tile under the pointer, a confirmed tile, or a confirmed rack */
  onTileHover: (tile: Tile | null) => void = () => {}
  onTilePlace: (tile: Tile) => void = () => {}
  onRackInstall: (cabinetId: string) => void = () => {}
  /** Once, after the first frame, if this device looks too weak for the view */
  onSlow: (why: SlowReason) => void = () => {}
  /**
   * From creating the view to the frame after its first: a slow GPU finishes drawing long after the
   * render call returns, and the browser holds the next frame until it has. Null until then.
   */
  firstFrameMs: number | null = null
  private bornAt = performance.now()
  private drawnOnce = false
  /** A tab opened in the background waits for its first frame, which says nothing about the device */
  private bornHidden = document.visibilityState === 'hidden'

  private container: HTMLElement
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(50, 1, 0.05, 120)
  private controls: OrbitControls
  private sun = new THREE.DirectionalLight('#fff8ee', 1.5)
  private sky = new THREE.HemisphereLight('#f4f9ff', '#8b9196', 0.55)
  /** Pools of light under the fixtures; phones and tablets keep the plain, even light */
  private hallLight: HallLight | null = null
  /** 0 lights the hall evenly for Overview and Top, 1 lights it from its fixtures for Walk and Look up */
  private mood = 0
  private moodTarget = 0
  /** Reflection strength before the mood dims it */
  private envBase = 0.42
  private unlit = true
  private poolsStale = false
  private poolsAt = -Infinity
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
  private crowd = new Crowd()
  private events: HallEvents | null = null
  /** What the staff's screens last showed, and when they were last redrawn */
  private screenKey = ''
  private screenAt = -Infinity
  /** The crash cart and doors, for rounds */
  private spots: Spot[] = []
  private doorways: Doorway[] = []
  /** Everything hung high enough to clash with a light fixture, gathered while the hall is built */
  private overheadParts: THREE.Box3[] = []
  /** Return grilles wait until the rods are known, so none is pierced */
  private grilles: Parameters<PutEnclosure>[] = []
  private effects: HallEffects
  /** The diffusers, with a brightness each so empty zones can dim */
  private lightMesh: THREE.InstancedMesh | null = null
  private lightSpots: THREE.Vector3[] = []
  private lightLevels: number[] = []
  private timeStopped = false
  private techGroup = new THREE.Group()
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
  private faces: Record<'server' | 'storage' | 'gpu' | 'leaf' | 'spine' | 'router' | 'ib' | 'serverRear' | 'gpuRear' | 'switchRear' | 'strip' | 'mgmt', FaceMaps>
  private paintGrime: THREE.CanvasTexture
  private floorGrime: THREE.CanvasTexture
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
  private ceilingMaps: ReturnType<typeof ceilingTile>
  private observer: ResizeObserver
  private frame = 0
  /** The camera, the hall or what is shown changed: draw as soon as the pace allows */
  private dirty = true
  /** Only staff, lights or effects moved, which can wait a little */
  private stirred = false
  private mirrorAt = -Infinity
  private lastTime = 0
  private drawnAt = -Infinity
  private walking = false
  private preset: CameraPreset = 'overview'
  private roomKey = ''
  private keys = new Set<string>()
  private tween: { t: number; fromPos: THREE.Vector3; toPos: THREE.Vector3; fromTarget: THREE.Vector3; toTarget: THREE.Vector3 } | null = null
  private down: { x: number; y: number } | null = null
  private following = false
  /** The mouse over the view, -1 to 1 from its centre; null while it is elsewhere */
  private cursor: { x: number; y: number } | null = null
  /** Where the view looks with the cursor centred; rebuilt from the current view whenever following resumes */
  private followBase: { theta: number; phi: number } | null = null

  constructor(container: HTMLElement) {
    this.container = container
    // Phones and tablets get a smaller shadow map, half-size textures and no relief maps; text stays full size
    const small = handheld()
    setTextureDetail(small ? 0.5 : 1)
    setTextureRelief(!small)
    if (!small) this.hallLight = new HallLight()
    this.paintGrime = grime(7, 1, 0.5)
    this.floorGrime = grime(13, 1, 0.6)
    this.ceilingMaps = ceilingTile()
    this.effects = new HallEffects(() => this.calm.matches)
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
    this.scene.add(this.sky)
    this.sun.castShadow = true
    this.sun.shadow.mapSize.setScalar(small ? 2048 : 4096)
    this.sun.shadow.bias = -0.0004
    this.sun.shadow.normalBias = 0.02
    this.scene.add(this.sun, this.sun.target, this.world)

    this.faces = {
      server: serverFace(24), storage: serverFace(12), gpu: gpuFace(), leaf: switchFace(2, '#37d7ff'), spine: switchFace(3, '#ffa04a'), router: switchFace(1, '#6ee7a8'), ib: switchFace(2, '#b98bff'),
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
      // Captured in the even light, so the reflections are the same whichever view asked for them
      this.applyMood(0)
      this.lightMaterials()
      const pmrem = new THREE.PMREMGenerator(this.renderer)
      this.hallEnv = pmrem.fromScene(this.scene, 0.02, 0.1, 60, { size: 256, position: new THREE.Vector3(0, DIM.rackH + 0.35, z) }).texture
      pmrem.dispose()
    }
    // Only raised floors are polished; a slab is matte
    this.mirror.visible = !!this.hallEnv && s?.raisedFloorTier !== 'none'
    this.scene.environment = this.hallEnv ?? this.env
    this.envBase = this.hallEnv ? 1.1 : 0.42
    this.applyMood(this.mood)
  }

  /** Sets the ambient light and the fixtures' pools for a mood between 0 and 1 */
  private applyMood(mood: number) {
    if (!this.hallLight) {
      this.scene.environmentIntensity = this.envBase
      return
    }
    const l = moodLevels(mood)
    this.sun.intensity = l.sun
    this.sky.intensity = l.sky
    this.scene.environmentIntensity = this.envBase * l.env
    this.hallLight.uniforms.hallLight.value = l.pools
    this.mats.ceiling.emissiveIntensity = l.ceiling
  }

  /** Every standard material in the scene takes the fixtures' light; new ones are picked up before the next frame */
  private lightMaterials() {
    const hall = this.hallLight
    if (!hall || !this.unlit) return
    this.unlit = false
    this.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material
      if (m) for (const mat of [m].flat()) hall.light(mat)
    })
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.frame)
    this.observer.disconnect()
    this.controls.dispose()
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    window.removeEventListener('blur', this.clearKeys)
    this.clearWorld()
    this.clearTrace()
    this.setTechs([])
    for (const t of this.techs) t.person.dispose()
    this.people.dispose()
    this.setPlacement(null)
    for (const f of Object.values(this.faces)) { f.map.dispose(); f.emissiveMap.dispose(); f.blink?.dispose(); f.normal?.dispose() }
    for (const m of Object.values(this.mats)) {
      m.map?.dispose()
      if ('normalMap' in m) m.normalMap?.dispose()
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
    this.hallLight?.dispose()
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
    if (this.hallLight) {
      const { rackW: w, rackD: d } = DIM
      this.hallLight.setHall(model.room, [...model.racks.values(), ...model.routers, ...model.spines.values(), ...model.ibRacks.values()].map((p) => ({ x: p.x, z: p.z, w, d })))
      this.hallLight.bake(this.lightSpots, this.lightLevels)
      this.unlit = true
    }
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
    }
    // Old floor positions may now be inside a rack
    this.crowd.setHall(model, this.spots, roomKey !== this.roomKey)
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
    this.moodTarget = moodFor(preset)
    if (!animate) {
      this.mood = this.moodTarget
      this.applyMood(this.mood)
    }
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
        map: f.map, roughness: 0.55, metalness: 0.35, normalMap: f.normal ?? null,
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
      blank: std({ map: blankPanel(), normalMap: blankPanelNormal() ?? null, roughness: 0.6, metalness: 0.3 }),
      rail: std({ map: rackRail(), roughness: 0.5, metalness: 0.5 }),
      slot: basic({ map: freeSlot(), transparent: true, depthWrite: false }),
      slotTop: basic({ color: '#35e88c', transparent: true, opacity: 0.6, depthWrite: false }),
      storageOn: face(this.faces.storage, true), storageOff: face(this.faces.storage, false),
      serverOn: face(this.faces.server, true), serverOff: face(this.faces.server, false),
      gpuOn: face(this.faces.gpu, true), gpuOff: face(this.faces.gpu, false),
      leafOn: face(this.faces.leaf, true), leafOff: face(this.faces.leaf, false),
      spineOn: face(this.faces.spine, true), spineOff: face(this.faces.spine, false),
      routerOn: face(this.faces.router, true),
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
    this.selectedUnit = null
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
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: tex, roughness: raised ? 0.34 : 0.6, metalness: 0.02, roughnessMap: this.floorGrime, ...(raised && { normalMap: normal, normalScale: new THREE.Vector2(0.8, 0.8) }) }))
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
        const strip = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.6), new THREE.MeshStandardMaterial({ map: t, roughness: 0.4, roughnessMap: this.floorGrime, normalMap: n, normalScale: new THREE.Vector2(0.8, 0.8) }))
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
    this.poolsStale = true
    this.stirred = true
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

  private device(batch: Batch, p: RackPos, kind: DeviceKind, on: boolean, y: number, height: number, cabinetId?: string): RearDevice {
    if (this.pickUnits) {
      // Slightly larger than the rack's own box, front and back, so the device is hit first
      this.pickBox(p, { unit: kind, cabinetId, front: p.front, name: UNIT_NAMES[kind] }, [0.52, height - 0.004, DIM.rackD + 0.01], y + height / 2)
    }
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

  private pickBox(p: { x: number; z: number }, data: PickData, size: Vec3 = [DIM.rackW, DIM.rackH, DIM.rackD], y = size[1] / 2) {
    const mesh = new THREE.Mesh(this.unitBox, this.mats.rack)
    mesh.scale.set(...size)
    mesh.position.set(p.x, y, p.z)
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
      const slot = gpu ? DIM.gpuSlot : DIM.slot
      let y = DIM.slotBase
      const devices: RearDevice[] = []
      for (let i = 0; i < (tank ? 0 : c.serverCount); i++) {
        if (gpu) devices.push(this.device(batch, p, 'gpu', on, y, slot - 0.002, c.id))
        else {
          for (let n = 0; n < 4; n++) {
            const kind = n === 0 && (i + c.col) % 2 === 0 ? 'storage' : 'server'
            devices.push(this.device(batch, p, kind, on, y + n * 0.095, 0.092, c.id))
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
        this.put(slotB, 'slot', 'plane', [p.x, DIM.slotBase + (i + 0.5) * slot, p.z + p.front * (DIM.rackD / 2 - 0.02)], [0.5, slot - 0.02, 1], { rot: [0, p.front === 1 ? 0 : Math.PI, 0], shadow: false })
      }
      if (this.slots.has(c.id)) this.put(slotB, 'slotTop', 'box', [p.x, DIM.rackH + 0.015, p.z], [DIM.rackW - 0.04, 0.02, DIM.rackD - 0.04], { shadow: false })
      if (c.hasLeafSwitch) devices.push(this.device(batch, p, 'leaf', on, DIM.leafY - 0.025, 0.055, c.id))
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

    for (const p of m.routers) this.buildRouterRack(batch, m, p, rear)
    this.buildFiberExits(batch, m)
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
      const cduX = side * (m.rowHalfW + 0.42)
      if (this.pickUnits) this.pickBox({ x: cduX, z: row.z }, { unit: 'cdu', front: row.front, name: UNIT_NAMES.cdu })
      const cdu = cduParts(cduX, row.z, row.front)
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

  /** Two chassis routers in each router rack: power on top, then the controllers, then line cards between red levers */
  private buildRouterRack(batch: Batch, m: Model3D, p: RackPos, rear: RearCables) {
    const f = p.front
    const turned: [number, number, number] = [0, f === 1 ? 0 : Math.PI, 0]
    const front = (out: number) => p.z + f * (DIM.rackD / 2 - 0.05 + out)
    this.rackShell(batch, p)
    this.namePlate(p, 'ROUTERS', ROUTER_COLOR)
    this.pickBox(p, { spineId: ROUTER_ID, name: 'Routers: the way to the internet' })
    this.blank(batch, p, 0.1, ROUTER_Y[0] - 0.01)
    const box = (x: number, y: number, out: number, size: Vec3, color: string) => this.put(batch, 'painted', 'box', [p.x + f * x, y, front(out)], size, { color, shadow: false })
    const cards = 6
    const pitch = 0.054
    const devices = ROUTER_Y.map((y): RearDevice => {
      if (this.pickUnits) this.pickBox(p, { unit: 'router', front: f, name: UNIT_NAMES.router }, [0.52, ROUTER_H, DIM.rackD + 0.01], y + ROUTER_H / 2)
      this.put(batch, 'painted', 'box', [p.x, y + ROUTER_H / 2, p.z + f * 0.05], [0.49, ROUTER_H - 0.006, 0.8], { color: '#3d454c' })
      for (let i = 0; i < cards; i++) {
        const cy = y + 0.03 + (i + 0.5) * pitch
        this.put(batch, 'routerOn', 'plane', [p.x, cy, front(0.012)], [0.42, pitch - 0.006, 1], { rot: turned, shadow: false })
        for (const side of [-1, 1]) box(side * 0.228, cy, 0.014, [0.02, pitch - 0.016, 0.02], '#b5402b')
      }
      // Two controllers side by side: one in charge, one ready to take over
      const control = y + 0.03 + cards * pitch + 0.032
      for (const side of [-1, 1]) {
        box(side * 0.121, control, 0, [0.236, 0.05, 0.02], '#22334a')
        box(side * 0.121 + 0.07, control, 0.011, [0.05, 0.02, 0.003], side < 0 ? '#5fd39a' : '#d9a441')
        for (let n = 0; n < 3; n++) box(side * 0.121 - 0.08 + n * 0.03, control, 0.011, [0.02, 0.018, 0.003], '#0b0d0f')
      }
      for (let n = 0; n < 4; n++) {
        const x = -0.18 + n * 0.12
        box(x, y + ROUTER_H - 0.052, 0, [0.113, 0.088, 0.02], '#7a848c')
        for (let v = 0; v < 5; v++) box(x + 0.012, y + ROUTER_H - 0.08 + v * 0.014, 0.011, [0.066, 0.006, 0.003], '#14181b')
        box(x - 0.04, y + ROUTER_H - 0.026, 0.011, [0.008, 0.008, 0.003], '#6ee7a8')
      }
      this.put(batch, 'switchRearOn', 'plane', [p.x, y + ROUTER_H / 2, p.z - f * (REAR.deviceZ + 0.022)], [0.49, ROUTER_H - 0.01, 1], { rot: [0, f === 1 ? Math.PI : 0, 0], shadow: false })
      return { kind: 'switch', y, height: ROUTER_H }
    })
    this.rearSide(batch, p, devices, m.feeds, true, rear)
    this.blank(batch, p, ROUTER_Y[0] + ROUTER_H + 0.01, ROUTER_Y[1] - 0.01)
    this.blank(batch, p, ROUTER_Y[1] + ROUTER_H + 0.01, 1.98)
  }

  /** Where the routers' fiber leaves the building */
  private buildFiberExits(batch: Batch, m: Model3D) {
    for (const [, , [x, y]] of m.outside) {
      this.put(batch, 'steel', 'box', [x, y, m.room.minZ + 0.012], [0.16, 0.16, 0.024])
      this.put(batch, 'painted', 'cyl', [x, y, m.room.minZ + 0.03], [0.07, 0.05, 0.07], { color: '#1b1d1f', rot: [Math.PI / 2, 0, 0] })
    }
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
      if (this.pickUnits) {
        // The signs and the roof, but not the doorways: you can click racks through those
        const middle = (e.x0 + e.x1) / 2
        const data = { unit: 'aisle' as const, name: `Contained ${e.name.toLowerCase()}` }
        const side = Math.abs(e.x0) < Math.abs(e.x1) ? -1 : 1
        const height = e.type === 'hot' ? DIM.ceilingY - ENCLOSURE.roofY : 0.06
        this.pickBox({ x: middle, z: e.z }, { ...data, stand: [(side === 1 ? e.x1 : e.x0) + side * 1.9, EYE_HEIGHT, e.z] }, [e.x1 - e.x0, height, e.width], ENCLOSURE.roofY + height / 2)
        for (const x of [e.x0, e.x1]) this.pickBox({ x, z: e.z }, { ...data, stand: [x + Math.sign(x - middle) * 1.9, EYE_HEIGHT, e.z] }, [0.12, ENCLOSURE.signH + 0.06, e.width], ENCLOSURE.signY)
      }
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
        || this.techs.some(({ group: { position: p }, m }) => near(p.x, p.z, m.path.length ? 1 : 0.35))
      const open = THREE.MathUtils.clamp(d.open + (wanted ? dt : -dt) * 2.5, 0, 1)
      if (open === d.open) continue
      d.open = open
      const slide = open * open * (3 - 2 * open) * (d.leaf - 0.03)
      d.leaves.forEach((leaf, i) => { leaf.position.z = d.z + (i ? 1 : -1) * (d.leaf / 2 + slide) })
      this.stirred = true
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
      ...(m.spines.size + m.ibRacks.size > 0 ? [{ gridRow: -1, z: networkZ, front: 1 as const, hasFiber: m.uplinks.length > 0, hasIB: m.ib.length > 0, cabinetIds: [] }] : []),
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
      const network = row.gridRow < 0 ? [...m.routers, ...m.spines.values(), ...m.ibRacks.values()].map((p) => p.x) : []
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

    // A coil of spare cable on each rack roof: InfiniBand on GPU racks, fiber on the rest
    const ibRacks = new Set(m.ib.map((r) => r.cabinetId))
    const coil = (cabinetId: string, thickness: number, spineId = '') => {
      const rack = m.racks.get(cabinetId)!
      return { id: `coil-${cabinetId}`, cabinetId, spineId, points: serviceLoop(rack, cabinetId, thickness), curved: true }
    }
    const fiberCoils = [...new Set(m.fiber.map((f) => f.cabinetId))].filter((id) => !ibRacks.has(id)).map((id) => coil(id, 0.0055))
    const out = m.outside.map((points, i) => ({ id: `${ROUTER_ID}-out-${i}`, cabinetId: '', spineId: '', points, slack: [] }))
    const fiber = [...m.fiber, ...m.uplinks.map((u) => ({ ...u, cabinetId: '' })), ...out, ...fiberCoils]
    this.fiber = this.addCables('fiber', fiber, 0.0055, fiber.map((f) => f.spineId))
    this.ib = this.addCables('infiniband', [...m.ib.map((r, i) => ({ ...r, id: `${r.id}#${i}` })), ...[...ibRacks].map((id) => coil(id, 0.008))], 0.008, [])
    this.copper = this.addCables('copper', m.copper, 0.011, [])
  }

  private cableMesh(geometry: THREE.BufferGeometry) {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }))
    mesh.castShadow = mesh.receiveShadow = true
    return mesh
  }

  private addCables(layer: Layer3D, routes: { id: string; cabinetId: string; points: Vec3[]; slack?: number[]; curved?: boolean }[], radius: number, spineIds: string[]): CableMesh | null {
    if (!routes.length) return null
    const paths = routes.map((r) => {
      // A coil is a curve already, with no corners to round
      if (r.curved) return r.points.map((p) => new THREE.Vector3(...p))
      const hung = hang(r.points, r.slack, r.id)
      return roundCorners(hung.points, 0.07, 4, hung.added)
    })
    // Within a bundle, jackets differ by a few tenths of a millimetre
    const { geometry, ranges } = buildTubes(paths, (i) => radius * (0.88 + hash01(routes[i].id, 7) * 0.24))
    const mesh = this.cableMesh(geometry)
    this.layerGroups[layer].add(mesh)
    return { mesh, ranges, cabinetIds: routes.map((r) => r.cabinetId), spineIds, keys: routes.map((r) => r.id) }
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
    add('Routers: to the internet', [m.routers.reduce((a, p) => a + p.x, 0) / m.routers.length, DIM.rackH + 0.1, m.networkZ + 0.55], null, ROUTER_COLOR)
    if (m.spines.size) add('Spine switches', [[...m.spines.values()].reduce((a, p) => a + p.x, 0) / m.spines.size, DIM.rackH + 0.1, m.networkZ + 0.55], null)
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
    this.roofOff()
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
    const paint = (cable: CableMesh | null, base: string, colorOf?: (i: number) => string | undefined) => {
      if (!cable) return
      paintTubes(cable.mesh.geometry, cable.ranges, (i) => {
        const hit = !tracing || (cab ? cable.cabinetIds[i] === cab : spine === ROUTER_ID ? cable.keys[i].startsWith(ROUTER_ID) : cable.spineIds[i] === spine)
        const own = hit ? colorOf?.(i) : undefined
        out.set(hit ? own ?? base : '#4a5054')
        // Jackets from different batches differ a little; colors that carry meaning stay exact
        if (hit && !own) out.offsetHSL((hash01(cable.keys[i], 8) - 0.5) * 0.012, 0, (hash01(cable.keys[i], 9) - 0.5) * 0.07)
        return out
      })
    }
    paint(this.fiber, LAYER_COLORS.fiber, d.paint === 'jacket' ? undefined : (i) => {
      const f = this.fiber!
      if (d.paint === 'spine') return SPINE_PALETTE[(spineIndex.get(f.spineIds[i]) ?? 0) % SPINE_PALETTE.length]
      // The routers' own links carry no load figures
      if (!f.cabinetIds[i]) return undefined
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
        ...(this.layerShown('fiber') ? fiberOf(this.model, cab, spine) : []),
        ...(this.layerShown('infiniband') ? this.model.ib.filter((f) => f.cabinetId === cab) : []),
        ...(this.layerShown('copper') ? this.model.copper.filter((f) => f.cabinetId === cab) : []),
      ]
      if (routes.length) {
        const { geometry } = buildTubes(routes.map((r) => roundCorners(r.points, 0.07)), spine === ROUTER_ID ? 0.007 : 0.012)
        const hidden = new THREE.Mesh(geometry, this.mats.traceHidden)
        hidden.renderOrder = 1
        this.traceGroup.add(new THREE.Mesh(geometry, this.mats.trace), hidden)
      }
    }
    if (d?.layers.fiber && this.model && (d.selectedCabinetId || d.selectedSpineId)) {
      this.pulsePaths = fiberOf(this.model, d.selectedCabinetId, d.selectedSpineId)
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

  /** In Walk and Look up, the view turns toward the mouse without dragging, and keeps turning while it is near the left or right edge */
  setFollowCursor(on: boolean) {
    this.following = on
    this.followBase = null
  }

  private followCursor(dt: number) {
    const c = this.cursor
    if (!this.following || !this.walking || this.tween || this.down || !c) {
      this.followBase = null
      return
    }
    // The eye orbits a point just ahead of itself, so swinging that point turns the head
    const p = this.camera.position
    const now = new THREE.Spherical().setFromVector3(this.controls.target.clone().sub(p))
    const off = { theta: -c.x * FOLLOW_YAW, phi: c.y * FOLLOW_PITCH }
    // Taking over from a drag, a fly-to or a cursor that just came back never jumps the view
    if (!this.followBase) this.followBase = { theta: now.theta - off.theta, phi: now.phi - off.phi }
    const edge = Math.abs(c.x) - FOLLOW_EDGE
    if (edge > 0) this.followBase.theta -= Math.sign(c.x) * (edge / (1 - FOLLOW_EDGE)) * FOLLOW_EDGE_SPEED * dt
    const phi = THREE.MathUtils.clamp(this.followBase.phi + off.phi, 0.05, Math.PI - 0.05)
    const dTheta = THREE.MathUtils.euclideanModulo(this.followBase.theta + off.theta - now.theta + Math.PI, Math.PI * 2) - Math.PI
    if (Math.abs(dTheta) < 1e-5 && Math.abs(phi - now.phi) < 1e-5) return
    const k = 1 - Math.exp(-14 * dt)
    now.theta += dTheta * k
    now.phi += (phi - now.phi) * k
    this.controls.target.copy(p).add(new THREE.Vector3().setFromSpherical(now))
    this.dirty = true
  }

  private onPointerDown = (e: PointerEvent) => { this.down = { x: e.clientX, y: e.clientY } }
  private onPointerUp = (e: PointerEvent) => {
    const start = this.down
    this.down = null
    if (!start || this.flight || e.button !== 0 || Math.hypot(e.clientX - start.x, e.clientY - start.y) > 5) return
    const rect = this.renderer.domElement.getBoundingClientRect()
    const [x, y] = [e.clientX - rect.left, e.clientY - rect.top]
    const target = this.pick(x, y)
    const data = target?.userData as PickData | undefined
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
    this.selectedUnit = null
    if (data?.unit) {
      this.selectUnit(target!)
      return
    }
    if (data?.spineId) this.onSelectSpine(data.spineId)
    else if (data?.wallId) this.onSelectWall(data.wallId)
    else this.onSelectCabinet(data?.cabinetId ?? null)
  }
  private onPointerMove = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && !e.buttons) {
      this.cursor = { x: (e.offsetX / this.container.clientWidth) * 2 - 1, y: (e.offsetY / this.container.clientHeight) * 2 - 1 }
    }
    // Touch has no hover, and a drag is turning the camera
    if (e.pointerType === 'touch' || e.buttons) return
    if (this.placement?.kind === 'cabinet' || this.placement?.kind === 'row') this.setTile(this.pickTile(e.offsetX, e.offsetY))
    else this.setHover(this.pick(e.offsetX, e.offsetY))
  }
  private onPointerLeave = (e: PointerEvent) => {
    this.cursor = null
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
    if (this.selectedUnit) return this.selectedUnit
    const d = this.display
    return this.pickables.find(({ userData: u }) => (
      (!!d?.selectedCabinetId && u.cabinetId === d.selectedCabinetId && !u.unit)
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
    // In the Learning Hall the thing itself is the lesson, so it gets a thin frame and keeps its colors
    const unit = this.pickUnits
    this.outline(this.selectMarker, target, unit ? 0.008 : 0.035, unit ? [this.mats.marker] : [this.mats.marker, this.mats.markerHidden])
    if (unit) return
    this.tint(this.selectMarker, target, this.mats.markerFill)
    const pad = new THREE.Mesh(this.unitPlane, this.mats.markerFill)
    pad.rotation.x = -Math.PI / 2
    pad.position.set(target.position.x, 0.012, target.position.z)
    pad.scale.set(target.scale.x + 0.5, target.scale.z + 0.5, 1)
    this.selectMarker.add(pad)
    for (const id of this.display!.servedCabinetIds) {
      const rack = this.pickables.find((m) => m.userData.cabinetId === id && !m.userData.unit)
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
    const above = (m: THREE.Mesh | null | undefined) => m ? m.position.clone().setY(m.position.y + m.scale.y / 2 + 0.08) : null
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
      if (keep.has(key(t.m.input))) continue
      this.crowd.remove(t.m)
      t.person.dispose()
      this.techGroup.remove(t.group)
      t.tag.remove()
    }
    this.techs = this.techs.filter((t) => keep.has(key(t.m.input)))
    for (const input of list) {
      if (!this.techs.some((t) => t.m.input.id === input.id)) this.techs.push(this.makeTech(input))
    }
    this.dirty = true
  }

  /** Swings the camera round to a rack, spine or wall machine, looking at its front */
  focusOn(id: string) {
    const m = this.model
    if (!m) return
    this.selectedUnit = null
    const fan = this.input?.coolingUnits.find((u) => u.id === id && u.type === 'fan_tray')
    // Ceiling fans are seen from the rack they hang over
    const rack = m.racks.get(id) ?? (id === ROUTER_ID ? m.routers[0] : m.spines.get(id)) ?? m.ibRacks.get(id) ?? (fan && m.racks.get(nearestRack(m, fan) ?? ''))
    const unit = m.wall.find((u) => u.id === id)
    const at = rack ? { x: rack.x, z: rack.z, out: [0, rack.front] } : unit ? { x: unit.x, z: unit.z, out: [-Math.sign(unit.x) || 1, 0] } : null
    if (!at) return
    const [ox, oz] = at.out
    let pos: THREE.Vector3
    let target: THREE.Vector3
    if (this.walking) {
      // Standing in the aisle in front of it, at eye level
      pos = new THREE.Vector3(at.x + ox * 1.15, EYE_HEIGHT, at.z + oz * 1.15)
      target = pos.clone().add(new THREE.Vector3(-ox, -0.25, -oz).setLength(0.02))
    } else {
      // From the aisle in front, looking along the row so it sits among its neighbours. Any further out
      // and the racks across the aisle or the trays overhead would hide it
      const along = new THREE.Vector2(-oz, ox)
      if (along.x * at.x + along.y * at.z > 0) along.negate()
      target = new THREE.Vector3(at.x, 1.05, at.z)
      pos = new THREE.Vector3(at.x + ox * 1.05 + along.x * 2.8, 1.7, at.z + oz * 1.05 + along.y * 2.8)
    }
    this.tween = { t: 0, fromPos: this.camera.position.clone(), toPos: pos, fromTarget: this.controls.target.clone(), toTarget: target }
    this.controls.enabled = false
    this.dirty = true
  }

  /** Looks along the aisle at a rack from a few steps to the side, so whoever comes to work on it fits in the picture. `wide` steps back and looks up, for smoke and gas under the ceiling. */
  watch(id: string, side: 'front' | 'rear' = 'front', wide = false) {
    const m = this.model
    const rack = m?.racks.get(id) ?? m?.spines.get(id)
    if (!m || !rack) {
      this.showWall(id)
      return
    }
    this.selectedUnit = null
    const out = side === 'front' ? rack.front : -rack.front
    // Towards the middle of the row, where there is more room to stand
    const along = rack.x > (m.room.minX + m.room.maxX) / 2 ? -1 : 1
    const pos = new THREE.Vector3(rack.x + along * (wide ? 2.9 : 1.75), EYE_HEIGHT, rack.z + out * (DIM.rackD / 2 + (side === 'front' ? 1.25 : 0.9)))
    this.focus = new THREE.Vector3(rack.x, 1.15, rack.z + (rack.front * DIM.rackD) / 2)
    const target = new THREE.Vector3(rack.x, wide ? 1.95 : 1.15, rack.z + out * (DIM.rackD / 2 + 0.2))
    if (this.walking) target.sub(pos).setLength(0.02).add(pos)
    this.tween = { t: 0, fromPos: this.camera.position.clone(), toPos: pos, fromTarget: this.controls.target.clone(), toTarget: target }
    this.controls.enabled = false
    this.dirty = true
  }

  /** Outlines a device of this kind, near chest height if there is a choice, and steps up to it. False when the hall has none. */
  showUnit(kind: UnitKind): boolean {
    const target = this.unitToShow(kind)
    if (target) this.selectUnit(target)
    return !!target
  }
  private unitToShow(kind: UnitKind) {
    const off = (t: THREE.Mesh) => Math.abs(t.position.y - 1.25)
    return this.pickables.filter((t) => t.userData.unit === kind).reduce<THREE.Mesh | null>((best, t) => (!best || off(t) < off(best) - 0.01 ? t : best), null)
  }

  /** Everything that can be taken out of its place, and the rows of racks to walk around */
  private focus: THREE.Vector3 | undefined
  private plan() {
    const m = this.model!
    const turn = (front: number) => (front === 1 ? 0 : Math.PI)
    const ahead = ({ x, z, front }: RackPos, y: number, out = DIM.rackD / 2 - 0.038) => new THREE.Vector3(x, y, z + front * out)
    const units = this.pickables.flatMap(({ position: { x, y, z }, userData }) => {
      const { unit, front = 1 } = userData as PickData
      if (!unit || unit === 'aisle') return []
      return [{ kind: unit as string, face: ahead({ x, z, front: front as 1 | -1 }, y, unit === 'cdu' ? DIM.rackD / 2 : undefined), yaw: turn(front) }]
    })
    for (const [id, p] of m.racks) units.push({ kind: this.input!.cabinets.find((c) => c.id === id)!.podId ? 'gpu_rack' : 'rack', face: ahead(p, DIM.rackH / 2), yaw: turn(p.front) })
    for (const u of m.wall) {
      const inward = u.side === 'A' ? 1 : -1
      const { h, d } = WALL_STYLE[u.kind]
      units.push({ kind: u.kind, face: new THREE.Vector3(u.x + (inward * d) / 2, h / 2, u.z), yaw: (inward * Math.PI) / 2 })
    }
    for (const e of this.input ? enclosures(this.input) : []) units.push({ kind: 'aisle', face: new THREE.Vector3((e.x0 + e.x1) / 2, 0, e.z), yaw: 0 })
    // Racks, and the coolant units beside them
    const rows = new Map<number, { minX: number; maxX: number; minZ: number; maxZ: number }>()
    const cdus = this.pickables.filter((t) => t.userData.unit === 'cdu').map((t) => t.position)
    for (const { x, z } of [...m.racks.values(), ...m.routers, ...m.spines.values(), ...m.ibRacks.values(), ...cdus]) {
      const key = Math.round(z * 10)
      const row = rows.get(key) ?? { minX: Infinity, maxX: -Infinity, minZ: z - DIM.rackD / 2, maxZ: z + DIM.rackD / 2 }
      row.minX = Math.min(row.minX, x - DIM.rackW / 2)
      row.maxX = Math.max(row.maxX, x + DIM.rackW / 2)
      rows.set(key, row)
    }
    return { units, rows: [...rows.values()], room: m.room, focus: this.focus }
  }

  /** What a machine along the wall is, and the first one of a kind */
  wallKind(id: string): WallKind | undefined {
    return this.model?.wall.find((u) => u.id === id)?.kind
  }
  /** Steps back from a machine along the wall, into the nearest aisle, so all of it fits in view */
  showWall(id: string) {
    const m = this.model
    const unit = m?.wall.find((u) => u.id === id)
    if (!m || !unit) return
    this.selectedUnit = null
    const inward = -Math.sign(unit.x) || 1
    this.focus = new THREE.Vector3(unit.x + inward * 0.45, 1.15, unit.z)
    const middle = (m.room.minZ + m.room.maxZ) / 2
    const pos = new THREE.Vector3(unit.x + inward * 2.6, EYE_HEIGHT, unit.z + Math.sign(middle - unit.z) * DIM.rowPitch)
    const target = new THREE.Vector3(unit.x, 1.15, unit.z)
    if (this.walking) target.sub(pos).setLength(0.02).add(pos)
    this.tween = { t: 0, fromPos: this.camera.position.clone(), toPos: pos, fromTarget: this.controls.target.clone(), toTarget: target }
    this.controls.enabled = false
    this.dirty = true
  }
  firstWallUnit(kind: string): string | undefined {
    return this.model?.wall.find((u) => u.kind === kind)?.id
  }

  private selectUnit(target: THREE.Mesh) {
    const { unit, cabinetId, front = 1, stand } = target.userData as PickData
    this.selectedUnit = target
    const { x, y, z } = target.position
    this.focus = new THREE.Vector3(x, y, z + (front * DIM.rackD) / 2)
    // Stand in whichever aisle its front faces
    const pos = stand ? new THREE.Vector3(...stand) : new THREE.Vector3(x + front * 0.35, THREE.MathUtils.clamp(y + 0.3, 0.9, EYE_HEIGHT), z + front * 1.35)
    const target3 = stand ? new THREE.Vector3(x, EYE_HEIGHT - 0.1, z) : new THREE.Vector3(x, y, z + front * (DIM.rackD / 2))
    // Walking orbits a point just ahead of the eye
    if (this.walking) target3.sub(pos).setLength(0.02).add(pos)
    this.tween = { t: 0, fromPos: this.camera.position.clone(), toPos: pos, fromTarget: this.controls.target.clone(), toTarget: target3 }
    this.controls.enabled = false
    this.updateSelection()
    this.dirty = true
    this.onSelectUnit(unit!, cabinetId ?? null)
  }

  /** How far the camera still has to go */
  tripLength(): number {
    return this.tween ? this.camera.position.distanceTo(this.tween.toPos) : 0
  }
  /** Skips the trip and only takes the last step up to it, for when the view was covered meanwhile */
  settleIn() {
    const tw = this.tween
    if (!tw) return
    const back = tw.toTarget.clone().sub(tw.toPos).setY(0).setLength(-0.5)
    tw.fromPos.copy(tw.toPos).add(back)
    tw.fromTarget.copy(tw.toTarget).add(back)
    tw.t = 0
    this.camera.position.copy(tw.fromPos)
    this.controls.target.copy(tw.fromTarget)
    this.dirty = true
  }
  /** Draws once more and hands over the canvas, which can be copied until the browser next paints */
  redraw(): HTMLCanvasElement {
    if (this.fx) this.fx.render()
    else this.renderer.render(this.scene, this.camera)
    return this.renderer.domElement
  }

  /** Readies everything for its first frame while something else is on screen, so that flying in doesn't stutter */
  async warmUp() {
    const { camera } = this
    const [pos, turn] = [camera.position.clone(), camera.quaternion.clone()]
    const target = this.fx ? new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }) : null
    this.lightMaterials()
    this.renderer.setRenderTarget(target)
    const compiled = this.renderer.compileAsync(this.scene, camera).catch(() => {})
    this.renderer.setRenderTarget(null)
    await Promise.race([compiled, new Promise((done) => setTimeout(done, 2500))])
    target?.dispose()
    if (this.disposed || (this.flight ? this.flight.seen : this.active)) return
    // From up high, so that every picture on every machine is sent to the graphics card
    const room = this.model!.room
    camera.position.set((room.minX + room.maxX) / 2, 22, room.maxZ + 8)
    camera.lookAt((room.minX + room.maxX) / 2, 0, (room.minZ + room.maxZ) / 2)
    this.redraw()
    camera.position.copy(pos)
    camera.quaternion.copy(turn)
  }

  /** Lets the camera be flown in from another view, or out to it */
  get flyer() {
    const { container, renderer, camera, controls, labelRoot, tagRoot } = this
    const signs = [labelRoot, tagRoot]
    let end: { pos: THREE.Vector3; target: THREE.Vector3; fov: number } | null = null
    return {
      canvas: renderer.domElement,
      plan: () => this.plan(),
      redraw: () => this.redraw(),
      takeOff: () => {
        this.flight = { seen: false }
        controls.enabled = false
        for (const el of signs) el.style.visibility = 'hidden'
      },
      shot: () => {
        end ??= { pos: (this.tween?.toPos ?? camera.position).clone(), target: (this.tween?.toTarget ?? controls.target).clone(), fov: camera.fov }
        this.tween = null
        return end
      },
      fly: (shot: { pos: THREE.Vector3; target: THREE.Vector3; fov: number } | null) => {
        if (!this.flight) return
        this.flight.seen = !!shot
        if (!shot) return
        camera.position.copy(shot.pos)
        camera.fov = shot.fov
        camera.updateProjectionMatrix()
        controls.target.copy(shot.target)
        // Even light from above, the darker room once inside
        const mood = this.walking && shot.pos.y < DIM.ceilingY ? moodFor(this.preset) : 0
        if (mood !== this.moodTarget) this.moodTarget = mood
        this.roofOff()
        this.dirty = true
      },
      land: () => {
        this.flight = null
        controls.enabled = true
        if (end) {
          camera.position.copy(end.pos)
          controls.target.copy(end.target)
          // Sent somewhere else meanwhile: that trip starts here
          if (this.tween) {
            this.tween.fromPos.copy(end.pos)
            this.tween.fromTarget.copy(end.target)
          }
          camera.fov = this.tween ? (this.walking ? 68 : 45) : end.fov
          camera.updateProjectionMatrix()
        }
        this.moodTarget = moodFor(this.preset)
        this.roofOff()
        container.prepend(renderer.domElement)
        for (const el of signs) {
          el.style.visibility = ''
          el.animate([{ opacity: 0 }, {}], 400)
        }
        this.dirty = true
      },
    }
  }

  /** Lights and ceiling tiles would be in the way while the camera is above them */
  private roofOff() {
    this.ceilingGroup.visible = !this.display?.hideCeiling && !(this.flight && this.camera.position.y > DIM.ceilingY - 0.1)
  }

  /** While something covers the hall it stops drawing and ignores the keyboard */
  setActive(active: boolean) {
    this.active = active
    this.clearKeys()
    this.dirty = true
  }

  /** Staff stand still while the game is paused */
  setTimeStopped(stopped: boolean) {
    // Draw where everyone stopped, in case their last step fell between drawn frames
    if (stopped !== this.timeStopped) this.dirty = true
    this.timeStopped = stopped
  }

  /** Fires, faults and overheating shown in the hall; changing them does not rebuild it */
  setEvents(events: HallEvents) {
    this.effects.setEvents(events)
    this.events = events
    this.dirty = true
  }

  /** Where people are needed; a tech goes to each and works there until it is dealt with */
  setIncidents(calls: IncidentCall[]) { this.crowd.setIncidents(calls) }

  private makeTech(input: TechInput): Tech {
    const person = this.people.create(input)
    const { group } = person
    this.techGroup.add(group)
    // Ready to fade, which would otherwise need new shaders halfway through a flight
    if (this.pickUnits) this.fadeTechs(0)
    const tag = document.createElement('div')
    tag.style.cssText = `${TAG_STYLE};font-weight:normal;font-size:11px;background:rgba(12,16,19,.86);color:#f1f4f5;border-left:3px solid #${staffColor(input).toString(16).padStart(6, '0')}`
    this.tagRoot.prepend(tag)
    const tech: Tech = { m: this.crowd.add(input), group, person, tag }
    this.unlit = true
    this.showTech(tech, 0)
    this.labelTech(tech)
    // Settle into a standing pose at once, in case the game is paused
    for (let i = 0; i < 20; i++) person.pose(0.05, tech.m.pose, 0)
    return tech
  }

  /** Whoever stands where the camera is flying to work fades out of its way. In the sample hall only, which has one person at a time */
  private techsShown = 1
  private fadeTechs(dt: number) {
    const near = ({ group: { position: p } }: Tech) => Math.hypot(p.x - this.camera.position.x, p.z - this.camera.position.z) < 1.9
    const goal = this.flight && this.techs.some(near) ? 0 : 1
    if (dt && goal === this.techsShown) return
    this.techsShown = THREE.MathUtils.clamp(this.techsShown + Math.sign(goal - this.techsShown) * (dt / 0.5), 0, 1)
    this.dirty = true
    this.techGroup.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      for (const m of [o.material].flat() as THREE.Material[]) {
        m.userData.full ??= m.opacity
        m.transparent = true
        m.opacity = m.userData.full * this.techsShown
      }
    })
    this.techGroup.visible = this.techsShown > 0
  }

  private labelTech({ m, tag }: Tech) {
    // From above, full titles would bury the hall
    const title = this.walking || m.call ? `, ${m.input.title ?? ROLE_LABELS[m.input.role]}` : ''
    const others = m.huddle?.members.filter((o) => o !== m).map((o) => o.input.name.split(' ')[0]) ?? []
    const doing = m.path.length ? '' : m.huddle?.active ? `talking with ${others.join(' and ')}` : m.job?.doing ?? ''
    const job = m.call ? `: ${m.path.length ? `heading to ${m.call.place}` : `working on ${m.call.what} at ${m.call.place}`}` : this.walking && doing ? `: ${doing}` : ''
    const text = m.input.name + title + job
    if (tag.textContent !== text) tag.textContent = text
  }

  private showTech({ m, group, person }: Tech, dt: number) {
    group.position.set(m.pos[0], 0, m.pos[1])
    group.rotation.y = m.yaw
    if (dt) person.pose(dt, m.pose, m.stride, m.speed)
  }

  private updateTechs(dt: number) {
    if (!this.techs.length) return
    this.people.calm = this.calm.matches
    this.crowd.step(dt)
    for (const t of this.techs) this.showTech(t, dt)
    this.updateScreens()
    // They move every frame, so whichever frame is drawn shows them where they are
    this.stirred = true
  }

  /** Keeps the tablets and laptops showing the hall as it is: at most once a second, or at once for a callout */
  private updateScreens() {
    const input = this.input
    const now = this.crowd.clock
    const called = this.techs.some((t) => t.duty !== (t.m.call?.place ?? null))
    if (!input || (!called && now - this.screenAt < 1)) return
    const events = this.events
    const data: ScreenData = {
      racks: input.cabinets.map((c) => ({
        id: c.id, col: c.col, row: c.row, heat: c.heatLevel, on: c.powerStatus,
        kw: c.serverCount * 0.45 + (c.hasLeafSwitch ? 0.15 : 0),
      })),
      spines: input.spineSwitches.map((sp) => ({ id: sp.id, up: sp.powerStatus })),
      downLinks: events?.downLinks.length ?? 0,
      flapping: events?.flapping.length ?? 0,
      fire: events?.fire ?? null,
    }
    const key = JSON.stringify(data)
    this.screenAt = now
    const changed = key !== this.screenKey
    this.screenKey = key
    for (const t of this.techs) {
      const duty = t.m.call?.place ?? null
      if (!changed && t.duty === duty) continue
      t.duty = duty
      t.person.screen(data, duty)
    }
  }

  private move(dt: number) {
    if (!this.keys.size || !this.model || this.flight) return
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
    if (this.flight ? !this.flight.seen : !this.active) return
    if (this.drawnOnce && this.firstFrameMs === null) {
      this.firstFrameMs = performance.now() - this.bornAt
      const why = slowReason(usesSoftwareRenderer(this.renderer.getContext() as WebGL2RenderingContext), this.bornHidden ? 0 : this.firstFrameMs)
      if (why) this.onSlow(why)
    }
    this.move(dt)
    this.followCursor(dt)
    if (!this.timeStopped) this.updateTechs(dt)
    if (this.pickUnits && this.techs.length) this.fadeTechs(dt)
    this.updateDoors(dt)
    this.updateLights(dt)
    // Dimming zones redraw the pools ten times a second, which is smooth enough for a slow fade
    if (this.poolsStale && this.hallLight && time - this.poolsAt > 100) {
      this.hallLight.bake(this.lightSpots, this.lightLevels)
      this.poolsStale = false
      this.poolsAt = time
    }
    if (this.mood !== this.moodTarget) {
      const step = dt / 0.9
      this.mood = this.mood < this.moodTarget ? Math.min(this.moodTarget, this.mood + step) : Math.max(this.moodTarget, this.mood - step)
      this.applyMood(this.mood)
      this.dirty = true
    }
    if (this.effects.update(dt, this.camera)) this.stirred = true
    if (this.tween && !this.flight) {
      const tw = this.tween
      // Longer trips take a little longer, and every one starts as gently as it stops
      tw.t = Math.min(1, tw.t + dt / THREE.MathUtils.clamp(0.7 + tw.fromPos.distanceTo(tw.toPos) * 0.1, 0.8, 1.6))
      const e = tw.t * tw.t * (3 - 2 * tw.t)
      this.camera.position.lerpVectors(tw.fromPos, tw.toPos, e)
      this.controls.target.lerpVectors(tw.fromTarget, tw.toTarget, e)
      if (tw.t === 1) this.tween = null
      this.dirty = true
    }
    if (!this.tween && !this.flight) this.controls.enabled = true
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
      this.stirred = true
    }
    const step = Math.floor((time / 1000) * BLINK_RATE) % 600
    if (step !== this.blinkStep.value && !this.calm.matches) {
      this.blinkStep.value = step
      // A failed machine's lamp flashes once a second
      this.mats.alarm.color.set(step % BLINK_RATE < BLINK_RATE / 2 ? '#ff3b30' : '#4a0f0c')
      this.stirred = true
    }
    // Apart from the lights nothing moves in an idle hall, so only draw when something changed
    if (!this.dirty && !this.stirred) return
    const stir = this.dirty ? 'view' : 'life'
    if (!drawDue(stir, time - this.drawnAt, document.hasFocus())) return
    this.dirty = this.stirred = false
    this.drawnAt = time
    this.mirror.stale = mirrorDue(stir, time - this.mirrorAt)
    if (this.mirror.stale) this.mirrorAt = time
    this.lightMaterials()
    if (this.fx) this.fx.render()
    else this.renderer.render(this.scene, this.camera)
    this.drawnOnce = true
    this.placeLabels()
    this.placeTags()
  }
}

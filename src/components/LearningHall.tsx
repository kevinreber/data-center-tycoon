import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { ArrowLeft, ArrowRight, ChevronDown, ChevronRight, Check, ExternalLink, GraduationCap, Link2, Pause, Play, TriangleAlert, X } from 'lucide-react'
import { DataCenter3D } from '@/game3d/DataCenter3D'
import type { CameraPreset, Display3D, UnitKind } from '@/game3d/DataCenter3D'
import type { Input3D } from '@/game3d/layout'
import { followCursorOn, saveFollowCursor } from '@/game3d/followCursor'
import { learningHall } from '@/learn/hall'
import { BLOCK_PARTS, BLOCK_STEPS, CHIP_KEY, GPU_PARTS, GPU_STEPS, MACHINES, partName, placeName, STATIONS, TOPICS } from '@/learn/content'
import type { Flow, Machine, More, PartInfo, Place, Step, TopicId } from '@/learn/content'
import { NO_EVENTS } from '@/game3d/effects'
import { INCIDENTS } from '@/learn/incidents'
import { incidentsAbout, isIncident, journey, JOURNEYS, journeysAbout, whereName } from '@/learn/journeys'
import type { Gauge, Journey, Scene, Trouble } from '@/learn/journeys'
import type { Reading } from '@/learn/reading'
import { Exhibit3D } from '@/learn/Exhibit3D'
import type { ExhibitView } from '@/learn/Exhibit3D'
import { AIR, airState, INTAKE_C, SUPPLY_C } from '@/learn/airflow'
import type { AisleMode } from '@/learn/airflow'
import { wayBetween } from '@/learn/dive'
import { moveBetween, PATH, still, travel } from '@/learn/travel'
import { COOLANT_IN_C, FLOW, gpuState, THROTTLE_C } from '@/learn/thermal'
import { KEY } from '@/learn/round'
import { clearLink, linkTo, readLink, sceneAt, shareUrl, tourStep, writeLink, writeSpot } from '@/learn/links'
import type { At, Level } from '@/learn/links'
import { isLearnLink } from '@/learn/isLink'
import { CHIP_COLORS } from '@/learn/tile'
import { LAMPS } from '@/learn/block'
import { busyShare, MAX_GROUPS, QUARTERS, WAIT_TURNS } from '@/learn/warps'
import { TensorDemo } from './TensorDemo'

/** Goes to a place; `from` is what was being looked at, for the way back */
type Go = (place: Place, from: string | null) => void
/** Starts a walkthrough */
type Follow = (id: string, from: string | null) => void
/** What the hall panel is about, and which rack to trace cables from */
interface Pick { topic: TopicId; cabinetId?: string | null; spineId?: string; wallId?: string }

const chip = (active: boolean) => `rounded border px-2.5 py-1.5 font-mono text-xs transition-colors cursor-pointer ${
  active ? 'bg-neon-cyan/15 text-neon-cyan border-neon-cyan/40' : 'border-border text-foreground/80 hover:text-foreground hover:border-foreground/40'}`
const action = 'cursor-pointer rounded border border-neon-green/50 bg-neon-green/15 px-3 py-2 font-mono text-sm font-bold text-neon-green hover:bg-neon-green/25'

/** Canvas on one side, words on the other; stacked on narrow screens */
const SIDEBAR = 'h-[46%] shrink-0 overflow-y-auto border-t border-border bg-card p-4 md:h-auto md:border-l md:border-t-0'
/** The 3D view with its words beside it. Without words the view fills the space, as in a walkthrough, which has a sidebar of its own */
function Split({ canvas, controls, children }: { canvas: ReactNode; controls?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex h-full min-h-0 flex-col md:flex-row">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="relative min-h-0 flex-1 overflow-hidden bg-[#10161e]">{canvas}</div>
        {controls && <div className="shrink-0 border-t border-border bg-card px-4 py-2">{controls}</div>}
      </div>
      {children && <aside className={`${SIDEBAR} md:w-96`}>{children}</aside>}
    </div>
  )
}

function NoWebGL() {
  return <p className="absolute inset-0 flex items-center justify-center p-6 text-center font-mono text-sm text-foreground/80">This browser could not start WebGL, so the 3D models can't be shown. The text still works.</p>
}

function OutsideLinks({ read }: { read: Reading[] }) {
  return read.map(({ title, site, url }) => (
    <li key={url}>
      <a href={url} target="_blank" rel="noopener noreferrer" className="flex items-start gap-2 px-2.5 py-1 text-sm text-foreground/90 hover:text-neon-cyan">
        <ExternalLink className="mt-0.5 size-3.5 shrink-0 text-foreground/60" aria-hidden="true" />
        <span><span className="underline decoration-foreground/40 underline-offset-2">{title}</span><span className="block text-xs text-foreground/70">{site}<span className="sr-only">, opens in a new tab</span></span></span>
      </a>
    </li>
  ))
}

/** Walkthroughs to start from here */
function SeeItWork({ journeys, from, onFollow, title = 'See it work' }: { journeys: Journey[]; from: string | null; onFollow: Follow; title?: string }) {
  if (!journeys.length) return null
  const broken = isIncident(journeys[0])
  const Icon = broken ? TriangleAlert : Play
  return (
    <section className="mt-5" data-testid={broken ? 'incidents' : 'walkthroughs'}>
      <h3 className="text-sm font-bold text-foreground">{title}</h3>
      <ul className="mt-2 space-y-1.5">
        {journeys.map((j) => (
          <li key={j.id}>
            <button type="button" onClick={() => onFollow(j.id, from)} className={`flex w-full cursor-pointer items-start gap-2 rounded border px-2.5 py-2 text-left text-sm ${broken ? 'border-neon-orange/40 hover:bg-neon-orange/10' : 'border-neon-green/40 hover:bg-neon-green/10'}`}>
              <Icon className={`mt-0.5 size-3.5 shrink-0 ${broken ? 'text-neon-orange' : 'text-neon-green'}`} aria-hidden="true" />
              <span><span className="font-bold text-foreground">{j.title}</span><span className="block text-xs leading-relaxed text-foreground/70">{j.blurb}</span></span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Incidents this machine or place is part of */
function WhenItBreaks({ about, from, onFollow }: { about: string; from: string | null; onFollow: Follow }) {
  return <SeeItWork journeys={incidentsAbout(about)} from={from} onFollow={onFollow} title="When things go wrong" />
}

/** Where to go next: related things in this hall, and pages elsewhere that go further */
function KeepLearning({ more, from, onGo }: { more: More; from: string; onGo: Go }) {
  return (
    <section className="mt-5 border-t border-border pt-4" data-testid="keep-learning">
      <h3 className="text-sm font-bold text-foreground">Keep learning</h3>
      <ul className="mt-2 space-y-1.5">
        {more.see.map((place) => (
          <li key={place}>
            <button type="button" onClick={() => onGo(place, from)} className="flex w-full cursor-pointer items-center gap-2 rounded border border-border px-2.5 py-1.5 text-left text-sm text-foreground/90 hover:border-neon-cyan/50 hover:text-neon-cyan">
              <ArrowRight className="size-3.5 shrink-0 text-neon-cyan" aria-hidden="true" />{placeName(place)}
            </button>
          </li>
        ))}
        <OutsideLinks read={more.read} />
      </ul>
    </section>
  )
}

/** What opens up from each hall card */
const OPENS: Partial<Record<TopicId, Machine[]>> = {
  gpu: ['server'], gpu_rack: ['server', 'team'], ib: ['ib', 'team'], rack: ['rack'], server: ['node', 'rack'], storage: ['node', 'rack'], leaf: ['switch', 'rack'], spine: ['switch'], router: ['router', 'internet'],
  cdu: ['cdu'], crah: ['crah'], crac: ['crac'], chiller: ['chiller'], aisle: ['aisle'], pdu: ['backup'],
}
/** A machine's name inside a sentence. Abbreviations and names like InfiniBand keep their capitals */
const inline = (id: Machine) => MACHINES[id].label.replace(/^[A-Z](?=[a-z]+\b)/, (c) => c.toLowerCase())

const OPEN_UP: Machine[] = ['internet', 'server', 'gpu', 'team', 'rack', 'node', 'switch', 'ib', 'router', 'aisle', 'cdu', 'crah', 'crac', 'chiller', 'backup']

function arriveInHall(scene: DataCenter3D, host: HTMLElement, ready: Promise<unknown> = Promise.resolve()) {
  travel.arrive({ host, ready, snapshot: () => still(scene.redraw()), flyer: scene.flyer })
}

/** `jump` is a request to go and look at one thing; a new object means go again */
function Hall({ active, soon, jump, bare, caption, trouble, onGo, onFollow }: { active: boolean; /** The walkthrough is about to fly in here, or through here */ soon: boolean; jump: { topic: TopicId | null } | null; /** What has gone wrong out here, during an incident */ trouble: Trouble | null; /** Leaves out the hall's own words, during a walkthrough */ bare: boolean; caption: ReactNode; onGo: Go; onFollow: Follow }) {
  const host = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<DataCenter3D | null>(null)
  const [failed, setFailed] = useState(false)
  const [pick, setPick] = useState<Pick | null>(null)
  const [camera, setCamera] = useState<CameraPreset>('walk')
  const [follow, setFollow] = useState(followCursorOn)
  const [input] = useState(learningHall)

  /** Which racks and machines the hall was last built without */
  const built = useRef('')
  useEffect(() => {
    let scene: DataCenter3D
    try {
      scene = new DataCenter3D(host.current!)
    } catch {
      setFailed(true) // eslint-disable-line react-hooks/set-state-in-effect
      return
    }
    scene.pickUnits = true
    scene.onSelectUnit = (unit: UnitKind, cabinetId) => setPick({ topic: unit, cabinetId })
    scene.onSelectSpine = (spineId) => setPick({ topic: 'spine', spineId })
    scene.onSelectWall = (wallId) => {
      const kind = scene.wallKind(wallId)
      if (!kind) return
      scene.showWall(wallId)
      setPick({ topic: kind, wallId })
    }
    scene.onSelectCabinet = (cabinetId) => {
      const gpu = input.cabinets.find((c) => c.id === cabinetId)?.podId
      setPick(cabinetId ? { topic: gpu ? 'gpu_rack' : 'rack', cabinetId } : null)
    }
    scene.setWorld(input)
    built.current = ''
    scene.setCamera('walk', false)
    sceneRef.current = scene
    if (import.meta.env.DEV) (window as unknown as { __learn3d?: DataCenter3D }).__learn3d = scene
    return () => {
      sceneRef.current = null
      scene.dispose()
    }
  }, [input])

  useEffect(() => {
    const display: Display3D = {
      layers: { fiber: true, infiniband: true, copper: true, power: true, cooling: true },
      paint: 'jacket', labels: true, ghostRacks: false, hideCeiling: camera === 'overview', freeSlots: false, heatMap: false,
      selectedCabinetId: pick?.cabinetId ?? null, selectedSpineId: pick?.spineId ?? null, selectedWallId: pick?.wallId ?? null, servedCabinetIds: [],
    }
    sceneRef.current?.setDisplay(display)
  }, [pick, camera])
  useEffect(() => { sceneRef.current?.setFollowCursor(follow) }, [follow])
  /** Settles once flying in would not stutter */
  const warm = useRef<Promise<unknown> | null>(null)
  useEffect(() => {
    if (!soon || warm.current) return
    // What is on screen gets to settle first
    const t = setTimeout(() => { warm.current ??= sceneRef.current?.warmUp() ?? null }, 1200)
    return () => clearTimeout(t)
  }, [soon])
  useEffect(() => {
    travel.hall = () => {
      const scene = sceneRef.current
      return scene && { flyer: scene.flyer, ready: (warm.current ??= scene.warmUp()) }
    }
    return () => { travel.hall = null }
  }, [])
  useEffect(() => {
    const scene = sceneRef.current
    scene?.setActive(active)
    if (!active) return
    if (scene) arriveInHall(scene, host.current!, travel.diving ? (warm.current ??= scene.warmUp()) : undefined)
    else travel.clear()
  }, [active])

  const choose = (preset: CameraPreset) => {
    setCamera(preset)
    sceneRef.current?.setCamera(preset)
  }
  const placed = useRef(false)
  /** Coming from a machine, the picture of it still covers the hall. A long way across the hall would
   *  go straight through the racks, so that is covered too */
  const travelThere = (scene: DataCenter3D, first: boolean) => {
    // Flying in from above ends there
    if (travel.aiming) return
    const cutIn = travel.diving
    if (!cutIn && (travel.move || first)) scene.settleIn()
    else if (cutIn || (camera === 'walk' && scene.tripLength() > 3)) {
      travel.leave(host.current!.parentElement, 'hop', 'hall', 'hall')
      scene.settleIn()
      arriveInHall(scene, host.current!)
    }
  }
  const goTo = (id: TopicId) => {
    const scene = sceneRef.current
    // Opened from a link, the hall starts at the right spot instead of traveling there from the door
    const first = !placed.current
    placed.current = true
    if (!scene) {
      setPick({ topic: id })
      return
    }
    if (!scene.showUnit(id as UnitKind)) {
      const wall = scene.firstWallUnit(id)
      const rack = input.cabinets.find((c) => (id === 'gpu_rack' ? c.podId : id === 'rack' && !c.podId))
      if (wall) scene.showWall(wall)
      if (wall) setPick({ topic: id, wallId: wall })
      // A rack that is already picked stays the one
      else if (rack && pick?.topic !== id) {
        scene.focusOn(rack.id)
        setPick({ topic: id, cabinetId: rack.id })
      } else return
    }
    travelThere(scene, first)
  }
  const goRef = useRef(goTo)
  useEffect(() => { goRef.current = goTo })
  // An incident has its own spot to stand
  useEffect(() => {
    if (jump?.topic) goRef.current(jump.topic)
    else if (jump) setPick(null) // eslint-disable-line react-hooks/set-state-in-effect
  }, [jump])
  useEffect(() => { if (active && !bare) writeSpot('hall', pick?.topic ?? null) }, [active, bare, pick])

  const act = (t: Trouble | null) => {
    const scene = sceneRef.current
    if (!scene) return
    const off = (id: string) => t?.dark === 'all' || !!t?.dark?.includes(id)
    const works = (id: string) => !t?.down?.includes(id)
    const world: Input3D = t ? {
      ...input, suppression: 'gas_suppression',
      cabinets: input.cabinets.map((c) => (off(c.id) ? { ...c, powerStatus: false } : c)),
      spineSwitches: input.spineSwitches.map((x) => ({ ...x, powerStatus: works(x.id) && t.dark !== 'all' })),
      ibSwitches: input.ibSwitches.map((x) => ({ ...x, operational: t.dark !== 'all' })),
      coolingUnits: input.coolingUnits.map((u) => ({ ...u, operational: works(u.id) && t.dark !== 'all' })),
      chillerPlants: input.chillerPlants.map((u) => ({ ...u, operational: works(u.id) && t.dark !== 'all' })),
    } : input
    // Building the hall again takes a moment, so only when what is standing or running has changed
    const key = t ? JSON.stringify([t.dark ?? [], t.down ?? []]) : ''
    if (key !== built.current) scene.setWorld(world)
    built.current = key
    // From nothing, so that the alarm and the gas start over
    scene.setEvents(NO_EVENTS)
    if (t) {
      scene.setEvents({
        fire: t.fire ?? null, suppression: t.gas ? 'gas_suppression' : 'none', faults: t.faults ?? [], hot: t.hot ?? [],
        downLinks: [], flapping: t.flapping ?? [],
      })
    }
    const who = t?.who
    const rack = [...input.cabinets, ...input.coolingUnits].find((c) => c.id === t?.watch)
    scene.setTechs(who ? [{ id: who.name, name: who.name, role: who.role }] : [])
    // A new id each time, or nobody would come when a step is played again
    calls.current++
    scene.setIncidents(who && t && rack ? [{ id: `${who.what}-${calls.current}`, target: t.watch, tile: { col: rack.col, row: rack.row }, place: t.watch, what: who.what, role: who.role, exact: true }] : [])
    if (!t) return
    setPick(null)
    setCamera('walk')
    scene.setCamera('walk', false)
    scene.watch(t.watch, t.from, !!t.fire)
    const first = !placed.current
    placed.current = true
    travelThere(scene, first)
  }
  const calls = useRef(0)
  const actRef = useRef(act)
  useEffect(() => { actRef.current = act })
  const troubled = useRef(false)
  useEffect(() => {
    if (!trouble && !troubled.current) return
    troubled.current = !!trouble
    // On the way out, the hall stays as it was until it is out of sight
    if (!trouble && travel.diving) {
      travel.settled(() => { if (!troubled.current) actRef.current(null) })
      return
    }
    actRef.current(trouble)
    // The gas has done its work
    if (!trouble?.gas) return
    const out = setTimeout(() => sceneRef.current?.setEvents({ ...NO_EVENTS, faults: trouble.faults ?? [] }), 9000)
    return () => clearTimeout(out)
  }, [trouble])
  const topic = pick && TOPICS[pick.topic]

  return (
    <Split canvas={
      <>
        <div ref={host} className="absolute inset-0" data-testid="learning-hall-3d" />
        {failed && <NoWebGL />}
        {caption}
        <div className="absolute left-3 top-3 z-10 flex gap-1 rounded-md bg-card/95 p-1">
          <button type="button" aria-pressed={camera === 'walk'} onClick={() => choose('walk')} className={chip(camera === 'walk')}>Walk</button>
          <button type="button" aria-pressed={camera === 'overview'} onClick={() => choose('overview')} className={chip(camera === 'overview')}>Overview</button>
          {camera === 'walk' && <button type="button" aria-pressed={follow} onClick={() => { saveFollowCursor(!follow); setFollow(!follow) }} className={`pointer-coarse:hidden ${chip(follow)}`}>Follow cursor</button>}
        </div>
      </>
    }>
      {bare ? null : <>
      {topic ? (
        <div data-testid="topic-card">
          <h2 className="text-lg font-bold text-foreground">{topic.title}</h2>
          <p className="mt-2 text-sm leading-relaxed text-foreground/90">{topic.what}</p>
          {OPENS[pick.topic] && <div className="mt-3 flex flex-wrap gap-2">{OPENS[pick.topic]!.map((id, i) => <button key={id} type="button" onClick={() => onGo(`${id}:`, null)} className={i ? chip(false) : action}>{id === 'aisle' ? 'Compare hot and cold' : `Open the ${inline(id)}`}</button>)}</div>}
          <h3 className="mt-4 text-sm font-bold text-neon-cyan">How it connects</h3>
          <p className="mt-1 text-sm leading-relaxed text-foreground/90">{topic.connects}</p>
          <h3 className="mt-4 text-sm font-bold text-neon-yellow">In the game</h3>
          <p className="mt-1 text-sm leading-relaxed text-foreground/90">{topic.inGame}</p>
          <SeeItWork journeys={journeysAbout(`hall:${pick.topic}`)} from={pick.topic} onFollow={onFollow} />
          <WhenItBreaks about={`hall:${pick.topic}`} from={pick.topic} onFollow={onFollow} />
          {topic.more && <KeepLearning more={topic.more} from={pick.topic} onGo={onGo} />}
        </div>
      ) : (
        <div>
          <h2 className="text-lg font-bold text-foreground">Walk around and click things</h2>
          <p className="mt-2 text-sm leading-relaxed text-foreground/90">
            Every rack, server, switch and machine here explains itself. <span className="pointer-coarse:hidden">Use WASD or the arrow keys to walk{follow ? ', and move the mouse to look.' : ', and drag to look.'}</span>
          </p>
          <p className="mt-2 text-sm leading-relaxed text-foreground/90">Start with the GPU server. You can open it, take one of its GPUs apart, then go inside the chip.</p>
          <button type="button" onClick={() => goTo('gpu')} className={`mt-3 ${action}`}>Take me to the GPU server</button>
        </div>
      )}
      <h3 className="mt-6 text-sm font-bold text-foreground">Go to</h3>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {STATIONS.map(({ id, label }) => <button key={id} type="button" aria-pressed={pick?.topic === id} onClick={() => goTo(id)} className={chip(pick?.topic === id)}>{label}</button>)}
      </div>
      <h3 className="mt-5 text-sm font-bold text-foreground">Open up</h3>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {OPEN_UP.map((id) => <button key={id} type="button" onClick={() => onGo(`${id}:`, null)} className={chip(false)}>{MACHINES[id].label}</button>)}
      </div>
      {!topic && <SeeItWork journeys={JOURNEYS} from={null} onFollow={onFollow} title="Follow a job from end to end" />}
      {!topic && <SeeItWork journeys={INCIDENTS} from={null} onFollow={onFollow} title="When things go wrong" />}
      </>}
    </Split>
  )
}

/** `look` points the camera, again whenever `aim` changes */
function useExhibit(id: Machine, parts: PartInfo[], view: ExhibitView, onSelect: (id: string | null) => void, look: (scene: Exhibit3D) => void, aim: unknown) {
  const host = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<Exhibit3D | null>(null)
  const [failed, setFailed] = useState(false)
  const latest = useRef({ view, onSelect, look })
  useEffect(() => {
    latest.current = { view, onSelect, look }
    sceneRef.current?.setView(view)
  })
  useEffect(() => {
    let scene: Exhibit3D | null = null
    let left = false
    void travel.begun().then(() => {
      if (left) return
      try {
        scene = new Exhibit3D(host.current!, id, parts)
      } catch {
        setFailed(true)
        travel.clear()
        return
      }
      sceneRef.current = scene
      scene.onSelect = (part) => latest.current.onSelect(part)
      scene.setView(latest.current.view)
      latest.current.look(scene)
      travel.arrive(scene)
      if (import.meta.env.DEV) (window as unknown as { __exhibit3d?: Exhibit3D }).__exhibit3d = scene
    })
    return () => {
      left = true
      sceneRef.current = null
      scene?.dispose()
    }
  }, [id, parts])
  useEffect(() => { if (sceneRef.current) latest.current.look(sceneRef.current) }, [aim])
  return { host, failed }
}

function PartList({ parts, selected, onSelect, onGo }: { parts: PartInfo[]; selected: string | null; onSelect: (id: string | null) => void; onGo: Go }) {
  return (
    <ol className="mt-2 divide-y divide-border border-y border-border">
      {parts.map((p, i) => (
        <li key={p.id}>
          <button type="button" aria-expanded={selected === p.id} onClick={() => onSelect(selected === p.id ? null : p.id)}
            className={`flex w-full cursor-pointer items-baseline gap-2 py-2 text-left text-sm ${selected === p.id ? 'text-neon-cyan' : 'text-foreground/90 hover:text-foreground'}`}>
            <span className="w-5 shrink-0 text-right text-xs tabular-nums text-foreground/60">{i + 1}</span>
            <span className="font-bold">{p.name}</span>
            <span className="ml-auto text-right text-xs text-foreground/70">{p.fact}</span>
          </button>
          {selected === p.id && (
            <div className="pb-4 pl-7 text-sm leading-relaxed text-foreground/90">
              <p>{p.text}</p>
              <p className="mt-2"><span className="font-bold text-neon-yellow">Look closer. </span>{p.look}</p>
              {p.more && <KeepLearning more={p.more} from={p.id} onGo={onGo} />}
            </div>
          )}
        </li>
      ))}
    </ol>
  )
}

function Slider({ label, value, shown, min = 0, max = 1, step = 0.01, onChange }: { label: string; value: number; shown: string; min?: number; max?: number; step?: number; onChange: (v: number) => void }) {
  return (
    <label className="block text-xs text-foreground/90">
      <span className="flex flex-wrap justify-between gap-x-3 whitespace-nowrap"><span>{label}</span><span className="tabular-nums">{shown}</span></span>
      <input type="range" min={min} max={max} step={step} value={value} aria-valuetext={shown} onChange={(e) => onChange(Number(e.target.value))} className="mt-1 w-full cursor-pointer accent-neon-cyan" />
    </label>
  )
}

const percent = (n: number) => `${Math.round(n * 100)}%`

interface MachineText {
  title: string
  intro: string
  note: string
  explode: number
  /** What steps aside to show a part */
  hides: (part: string) => string[]
  /** Parts that only show once the machine is pulled apart */
  slides?: string[]
  /** What always moves through it. A machine with flows gets a slider for how hard it works */
  flows?: Flow[]
  /** Stages it goes through over and over, with how long each is shown */
  loop?: { label: string; flows: Flow[]; seconds: number }[]
  /** What the colors of the moving dots mean */
  key?: [string, string][]
  /** Machines to open from here */
  next?: [Machine, string][]
}
const HOT = '#ff7a4d'
const COLD = '#58b4ff'
const BACK = '#c6f06a'
/** The lower deck of the GPU server sits under these, so they step aside when you look at something down there */
const UPPER_DECK = ['lid', 'gpus', 'nvswitch', 'coolant', 'psus', 'fans']
const LOWER_DECK = ['cpus', 'memory', 'nics', 'ethernet', 'drives']
const lidOff = (part: string) => (part === 'lid' ? [] : ['lid'])
const MACHINE_TEXT: Record<Exclude<Machine, 'gpu' | 'block' | 'aisle'>, MachineText> = {
  internet: {
    title: 'From home to the data center', explode: 0, hides: () => [], flows: ['question', 'traffic'], next: [['router', 'Go in at the front door']],
    key: [['#ffd9a0', 'Your question'], ['#aebcc4', 'Everyone else']],
    intro: 'The way a question takes from a laptop at home to the building this Learning Hall is about. Click a part to move in on it.',
    note: 'A model landscape, not to scale. Real cables are buried, real routes pass more stops than this, and the light is slowed down so you can follow it.',
  },
  team: {
    title: 'A team of GPUs', explode: 0, hides: () => [], next: [['server', 'Open one server'], ['ib', 'Open an InfiniBand switch']],
    key: [KEY.model, KEY.own, KEY.server, KEY.everyone],
    loop: [
      { label: 'Examples are dealt out', flows: ['deal'], seconds: 4 }, { label: 'Each GPU learns on its own', flows: ['learn'], seconds: 4.5 },
      { label: 'Add up inside each server', flows: ['nvlink'], seconds: 5.5 }, { label: 'Add up between servers', flows: ['rails'], seconds: 5.5 },
      { label: 'Everyone makes the same change', flows: ['apply'], seconds: 5 },
    ],
    intro: 'Four GPU servers seen from above, training one model together. It goes round and round while you look. Click a part to move in on it.',
    note: 'A diagram, not to scale, and slowed down a lot. A real round takes from a fraction of a second to several seconds, and the adding up happens in many small pieces at once.',
  },
  server: {
    title: 'Inside a GPU server', explode: 0.75, next: [['gpu', 'Take a GPU apart']],
    intro: 'Two computers in one box. Below is an ordinary server with CPUs, memory and drives. Above it sit eight GPUs that do the heavy math. The whole machine can draw 10.2 kW. Click a part to move in on it.',
    note: "Based on NVIDIA's DGX H100, shown with liquid cooling. The layout is simplified.",
    hides: (part) => (part === 'lid' ? [] : LOWER_DECK.includes(part) ? UPPER_DECK : ['lid', ...(part === 'coolant' ? [] : ['coolant'])]),
  },
  node: {
    title: 'Inside an ordinary server', explode: 0.7, hides: lidOff,
    intro: 'The machine most data centers are full of. It runs websites, databases and apps. Air comes in at the front through the drives, passes the CPUs, and leaves at the back. Click a part to move in on it.',
    note: 'A typical 2U server with two CPUs, not one particular product. The layout is simplified.',
  },
  switch: {
    title: 'Inside a switch', explode: 0.7, hides: lidOff,
    intro: 'It joins machines into one network. Most of the box exists to serve a single large chip. Leaf and spine switches both look much like this inside. Click a part to move in on it.',
    note: 'A typical 1U switch with 32 ports of 400 Gb/s. The layout is simplified. InfiniBand switches look similar but behave differently.', next: [['ib', 'Compare an InfiniBand switch']],
  },
  ib: {
    title: 'Inside an InfiniBand switch', explode: 0.7, hides: (part) => (part === 'lid' ? [] : ['chip', 'buffers', 'adder'].includes(part) ? ['lid', 'cooler'] : ['lid']), next: [['switch', 'Compare an ordinary switch'], ['team', 'See it at work']],
    intro: 'It joins GPUs in different servers so they can train one model together. It is built like an ordinary switch, but it never drops data for lack of space, and it can add numbers up on the way. Click a part to move in on it.',
    note: "Based on NVIDIA's QM9700. The layout is simplified, and the inside of the chip is a drawing of what it does, not its real floor plan.",
  },
  router: {
    title: 'Inside a router', explode: 1, hides: () => [],
    intro: 'It joins whole networks together, and it is where this building meets the internet. A big one is a frame full of cards that can be swapped one at a time. Click a part to move in on it.',
    note: 'A simplified, generic design. In the hall and in the 3D view of your game, these stand in racks beside the spine switches.',
  },
  rack: {
    title: 'Inside a server rack', explode: 0, slides: ['server'], hides: () => [], next: [['node', 'Open a server'], ['switch', 'Open the switch']],
    intro: 'Fourteen servers, the switch that joins them, and two power strips. This is the back, where all the cables are. Drag to walk around it, or pull it apart to slide a server out at the front.',
    note: 'A typical 42U rack, drawn to scale. In the game a cabinet holds four larger servers and one leaf switch.',
  },
  cdu: {
    title: 'Inside a coolant unit', explode: 0.6, hides: (part) => (part === 'controls' ? [] : ['controls']), flows: ['coolant', 'facility'],
    key: [['#ff6b4a', 'Warm from the servers'], ['#4aa8ff', 'Cool, back to the servers'], ['#5ff0d0', 'Building water in'], [BACK, 'Building water out']],
    intro: 'It keeps two loops of liquid apart and lets heat cross between them. One loop runs through the GPU servers and the other goes to the chiller. Click a part to move in on it.',
    note: 'A typical unit, not one product. The pipework is simplified.',
  },
  crah: {
    title: 'Inside an air handler', explode: 0.25, hides: () => [], flows: ['air', 'facility'],
    key: [[HOT, 'Hot air from the hall'], [COLD, 'Cold air and cold water'], [BACK, 'Warmer water to the chiller']],
    intro: 'Also called a CRAH. Fans pull hot air down through a coil of cold water and push it out under the floor. It cannot make cold by itself, so it depends on a chiller.',
    note: 'A typical unit that blows down into a raised floor. Some newer halls have no raised floor and blow the air in from the side.',
  },
  crac: {
    title: 'Inside an air conditioner', explode: 0.25, hides: () => [], flows: ['air', 'refrigerant', 'outside'],
    key: [[HOT, 'Hot air and hot gas'], ['#ffc04a', 'Warm liquid'], [COLD, 'Cold']],
    intro: 'Also called a CRAC. It works like the air conditioner in a home, only much larger. It makes its own cold with a refrigerant and needs no chiller, which suits smaller halls.',
    note: 'A typical unit with its condenser outdoors. The pipework is simplified.',
  },
  chiller: {
    title: 'Inside a chiller', explode: 0.15, hides: () => [], flows: ['refrigerant', 'facility', 'outside'],
    key: [[BACK, 'Warm water from the hall'], [COLD, 'Cold'], [HOT, 'Hot gas and warm air']],
    intro: 'It makes the cold water for the air handlers and the coolant units. A refrigerant goes round in a loop: it soaks up heat from the water, gets squeezed, and lets the heat go outside.',
    note: 'A typical air-cooled chiller, not one product. Only one of the two refrigerant circuits is drawn.',
  },
  backup: {
    title: 'Backup power', explode: 0, hides: () => [], flows: ['utility', 'charge', 'output'],
    key: [['#ffd166', 'From the grid'], ['#5dffa8', 'Filling the batteries'], ['#7fe0ff', 'Clean power to the hall']],
    intro: 'What stands between the electricity company and the hall. When the grid fails, batteries take over at once and an engine follows some seconds later. Click a part to move in on it, or start the power cut below to see it work.',
    note: 'Not to scale, and one of each. In a real building these stand in separate rooms or outdoors, and important sites have two full sets.',
  },
}

/** What the colors of the moving dots mean */
function DotKey({ items }: { items: [string, string][] }) {
  return (
    <p className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-foreground/80">
      {items.map(([color, label]) => <span key={label} className="flex items-center gap-1.5"><span className="size-2.5 rounded-full" style={{ background: color }} aria-hidden="true" />{label}</span>)}
    </p>
  )
}

function MachineExhibit({ id, start, onGo, onFollow }: { id: keyof typeof MACHINE_TEXT; start: string | null; onGo: Go; onFollow: Follow }) {
  const { title, intro, note, hides, slides, flows, loop, key: colors, next, explode: apart } = MACHINE_TEXT[id]
  const { parts } = MACHINES[id]
  const [explode, setExplode] = useState(start && slides?.includes(start) ? 1 : apart)
  const [work, setWork] = useState(0.6)
  const [selected, setSelected] = useState(start)
  useEffect(() => writeSpot(id, selected), [id, selected])
  const [turn, setTurn] = useState(0)
  useEffect(() => {
    if (!loop) return
    const t = setTimeout(() => setTurn((turn + 1) % loop.length), loop[turn].seconds * 1000)
    return () => clearTimeout(t)
  }, [loop, turn])
  const choose = (part: string | null) => {
    setSelected(part)
    if (part && slides?.includes(part)) setExplode(1)
  }
  const { host, failed } = useExhibit(id, parts, { explode, selected, flows: loop?.[turn].flows ?? flows ?? [], speed: work, coolant: work, hidden: selected ? hides(selected) : [] }, choose,
    (scene) => (selected ? scene.lookAtParts([selected]) : scene.lookFrom('whole')), selected)
  return (
    <Split canvas={
      <>
        <div ref={host} className="absolute inset-0" data-testid={`${id}-exhibit`} />
        {failed && <NoWebGL />}
        {selected && <button type="button" onClick={() => setSelected(null)} className={`absolute left-3 top-3 z-10 bg-card/95 ${chip(false)}`}>Show the whole {inline(id)}</button>}
        {loop && <p className="pointer-events-none absolute bottom-3 left-3 z-10 rounded-md bg-card/90 px-3 py-2 text-sm text-foreground" data-testid="loop-stage">{loop[turn].label}</p>}
      </>
    } controls={
      <div className={`mx-auto grid items-end gap-3 sm:gap-5 ${flows ? 'max-w-xl grid-cols-2' : 'max-w-sm'}`}>
        <Slider label="Pull apart" value={explode} shown={percent(explode)} onChange={setExplode} />
        {flows && <Slider label="How hard it works" value={work} shown={percent(work)} onChange={setWork} />}
      </div>
    }>
      <h2 className="text-lg font-bold text-foreground">{title}</h2>
      <p className="mt-2 text-sm leading-relaxed text-foreground/90">{intro}</p>
      {colors && <DotKey items={colors} />}
      {next && <div className="mt-3 flex flex-wrap gap-2">{next.map(([to, words]) => <button key={to} type="button" onClick={() => onGo(`${to}:`, null)} className={action}>{words}</button>)}</div>}
      <SeeItWork journeys={journeysAbout(id)} from={selected} onFollow={onFollow} />
      <WhenItBreaks about={id} from={selected} onFollow={onFollow} />
      <h3 className="mt-5 text-sm font-bold text-foreground">Parts</h3>
      <PartList parts={parts} selected={selected} onSelect={choose} onGo={onGo} />
      <p className="mt-3 text-xs leading-relaxed text-foreground/70">{note}</p>
    </Split>
  )
}

const AISLE_MODES: Record<AisleMode, { label: string; hidden: string[]; flows: Flow[]; text: string }> = {
  open: { label: 'Open', hidden: ['cold', 'hot'], flows: ['supply', 'exhaust', 'recirc', 'bypass'], text: 'Hot air drifts over the racks and is breathed in again. Some cold air goes straight back without cooling anything.' },
  cold: { label: 'Cold contained', hidden: ['hot'], flows: ['supply', 'exhaust'], text: 'The cold aisle is closed in, so cold air can only leave through the servers. The rest of the hall gets hot.' },
  hot: { label: 'Hot contained', hidden: ['cold'], flows: ['supply', 'ducted'], text: 'The hot aisle is closed in, and hot air rises to the ceiling and back. The rest of the hall stays cool.' },
}

function AisleExhibit({ start, onGo, onFollow }: { start: string | null; onGo: Go; onFollow: Follow }) {
  const [mode, setMode] = useState<AisleMode>(start === 'cold' || start === 'hot' ? start : 'open')
  const [selected, setSelected] = useState(start)
  const [air, setAir] = useState(AIR.normal)
  const [supply, setSupply] = useState(SUPPLY_C.normal)
  const { hidden, flows, text } = AISLE_MODES[mode]
  // A closed aisle goes by the name of what closes it
  useEffect(() => writeSpot('aisle', selected ?? (mode === 'open' ? null : mode)), [selected, mode])
  const state = airState(mode, air, supply)
  const tooWarm = state.intakeC > INTAKE_C.max
  const tooCold = state.intakeC < INTAKE_C.min
  const choose = (id: string | null) => {
    setSelected(id)
    if (id === 'cold' || id === 'hot') setMode(id)
  }
  const { host, failed } = useExhibit('aisle', MACHINES.aisle.parts, { explode: 0, selected, flows, speed: air / AIR.max, coolant: 0, hidden }, choose,
    (scene) => (selected ? scene.lookAtParts([selected]) : scene.lookFrom('whole')), selected)
  return (
    <Split canvas={
      <>
        <div ref={host} className="absolute inset-0" data-testid="aisle-exhibit" />
        {failed && <NoWebGL />}
        <div role="group" aria-label="Containment" className="absolute left-3 top-3 z-10 flex gap-1 rounded-md bg-card/95 p-1">
          {(Object.keys(AISLE_MODES) as AisleMode[]).map((m) => <button key={m} type="button" aria-pressed={mode === m} onClick={() => { setMode(m); setSelected(null) }} className={chip(mode === m)}>{AISLE_MODES[m].label}</button>)}
        </div>
      </>
    } controls={
      <div className="mx-auto grid max-w-xl grid-cols-2 items-end gap-3 sm:gap-5">
        <Slider label="Cold air sent" value={air} min={AIR.min} max={AIR.max} shown={percent(air)} onChange={setAir} />
        <Slider label="Its temperature" value={supply} min={SUPPLY_C.min} max={SUPPLY_C.max} step={1} shown={`${supply} °C`} onChange={setSupply} />
      </div>
    }>
      <h2 className="text-lg font-bold text-foreground">Keeping hot and cold air apart</h2>
      <p className="mt-2 text-sm leading-relaxed text-foreground/90" role="status">{text}</p>
      <DotKey items={[[COLD, 'Cold air'], [HOT, 'Hot air']]} />
      <div className="mt-4 grid grid-cols-3 gap-2" data-testid="aisle-readouts">
        <Readout label="Into the servers" value={Math.round(state.intakeC).toString()} unit="°C" alert={tooWarm} />
        <Readout label="Where you walk" value={Math.round(state.roomC).toString()} unit="°C" />
        <Readout label="Fan power" value={Math.round(state.fanPower * 100).toString()} unit="%" />
      </div>
      <p className={`mt-2 text-xs leading-relaxed ${tooWarm ? 'text-neon-orange' : 'text-foreground/70'}`}>
        {tooWarm ? `Too warm: servers should get air between ${INTAKE_C.min} and ${INTAKE_C.max} °C. Send more air, or close an aisle.`
          : tooCold ? `Colder than it needs to be. Servers are fine with air between ${INTAKE_C.min} and ${INTAKE_C.max} °C, so this wastes energy.`
          : `Good: servers should get air between ${INTAKE_C.min} and ${INTAKE_C.max} °C.`}
      </p>
      <p className="mt-3 text-sm leading-relaxed text-foreground/90"><span className="font-bold text-neon-yellow">Try this. </span>Close an aisle, then turn the air down and its temperature up as far as you can while the servers stay in range. Open it again and see what happens.</p>
      <SeeItWork journeys={journeysAbout('aisle')} from={selected} onFollow={onFollow} />
      <WhenItBreaks about={'aisle'} from={selected} onFollow={onFollow} />
      <h3 className="mt-5 text-sm font-bold text-foreground">Parts</h3>
      <PartList parts={MACHINES.aisle.parts} selected={selected} onSelect={choose} onGo={onGo} />
      <p className="mt-3 text-xs leading-relaxed text-foreground/70">The temperatures come from a simple model, not a measurement. Only three rows are drawn. In a full hall every row has a partner on both sides.</p>
    </Split>
  )
}

function Readout({ label, value, unit, alert }: { label: string; value: string; unit: string; alert?: boolean }) {
  return (
    <div className="border-l-2 border-border pl-2">
      <p className={`text-lg tabular-nums ${alert ? 'text-neon-orange' : 'text-foreground'}`}>{value}<span className="ml-0.5 text-xs text-foreground/70">{unit}</span></p>
      <p className="text-xs text-foreground/70">{label}</p>
    </div>
  )
}

function StepNav({ steps, step, onStep, children }: { steps: Step[]; step: number; onStep: (n: number) => void; children?: ReactNode }) {
  const s = steps[step]
  return (
    <>
      <div className="flex items-center gap-1.5">
        <button type="button" disabled={step === 0} onClick={() => onStep(step - 1)} className={`${chip(false)} disabled:cursor-not-allowed disabled:opacity-40`}>Back</button>
        <div className="flex flex-1 justify-center gap-1">
          {steps.map((g, i) => (
            <button key={g.title} type="button" aria-label={`Step ${i + 1}: ${g.title}`} title={g.title} aria-current={i === step ? 'step' : undefined} onClick={() => onStep(i)}
              className={`size-6 cursor-pointer rounded text-xs tabular-nums ${i === step ? 'bg-neon-cyan text-background font-bold' : 'text-foreground/80 hover:bg-foreground/10'}`}>{i + 1}</button>
          ))}
        </div>
        <button type="button" disabled={step === steps.length - 1} onClick={() => onStep(step + 1)} className={`${chip(true)} disabled:cursor-not-allowed disabled:opacity-40`}>Next</button>
      </div>
      <div className="mt-4" data-testid="lesson-step">
        <p className="text-xs text-foreground/70">Step {step + 1} of {steps.length}</p>
        <h2 className="mt-1 text-lg font-bold text-foreground">{s.title}</h2>
        <p className="mt-2 text-sm leading-relaxed text-foreground/90">{s.text}</p>
        <p className="mt-2 text-sm font-bold leading-relaxed text-neon-yellow">{s.stat}</p>
        {children}
      </div>
    </>
  )
}

/** The step about a part, or the overview when no step is */
const stepFor = (steps: Step[], part: string | null) => Math.max(0, part ? steps.findIndex((s) => s.part === part) : 0)

/** A guided tour of one exhibit: the current step, how far apart it is, and the chosen part */
function useTour(level: 'gpu' | 'block', steps: Step[], start: string | null) {
  const linked = tourStep(level, start)
  const [step, setStep] = useState(() => linked ?? stepFor(steps, start))
  const [explode, setExplode] = useState(steps[step].explode)
  const [selected, setSelected] = useState<string | null>(linked === null && start ? start : steps[step].part)
  const spot = selected !== steps[step].part && selected ? selected : step ? `step-${step + 1}` : null
  useEffect(() => writeSpot(level, spot), [level, spot])
  const go = (n: number) => {
    setStep(n)
    setExplode(steps[n].explode)
    setSelected(steps[n].part)
  }
  return { step, s: steps[step], explode, setExplode, selected, setSelected, go }
}

function GpuExhibit({ start, onGo, onFollow }: { start: string | null; onGo: Go; onFollow: Follow }) {
  const { step, s, explode, setExplode, selected, setSelected, go } = useTour('gpu', GPU_STEPS, start)
  const [load, setLoad] = useState(0.8)
  const [flow, setFlow] = useState(FLOW.normal)
  const gpu = gpuState(load, flow)
  // The plate would cover the chip in the close-ups
  const hidden = s.view === 'die' || s.view === 'top' ? ['plate'] : []
  const { host, failed } = useExhibit('gpu', GPU_PARTS, { explode, selected, flows: s.flows, speed: gpu.speed, coolant: flow / FLOW.max, hidden }, setSelected,
    (scene) => scene.lookFrom(s.view), step)

  return (
    <Split canvas={
      <>
        <div ref={host} className="absolute inset-0" data-testid="gpu-exhibit" />
        {failed && <NoWebGL />}
      </>
    } controls={
        <div className="mx-auto grid max-w-2xl grid-cols-3 items-end gap-3 sm:gap-5">
          <Slider label="Pull apart" value={explode} shown={percent(explode)} onChange={setExplode} />
          <Slider label="Load" value={load} shown={percent(load)} onChange={setLoad} />
          <Slider label="Coolant" value={flow} min={FLOW.min} max={FLOW.max} shown={`${flow.toFixed(1)} L/min`} onChange={setFlow} />
        </div>
    }>
      <StepNav steps={GPU_STEPS} step={step} onStep={go}>
        {s.part === 'die' && (
          <>
            <button type="button" onClick={() => onGo('block:', null)} className={`mt-3 ${action}`}>Go inside one block</button>
            <ul className="mt-4 space-y-1.5 text-sm" data-testid="chip-key">
              {CHIP_KEY.map((k) => (
                <li key={k.name} className="flex items-baseline gap-2">
                  <span className="size-3 shrink-0 translate-y-0.5 rounded-sm" style={{ background: CHIP_COLORS[k.color] }} aria-hidden="true" />
                  <span><span className="font-bold text-foreground">{k.name}</span> <span className="text-foreground/80">{k.text}</span></span>
                </li>
              ))}
            </ul>
          </>
        )}
      </StepNav>
      <div className="mt-4 grid grid-cols-3 gap-2" data-testid="gpu-readouts">
        <Readout label="Power" value={Math.round(gpu.watts).toString()} unit="W" />
        <Readout label="Chip" value={Math.round(gpu.chipC).toString()} unit="°C" alert={gpu.throttled} />
        <Readout label="Coolant out" value={Math.round(gpu.coolantOutC).toString()} unit="°C" />
      </div>
      <p className={`mt-2 text-xs leading-relaxed ${gpu.throttled ? 'text-neon-orange' : 'text-foreground/70'}`} role="status">
        {gpu.throttled ? `Too hot: it has slowed itself to ${percent(gpu.speed)} to stay at ${THROTTLE_C} °C.` : `Coolant goes in at ${COOLANT_IN_C} °C. The chip would slow itself down at ${THROTTLE_C} °C.`}
      </p>
      <SeeItWork journeys={journeysAbout('gpu')} from={selected} onFollow={onFollow} />
      <WhenItBreaks about={'gpu'} from={selected} onFollow={onFollow} />
      <h3 className="mt-5 text-sm font-bold text-foreground">Parts, from the top</h3>
      <PartList parts={GPU_PARTS} selected={selected} onSelect={setSelected} onGo={onGo} />
      <p className="mt-3 text-xs leading-relaxed text-foreground/70">Based on NVIDIA's H100 SXM. Shapes are simplified, and which blocks are off is only an example.</p>
    </Split>
  )
}

const LAMP_KEY = [['running', 'Running'], ['ready', 'Ready'], ['waiting', 'Waiting for data']] as const

function BlockExhibit({ start, onGo, onFollow }: { start: string | null; onGo: Go; onFollow: Follow }) {
  const { step, s, explode, setExplode, selected, setSelected, go } = useTour('block', BLOCK_STEPS, start)
  const [perQuarter, setPerQuarter] = useState(12)
  const groups = perQuarter * QUARTERS
  const { host, failed } = useExhibit('block', BLOCK_PARTS, { explode, selected, flows: s.flows, speed: groups / MAX_GROUPS, coolant: 0, hidden: [] }, setSelected,
    (scene) => scene.lookFrom(s.view), step)

  return (
    <Split canvas={
      <>
        <div ref={host} className="absolute inset-0" data-testid="block-exhibit" />
        {failed && <NoWebGL />}
      </>
    } controls={
        <div className="mx-auto grid max-w-xl grid-cols-2 items-end gap-3 sm:gap-5">
          <Slider label="Pull apart" value={explode} shown={percent(explode)} onChange={setExplode} />
          <Slider label="Groups of threads" value={perQuarter} min={1} max={MAX_GROUPS / QUARTERS} step={1} shown={`${groups} of ${MAX_GROUPS}`} onChange={setPerQuarter} />
        </div>
    }>
      <StepNav steps={BLOCK_STEPS} step={step} onStep={go}>
        {s.part === 'tensor' && <TensorDemo />}
      </StepNav>
      <div className="mt-4 grid grid-cols-2 gap-2" data-testid="block-readouts">
        <Readout label="Cores busy" value={Math.round(busyShare(groups) * 100).toString()} unit="%" alert={busyShare(groups) < 1} />
        <Readout label="Threads in flight" value={(groups * 32).toLocaleString('en-US')} unit="" />
      </div>
      <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-foreground/80">
        {LAMP_KEY.map(([k, label]) => <span key={k} className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: LAMPS[k] }} aria-hidden="true" />{label}</span>)}
      </p>
      <p className="mt-2 text-xs leading-relaxed text-foreground/70">Slowed down so you can follow it. In this example, a group waits {WAIT_TURNS} turns for data after each turn it runs.</p>
      <SeeItWork journeys={journeysAbout('block')} from={selected} onFollow={onFollow} />
      <WhenItBreaks about={'block'} from={selected} onFollow={onFollow} />
      <h3 className="mt-5 text-sm font-bold text-foreground">Parts</h3>
      <PartList parts={BLOCK_PARTS} selected={selected} onSelect={setSelected} onGo={onGo} />
      <p className="mt-3 text-xs leading-relaxed text-foreground/70">Counts are for NVIDIA's H100. The arrangement is a diagram, not the real floor plan.</p>
    </Split>
  )
}

/** Long enough to read a scene and watch it for a moment */
const readingTime = (s: Scene) => 5000 + `${s.now} ${s.text}`.split(' ').length * 330
const sceneLevel = (s: Scene) => s.at.split(':')[0] as Level

/** Steps next to each other that happen in the same place */
function stops(j: Journey) {
  const groups: { at: string; name: string; steps: number[] }[] = []
  j.scenes.forEach((s, i) => {
    const last = groups[groups.length - 1]
    if (last?.at === s.at && last.name === whereName(s)) last.steps.push(i)
    else groups.push({ at: s.at, name: whereName(s), steps: [i] })
  })
  return groups
}

/** All the steps of a walkthrough, and the buttons to move through them. A column on wide screens, one row
 *  with a list to open on narrow ones. It stays put while the view and the sidebar change */
function StepRail({ journey: j, step, playing, listOpen, onList, onPlay, onStep }: { journey: Journey; step: number; playing: boolean; listOpen: boolean; onList: (open: boolean) => void; onPlay: (on: boolean) => void; onStep: (n: number) => void }) {
  const s = j.scenes[step]
  const last = step === j.scenes.length - 1
  useEffect(() => {
    if (!playing || last) return
    const t = setTimeout(() => onStep(step + 1), readingTime(s))
    return () => clearTimeout(t)
  }, [playing, last, step, s, onStep])
  const running = playing && !last
  const current = useRef<HTMLButtonElement>(null)
  useEffect(() => { current.current?.scrollIntoView({ block: 'nearest' }) }, [step, listOpen])
  const groups = stops(j)
  const play = running ? 'Pause' : last ? 'Play again' : 'Play'
  const move = 'shrink-0 disabled:cursor-not-allowed disabled:opacity-40'
  return (
    <nav aria-label="Steps" data-testid="journey-steps" className="relative z-20 shrink-0 border-b border-border bg-card lg:flex lg:w-60 lg:flex-col lg:border-b-0 lg:border-r">
      {/* A tap anywhere else closes the list */}
      {listOpen && <div className="fixed inset-0 -z-10 lg:hidden" onClick={() => onList(false)} />}
      <div className="px-3 py-2.5 lg:border-b lg:border-border">
        <p className="mb-2.5 hidden text-sm font-bold text-foreground lg:block">Step {step + 1} of {j.scenes.length}</p>
        <div className="flex items-center gap-2 lg:justify-between">
          <button type="button" disabled={step === 0} onClick={() => onStep(step - 1)} className={`${chip(false)} ${move}`}>Back</button>
          <button type="button" aria-expanded={listOpen} onClick={() => onList(!listOpen)} className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded border border-border px-2 py-1.5 text-left text-xs text-foreground lg:hidden">
            <span className="shrink-0 text-neon-cyan">{step + 1} of {j.scenes.length}</span><span className="min-w-0 flex-1 truncate">{s.title}</span><ChevronDown className={`size-3.5 shrink-0 ${listOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
          </button>
          <button type="button" aria-label={play} onClick={() => { if (last) onStep(0); onPlay(!running) }} className={`flex shrink-0 items-center gap-1.5 ${chip(running)}`}>
            {running ? <Pause className="size-3.5" aria-hidden="true" /> : <Play className="size-3.5" aria-hidden="true" />}<span className="hidden lg:inline">{last ? 'Replay' : play}</span>
          </button>
          <button type="button" disabled={last} onClick={() => onStep(step + 1)} className={`${chip(true)} ${move}`}>Next</button>
        </div>
        <div className="mt-2.5 h-1 rounded bg-foreground/15" aria-hidden="true"><div className="h-full rounded bg-neon-cyan transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${((step + 1) / j.scenes.length) * 100}%` }} /></div>
      </div>
      <ol className={`${listOpen ? 'block' : 'hidden'} absolute inset-x-0 top-full max-h-[60vh] overflow-y-auto scroll-smooth border-b border-border bg-card px-2 py-2 shadow-xl motion-reduce:scroll-auto lg:static lg:block lg:max-h-none lg:min-h-0 lg:flex-1 lg:border-b-0 lg:shadow-none`}>
        {groups.map((g) => (
          <li key={g.steps[0]} className="pb-1.5">
            {/* Naming the place only helps when it changes */}
            {groups.length > 1 && <p className="px-1.5 pb-0.5 pt-1.5 text-xs text-foreground/60">{g.name}</p>}
            <ol>
              {g.steps.map((i) => (
                <li key={i}>
                  <button type="button" ref={i === step ? current : undefined} aria-current={i === step ? 'step' : undefined} onClick={() => { onList(false); onStep(i) }}
                    className={`flex w-full scroll-my-12 cursor-pointer items-start gap-2 rounded px-1.5 py-1.5 text-left text-xs leading-5 ${i === step ? 'bg-neon-cyan/15 font-bold text-foreground' : 'text-foreground/80 hover:bg-foreground/5 hover:text-foreground'}`}>
                    <span className={`flex size-5 shrink-0 items-center justify-center rounded-full border text-[11px] font-bold leading-none ${i === step ? 'border-neon-cyan bg-neon-cyan text-background' : i < step ? 'border-neon-cyan/60 text-neon-cyan' : 'border-foreground/30 text-foreground/70'}`}>{i + 1}</span>
                    <span className="min-w-0 flex-1">{j.scenes[i].title}</span>
                  </button>
                </li>
              ))}
            </ol>
          </li>
        ))}
      </ol>
    </nav>
  )
}

function JourneyPanel({ journey: j, step, onGo, onFollow }: { journey: Journey; step: number; onGo: Go; onFollow: Follow }) {
  const s = j.scenes[step]
  const last = step === j.scenes.length - 1
  const top = useRef<HTMLDivElement>(null)
  // Every step starts at its first line
  useEffect(() => { top.current?.closest('aside')?.scrollTo(0, 0) }, [step])
  // Something in another machine needs that machine's name too, since they all have fans
  const nameHere = (place: Place) => (place.split(':')[0] === sceneLevel(s) ? partName(place) : placeName(place))
  const broken = isIncident(j)
  const kin = broken ? INCIDENTS : JOURNEYS
  const next = kin[(kin.indexOf(j) + 1) % kin.length]
  return (
    <div ref={top} data-testid="journey">
      <div aria-live="polite">
        <div key={step} className="animate-in fade-in duration-300 motion-reduce:animate-none">
        <h2 className="text-lg font-bold text-foreground">{s.title}</h2>
        <div className="mt-3 rounded border-l-2 border-neon-yellow bg-neon-yellow/10 px-3 py-2.5" data-testid="journey-example">
          <h3 className="text-xs font-bold text-neon-yellow">{step === 0 ? j.example : 'In our example'}</h3>
          <p className="mt-1.5 text-sm leading-relaxed text-foreground">{s.now}</p>
          {j.asks && s.screen !== undefined && (
            <div className="mt-2.5 rounded bg-background p-2.5 text-sm" data-testid="journey-screen">
              <p className="text-xs text-foreground/70">On the screen</p>
              <p className="mt-1 text-foreground/80">{j.asks}</p>
              <p className="mt-1 text-foreground">{s.screen || <span className="text-foreground/60">Thinking</span>}{!last && <span className="animate-blink" aria-hidden="true">_</span>}</p>
            </div>
          )}
        </div>
        <h3 className="mt-4 text-sm font-bold text-neon-cyan">How it works</h3>
        <p className="mt-1.5 text-sm leading-relaxed text-foreground/90">{s.text}</p>
        </div>
      </div>
      {broken && step === 0 && (
        <div className="mt-4" data-testid="signs">
          <h3 className="text-sm font-bold text-neon-orange">What you would notice</h3>
          <ul className="mt-1.5 list-disc space-y-1 pl-4 text-sm leading-snug text-foreground/90">{j.signs!.map((x) => <li key={x}>{x}</li>)}</ul>
        </div>
      )}
      {s.key && <DotKey items={s.key} />}
      <h3 className="mt-4 text-sm font-bold text-neon-cyan">{broken ? 'What is going on' : 'Who talks to whom'}</h3>
      <ul className="mt-1.5 space-y-1.5">
        {s.links.map(([from, to, what]) => (
          <li key={`${from}${to}`} className="text-sm leading-snug text-foreground/90">
            <span className="font-bold text-foreground">{nameHere(from)}</span>
            {from !== to && <><ArrowRight className="mx-1.5 inline size-3.5 text-neon-cyan" aria-label="to" /><span className="font-bold text-foreground">{nameHere(to)}</span></>}
            <span className="block text-xs text-foreground/70">{what}</span>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap gap-2">
      {s.closer && <button type="button" onClick={() => onGo(s.closer!, null)} className={chip(true)}>Look closer: {partName(s.closer)}</button>}
      {s.at.startsWith('hall:') ? null : <button type="button" onClick={() => onGo(`${s.at as Machine}:${s.active[0]}`, null)} className={chip(false)}>Explore this {inline(s.at as Machine)} yourself</button>}
      </div>
      {broken && last && (
        <>
          <h3 className="mt-4 text-sm font-bold text-neon-yellow">In the game</h3>
          <p className="mt-1 text-sm leading-relaxed text-foreground/90">{j.inGame}</p>
        </>
      )}
      {last && <SeeItWork journeys={[next]} from={null} onFollow={onFollow} title="Watch next" />}
      <h3 className="mt-5 text-sm font-bold text-foreground">Read more</h3>
      <ul className="mt-2 space-y-1.5"><OutsideLinks read={j.read} /></ul>
    </div>
  )
}

/** How long a gauge takes from one end to the other */
const GAUGE_MS = 6000
function GaugeRow({ gauge: g }: { gauge: Gauge }) {
  const [t, setT] = useState(() => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 0))
  useEffect(() => {
    if (g.from === g.to || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    // Starts once the machine is on screen and open
    let begin = performance.now() + 1500
    let frame = 0
    const tick = (now: number) => {
      begin = Math.min(begin, now + 1500)
      const share = Math.min(1, Math.max(0, (now - begin) / GAUGE_MS))
      setT(share)
      if (share < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [g])
  const now = g.from + (g.to - g.from) * t
  const alert = (g.above !== undefined && now > g.above) || (g.below !== undefined && now < g.below)
  const show = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: g.digits ?? 0, maximumFractionDigits: g.digits ?? 0 })
  return (
    <div className="flex items-baseline justify-between gap-4 text-xs">
      <span className="text-foreground/80">{g.label}</span>
      {/* Screen readers get where it ends, not every number on the way */}
      <span className="sr-only">{g.from === g.to ? show(g.to) : `from ${show(g.from)} to ${show(g.to)}`} {g.unit}</span>
      <span aria-hidden="true" className={`whitespace-nowrap text-base font-bold tabular-nums ${alert ? 'text-neon-orange' : 'text-foreground'}`}>{show(now)}{g.unit && <span className="ml-1 text-xs font-normal text-foreground/70">{g.unit}</span>}</span>
    </div>
  )
}

/** During an incident: how long it has been going on, and the numbers that matter right now.
 *  Out in the hall the name of the place is at the bottom too, so on a phone this sits above it */
function Status({ scene: s }: { scene: Scene }) {
  if (!s.clock) return null
  return (
    <div className={`pointer-events-none absolute right-3 z-10 min-w-48 max-w-[60%] rounded-md bg-card/90 px-3 py-2 ${s.at.startsWith('hall:') ? 'bottom-24 sm:bottom-3' : 'bottom-3'}`} data-testid="incident-status">
      <p className="text-xs font-bold text-neon-yellow">{s.clock}</p>
      {s.gauges && <div className="mt-1 space-y-0.5">{s.gauges.map((g) => <GaugeRow key={`${s.title}${g.label}`} gauge={g} />)}</div>}
    </div>
  )
}

/** Names what is on screen during a walkthrough, and where we just came from */
function Caption({ journey: j, step }: { journey: Journey; step: number }) {
  const s = j.scenes[step]
  const spot = s.at.startsWith('hall:')
  const came = j.scenes.slice(0, step).reverse().find((x) => x.at !== s.at || whereName(x) !== whereName(s))
  return (
    <div key={whereName(s)} className={`pointer-events-none absolute left-3 z-10 max-w-[80%] rounded-md bg-card/90 px-3 py-2 animate-in fade-in slide-in-from-left-4 duration-500 motion-reduce:animate-none ${spot ? 'bottom-3' : 'top-3'}`} data-testid="journey-caption" data-caption>
      {came && whereName(came) !== whereName(s) && <p className="flex items-center gap-1 text-xs text-foreground/70">{whereName(came)}<ArrowRight className="size-3" aria-label="to" /></p>}
      <p className="text-base font-bold text-foreground">{whereName(s)}</p>
      <p className="text-xs text-foreground/80">{spot ? 'Inside the data center' : MACHINES[s.at as Machine].is}</p>
    </div>
  )
}

/** A machine during a walkthrough. It stays up from one scene to the next while the machine is the same */
function JourneyExhibit({ id, scene: s, caption }: { id: Machine; scene: Scene; caption: ReactNode }) {
  const ignore = () => {}
  const { host, failed } = useExhibit(id, MACHINES[id].parts, {
    explode: s.explode ?? 0, selected: null, flows: s.flows ?? [], speed: s.speed ?? 0.6, coolant: 0.75, hidden: s.hidden ?? [], active: s.active, faults: s.faults, shows: s.shows,
  }, ignore, (scene) => (s.view ? scene.lookFrom(s.view) : scene.lookAtParts(s.active)), s)
  return <Split canvas={<><div ref={host} className="absolute inset-0" data-testid="journey-exhibit" />{failed && <NoWebGL />}{caption}</>} />
}

/** Whether one of the next moves, or the last one back, goes by the hall */
function nearHall(running: Journey | null | undefined | false, step: number) {
  const levels = running ? running.scenes.slice(Math.max(0, step - 1), step + 3).map((x) => x.at.split(':')[0] as Level) : []
  return levels.some((level, i) => i > 0 && wayBetween(levels[i - 1], level) === 'hall')
}

const levelName = (level: Level) => (level === 'hall' ? 'Hall' : MACHINES[level].label)

/** Copies the address of what is on screen */
function CopyLink() {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')
  useEffect(() => {
    if (state === 'idle') return
    const t = setTimeout(() => setState('idle'), 2500)
    return () => clearTimeout(t)
  }, [state])
  const copy = () => {
    // Without permission, or on a page that is not secure, the address bar still has it
    Promise.resolve().then(() => navigator.clipboard.writeText(shareUrl())).then(() => setState('copied'), () => setState('failed'))
  }
  const words = state === 'copied' ? 'Copied' : state === 'failed' ? 'Copy it from the address bar' : 'Copy link'
  return (
    <button type="button" onClick={copy} aria-label="Copy link to this view" title="Copy link to this view" className={`ml-auto flex shrink-0 items-center gap-1.5 ${chip(state === 'copied')}`}>
      {state === 'copied' ? <Check className="size-3.5" aria-hidden="true" /> : <Link2 className="size-3.5" aria-hidden="true" />}
      <span role="status" className={state === 'idle' ? 'hidden sm:inline' : ''}>{words}</span>
    </button>
  )
}

/** A hall of its own to walk around and learn from. It never reads or changes the player's game. */
export function LearningHall({ onClose }: { onClose: () => void }) {
  // `start` is the part a machine opens on. Every jump makes a new object, so the same place can be asked for twice
  const [at, setAt] = useState<At>(() => readLink(location.hash) ?? { level: 'hall', start: null })
  const [jump, setJump] = useState<{ topic: TopicId | null } | null>(() => (at.level === 'hall' && at.start ? { topic: at.start as TopicId } : null))
  /** Where Keep learning links were followed from, newest last */
  const [trail, setTrail] = useState<At[]>(() => (isLearnLink(location.hash) && (history.state as { trail?: At[] } | null)?.trail) || [])
  const [playing, setPlaying] = useState(false)
  /** The list of steps, which only opens and closes on narrow screens */
  const [listOpen, setListOpen] = useState(false)
  const key = `${at.level}:${at.start}:${trail.length}:${at.visit}`
  const levels = PATH[at.level]
  const running = at.journey && journey(at.journey.id)
  const scene = running?.scenes[at.journey!.step]
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    root.current?.focus()
    return () => travel.clear()
  }, [])

  const frame = useRef<HTMLElement>(null)
  /** What is mounted for a place. Moving between two different ones needs a transition */
  const mounted = (a: At, hops: number) => (a.level === 'hall' ? 'hall' : a.journey ? `journey:${a.level}` : `${a.level}:${a.start}:${hops}:${a.visit}`)
  /** `address` is false when the address bar already says so */
  const open = (to: At, way: At[], backwards = false, address = true) => {
    // Steps of one walkthrough share an entry in the browser's history, so its Back button leaves the walkthrough
    if (address) writeLink(to, way, !!to.journey && to.journey.id === at.journey?.id)
    setTrail(way)
    if (mounted(at, trail.length) !== mounted(to, way.length)) travel.leave(frame.current, moveBetween(at.level, to.level, backwards), at.level, to.level, !!at.journey && !!to.journey)
    setAt(to)
    // An incident has its own spot to stand in the hall
    const staged = to.journey && journey(to.journey.id)!.scenes[to.journey.step].trouble
    if (to.level === 'hall' && !staged && (to.start || !address)) setJump({ topic: to.start as TopicId | null })
  }
  const showScene = (id: string, step: number, way = trail) => {
    open(sceneAt(id, step), way, at.journey?.id === id && step < at.journey.step)
  }
  const follow: Follow = (id, from) => {
    // Moving straight on to another walkthrough needs no way back to the last one
    const next = at.journey ? trail : [...trail, { ...at, start: from }].slice(-20)
    setPlaying(false)
    setListOpen(false)
    showScene(id, 0, next)
  }
  const go: Go = (place, from) => {
    setPlaying(false)
    const [level, start] = place.split(':') as [Level, string]
    // Opening the next level down is a step in, not a jump, so it needs no way back of its own
    const next = start ? [...trail, at.journey ? at : { level: at.level, start: from }].slice(-20) : trail
    open({ level, start: start || null }, next)
  }
  const back = () => {
    // A walkthrough opened from a link has nothing before it
    open(trail[trail.length - 1] ?? { level: 'hall', start: null }, trail.slice(0, -1), true)
  }
  const climb = (level: Level) => open({ level, start: null }, [], true)
  const leave = () => {
    clearLink()
    onClose()
  }

  // Coming in from the game adds an entry, so the browser's Back button returns to it
  const [entry] = useState(at)
  useEffect(() => {
    if (!isLearnLink(location.hash)) writeLink(entry, [], new URLSearchParams(location.search).has('learn'))
    else if (linkTo(entry) !== location.hash) history.replaceState(history.state, '', linkTo(entry))
  }, [entry])
  const visits = useRef(0)
  const arriveByBrowser = (state: unknown) => {
    const to = readLink(location.hash)
    if (!to) return
    const way = (state as { trail?: At[] } | null)?.trail ?? []
    setPlaying(false)
    setListOpen(false)
    open({ ...to, visit: ++visits.current }, way, way.length < trail.length, false)
  }
  const arriveRef = useRef(arriveByBrowser)
  useEffect(() => { arriveRef.current = arriveByBrowser })
  // Attached once: a listener swapped on a render could miss the very event that caused the render
  useEffect(() => {
    const onPop = (e: PopStateEvent) => arriveRef.current(e.state)
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      // Escape steps out one level and must not reach the game underneath
      e.stopImmediatePropagation()
      if (at.journey && listOpen) setListOpen(false)
      else if (at.journey) climb(at.level)
      else if (levels.length > 1) climb(levels[levels.length - 2])
      else leave()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  })

  const caption = running ? <><Caption journey={running} step={at.journey!.step} /><Status scene={scene!} /></> : null

  return (
    <div ref={root} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Learning Hall" className="fixed inset-0 z-[210] flex flex-col bg-background font-mono text-foreground outline-none" data-testid="learning-hall">
      <header className="flex shrink-0 items-center gap-3 border-b border-border bg-card px-3 py-2">
        <GraduationCap className="size-5 shrink-0 text-neon-green" aria-hidden="true" />
        <h1 className="hidden text-sm font-bold text-neon-green sm:block">Learning Hall</h1>
        <nav aria-label="Where you are" className="flex min-w-0 items-center gap-1 text-sm">
          {running ? <span aria-current="page" className="truncate px-1 text-foreground">{running.title}</span> : levels.map((level, i) => (
            <span key={level} className={`items-center gap-1 whitespace-nowrap ${i < levels.length - 2 ? 'hidden sm:flex' : 'flex'}`}>
              {i > 0 && <ChevronRight className="size-3.5 text-foreground/50" aria-hidden="true" />}
              {i === levels.length - 1 ? <span aria-current="page" className="px-1 text-foreground">{levelName(level)}</span>
                : <button type="button" onClick={() => climb(level)} className="cursor-pointer rounded px-1 text-neon-cyan hover:underline">{levelName(level)}</button>}
            </span>
          ))}
        </nav>
        {(running || trail.length > 0) && <button type="button" onClick={back} className={`flex shrink-0 items-center gap-1.5 ${chip(true)}`}><ArrowLeft className="size-3.5 shrink-0" aria-hidden="true" /><span>{running ? 'End' : 'Back'}<span className="hidden sm:inline">{running ? ' walkthrough' : ` to ${trail[trail.length - 1].journey ? 'walkthrough' : levelName(trail[trail.length - 1].level)}`}</span></span></button>}
        <CopyLink />
        <button type="button" onClick={leave} className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded border border-border px-2.5 py-1.5 text-xs text-foreground/90 hover:border-foreground/40"><X className="size-3.5" aria-hidden="true" />Leave</button>
      </header>
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {running && <StepRail journey={running} step={at.journey!.step} playing={playing} listOpen={listOpen} onList={setListOpen} onPlay={setPlaying} onStep={(n) => showScene(running.id, n)} />}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col md:flex-row">
          <main ref={frame} className="relative min-h-0 min-w-0 flex-1 overflow-hidden">
            {/* The hall stays built while a machine is open, so stepping back is instant */}
            <div className={`absolute inset-0 ${at.level === 'hall' ? '' : 'invisible'}`} inert={at.level !== 'hall'}><Hall active={at.level === 'hall'} soon={at.level !== 'hall' && nearHall(running, at.journey?.step ?? 0)} jump={jump} bare={!!running} caption={at.level === 'hall' ? caption : null} trouble={scene?.trouble ?? null} onGo={go} onFollow={follow} /></div>
            {at.level !== 'hall' && (
              <div className="absolute inset-0 bg-background">
                {scene ? <JourneyExhibit key={at.level} id={at.level} scene={scene} caption={caption} />
                  : at.level === 'gpu' ? <GpuExhibit key={key} start={at.start} onGo={go} onFollow={follow} />
                  : at.level === 'block' ? <BlockExhibit key={key} start={at.start} onGo={go} onFollow={follow} />
                  : at.level === 'aisle' ? <AisleExhibit key={key} start={at.start} onGo={go} onFollow={follow} />
                  : <MachineExhibit key={key} id={at.level} start={at.start} onGo={go} onFollow={follow} />}
              </div>
            )}
          </main>
          {/* Outside the view, so it holds still while one machine makes way for another */}
          {running && <aside className={`${SIDEBAR} [scrollbar-gutter:stable] md:w-80 xl:w-96`}><JourneyPanel key={running.id} journey={running} step={at.journey!.step} onGo={go} onFollow={follow} /></aside>}
        </div>
      </div>
    </div>
  )
}

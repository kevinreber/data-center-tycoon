import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { ArrowLeft, ArrowRight, ChevronRight, ExternalLink, GraduationCap, X } from 'lucide-react'
import { DataCenter3D } from '@/game3d/DataCenter3D'
import type { CameraPreset, Display3D, UnitKind } from '@/game3d/DataCenter3D'
import { followCursorOn, saveFollowCursor } from '@/game3d/followCursor'
import { learningHall } from '@/learn/hall'
import { BLOCK_PARTS, BLOCK_STEPS, CHIP_KEY, GPU_PARTS, GPU_STEPS, placeName, SERVER_PARTS, STATIONS, TOPICS } from '@/learn/content'
import type { More, PartInfo, Place, Step, TopicId } from '@/learn/content'
import { Exhibit3D } from '@/learn/Exhibit3D'
import type { ExhibitId, ExhibitView } from '@/learn/Exhibit3D'
import { COOLANT_IN_C, FLOW, gpuState, THROTTLE_C } from '@/learn/thermal'
import { CHIP_COLORS } from '@/learn/gpu'
import { LAMPS } from '@/learn/block'
import { busyShare, MAX_GROUPS, QUARTERS, WAIT_TURNS } from '@/learn/warps'
import { TensorDemo } from './TensorDemo'

type Level = 'hall' | ExhibitId
/** Goes to a place; `from` is what was being looked at, for the way back */
type Go = (place: Place, from: string | null) => void
/** What the hall panel is about, and which rack to trace cables from */
interface Pick { topic: TopicId; cabinetId?: string | null; spineId?: string; wallId?: string }

const chip = (active: boolean) => `rounded border px-2.5 py-1.5 font-mono text-xs transition-colors cursor-pointer ${
  active ? 'bg-neon-cyan/15 text-neon-cyan border-neon-cyan/40' : 'border-border text-foreground/80 hover:text-foreground hover:border-foreground/40'}`
const action = 'cursor-pointer rounded border border-neon-green/50 bg-neon-green/15 px-3 py-2 font-mono text-sm font-bold text-neon-green hover:bg-neon-green/25'

/** Canvas on one side, words on the other; stacked on narrow screens */
function Split({ canvas, controls, children }: { canvas: ReactNode; controls?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex h-full min-h-0 flex-col md:flex-row">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="relative min-h-0 flex-1">{canvas}</div>
        {controls && <div className="shrink-0 border-t border-border bg-card px-4 py-2">{controls}</div>}
      </div>
      <aside className="h-[46%] shrink-0 overflow-y-auto border-t border-border bg-card p-4 md:h-auto md:w-96 md:border-l md:border-t-0">{children}</aside>
    </div>
  )
}

function NoWebGL() {
  return <p className="absolute inset-0 flex items-center justify-center p-6 text-center font-mono text-sm text-foreground/80">This browser could not start WebGL, so the 3D models can't be shown. The text still works.</p>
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
        {more.read.map(({ title, site, url }) => (
          <li key={url}>
            <a href={url} target="_blank" rel="noopener noreferrer" className="flex items-start gap-2 px-2.5 py-1 text-sm text-foreground/90 hover:text-neon-cyan">
              <ExternalLink className="mt-0.5 size-3.5 shrink-0 text-foreground/60" aria-hidden="true" />
              <span><span className="underline decoration-foreground/40 underline-offset-2">{title}</span><span className="block text-xs text-foreground/70">{site}<span className="sr-only">, opens in a new tab</span></span></span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** `jump` is a request to go and look at one thing; a new object means go again */
function Hall({ active, jump, onGo }: { active: boolean; jump: { topic: TopicId } | null; onGo: Go }) {
  const host = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<DataCenter3D | null>(null)
  const [failed, setFailed] = useState(false)
  const [pick, setPick] = useState<Pick | null>(null)
  const [camera, setCamera] = useState<CameraPreset>('walk')
  const [follow, setFollow] = useState(followCursorOn)
  const [input] = useState(learningHall)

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
  useEffect(() => { sceneRef.current?.setActive(active) }, [active])

  const choose = (preset: CameraPreset) => {
    setCamera(preset)
    sceneRef.current?.setCamera(preset)
  }
  const goTo = (id: TopicId) => {
    const scene = sceneRef.current
    if (!scene) {
      setPick({ topic: id })
      return
    }
    if (scene.showUnit(id as UnitKind)) return
    const wall = scene.firstWallUnit(id)
    if (!wall) return
    scene.showWall(wall)
    setPick({ topic: id, wallId: wall })
  }
  const goRef = useRef(goTo)
  useEffect(() => { goRef.current = goTo })
  useEffect(() => { if (jump) goRef.current(jump.topic) }, [jump])
  const topic = pick && TOPICS[pick.topic]

  return (
    <Split canvas={
      <>
        <div ref={host} className="absolute inset-0" data-testid="learning-hall-3d" />
        {failed && <NoWebGL />}
        <div className="absolute left-3 top-3 z-10 flex gap-1 rounded-md bg-card/95 p-1">
          <button type="button" aria-pressed={camera === 'walk'} onClick={() => choose('walk')} className={chip(camera === 'walk')}>Walk</button>
          <button type="button" aria-pressed={camera === 'overview'} onClick={() => choose('overview')} className={chip(camera === 'overview')}>Overview</button>
          {camera === 'walk' && <button type="button" aria-pressed={follow} onClick={() => { saveFollowCursor(!follow); setFollow(!follow) }} className={`pointer-coarse:hidden ${chip(follow)}`}>Follow cursor</button>}
        </div>
      </>
    }>
      {topic ? (
        <div data-testid="topic-card">
          <h2 className="text-lg font-bold text-foreground">{topic.title}</h2>
          <p className="mt-2 text-sm leading-relaxed text-foreground/90">{topic.what}</p>
          {(pick.topic === 'gpu' || pick.topic === 'gpu_rack') && (
            <button type="button" onClick={() => onGo('server:', null)} className={`mt-3 ${action}`}>Open the GPU server</button>
          )}
          <h3 className="mt-4 text-sm font-bold text-neon-cyan">How it connects</h3>
          <p className="mt-1 text-sm leading-relaxed text-foreground/90">{topic.connects}</p>
          <h3 className="mt-4 text-sm font-bold text-neon-yellow">In the game</h3>
          <p className="mt-1 text-sm leading-relaxed text-foreground/90">{topic.inGame}</p>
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
    </Split>
  )
}

function useExhibit(id: ExhibitId, parts: PartInfo[], view: ExhibitView, onSelect: (id: string | null) => void) {
  const host = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<Exhibit3D | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let scene: Exhibit3D
    try {
      scene = new Exhibit3D(host.current!, id, parts)
    } catch {
      setFailed(true) // eslint-disable-line react-hooks/set-state-in-effect
      return
    }
    sceneRef.current = scene
    if (import.meta.env.DEV) (window as unknown as { __exhibit3d?: Exhibit3D }).__exhibit3d = scene
    return () => {
      sceneRef.current = null
      scene.dispose()
    }
  }, [id, parts])
  useEffect(() => { if (sceneRef.current) sceneRef.current.onSelect = onSelect })
  useEffect(() => { sceneRef.current?.setView(view) })
  return { host, sceneRef, failed }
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

/** The lower deck sits under these, so they step aside when you look at something down there */
const UPPER_DECK = ['lid', 'gpus', 'nvswitch', 'coolant', 'psus', 'fans']
const LOWER_DECK = ['cpus', 'memory', 'nics', 'drives']

function ServerExhibit({ start, onGo }: { start: string | null; onGo: Go }) {
  const [explode, setExplode] = useState(0.75)
  const [selected, setSelected] = useState(start)
  const hidden = !selected || selected === 'lid' ? [] : LOWER_DECK.includes(selected) ? UPPER_DECK : ['lid', ...(selected === 'coolant' ? [] : ['coolant'])]
  const { host, sceneRef, failed } = useExhibit('server', SERVER_PARTS, { explode, selected, flows: [], speed: 0.6, coolant: 0.7, hidden }, setSelected)
  useEffect(() => {
    if (selected) sceneRef.current?.lookAtPart(selected)
    else sceneRef.current?.lookFrom('whole')
  }, [selected, sceneRef])
  return (
    <Split canvas={
      <>
        <div ref={host} className="absolute inset-0" data-testid="server-exhibit" />
        {failed && <NoWebGL />}
        {selected && <button type="button" onClick={() => setSelected(null)} className={`absolute left-3 top-3 z-10 bg-card/95 ${chip(false)}`}>Show the whole server</button>}
      </>
    } controls={<div className="mx-auto max-w-sm"><Slider label="Pull apart" value={explode} shown={percent(explode)} onChange={setExplode} /></div>}>
      <h2 className="text-lg font-bold text-foreground">Inside a GPU server</h2>
      <p className="mt-2 text-sm leading-relaxed text-foreground/90">Two computers in one box. Below is an ordinary server with CPUs, memory and drives. Above it sit eight GPUs that do the heavy math. The whole machine can draw 10.2 kW. Click a part to move in on it.</p>
      <button type="button" onClick={() => onGo('gpu:', null)} className={`mt-3 ${action}`}>Take a GPU apart</button>
      <PartList parts={SERVER_PARTS} selected={selected} onSelect={setSelected} onGo={onGo} />
      <p className="mt-3 text-xs leading-relaxed text-foreground/70">Based on NVIDIA's DGX H100, shown with liquid cooling. The layout is simplified.</p>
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
function useTour(steps: Step[], start: string | null) {
  const [step, setStep] = useState(() => stepFor(steps, start))
  const [explode, setExplode] = useState(steps[step].explode)
  const [selected, setSelected] = useState<string | null>(start ?? steps[step].part)
  const go = (n: number) => {
    setStep(n)
    setExplode(steps[n].explode)
    setSelected(steps[n].part)
  }
  return { step, s: steps[step], explode, setExplode, selected, setSelected, go }
}

function GpuExhibit({ start, onGo }: { start: string | null; onGo: Go }) {
  const { step, s, explode, setExplode, selected, setSelected, go } = useTour(GPU_STEPS, start)
  const [load, setLoad] = useState(0.8)
  const [flow, setFlow] = useState(FLOW.normal)
  const gpu = gpuState(load, flow)
  // The plate would cover the chip in the close-ups
  const hidden = s.view === 'die' || s.view === 'top' ? ['plate'] : []
  const { host, sceneRef, failed } = useExhibit('gpu', GPU_PARTS, { explode, selected, flows: s.flows, speed: gpu.speed, coolant: flow / FLOW.max, hidden }, setSelected)
  useEffect(() => { sceneRef.current?.lookFrom(GPU_STEPS[step].view) }, [step, sceneRef])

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
      <h3 className="mt-5 text-sm font-bold text-foreground">Parts, from the top</h3>
      <PartList parts={GPU_PARTS} selected={selected} onSelect={setSelected} onGo={onGo} />
      <p className="mt-3 text-xs leading-relaxed text-foreground/70">Based on NVIDIA's H100 SXM. Shapes are simplified, and which blocks are off is only an example.</p>
    </Split>
  )
}

const LAMP_KEY = [['running', 'Running'], ['ready', 'Ready'], ['waiting', 'Waiting for data']] as const

function BlockExhibit({ start, onGo }: { start: string | null; onGo: Go }) {
  const { step, s, explode, setExplode, selected, setSelected, go } = useTour(BLOCK_STEPS, start)
  const [perQuarter, setPerQuarter] = useState(12)
  const groups = perQuarter * QUARTERS
  const { host, sceneRef, failed } = useExhibit('block', BLOCK_PARTS, { explode, selected, flows: s.flows, speed: groups / MAX_GROUPS, coolant: 0, hidden: [] }, setSelected)
  useEffect(() => { sceneRef.current?.lookFrom(BLOCK_STEPS[step].view) }, [step, sceneRef])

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
      <h3 className="mt-5 text-sm font-bold text-foreground">Parts</h3>
      <PartList parts={BLOCK_PARTS} selected={selected} onSelect={setSelected} onGo={onGo} />
      <p className="mt-3 text-xs leading-relaxed text-foreground/70">Counts are for NVIDIA's H100. The arrangement is a diagram, not the real floor plan.</p>
    </Split>
  )
}

const LEVELS: { id: Level; label: string }[] = [{ id: 'hall', label: 'Hall' }, { id: 'server', label: 'GPU server' }, { id: 'gpu', label: 'GPU' }, { id: 'block', label: 'Core block' }]
interface At { level: Level; start: string | null }

/** A hall of its own to walk around and learn from. It never reads or changes the player's game. */
export function LearningHall({ onClose }: { onClose: () => void }) {
  // `start` is the part a machine opens on. Every jump makes a new object, so the same place can be asked for twice
  const [at, setAt] = useState<At>({ level: 'hall', start: null })
  const [jump, setJump] = useState<{ topic: TopicId } | null>(null)
  /** Where Keep learning links were followed from, newest last */
  const [trail, setTrail] = useState<At[]>([])
  const key = `${at.level}:${at.start}:${trail.length}`
  const depth = LEVELS.findIndex((t) => t.id === at.level)
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => { root.current?.focus() }, [])

  const open = (to: At) => {
    setAt(to)
    if (to.level === 'hall' && to.start) setJump({ topic: to.start as TopicId })
  }
  const go: Go = (place, from) => {
    const [level, start] = place.split(':') as [Level, string]
    // Opening the next level down is a step in, not a jump, so it needs no way back of its own
    if (start) setTrail((t) => [...t, { level: at.level, start: from }].slice(-20))
    open({ level, start: start || null })
  }
  const back = () => {
    const last = trail[trail.length - 1]
    setTrail(trail.slice(0, -1))
    open(last)
  }
  const climb = (level: Level) => {
    setTrail([])
    setAt({ level, start: null })
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      // Escape steps out one level and must not reach the game underneath
      e.stopImmediatePropagation()
      if (depth > 0) climb(LEVELS[depth - 1].id)
      else onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [depth, onClose])

  return (
    <div ref={root} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Learning Hall" className="fixed inset-0 z-[210] flex flex-col bg-background font-mono text-foreground outline-none" data-testid="learning-hall">
      <header className="flex shrink-0 items-center gap-3 border-b border-border bg-card px-3 py-2">
        <GraduationCap className="size-5 shrink-0 text-neon-green" aria-hidden="true" />
        <h1 className="hidden text-sm font-bold text-neon-green sm:block">Learning Hall</h1>
        <nav aria-label="Where you are" className="flex min-w-0 items-center gap-1 text-sm">
          {LEVELS.slice(0, depth + 1).map((t, i) => (
            <span key={t.id} className={`items-center gap-1 whitespace-nowrap ${i < depth - 1 ? 'hidden sm:flex' : 'flex'}`}>
              {i > 0 && <ChevronRight className="size-3.5 text-foreground/50" aria-hidden="true" />}
              {i === depth ? <span aria-current="page" className="px-1 text-foreground">{t.label}</span>
                : <button type="button" onClick={() => climb(t.id)} className="cursor-pointer rounded px-1 text-neon-cyan hover:underline">{t.label}</button>}
            </span>
          ))}
        </nav>
        {trail.length > 0 && <button type="button" onClick={back} className={`flex items-center gap-1.5 ${chip(true)}`}><ArrowLeft className="size-3.5 shrink-0" aria-hidden="true" /><span>Back<span className="hidden sm:inline"> to {LEVELS.find((l) => l.id === trail[trail.length - 1].level)!.label}</span></span></button>}
        <button type="button" onClick={onClose} className="ml-auto flex cursor-pointer items-center gap-1.5 rounded border border-border px-2.5 py-1.5 text-xs text-foreground/90 hover:border-foreground/40"><X className="size-3.5" aria-hidden="true" />Leave</button>
      </header>
      <main className="relative min-h-0 flex-1">
        {/* The hall stays built while a machine is open, so stepping back is instant */}
        <div className={`absolute inset-0 ${at.level === 'hall' ? '' : 'invisible'}`} inert={at.level !== 'hall'}><Hall active={at.level === 'hall'} jump={jump} onGo={go} /></div>
        {at.level !== 'hall' && (
          <div className="absolute inset-0 bg-background">
            {at.level === 'server' && <ServerExhibit key={key} start={at.start} onGo={go} />}
            {at.level === 'gpu' && <GpuExhibit key={key} start={at.start} onGo={go} />}
            {at.level === 'block' && <BlockExhibit key={key} start={at.start} onGo={go} />}
          </div>
        )}
      </main>
    </div>
  )
}

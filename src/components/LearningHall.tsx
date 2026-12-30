import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { ChevronRight, GraduationCap, X } from 'lucide-react'
import { DataCenter3D } from '@/game3d/DataCenter3D'
import type { CameraPreset, Display3D, UnitKind } from '@/game3d/DataCenter3D'
import { followCursorOn, saveFollowCursor } from '@/game3d/followCursor'
import { learningHall } from '@/learn/hall'
import { GPU_PARTS, GPU_STEPS, SERVER_PARTS, STATIONS, TOPICS } from '@/learn/content'
import type { PartInfo, TopicId } from '@/learn/content'
import { Exhibit3D } from '@/learn/Exhibit3D'
import type { ExhibitId, ExhibitView } from '@/learn/Exhibit3D'
import { COOLANT_IN_C, FLOW, gpuState, THROTTLE_C } from '@/learn/thermal'

type Level = 'hall' | ExhibitId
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

function Hall({ active, onOpen }: { active: boolean; onOpen: () => void }) {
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
            <button type="button" onClick={onOpen} className={`mt-3 ${action}`}>Open the GPU server</button>
          )}
          <h3 className="mt-4 text-sm font-bold text-neon-cyan">How it connects</h3>
          <p className="mt-1 text-sm leading-relaxed text-foreground/90">{topic.connects}</p>
          <h3 className="mt-4 text-sm font-bold text-neon-yellow">In the game</h3>
          <p className="mt-1 text-sm leading-relaxed text-foreground/90">{topic.inGame}</p>
        </div>
      ) : (
        <div>
          <h2 className="text-lg font-bold text-foreground">Walk around and click things</h2>
          <p className="mt-2 text-sm leading-relaxed text-foreground/90">
            Every rack, server, switch and machine here explains itself. <span className="pointer-coarse:hidden">Use WASD or the arrow keys to walk{follow ? ', and move the mouse to look.' : ', and drag to look.'}</span>
          </p>
          <p className="mt-2 text-sm leading-relaxed text-foreground/90">Start with the GPU server. You can open it, then take one of its GPUs apart.</p>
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

function PartList({ parts, selected, onSelect }: { parts: PartInfo[]; selected: string | null; onSelect: (id: string | null) => void }) {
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
          {selected === p.id && <p className="pb-3 pl-7 text-sm leading-relaxed text-foreground/90">{p.text}</p>}
        </li>
      ))}
    </ol>
  )
}

function Slider({ label, value, shown, min = 0, max = 1, onChange }: { label: string; value: number; shown: string; min?: number; max?: number; onChange: (v: number) => void }) {
  return (
    <label className="block text-xs text-foreground/90">
      <span className="flex flex-wrap justify-between gap-x-3 whitespace-nowrap"><span>{label}</span><span className="tabular-nums">{shown}</span></span>
      <input type="range" min={min} max={max} step={0.01} value={value} aria-valuetext={shown} onChange={(e) => onChange(Number(e.target.value))} className="mt-1 w-full cursor-pointer accent-neon-cyan" />
    </label>
  )
}

const percent = (n: number) => `${Math.round(n * 100)}%`

function ServerExhibit({ onOpenGpu }: { onOpenGpu: () => void }) {
  const [explode, setExplode] = useState(0.75)
  const [selected, setSelected] = useState<string | null>(null)
  const { host, failed } = useExhibit('server', SERVER_PARTS, { explode, selected, flows: [], speed: 0.6, coolant: 0.7, hidden: [] }, setSelected)
  return (
    <Split canvas={
      <>
        <div ref={host} className="absolute inset-0" data-testid="server-exhibit" />
        {failed && <NoWebGL />}
      </>
    } controls={<div className="mx-auto max-w-sm"><Slider label="Pull apart" value={explode} shown={percent(explode)} onChange={setExplode} /></div>}>
      <h2 className="text-lg font-bold text-foreground">Inside a GPU server</h2>
      <p className="mt-2 text-sm leading-relaxed text-foreground/90">Two computers in one box. Below is an ordinary server with CPUs, memory and drives. Above it sit eight GPUs that do the heavy math. The whole machine can draw 10.2 kW.</p>
      <button type="button" onClick={onOpenGpu} className={`mt-3 ${action}`}>Take a GPU apart</button>
      <PartList parts={SERVER_PARTS} selected={selected} onSelect={setSelected} />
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

function GpuExhibit() {
  const [step, setStep] = useState(0)
  const [explode, setExplode] = useState(GPU_STEPS[0].explode)
  const [selected, setSelected] = useState<string | null>(null)
  const [load, setLoad] = useState(0.8)
  const [flow, setFlow] = useState(FLOW.normal)
  const s = GPU_STEPS[step]
  const gpu = gpuState(load, flow)
  // The plate would cover the chip in the close-ups
  const hidden = s.view === 'die' || s.view === 'top' ? ['plate'] : []
  const { host, sceneRef, failed } = useExhibit('gpu', GPU_PARTS, { explode, selected, flows: s.flows, speed: gpu.speed, coolant: flow / FLOW.max, hidden }, setSelected)

  const go = (n: number) => {
    const next = GPU_STEPS[n]
    setStep(n)
    setExplode(next.explode)
    setSelected(next.part)
    sceneRef.current?.lookFrom(next.view)
  }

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
      <div className="flex items-center gap-1.5">
        <button type="button" disabled={step === 0} onClick={() => go(step - 1)} className={`${chip(false)} disabled:cursor-not-allowed disabled:opacity-40`}>Back</button>
        <div className="flex flex-1 justify-center gap-1">
          {GPU_STEPS.map((g, i) => (
            <button key={g.title} type="button" aria-label={`Step ${i + 1}: ${g.title}`} title={g.title} aria-current={i === step ? 'step' : undefined} onClick={() => go(i)}
              className={`size-6 cursor-pointer rounded text-xs tabular-nums ${i === step ? 'bg-neon-cyan text-background font-bold' : 'text-foreground/80 hover:bg-foreground/10'}`}>{i + 1}</button>
          ))}
        </div>
        <button type="button" disabled={step === GPU_STEPS.length - 1} onClick={() => go(step + 1)} className={`${chip(true)} disabled:cursor-not-allowed disabled:opacity-40`}>Next</button>
      </div>
      <div className="mt-4" data-testid="gpu-step">
        <p className="text-xs text-foreground/70">Step {step + 1} of {GPU_STEPS.length}</p>
        <h2 className="mt-1 text-lg font-bold text-foreground">{s.title}</h2>
        <p className="mt-2 text-sm leading-relaxed text-foreground/90">{s.text}</p>
        <p className="mt-2 text-sm font-bold leading-relaxed text-neon-yellow">{s.stat}</p>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2" data-testid="gpu-readouts">
        <Readout label="Power" value={Math.round(gpu.watts).toString()} unit="W" />
        <Readout label="Chip" value={Math.round(gpu.chipC).toString()} unit="°C" alert={gpu.throttled} />
        <Readout label="Coolant out" value={Math.round(gpu.coolantOutC).toString()} unit="°C" />
      </div>
      <p className={`mt-2 text-xs leading-relaxed ${gpu.throttled ? 'text-neon-orange' : 'text-foreground/70'}`} role="status">
        {gpu.throttled ? `Too hot: it has slowed itself to ${percent(gpu.speed)} to stay at ${THROTTLE_C} °C.` : `Coolant goes in at ${COOLANT_IN_C} °C. The chip would slow itself down at ${THROTTLE_C} °C.`}
      </p>
      <h3 className="mt-5 text-sm font-bold text-foreground">Parts, from the top</h3>
      <PartList parts={GPU_PARTS} selected={selected} onSelect={setSelected} />
      <p className="mt-3 text-xs leading-relaxed text-foreground/70">Based on NVIDIA's H100 SXM. Shapes are simplified, and which blocks are off is only an example.</p>
    </Split>
  )
}

/** A hall of its own to walk around and learn from. It never reads or changes the player's game. */
export function LearningHall({ onClose }: { onClose: () => void }) {
  const [level, setLevel] = useState<Level>('hall')
  const trail: { id: Level; label: string }[] = [{ id: 'hall', label: 'Hall' }, { id: 'server', label: 'GPU server' }, { id: 'gpu', label: 'GPU' }]
  const depth = trail.findIndex((t) => t.id === level)
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => { root.current?.focus() }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      // Escape steps out one level and must not reach the game underneath
      e.stopImmediatePropagation()
      if (level === 'gpu') setLevel('server')
      else if (level === 'server') setLevel('hall')
      else onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [level, onClose])

  return (
    <div ref={root} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Learning Hall" className="fixed inset-0 z-[210] flex flex-col bg-background font-mono text-foreground outline-none" data-testid="learning-hall">
      <header className="flex shrink-0 items-center gap-3 border-b border-border bg-card px-3 py-2">
        <GraduationCap className="size-5 shrink-0 text-neon-green" aria-hidden="true" />
        <h1 className="hidden text-sm font-bold text-neon-green sm:block">Learning Hall</h1>
        <nav aria-label="Where you are" className="flex min-w-0 items-center gap-1 text-sm">
          {trail.slice(0, depth + 1).map((t, i) => (
            <span key={t.id} className="flex items-center gap-1">
              {i > 0 && <ChevronRight className="size-3.5 text-foreground/50" aria-hidden="true" />}
              {i === depth ? <span aria-current="page" className="px-1 text-foreground">{t.label}</span>
                : <button type="button" onClick={() => setLevel(t.id)} className="cursor-pointer rounded px-1 text-neon-cyan hover:underline">{t.label}</button>}
            </span>
          ))}
        </nav>
        <button type="button" onClick={onClose} className="ml-auto flex cursor-pointer items-center gap-1.5 rounded border border-border px-2.5 py-1.5 text-xs text-foreground/90 hover:border-foreground/40"><X className="size-3.5" aria-hidden="true" />Leave</button>
      </header>
      <main className="relative min-h-0 flex-1">
        {/* The hall stays built while a machine is open, so stepping back is instant */}
        <div className={`absolute inset-0 ${level === 'hall' ? '' : 'invisible'}`} inert={level !== 'hall'}><Hall active={level === 'hall'} onOpen={() => setLevel('server')} /></div>
        {level === 'server' && <div className="absolute inset-0 bg-background"><ServerExhibit onOpenGpu={() => setLevel('gpu')} /></div>}
        {level === 'gpu' && <div className="absolute inset-0 bg-background"><GpuExhibit /></div>}
      </main>
    </div>
  )
}

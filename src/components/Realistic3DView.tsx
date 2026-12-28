import { useEffect, useMemo, useRef, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { burningCabinet } from '@/stores/alerts'
import { useGameStore, getSuiteLimits, getPlacementHints, FLOOR_PLAN_CONFIG } from '@/stores/gameStore'
import { serverBlock } from '@/stores/capacity'
import { SIM } from '@/stores/constants'
import { DataCenter3D, LAYER_COLORS, SPINE_PALETTE } from '@/game3d/DataCenter3D'
import type { CablePaint, CameraPreset, Layer3D } from '@/game3d/DataCenter3D'
import { buildModel, describeTrace, freeSlots } from '@/game3d/layout'
import type { Input3D } from '@/game3d/layout'
import { cabinetGuide, GUIDE_COLORS } from '@/game3d/placement'
import type { Placement3D, Tile } from '@/game3d/placement'
import { describeWallUnit } from '@/game3d/wallInfo'
import { saveQuality, savedQuality } from '@/game3d/quality'
import { dismissSlowNotice, slowNoticeDismissed } from '@/game3d/slow'
import type { SlowReason } from '@/game3d/slow'
import { isOnFloor } from '@/game/staff'

const LAYERS: { id: Layer3D; label: string; note: string }[] = [
  { id: 'fiber', label: 'Fiber', note: 'Leaf-to-spine links in the yellow raceway' },
  { id: 'infiniband', label: 'InfiniBand', note: 'GPU pod backend fabric, on its own level' },
  { id: 'copper', label: 'Copper', note: 'Management network on ladder rack' },
  { id: 'power', label: 'Power', note: 'Busway with a tap-off box per rack' },
  { id: 'cooling', label: 'Cooling', note: 'Chilled water supply and return' },
]
const HINT_KEY = 'dc-3d-hint-dismissed'
function hintDismissed(): boolean {
  try { return localStorage.getItem(HINT_KEY) === '1' } catch { return false }
}
function dismissHint() {
  try { localStorage.setItem(HINT_KEY, '1') } catch { /* storage blocked */ }
}
const FOLLOW_OFF_KEY = 'dc-3d-follow-cursor-off'
function followCursorOn(): boolean {
  try { return localStorage.getItem(FOLLOW_OFF_KEY) !== '1' } catch { return true }
}
function saveFollowCursor(on: boolean) {
  try { if (on) localStorage.removeItem(FOLLOW_OFF_KEY); else localStorage.setItem(FOLLOW_OFF_KEY, '1') } catch { /* storage blocked */ }
}

const CAMERAS: { id: CameraPreset; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'ceiling', label: 'Look up' },
  { id: 'walk', label: 'Walk' },
  { id: 'top', label: 'Top' },
]
const PAINTS: { id: CablePaint; label: string }[] = [
  { id: 'jacket', label: 'Jacket' },
  { id: 'spine', label: 'By spine' },
  { id: 'load', label: 'By load' },
]

const LEGEND: [string, string][] = [
  [GUIDE_COLORS.open, 'Open'], [GUIDE_COLORS.crowded, 'Crowded'], [GUIDE_COLORS.blocked, 'Blocked'],
  [GUIDE_COLORS.cold, 'Cold air in'], [GUIDE_COLORS.hot, 'Hot air out'], [GUIDE_COLORS.access, 'Side access'],
]
const PLACING: Record<Placement3D['kind'], { title: string; help: string; touch: string }> = {
  cabinet: { title: 'Placing a cabinet', help: 'Point at a green floor position, then click to build.', touch: 'Tap a green floor position twice to build.' },
  row: { title: 'Placing a row', help: 'Point at a green strip of floor, then click to add the row.', touch: 'Tap a green strip of floor twice to add the row.' },
  server: { title: 'Adding a server', help: 'Click a green rack to install it.', touch: 'Tap a green rack to install it.' },
  leaf: { title: 'Adding a leaf switch', help: 'Click a blue rack to install it.', touch: 'Tap a blue rack to install it.' },
}

const chip = (active: boolean) => `rounded border px-2 py-1 font-mono text-xs transition-colors cursor-pointer ${
  active ? 'bg-neon-cyan/15 text-neon-cyan border-neon-cyan/40' : 'border-transparent text-muted-foreground hover:text-foreground'}`

/** Realistic 3D hall, drawn over the isometric view. Lazy-loaded so Three.js costs nothing until it is opened. */
export function Realistic3DView() {
  const host = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<DataCenter3D | null>(null)
  const [failed, setFailed] = useState(false)
  const [camera, setCamera] = useState<CameraPreset>('overview')
  const [layers, setLayers] = useState({ fiber: true, copper: true, power: true, cooling: true })
  const [paint, setPaint] = useState<CablePaint>('jacket')
  const [labels, setLabels] = useState(true)
  const [highQuality, setHighQuality] = useState(() => savedQuality() === 'high')
  const [ghostRacks, setGhostRacks] = useState(false)
  const [hideCeiling, setHideCeiling] = useState(false)
  const [tile, setTile] = useState<Tile | null>(null)
  const [wallId, setWallId] = useState<string | null>(null)
  const [slow, setSlow] = useState<SlowReason | null>(null)

  const state = useGameStore(useShallow((s) => ({
    cabinets: s.cabinets, spineSwitches: s.spineSwitches, suiteTier: s.suiteTier, customLayout: s.customLayout,
    cableTrays: s.cableTrays, busways: s.busways, crossConnects: s.crossConnects, pdus: s.pdus,
    coolingUnits: s.coolingUnits, inRowCoolers: s.inRowCoolers, chillerPlants: s.chillerPlants,
    aisleContainments: s.aisleContainments, ibSwitches: s.ibSwitches, ibLinks: s.ibLinks,
    coolingType: s.coolingType, powerRedundancy: s.powerRedundancy, raisedFloorTier: s.raisedFloorTier, suppression: s.suppressionType,
  })))
  const links = useGameStore((s) => s.trafficStats.links)
  const heatMap = useGameStore((s) => s.heatMapVisible)
  const slotsVisible = useGameStore((s) => s.serverSlotsVisible)
  const serversFull = useGameStore(serverBlock)
  const infiniband = useGameStore((s) => s.backendFabricVisible)
  const toggleInfiniband = useGameStore((s) => s.toggleBackendFabricVisible)
  const selectedCabinetId = useGameStore((s) => s.selectedCabinetId)
  const selectedSpineId = useGameStore((s) => s.selectedSpineId)

  // tick() replaces these arrays every second with new heat and wear values, so
  // key the rebuild on only the fields that change what the hall looks like.
  const signature = JSON.stringify({
    ...state,
    cabinets: state.cabinets.map((c) => [c.id, c.col, c.row, c.facing, c.serverCount, c.hasLeafSwitch, c.powerStatus, c.environment, c.density, c.liquidCooling]),
    ibSwitches: state.ibSwitches.map((sw) => [sw.id, sw.podId, sw.operational]),
    ibLinks: state.ibLinks.map((l) => [l.id, l.fromSwitchId, l.toSwitchId, l.rail]),
  })
  const limits = getSuiteLimits(state.suiteTier)
  const nextInput: Input3D = { ...state, layout: state.customLayout ?? limits.layout, cols: limits.cols, maxRows: FLOOR_PLAN_CONFIG[state.suiteTier].maxCabinetRows }
  const [built, setBuilt] = useState({ signature, input: nextInput })
  if (built.signature !== signature) setBuilt({ signature, input: nextInput })
  const { input } = built
  const model = useMemo(() => buildModel(input), [input])
  const coolingPipes = useGameStore((s) => s.coolingPipes)
  const staff = useGameStore((s) => s.staff)
  const gameHour = useGameStore((s) => s.gameHour)
  const shiftPattern = useGameStore((s) => s.shiftPattern)
  const [optionsOpen, setOptionsOpen] = useState(false)
  const [follow, setFollow] = useState(followCursorOn)
  const [hintClosed, setHintClosed] = useState(hintDismissed)
  const techsVisible = useGameStore((s) => s.techsVisible)
  const timeStopped = useGameStore((s) => s.gameSpeed === 0)
  const activeIncidents = useGameStore((s) => s.activeIncidents)
  const fireActive = useGameStore((s) => s.fireActive)
  // A rack or spine picked anywhere (here or in a panel) replaces the machine selection
  const rackPicked = !!selectedCabinetId || !!selectedSpineId
  const placementMode = useGameStore((s) => s.placementMode)
  const equipmentPlacementMode = useGameStore((s) => s.equipmentPlacementMode)
  const rowPlacementMode = useGameStore((s) => s.rowPlacementMode)
  const rowFacing = useGameStore((s) => s.rowPlacementFacing)
  const environment = useGameStore((s) => s.placementEnvironment)
  const customerType = useGameStore((s) => s.placementCustomerType)
  const placingKind: Placement3D['kind'] | null = placementMode ? 'cabinet' : rowPlacementMode ? 'row' : equipmentPlacementMode
  if ((rackPicked || placingKind) && wallId) setWallId(null)
  // Overhead cabling would cover the floor from above, so it steps aside while something is being placed
  const overhead = camera === 'overview' || camera === 'top'
  const walkingView = !overhead
  const ceilingHidden = hideCeiling || (!!placingKind && overhead)
  const refusal = tile && placingKind === 'cabinet' ? cabinetGuide(input, tile) : null
  const hints = !tile || !refusal ? []
    : !refusal.ok && refusal.color === GUIDE_COLORS.blocked ? [{ type: 'warning' as const, message: refusal.status }]
      : getPlacementHints(tile.col, tile.row, state.cabinets, state.suiteTier, environment, customerType, state.customLayout ?? undefined)
  const selectedWallId = rackPicked ? null : wallId
  const wall = selectedWallId ? describeWallUnit({ ...state, coolingPipes }, selectedWallId) : null
  const servedKey = wall?.servedIds.join() ?? ''
  const trace = describeTrace(model, { cabinetId: selectedCabinetId, spineId: selectedSpineId })

  useEffect(() => {
    let scene: DataCenter3D
    try {
      scene = new DataCenter3D(host.current!)
    } catch {
      // WebGL is unavailable or blocked
      setFailed(true) // eslint-disable-line react-hooks/set-state-in-effect
      return
    }
    scene.onSelectCabinet = (id) => {
      setWallId(null)
      useGameStore.getState().selectCabinet(id)
    }
    scene.onSelectSpine = (id) => {
      setWallId(null)
      useGameStore.getState().selectSpine(id)
    }
    scene.onSelectWall = (id) => {
      useGameStore.getState().selectCabinet(null)
      setWallId(id)
    }
    scene.onTileHover = setTile
    scene.onSlow = (why) => { if (!slowNoticeDismissed()) setSlow(why) }
    scene.onTilePlace = ({ col, row }) => {
      const s = useGameStore.getState()
      if (s.rowPlacementMode) s.placeCustomRow(row, s.rowPlacementFacing)
      else if (s.placementMode) s.addCabinet(col, row, s.placementEnvironment, s.placementCustomerType)
    }
    scene.onRackInstall = (id) => {
      const s = useGameStore.getState()
      if (s.equipmentPlacementMode === 'server') s.addServerToCabinet(id)
      else if (s.equipmentPlacementMode === 'leaf') s.addLeafToCabinet(id)
    }
    sceneRef.current = scene
    if (import.meta.env.DEV) (window as unknown as { __scene3d?: DataCenter3D }).__scene3d = scene
    return () => {
      sceneRef.current = null
      scene.dispose()
    }
  }, [])

  useEffect(() => { sceneRef.current?.setWorld(input) }, [input])
  useEffect(() => { sceneRef.current?.setTraffic(links) }, [links])
  useEffect(() => { sceneRef.current?.setHeat(state.cabinets) }, [state.cabinets, input])
  useEffect(() => {
    sceneRef.current?.setDisplay({ layers: { ...layers, infiniband }, paint, labels, ghostRacks, hideCeiling: ceilingHidden, freeSlots: slotsVisible, heatMap, selectedCabinetId, selectedSpineId, selectedWallId, servedCabinetIds: servedKey ? servedKey.split(',') : [] })
  }, [layers, infiniband, paint, labels, ghostRacks, ceilingHidden, slotsVisible, heatMap, selectedCabinetId, selectedSpineId, selectedWallId, servedKey])
  useEffect(() => {
    sceneRef.current?.setTechs(techsVisible ? staff.filter((s) => isOnFloor(s, gameHour, shiftPattern)).map(({ id, name, role, title, look }) => ({ id, name, role, title, look })) : [])
  }, [staff, gameHour, shiftPattern, techsVisible])
  useEffect(() => { sceneRef.current?.setTimeStopped(timeStopped) }, [timeStopped])
  useEffect(() => { sceneRef.current?.setFollowCursor(follow) }, [follow])
  // An alert or panel asked to see a piece of equipment
  const focusRequest = useGameStore((s) => s.focusRequest)
  useEffect(() => { if (focusRequest) sceneRef.current?.focusOn(focusRequest.id) }, [focusRequest])
  useEffect(() => {
    const ids = activeIncidents.filter((i) => !i.resolved).flatMap((i) => i.affectedHardwareId ?? i.affectedCabinetId ?? [])
    sceneRef.current?.setIncidents([...new Set(ids)])
  }, [activeIncidents])
  const fireAt = fireActive ? burningCabinet(state.cabinets)?.id ?? null : null
  const faultKey = [...new Set([
    ...activeIncidents.filter((i) => !i.resolved && (i.def.effect === 'hardware_failure' || i.def.effect === 'ai_cabinet')).flatMap((i) => i.affectedCabinetId ?? i.affectedHardwareId ?? []),
    ...state.cabinets.filter((c) => (c.eccFaultedGpus ?? 0) > 0).map((c) => c.id),
  ])].sort().join(',')
  const hotKey = state.cabinets.filter((c) => c.powerStatus && c.heatLevel >= SIM.throttleTemp).map((c) => c.id).join(',')
  const downKey = state.ibLinks.filter((l) => l.status === 'down').map((l) => l.id).join(',')
  const flapKey = state.ibLinks.filter((l) => l.status === 'flapping').map((l) => l.id).join(',')
  const split = (key: string) => (key ? key.split(',') : [])
  useEffect(() => {
    sceneRef.current?.setEvents({ fire: fireAt, suppression: state.suppression, faults: split(faultKey), downLinks: split(downKey), flapping: split(flapKey), hot: split(hotKey) })
  }, [fireAt, state.suppression, faultKey, downKey, flapKey, hotKey, input])

  useEffect(() => {
    const scene = sceneRef.current
    if (!scene) return
    scene.setPlacement(!placingKind ? null : placingKind === 'row' ? { kind: 'row', facing: rowFacing } : { kind: placingKind })
    setTile(null) // eslint-disable-line react-hooks/set-state-in-effect
    if (placingKind === 'row') {
      // Rows hide the floor behind them, so plan them from above
      setCamera('top')
      scene.setCamera('top')
    }
  }, [placingKind, rowFacing])

  const cancelPlacing = () => {
    const s = useGameStore.getState()
    s.exitPlacementMode()
    s.exitRowPlacementMode()
    s.exitEquipmentPlacementMode()
  }
  // Phones keep the cameras in view and tuck everything else behind one button
  const extra = optionsOpen ? '' : 'compact:hidden'
  const toggleQuality = () => {
    const q = highQuality ? 'standard' : 'high'
    setHighQuality(!highQuality)
    saveQuality(q)
    sceneRef.current?.setQuality(q)
  }
  const chooseCamera = (id: CameraPreset) => {
    setCamera(id)
    // Looking up at a hidden ceiling would show nothing
    if (id === 'ceiling') setHideCeiling(false)
    sceneRef.current?.setCamera(id)
  }
  const free = [...freeSlots(state.cabinets).values()]
  const freeTotal = free.reduce((a, b) => a + b, 0)
  const layerOn = (id: Layer3D) => (id === 'infiniband' ? infiniband : layers[id])
  const layerExists: Record<Layer3D, boolean> = {
    fiber: model.fiber.length > 0,
    infiniband: model.ib.length > 0,
    copper: model.copper.length > 0 || input.cableTrays.length > 0,
    power: model.rows.length > 0,
    cooling: model.wall.some((u) => u.kind === 'crah' || u.kind === 'chiller' || u.kind === 'immersion_pod'),
  }

  if (failed) {
    return (
      <div className="absolute inset-0 flex items-center justify-center bg-background p-6 text-center font-mono text-sm text-muted-foreground">
        This browser could not start WebGL, so the 3D view is unavailable. Turn off “3D” above to go back.
      </div>
    )
  }

  return (
    <div className="absolute inset-0 overflow-hidden rounded-lg border border-border bg-background">
      <div ref={host} className="absolute inset-0" data-testid="realistic-3d" />

      {/* Bottom centre keeps the hint off the bright ceiling and away from the cards on the left */}
      {!hintClosed && (
        <div className="absolute bottom-3 left-1/2 z-10 flex w-max max-w-[calc(100%-2rem)] -translate-x-1/2 items-start gap-2 rounded-md border border-border/60 bg-card/95 py-1.5 pl-3 pr-1.5 font-mono text-xs text-foreground/85 shadow-lg backdrop-blur-sm compact:hidden" data-testid="camera-hint">
          <p className="text-center">
            {!walkingView ? 'Drag to orbit, scroll to zoom, right-drag to pan.' : follow ? 'The view follows the mouse; hold it near the left or right edge to keep turning. WASD or arrow keys to walk.' : 'Drag to look around; WASD or arrow keys to walk.'} {placingKind ? '' : input.cabinets.length > 0 ? 'Click a rack or spine to trace its cables, or a wall machine to see what it does.' : 'This hall is empty: place cabinets from the Build panel.'}
          </p>
          <button type="button" aria-label="Close hint" title="Hide this hint" onClick={() => { dismissHint(); setHintClosed(true) }} className="cursor-pointer px-1 leading-none text-muted-foreground hover:text-foreground">×</button>
        </div>
      )}

      <div className="pointer-events-none absolute left-2 top-12 z-10 flex max-w-[calc(100%-1rem)] flex-col *:pointer-events-auto md:left-3 md:top-14 items-start gap-1.5">
        <div className={`flex flex-wrap items-center gap-1 rounded-md border border-border/60 bg-card/95 p-0.5 ${extra}`}>
          {LAYERS.map(({ id, label, note }) => (
            <button
              key={id}
              type="button"
              title={ceilingHidden ? 'Hidden with the ceiling' : layerExists[id] ? note : `${note} (nothing installed yet)`}
              aria-pressed={layerOn(id)}
              disabled={!layerExists[id] || ceilingHidden}
              onClick={() => (id === 'infiniband' ? toggleInfiniband() : setLayers((l) => ({ ...l, [id]: !l[id] })))}
              className={`flex items-center gap-1.5 rounded border border-transparent px-2 py-1 font-mono text-xs cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 ${layerOn(id) ? 'text-foreground' : 'text-muted-foreground line-through'}`}
            >
              <span className="size-2.5 rounded-sm" style={{ background: LAYER_COLORS[id], opacity: layerOn(id) ? 1 : 0.3 }} />
              {label}
            </button>
          ))}
          <span className="mx-1 h-4 w-px bg-border" />
          <button type="button" aria-pressed={ghostRacks} onClick={() => setGhostRacks((v) => !v)} className={chip(ghostRacks)} title="Remove the racks to see only what hangs from the ceiling">Hide racks</button>
          <button type="button" aria-pressed={hideCeiling} onClick={() => setHideCeiling((v) => !v)} className={chip(hideCeiling)} title="Remove the ceiling and everything hanging from it to see the floor clearly">Hide ceiling</button>
          <button type="button" aria-pressed={labels} onClick={() => setLabels((v) => !v)} className={chip(labels)}>Labels</button>
          <button type="button" aria-pressed={highQuality} onClick={toggleQuality} className={chip(highQuality)} title="Soft shadows, glowing lights and floor reflections. Turn off if the view is slow.">High quality</button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 compact:contents">
          <div className="flex flex-wrap items-center gap-1 rounded-md border border-border/60 bg-card/95 p-0.5 compact:order-first short:absolute short:-top-10 short:left-56 short:w-max">
            {CAMERAS.map(({ id, label }) => (
              <button key={id} type="button" aria-pressed={camera === id} onClick={() => chooseCamera(id)} className={chip(camera === id)}>{label}</button>
            ))}
            <button type="button" aria-expanded={optionsOpen} onClick={() => setOptionsOpen((v) => !v)} className={`hidden compact:block ${chip(optionsOpen)}`}>Options</button>
            {walkingView && (
              <button type="button" aria-pressed={follow} onClick={() => { saveFollowCursor(!follow); setFollow(!follow) }} className={`compact:hidden pointer-coarse:hidden ${chip(follow)}`} title="The view turns toward the mouse without dragging. Turn off to look around by dragging instead.">Follow cursor</button>
            )}
          </div>

          <div className={`flex flex-wrap items-center gap-1 rounded-md border border-border/60 bg-card/95 p-0.5 ${extra}`}>
            <span className="pl-1 font-mono text-xs text-muted-foreground">Fiber color</span>
            {PAINTS.map(({ id, label }) => (
              <button key={id} type="button" aria-pressed={paint === id} onClick={() => setPaint(id)} className={chip(paint === id)}>{label}</button>
            ))}
            {paint === 'spine' && input.spineSwitches.map((sp, i) => (
              <span key={sp.id} title={sp.id} className="flex items-center gap-1 px-1 font-mono text-[10px] text-muted-foreground">
                <span className="size-2 rounded-sm" style={{ background: SPINE_PALETTE[i % SPINE_PALETTE.length] }} />{i + 1}
              </span>
            ))}
          </div>
        </div>
        {slow && (
          <div className="max-w-sm rounded-md border border-neon-orange/50 bg-card/95 p-2.5 font-mono text-xs" role="status" data-testid="slow-3d-notice">
            <div className="flex items-start justify-between gap-3">
              <p className="text-foreground">
                {slow === 'software' ? 'This browser is drawing 3D without a graphics card, so this view may be slow.' : 'This device took a long time to draw the 3D view, so it may feel slow.'}
                {' '}{highQuality ? 'Standard quality is lighter, and the regular view is lightest.' : 'The regular view is much lighter.'}
              </p>
              <button type="button" aria-label="Dismiss" title="Don't show this again" onClick={() => { dismissSlowNotice(); setSlow(null) }} className="cursor-pointer px-1 text-muted-foreground hover:text-foreground">×</button>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {highQuality && <button type="button" onClick={() => { toggleQuality(); setSlow(null) }} className="cursor-pointer rounded border border-neon-orange/50 px-2 py-0.5 text-neon-orange hover:bg-neon-orange/10">Use Standard quality</button>}
              <button type="button" onClick={() => useGameStore.getState().toggleRealisticView()} className="cursor-pointer rounded border border-border px-2 py-0.5 text-muted-foreground hover:text-foreground">Back to regular view</button>
            </div>
          </div>
        )}
        {placingKind && (
          <div className="max-w-sm rounded-md border border-neon-green/50 bg-card/95 p-2.5 font-mono text-xs compact:p-1.5 short:max-w-56" data-testid="placing-card">
            <div className="flex items-center justify-between gap-4">
              <p className="font-bold text-neon-green">{PLACING[placingKind].title}</p>
              <button type="button" onClick={cancelPlacing} className="cursor-pointer rounded border border-border px-2 py-0.5 text-muted-foreground hover:text-foreground">Cancel<span className="compact:hidden"> (Esc)</span></button>
            </div>
            <p className={`mt-1 text-muted-foreground ${tile ? 'compact:hidden' : ''}`}><span className="pointer-coarse:hidden">{PLACING[placingKind].help}</span><span className="pointer-fine:hidden">{PLACING[placingKind].touch}</span></p>
            {hints.map((h) => (
              <p key={h.message} className={`mt-1 ${h.type === 'warning' ? 'text-neon-orange' : h.type === 'tip' ? 'text-neon-green' : 'text-foreground'}`}>{h.message}</p>
            ))}
            {placingKind === 'cabinet' && (
              <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground compact:hidden">
                {LEGEND.map(([color, label]) => <span key={label} className="flex items-center gap-1"><span className="size-2 rounded-sm" style={{ background: color }} />{label}</span>)}
              </div>
            )}
          </div>
        )}
        {slotsVisible && !placingKind && (
          <p className="rounded border border-neon-green/40 bg-card/95 px-2 py-1 font-mono text-xs text-neon-green" data-testid="free-slots">
            {freeTotal > 0 ? `${free.length} rack${free.length === 1 ? ' has' : 's have'} room for ${freeTotal} more server${freeTotal === 1 ? '' : 's'}. Click a green one to add a server.` : serversFull}
          </p>
        )}
        {wall && (
          <div className="max-w-sm rounded-md border border-border bg-card/95 p-2.5 font-mono text-xs" data-testid="wall-card">
            <p className="mb-1 font-bold text-foreground">{wall.title}</p>
            <p className="text-muted-foreground">{wall.does}</p>
            <p className={`mt-1.5 ${wall.problem ? 'text-neon-orange' : 'text-foreground'}`}>{wall.status}</p>
            {wall.servedIds.length > 0 && <p className="mt-1.5 text-muted-foreground">The racks it serves are outlined in amber.</p>}
          </div>
        )}
        {trace && (
          <div className="max-w-sm rounded-md border border-border bg-card/95 p-2.5 font-mono text-xs">
            <p className="mb-1 font-bold text-foreground">Cable path: {trace.title}</p>
            {trace.runs === 0 ? (
              <p className="text-muted-foreground">No fiber runs. A rack needs a leaf switch, and the hall needs a spine switch.</p>
            ) : (
              <>
                <ol className="list-decimal pl-5 text-muted-foreground">
                  {trace.hops.map((hop) => <li key={hop}>{hop}</li>)}
                </ol>
                <p className="mt-1.5 text-muted-foreground">
                  {trace.runs} fiber run{trace.runs === 1 ? '' : 's'}, {trace.minLength.toFixed(0)} to {trace.maxLength.toFixed(0)} m each. Trunk A carries {trace.trunkRuns.A}, trunk B carries {trace.trunkRuns.B}.
                  {trace.ibRuns > 0 && ` Plus ${trace.ibRuns} InfiniBand rails.`}
                </p>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

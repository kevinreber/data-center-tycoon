import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { GameCanvas } from '@/components/GameCanvas'
import { Sidebar } from '@/components/Sidebar'
import { LayersPopup } from '@/components/LayersPopup'
import { ViewToggles } from '@/components/ViewToggles'
import { CabinetDetailPanel } from '@/components/CabinetDetailPanel'
import { SpineDetailPanel } from '@/components/SpineDetailPanel'
import { PausedBanner } from '@/components/PausedBanner'
import { StatusBar } from '@/components/StatusBar'
import { WelcomeModal } from '@/components/WelcomeModal'
import { RegionSelectModal } from '@/components/RegionSelectModal'
import { TutorialOverlay } from '@/components/TutorialOverlay'
import { SwitchPortDetailModal } from '@/components/SwitchPortDetailModal'
import { useGameStore } from '@/stores/gameStore'
import type { GameSpeed } from '@/stores/gameStore'
import { Zap, DollarSign, Thermometer, Activity, Pause, Play, FastForward, Trophy, X, Flame, Eye, ExternalLink, Globe, ArrowLeft, Skull, RotateCcw } from 'lucide-react'
import { LandingPage } from '@/components/LandingPage'
import { Button } from '@/components/ui/button'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'

const Realistic3DView = lazy(() => import('@/components/Realistic3DView').then((m) => ({ default: m.Realistic3DView })))

const SPEED_LABELS: Record<GameSpeed, string> = {
  0: 'PAUSED',
  1: '1x',
  2: '2x',
  3: '3x',
}

const TICK_INTERVALS: Record<GameSpeed, number> = {
  0: 0,
  1: 1000,
  2: 500,
  3: 250,
}

function App() {
  const {
    totalPower, money, pue, avgHeat, cabinets, spineSwitches,
    gameSpeed, setGameSpeed, tick, revenue, expenses,
    newAchievement, dismissAchievement, loanPayments,
    contractRevenue, contractPenalties,
    powerOutage, outageTicksRemaining, fireActive, suppressionType,
    isDemo, loadDemoState,
    worldMapOpen, activeSiteId, sites, toggleWorldMap, switchSite,
    gameOver, tickCount, resetGame,
    realisticView,
  } = useGameStore()
  const totalNodes = cabinets.length + spineSwitches.length
  const activeNodes = cabinets.filter((c) => c.powerStatus).length + spineSwitches.filter((s) => s.powerStatus).length
  const netIncome = revenue + contractRevenue - expenses - loanPayments - contractPenalties
  const tickRef = useRef(tick)
  useEffect(() => { tickRef.current = tick }, [tick])

  // Landing page: show unless demo mode or returning player with existing game
  const isReturningPlayer = cabinets.length > 0 || isDemo
  const [showLanding, setShowLanding] = useState(() => {
    const params = new URLSearchParams(window.location.search)
    return params.get('demo') !== 'true' && !isReturningPlayer
  })

  // Auto-load demo from URL parameter (?demo=true)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('demo') === 'true' && !isDemo && cabinets.length === 0) {
      loadDemoState()
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Game tick loop
  useEffect(() => {
    if (gameSpeed === 0) return
    const interval = setInterval(() => tickRef.current(), TICK_INTERVALS[gameSpeed])
    return () => clearInterval(interval)
  }, [gameSpeed])

  // Escape key exits placement mode
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const state = useGameStore.getState()
        if (state.placementMode) {
          state.exitPlacementMode()
        } else if (state.rowPlacementMode) {
          state.exitRowPlacementMode()
        } else if (state.selectedCabinetId) {
          state.selectCabinet(null)
        } else if (state.selectedSpineId) {
          state.selectSpine(null)
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  const cycleSpeed = () => {
    const next = ((gameSpeed + 1) % 4) as GameSpeed
    setGameSpeed(next)
  }

  return (
    <TooltipProvider>
      {showLanding && <LandingPage onPlay={() => setShowLanding(false)} />}
      <div className="h-screen flex flex-col bg-background text-foreground font-mono overflow-hidden">
        {/* Top bar */}
        <header className="flex items-center justify-between px-2 md:px-4 py-1.5 md:py-2 border-b border-border bg-card gap-2">
          <div className="flex items-center gap-2 md:gap-3 min-w-0">
            {/* Leave space for mobile hamburger */}
            <div className="w-10 md:hidden shrink-0" />
            <h1 className="text-base md:text-lg font-bold text-neon-green text-glow-green tracking-wider shrink-0">
              DC TYCOON
            </h1>
            <span className="text-xs text-muted-foreground hidden lg:inline">
              Build cabinets, design network fabrics, and manage power to scale your data center.
            </span>
            <span className="inline-block w-2 h-4 bg-neon-green animate-blink ml-1 hidden sm:inline-block" />
            {!isDemo && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={() => {
                      const demoUrl = `${window.location.origin}${import.meta.env.BASE_URL}?demo=true`
                      window.open(demoUrl, '_blank')
                    }}
                    className="text-xs text-neon-cyan hover:text-neon-cyan/80 gap-1 ml-2 hidden sm:flex"
                  >
                    <Eye className="size-3" />
                    Demo
                    <ExternalLink className="size-2.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">
                  Open a pre-built data center demo in a new tab
                </TooltipContent>
              </Tooltip>
            )}
          </div>

          {/* Top-bar stats */}
          <div className="flex items-center gap-2 md:gap-5 text-xs shrink-0">
            {/* Game speed control */}
            <div className="flex items-center gap-1.5 border-r border-border pr-2 md:pr-4 mr-0.5 md:mr-1">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={cycleSpeed}
                    className={`font-mono text-xs px-1.5 md:px-2 gap-1 md:gap-1.5 min-h-[32px] ${
                      gameSpeed === 0
                        ? 'text-neon-red'
                        : 'text-neon-green'
                    }`}
                  >
                    {gameSpeed === 0 ? (
                      <Pause className="size-3.5 md:size-3" />
                    ) : gameSpeed >= 2 ? (
                      <FastForward className="size-3.5 md:size-3" />
                    ) : (
                      <Play className="size-3.5 md:size-3" />
                    )}
                    <span className="hidden sm:inline">{SPEED_LABELS[gameSpeed]}</span>
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">
                  Click to cycle: Pause → 1x → 2x → 3x
                </TooltipContent>
              </Tooltip>
            </div>

            <Tooltip>
              <TooltipTrigger asChild>
                <div className="flex items-center gap-1 md:gap-1.5 cursor-help">
                  <DollarSign className="size-3.5 text-neon-yellow" />
                  <span className="text-neon-yellow text-glow-orange font-bold">
                    ${Math.floor(money).toLocaleString()}
                  </span>
                  {(revenue > 0 || expenses > 0) && (
                    <span className={`text-xs hidden sm:inline ${netIncome >= 0 ? 'text-neon-green' : 'text-neon-red'}`}>
                      {netIncome >= 0 ? '+' : ''}{netIncome.toFixed(0)}/t
                    </span>
                  )}
                </div>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="max-w-xs font-mono text-xs">
                <div className="flex flex-col gap-1">
                  <p className="font-bold text-neon-yellow">Cash Balance: ${Math.floor(money).toLocaleString()}</p>
                  <p className="text-muted-foreground">
                    {netIncome >= 0 ? '+' : ''}{netIncome.toFixed(0)}/t = net income per game tick
                  </p>
                  <hr className="border-border" />
                  <div className="flex justify-between">
                    <span className="text-neon-green">Revenue</span>
                    <span className="text-neon-green">+${revenue.toFixed(0)}</span>
                  </div>
                  {contractRevenue > 0 && (
                    <div className="flex justify-between">
                      <span className="text-neon-green">Contracts</span>
                      <span className="text-neon-green">+${contractRevenue.toFixed(0)}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-neon-red">Expenses</span>
                    <span className="text-neon-red">-${expenses.toFixed(0)}</span>
                  </div>
                  {loanPayments > 0 && (
                    <div className="flex justify-between">
                      <span className="text-neon-red">Loan payments</span>
                      <span className="text-neon-red">-${loanPayments.toFixed(0)}</span>
                    </div>
                  )}
                  {contractPenalties > 0 && (
                    <div className="flex justify-between">
                      <span className="text-neon-red">SLA penalties</span>
                      <span className="text-neon-red">-${contractPenalties.toFixed(0)}</span>
                    </div>
                  )}
                  <hr className="border-border" />
                  <p className="text-muted-foreground">
                    Servers earn $12/tick. Keep heat below 80°C to avoid throttling. Open the Finance panel for full details.
                  </p>
                </div>
              </TooltipContent>
            </Tooltip>
            <div className="flex items-center gap-1 md:gap-1.5 hidden sm:flex">
              <Zap className="size-3.5 text-neon-green" />
              <span className="text-neon-green">
                {totalPower.toLocaleString()}W
              </span>
            </div>
            <div className="flex items-center gap-1 md:gap-1.5">
              <Thermometer className="size-3.5 text-neon-orange" />
              <span className={avgHeat > 60 ? 'text-neon-red text-glow-red' : 'text-neon-orange'}>
                {avgHeat}°C
              </span>
            </div>
            <div className="flex items-center gap-1 md:gap-1.5 hidden sm:flex">
              <Activity className="size-3.5 text-neon-cyan" />
              <span className="text-neon-cyan">
                PUE {pue || '—'}
              </span>
            </div>
          </div>
        </header>

        {/* Main content area: sidebar + canvas */}
        <main className="flex-1 flex min-h-0">
          {/* Left sidebar (hidden on mobile — uses overlay drawer instead) */}
          <div className="hidden md:flex h-full">
            <Sidebar />
          </div>
          {/* Mobile sidebar (overlay drawer) */}
          <div className="md:hidden">
            <Sidebar />
          </div>

          {/* Canvas area */}
          <div className="flex-1 min-h-0 flex flex-col p-1.5 md:p-3 gap-1.5 md:gap-2">
            <PausedBanner />

            {/* Active site indicator */}
            {activeSiteId && (() => {
              const site = sites.find(s => s.id === activeSiteId)
              return site ? (
                <div className="rounded-lg border border-neon-cyan/40 bg-neon-cyan/10 p-2 flex items-center gap-2 shrink-0">
                  <Globe className="size-4 text-neon-cyan" />
                  <span className="text-xs font-bold text-neon-cyan tracking-wider">{site.name.toUpperCase()}</span>
                  <span className="text-xs text-muted-foreground">
                    {site.cabinets} cabinets · {site.servers} servers
                  </span>
                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={() => switchSite(null)}
                    className="text-xs text-neon-cyan hover:text-foreground ml-auto gap-1"
                  >
                    <ArrowLeft className="size-3" />
                    Back to HQ
                  </Button>
                </div>
              ) : null
            })()}

            {/* World map overlay */}
            {worldMapOpen && (
              <div className="rounded-lg border border-neon-cyan/40 bg-card/95 p-2 flex items-center gap-2 shrink-0">
                <Globe className="size-4 text-neon-cyan" />
                <span className="text-xs font-bold text-neon-cyan tracking-wider">WORLD MAP ACTIVE</span>
                <span className="text-xs text-muted-foreground">
                  Use the Global Expansion panel to manage sites
                </span>
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => toggleWorldMap()}
                  className="text-xs text-neon-cyan hover:text-foreground ml-auto gap-1"
                >
                  <X className="size-3" />
                  Close
                </Button>
              </div>
            )}

            {/* Phaser canvas */}
            <div className="flex-1 min-h-0 relative">
              <GameCanvas paused={realisticView} />
              {realisticView && (
                <Suspense fallback={<div className="absolute inset-0 flex items-center justify-center bg-background font-mono text-xs text-muted-foreground">Loading 3D view…</div>}>
                  <Realistic3DView />
                </Suspense>
              )}
              <ViewToggles />
              {/* Alert banners float over the view, so showing one never resizes the canvas */}
              {(powerOutage || fireActive) && (
                <div className="absolute top-12 right-3 z-[5] flex flex-col items-end gap-2 pointer-events-none">
                  {powerOutage && (
                    <div className="rounded-lg border border-neon-red/50 bg-card/90 backdrop-blur-sm shadow-lg p-2 flex items-center gap-2 animate-pulse min-w-72">
                      <Zap className="size-4 text-neon-red" />
                      <span className="text-xs font-bold text-neon-red tracking-widest">GRID POWER OUTAGE</span>
                      <span className="text-xs text-neon-red tabular-nums ml-auto">{outageTicksRemaining}t remaining</span>
                    </div>
                  )}
                  {fireActive && (
                    <div className="rounded-lg border border-neon-orange/50 bg-card/90 backdrop-blur-sm shadow-lg p-2 flex items-center gap-2 animate-pulse min-w-72">
                      <Flame className="size-4 text-neon-orange" />
                      <span className="text-xs font-bold text-neon-orange tracking-widest">FIRE IN PROGRESS</span>
                      <span className="text-xs text-muted-foreground ml-auto">
                        Suppression: {suppressionType === 'none' ? 'None' : suppressionType === 'water_suppression' ? 'Water' : 'Gas'}
                      </span>
                    </div>
                  )}
                </div>
              )}
              {!realisticView && <LayersPopup />}
              <CabinetDetailPanel />
              <SpineDetailPanel />
            </div>
          </div>
        </main>

        {/* Bottom status bar */}
        <StatusBar activeNodes={activeNodes} totalNodes={totalNodes} />

        {/* Welcome modal */}
        <WelcomeModal />

        {/* Region selection (after welcome, before tutorial) */}
        <RegionSelectModal />

        {/* Tutorial step overlay */}
        <TutorialOverlay />

        {/* Switch port detail modal */}
        <SwitchPortDetailModal />

        {/* Game Over modal */}
        {gameOver && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm">
            <div className="rounded-xl border-2 border-neon-red/60 bg-card p-6 md:p-8 shadow-2xl max-w-md w-full mx-4 text-center">
              <Skull className="size-12 text-neon-red mx-auto mb-3" />
              <h2 className="text-2xl font-bold text-neon-red tracking-widest mb-2">BANKRUPT</h2>
              <p className="text-sm text-muted-foreground mb-4">
                Your data center ran out of funds. Cash stayed below -$10,000 for too long.
              </p>
              <div className="grid grid-cols-2 gap-3 text-xs font-mono mb-6 border border-border/30 rounded-lg p-3 bg-muted/20">
                <div className="flex flex-col items-center gap-1">
                  <span className="text-muted-foreground">Ticks Survived</span>
                  <span className="text-neon-cyan text-lg font-bold">{tickCount.toLocaleString()}</span>
                </div>
                <div className="flex flex-col items-center gap-1">
                  <span className="text-muted-foreground">Peak Cabinets</span>
                  <span className="text-neon-green text-lg font-bold">{cabinets.length}</span>
                </div>
                <div className="flex flex-col items-center gap-1">
                  <span className="text-muted-foreground">Final Balance</span>
                  <span className="text-neon-red text-lg font-bold">${Math.floor(money).toLocaleString()}</span>
                </div>
                <div className="flex flex-col items-center gap-1">
                  <span className="text-muted-foreground">Nodes Built</span>
                  <span className="text-neon-orange text-lg font-bold">{cabinets.length + spineSwitches.length}</span>
                </div>
              </div>
              <div className="flex gap-3 justify-center">
                <Button
                  variant="outline"
                  onClick={() => resetGame()}
                  className="gap-2 border-neon-red/40 hover:border-neon-red text-neon-red hover:bg-neon-red/10"
                >
                  <RotateCcw className="size-4" />
                  New Game
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Achievement toast */}
        {newAchievement && (
          <div className="fixed bottom-16 right-2 md:right-4 left-2 md:left-auto z-50 animate-in slide-in-from-right duration-300">
            <div className="rounded-lg border border-neon-yellow/40 bg-card p-3 shadow-lg glow-green flex items-center gap-3 min-w-0 md:min-w-64">
              <span className="text-2xl">{newAchievement.def.icon}</span>
              <div className="flex-1">
                <div className="flex items-center gap-1.5 mb-0.5">
                  <Trophy className="size-3 text-neon-yellow" />
                  <span className="text-xs font-bold text-neon-yellow tracking-wider">ACHIEVEMENT UNLOCKED</span>
                </div>
                <p className="text-sm font-bold text-foreground">{newAchievement.def.label}</p>
                <p className="text-xs text-muted-foreground">{newAchievement.def.description}</p>
              </div>
              <Button
                variant="ghost"
                size="xs"
                onClick={() => dismissAchievement()}
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" />
              </Button>
            </div>
          </div>
        )}
      </div>
    </TooltipProvider>
  )
}

export default App

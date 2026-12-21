import { ChevronRight, Flame, Zap } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useGameStore } from '@/stores/gameStore'
import { burningCabinet, fireFix, outageFix } from '@/stores/alerts'

interface BannerProps {
  icon: LucideIcon
  title: string
  detail: string
  fix: string
  tone: 'red' | 'orange'
  onClick: () => void
}

function Banner({ icon: Icon, title, detail, fix, tone, onClick }: BannerProps) {
  const color = tone === 'red' ? 'text-neon-red border-neon-red/50 hover:border-neon-red' : 'text-neon-orange border-neon-orange/50 hover:border-neon-orange'
  return (
    <button
      type="button"
      onClick={onClick}
      className={`pointer-events-auto w-full md:w-80 text-left rounded-lg border bg-card/90 backdrop-blur-sm shadow-lg p-2 transition-colors hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${color}`}
    >
      <span className="flex items-center gap-2">
        <Icon className="size-4 shrink-0 animate-pulse" />
        <span className="text-xs font-bold tracking-widest">{title}</span>
        <span className="text-xs tabular-nums ml-auto text-muted-foreground">{detail}</span>
      </span>
      <span className="mt-1 flex items-center gap-1 text-xs text-foreground/80">
        <span className="min-w-0">{fix}</span>
        <ChevronRight className="size-3 shrink-0 ml-auto" />
      </span>
    </button>
  )
}

/**
 * Alerts float over the game view, so showing one never resizes the canvas. Each says what to do,
 * and clicking it opens the panel with the fix and brings the source into view.
 */
export function AlertBanners() {
  const powerOutage = useGameStore((s) => s.powerOutage)
  const ticksLeft = useGameStore((s) => s.outageTicksRemaining)
  const generators = useGameStore((s) => s.generators)
  const fireActive = useGameStore((s) => s.fireActive)
  const suppression = useGameStore((s) => s.suppressionType)
  const fireRack = useGameStore((s) => (s.fireActive ? burningCabinet(s.cabinets)?.id ?? null : null))
  // On a phone the cabinet and spine details take the bottom of the view
  const detailsOpen = useGameStore((s) => s.selectedCabinetId != null || s.selectedSpineId != null)
  if (!powerOutage && !fireActive) return null

  const goToGenerators = () => useGameStore.getState().openPanel('operations')
  const goToFire = () => {
    const s = useGameStore.getState()
    if (fireRack) {
      s.selectCabinet(fireRack)
      s.focusEquipment(fireRack)
    }
    s.openPanel('operations')
  }

  return (
    // On a phone they sit at the bottom, clear of the view controls along the top, unless details are open
    // there. On a desktop they sit above the cabinet and spine details, which shorten to start below them
    <div className={`absolute ${detailsOpen ? 'top-12' : 'bottom-3'} left-2 right-2 md:bottom-auto md:left-auto md:top-12 md:right-3 z-[31] flex flex-col items-stretch md:items-end gap-2 pointer-events-none`}>
      {powerOutage && (
        <Banner icon={Zap} tone="red" title="GRID POWER OUTAGE" detail={`${ticksLeft}t remaining`} fix={outageFix(generators, ticksLeft)} onClick={goToGenerators} />
      )}
      {fireActive && (
        <Banner
          icon={Flame}
          tone="orange"
          title={`FIRE${fireRack ? ` IN ${fireRack.toUpperCase()}` : ''}`}
          detail={suppression === 'none' ? 'No suppression' : suppression === 'water_suppression' ? 'Water' : 'Gas'}
          fix={fireFix(suppression, fireRack)}
          onClick={goToFire}
        />
      )}
    </div>
  )
}

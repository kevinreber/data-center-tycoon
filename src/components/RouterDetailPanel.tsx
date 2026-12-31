import { ArrowUpDown, Clock, GraduationCap, Network, Router, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { ROUTER_ID } from '@/stores/constants'
import { useGameStore } from '@/stores/gameStore'

/** The routers have no upgrades of their own: what they join is set by the peering agreements in the Network panel */
export function RouterDetailPanel() {
  const selected = useGameStore((s) => s.selectedSpineId === ROUTER_ID)
  // Alerts float above this panel on desktop, so it shortens to start below them
  const alerting = useGameStore((s) => s.powerOutage || s.fireActive)
  const agreements = useGameStore((s) => s.peeringAgreements)
  const latency = useGameStore((s) => s.avgLatencyMs)
  const spines = useGameStore((s) => s.spineSwitches.filter((sp) => sp.powerStatus).length)
  const selectSpine = useGameStore((s) => s.selectSpine)
  const openPanel = useGameStore((s) => s.openPanel)
  if (!selected) return null

  const learn = () => {
    // The hall opens at whatever place the address names
    history.pushState(null, '', '#learn/router')
    useGameStore.getState().setLearningOpen(true)
  }

  return (
    <TooltipProvider>
      <div data-testid="router-panel" className={`absolute bottom-1.5 right-1.5 left-1.5 md:left-auto md:bottom-3 md:right-3 w-auto md:w-72 z-30 rounded-lg border border-neon-yellow/30 bg-card/95 backdrop-blur-sm shadow-lg ${alerting ? 'max-h-[min(60vh,calc(100%-13rem))] md:max-h-[calc(100%-13rem)]' : 'max-h-[60vh] md:max-h-none'} overflow-y-auto`}>
        <div className="flex items-center justify-between px-3 py-2 border-b border-border">
          <div className="flex items-center gap-2">
            <Router className="size-3.5 text-neon-yellow" />
            <span className="text-xs font-bold text-neon-yellow tracking-widest">ROUTERS</span>
          </div>
          <Button variant="ghost" size="xs" aria-label="Close" onClick={() => selectSpine(null)} className="text-muted-foreground hover:text-foreground p-0.5 h-auto">
            <X className="size-3.5" />
          </Button>
        </div>
        <div className="p-3 flex flex-col gap-3 text-[11px]">
          <p className="leading-relaxed text-muted-foreground">
            The front door of your data center. Everything to and from the internet passes through here. There are four, two to a rack, so a router or even a whole rack can fail. They come with the building.
          </p>
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-muted-foreground"><Network className="size-3" />Spine switches connected</span>
              <span className="font-mono tabular-nums text-neon-cyan">{spines}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-muted-foreground"><Clock className="size-3" />Delay to the internet</span>
              <span className="font-mono tabular-nums">{latency} ms</span>
            </div>
          </div>
          <div>
            <div className="mb-1.5 flex items-center gap-1.5 text-muted-foreground"><ArrowUpDown className="size-3" />Internet connections</div>
            {agreements.length === 0 ? (
              <p className="leading-relaxed">Only the basic line that comes with the building. Better connections cut the delay.</p>
            ) : (
              <ul className="flex flex-col gap-0.5 rounded border border-border/50 bg-black/20 p-2 font-mono text-[10px]">
                {agreements.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-2">
                    <span className="truncate text-muted-foreground">{a.provider}</span>
                    <span className="shrink-0">{a.bandwidthGbps} Gbps, {a.latencyMs} ms</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="flex gap-2">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="outline" size="sm" onClick={() => openPanel('network')} className="flex-1 h-7 text-[10px] gap-1.5">
                  <Network className="size-3" />Connections
                </Button>
              </TooltipTrigger>
              <TooltipContent>Add or drop internet connections in the Network panel</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="outline" size="sm" onClick={learn} className="flex-1 h-7 text-[10px] gap-1.5 border-neon-green/30 text-neon-green hover:bg-neon-green/10">
                  <GraduationCap className="size-3" />Look inside
                </Button>
              </TooltipTrigger>
              <TooltipContent>Open a router in the Learning Hall. Your game waits.</TooltipContent>
            </Tooltip>
          </div>
        </div>
      </div>
    </TooltipProvider>
  )
}

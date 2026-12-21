import { Eye, Pause, Play, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useGameStore } from '@/stores/gameStore'

/** Says when time is stopped and how to start it. In the demo it shares one row with the demo notice. */
export function PausedBanner() {
  const paused = useGameStore((s) => s.gameSpeed === 0 && !s.gameOver)
  const isDemo = useGameStore((s) => s.isDemo)
  const setGameSpeed = useGameStore((s) => s.setGameSpeed)
  const exitDemo = useGameStore((s) => s.exitDemo)
  if (!paused && !isDemo) return null

  return (
    <div
      data-testid="paused-banner"
      className={`rounded-lg border p-2 flex flex-wrap items-center gap-2 shrink-0 ${paused ? 'border-neon-yellow/60 bg-neon-yellow/10' : 'border-neon-cyan/40 bg-neon-cyan/10'}`}
    >
      {paused && (
        <span role="status" className="flex items-center gap-2 text-neon-yellow motion-safe:animate-pulse">
          <Pause className="size-4" />
          <span className="text-xs font-bold tracking-widest">GAME PAUSED</span>
        </span>
      )}
      {isDemo && (
        <span className="flex items-center gap-2 text-neon-cyan">
          <Eye className="size-4" />
          <span className="text-xs font-bold tracking-wider">DEMO MODE</span>
        </span>
      )}
      <span className="text-xs text-muted-foreground compact:hidden">
        {!paused ? 'This data center is running live. Pause or change the speed at the top of the page.'
          : isDemo ? 'Time is stopped in this pre-built data center. Look around and build, or press Start to see it run.'
            : 'Time is stopped: no income, heat or research. You can still build.'}
      </span>
      <span className="ml-auto flex items-center gap-1">
        {paused && (
          <Button size="xs" onClick={() => setGameSpeed(1)} className="gap-1 bg-neon-yellow text-xs font-bold text-background hover:bg-neon-yellow/80">
            <Play className="size-3" />
            {isDemo ? 'Start' : 'Resume'}
          </Button>
        )}
        {isDemo && (
          <Button variant="ghost" size="xs" onClick={() => exitDemo()} className="text-xs text-neon-cyan hover:text-foreground gap-1">
            <X className="size-3" />
            Exit Demo
          </Button>
        )}
      </span>
    </div>
  )
}

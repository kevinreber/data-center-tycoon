import { useState } from 'react'
import { UserPlus, Users, X } from 'lucide-react'
import { MAX_STAFF_BY_TIER, SHIFT_PATTERN_CONFIG, STAFF_ROLE_CONFIG, useGameStore } from '@/stores/gameStore'
import type { ShiftPattern, StaffRole, StaffSkillLevel } from '@/stores/gameStore'
import { staffColor } from '@/game/staff'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

const LEVELS: Record<StaffSkillLevel, string> = { 1: 'Junior', 2: 'Mid', 3: 'Senior' }
const SHIFTS: Record<ShiftPattern, string> = { day_only: 'Days', day_night: 'Day + night', round_the_clock: '24/7' }
const cssColor = (s: { role: string; title?: string }) => `#${staffColor(s).toString(16).padStart(6, '0')}`

/** Hire and let go of the people who walk the floor and go to incidents, and choose their shifts */
export function StaffSection() {
  const { staff, suiteTier, money, shiftPattern, hireStaff, fireStaff, setShiftPattern } = useGameStore()
  const [role, setRole] = useState<StaffRole>('network_engineer')
  const [level, setLevel] = useState<StaffSkillLevel>(1)
  const config = STAFF_ROLE_CONFIG.find((c) => c.role === role)!
  const salary = config.baseSalary * config.salaryMultiplier[level - 1]
  const most = MAX_STAFF_BY_TIER[suiteTier]
  const full = staff.length >= most
  const option = (on: boolean) => `font-mono text-xs flex-1 ${on ? 'border-neon-cyan/60 bg-neon-cyan/15 text-neon-cyan' : ''}`

  return (
    <div>
      <div className="flex items-center gap-2 mb-2">
        <Users className="size-3 text-neon-cyan" />
        <span className="text-xs font-bold text-neon-cyan">STAFF</span>
        <Badge variant="outline" className="ml-auto font-mono text-xs">{staff.length}/{most}</Badge>
      </div>
      <p className="text-xs text-muted-foreground mb-2 leading-relaxed">Staff walk the floor and go to every incident, the right trade first.</p>
      <div className="grid grid-cols-2 gap-1 mb-1">
        {STAFF_ROLE_CONFIG.map((c) => (
          <Button key={c.role} variant="outline" size="xs" aria-pressed={role === c.role} className={option(role === c.role)} onClick={() => setRole(c.role)}>
            {c.label}
          </Button>
        ))}
      </div>
      <div className="flex gap-1 mb-1.5">
        {([1, 2, 3] as const).map((l) => (
          <Button key={l} variant="outline" size="xs" aria-pressed={level === l} className={option(level === l)} onClick={() => setLevel(l)}>
            {LEVELS[l]}
          </Button>
        ))}
      </div>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="outline" size="sm" disabled={full || money < config.hireCost} onClick={() => hireStaff(role, level)} className="w-full justify-between font-mono text-xs">
            <span className="flex items-center gap-1.5"><UserPlus className="size-3" />Hire</span>
            <span className="text-muted-foreground">${config.hireCost.toLocaleString()} + ${salary.toFixed(2)}/tick</span>
          </Button>
        </TooltipTrigger>
        <TooltipContent side="right" className="max-w-56">
          <p className="text-xs">{config.effect}</p>
        </TooltipContent>
      </Tooltip>
      {full && <p className="mt-1 text-xs text-neon-yellow">Staff is full for this suite. Upgrade it in Facility to hire more.</p>}
      {staff.length > 0 && (
        <ul className="mt-2 flex flex-col gap-1">
          {staff.map((s) => (
            <li key={s.id} className="flex items-center gap-1.5 text-xs">
              <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: cssColor(s) }} />
              <span className="truncate">{s.name}</span>
              <span className="ml-auto shrink-0 text-muted-foreground">{LEVELS[s.skillLevel]}, {Math.round(s.fatigueLevel)}% tired</span>
              <Button variant="ghost" size="xs" aria-label={`Let ${s.name} go`} title={`Let ${s.name} go`} onClick={() => fireStaff(s.id)}>
                <X className="size-3" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2 flex gap-1">
        {(Object.keys(SHIFT_PATTERN_CONFIG) as ShiftPattern[]).map((p) => (
          <Tooltip key={p}>
            <TooltipTrigger asChild>
              <Button variant="outline" size="xs" aria-pressed={shiftPattern === p} className={option(shiftPattern === p)} onClick={() => setShiftPattern(p)}>
                {SHIFTS[p]}
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right" className="max-w-56">
              <p className="text-xs">{SHIFT_PATTERN_CONFIG[p].description}</p>
              {SHIFT_PATTERN_CONFIG[p].costPerTick > 0 && <p className="text-xs text-neon-red">${SHIFT_PATTERN_CONFIG[p].costPerTick}/tick extra</p>}
            </TooltipContent>
          </Tooltip>
        ))}
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        Shifts cost {SHIFT_PATTERN_CONFIG[shiftPattern].costPerTick > 0 ? `$${SHIFT_PATTERN_CONFIG[shiftPattern].costPerTick.toLocaleString()}/tick` : 'nothing'} on top of salaries
      </p>
    </div>
  )
}

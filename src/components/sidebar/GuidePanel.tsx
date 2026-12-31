import { Github, Bug, GitPullRequest, BookOpen, RotateCw } from 'lucide-react'
import { useGameStore, ENVIRONMENT_CONFIG, SIM, SPACING_CONFIG, COOLING_CONFIG, INROW_COOLING_OPTIONS, COOLING_UNIT_CONFIG, OPS_TIER_CONFIG, SERVER_CONFIG_OPTIONS, ZONE_BONUS_CONFIG, WORKLOAD_CONFIG, ADVANCED_TIER_CONFIG, SPOT_COMPUTE_CONFIG, SITE_TYPE_CONFIG, INTER_SITE_LINK_CONFIG, MAX_LINKS_PER_SITE, EDGE_POP_CDN_REVENUE_PER_GBPS, DATA_SOVEREIGNTY_CONFIG, MULTI_SITE_CONTRACT_CATALOG, STAFF_TRANSFER_CONFIG, DEMAND_GROWTH_CONFIG, DISASTER_PREP_CONFIG, NACL_POLICY_CONFIG } from '@/stores/gameStore'
import { Button } from '@/components/ui/button'

const REPO_URL = 'https://github.com/kevinreber/data-center-tycoon'

export function GuidePanel() {
  const money = useGameStore((s) => s.money)
  const cabinets = useGameStore((s) => s.cabinets)
  const tutorialCompleted = useGameStore((s) => s.tutorialCompleted)
  const tutorialStepIndex = useGameStore((s) => s.tutorialStepIndex)
  const replayTutorial = useGameStore((s) => s.replayTutorial)

  const tutorialInProgress = tutorialStepIndex >= 0 && !tutorialCompleted

  return (
    <div className="flex flex-col gap-3">
      {/* Replay Tutorial */}
      <div className="rounded-lg border border-neon-green/20 bg-neon-green/5 p-3">
        <div className="flex items-center gap-2 mb-2">
          <BookOpen className="size-3.5 text-neon-green" />
          <span className="text-xs font-bold text-neon-green tracking-widest">GUIDED TUTORIAL</span>
        </div>
        <p className="text-xs font-mono text-muted-foreground mb-2">
          {tutorialCompleted
            ? 'You\'ve completed the guided tutorial. Replay it anytime to refresh your knowledge.'
            : tutorialInProgress
              ? 'Tutorial in progress — follow the steps at the bottom of the screen.'
              : 'Walk through the basics of building and managing your data center.'}
        </p>
        <Button
          variant="outline"
          size="sm"
          className="text-xs gap-1.5 font-mono w-full border-neon-green/30 text-neon-green hover:bg-neon-green/10"
          onClick={() => replayTutorial()}
          disabled={tutorialInProgress}
        >
          <RotateCw className="size-3" />
          {tutorialInProgress ? 'Tutorial In Progress...' : 'Replay Tutorial'}
        </Button>
      </div>

      <div className="rounded-lg border border-neon-green/20 bg-neon-green/5 p-3 glow-green">
        <p className="text-xs font-bold text-neon-green mb-2">GETTING STARTED</p>
        <ol className="text-xs font-mono text-muted-foreground space-y-2 list-decimal list-inside">
          <li>
            <strong className="text-foreground">Build cabinets</strong>
            {' '}&mdash; Choose an environment type, then add cabinets to the grid.
          </li>
          <li>
            <strong className="text-foreground">Choose environments</strong>
            {' '}&mdash; <span style={{ color: ENVIRONMENT_CONFIG.production.color }}>Production</span> earns full revenue.
            {' '}<span style={{ color: ENVIRONMENT_CONFIG.lab.color }}>Lab</span> runs cooler at 25% revenue.
            {' '}<span style={{ color: ENVIRONMENT_CONFIG.management.color }}>Management</span> reduces cooling costs facility-wide.
          </li>
          <li>
            <strong className="text-foreground">Fill &amp; connect</strong>
            {' '}&mdash; Add <span className="text-neon-green">Servers</span> (up to 4/cabinet),
            {' '}<span className="text-neon-cyan">Leaf Switches</span> (ToR), and
            {' '}<span className="text-neon-orange">Spine Switches</span> for the fabric.
            {' '}The <span className="text-neon-yellow">Routers</span> beside the spines come with the building and join it to the internet.
          </li>
          <li>
            <strong className="text-foreground">Scale smart</strong>
            {' '}&mdash; Servers generate <span className="text-neon-yellow">${SIM.revenuePerServer}/tick</span>.
            As you grow, add Management cabinets to control rising cooling costs.
          </li>
          <li>
            <strong className="text-foreground">Upgrade facility</strong>
            {' '}&mdash; Start in a small suite and migrate to bigger ones in the
            {' '}<span className="text-neon-cyan">FACILITY</span> panel when you need more space.
          </li>
        </ol>
      </div>

      <div className="rounded-lg border border-neon-cyan/20 bg-neon-cyan/5 p-3">
        <p className="text-xs font-bold text-neon-cyan mb-2">READING THE FLOOR</p>
        <ul className="text-[11px] font-mono text-muted-foreground space-y-1 list-disc list-inside">
          <li>
            The view toggles along the top of the floor switch overlays on and off:
            {' '}<span className="text-neon-yellow">Traffic</span> (leaf-to-spine links colored by load),
            {' '}<span className="text-[#aa44ff]">InfiniBand</span> (GPU pod fabric),
            {' '}<span className="text-neon-red">Heat map</span> (racks colored by temperature) and
            {' '}<span className="text-neon-green">Free slots</span> (cabinets with room for another server)
          </li>
          <li>
            <span className="text-neon-cyan">3D</span> opens the hall at real-world scale. Choose <strong className="text-foreground">Look up</strong> to study the overhead cabling, click a rack to trace its cables to the spines, or click a machine on the wall to see what it does. <strong className="text-foreground">Techs</strong> shows or hides your staff in both views, <strong className="text-foreground">Free slots</strong> marks racks with room for a server, and <strong className="text-foreground">Hide ceiling</strong> clears the view from above. You can build here too: start from the Build panel and follow the colors on the floor
          </li>
          <li>
            <span className="text-neon-cyan">Learn</span> opens the Learning Hall: walk a sample hall, click any rack, switch or machine to see what it is for, open racks, servers, switches, cooling machines and a GPU, or follow a job from end to end, like an AI answering a question. It also plays out common incidents, such as a power cut or a fire. Your game waits while you are there
          </li>
          <li>To free up space, click a cabinet and choose <strong className="text-foreground">Remove Cabinet</strong>. There is no refund, and its servers become e-waste. GPU pods are removed as a whole</li>
          <li>Hot racks glow, fires and incidents pulse an outline, and GPU nodes with ECC faults light up red</li>
          <li>Blinking LEDs mean a rack is powered and working; a dark rack is switched off</li>
          <li>Prefer the original look? Pick <strong className="text-foreground">Classic</strong> under Hardware style in <span className="text-neon-cyan">SETTINGS</span></li>
        </ul>
      </div>

      {/* Bankruptcy warning */}
      <div className="rounded-lg border border-neon-red/20 bg-neon-red/5 p-3">
        <p className="text-xs font-bold text-neon-red mb-2">BANKRUPTCY &amp; GAME OVER</p>
        <p className="text-xs font-mono text-muted-foreground mb-2">
          If your cash falls below <span className="text-neon-red">-$10,000</span> for <strong className="text-foreground">30 consecutive ticks</strong>, your company goes bankrupt and the game ends.
          A warning counter appears in the status bar when you&rsquo;re in the danger zone.
        </p>
        <ul className="text-xs font-mono text-muted-foreground space-y-1 list-disc list-inside">
          <li>Reduce expenses: power down idle cabinets, cancel unneeded peering or insurance</li>
          <li>Boost revenue: take a loan, accept contracts, sell spot compute</li>
          <li>Sandbox mode disables bankruptcy &mdash; toggle it in <span className="text-neon-cyan">SETTINGS</span></li>
        </ul>
      </div>

      {/* Layout strategy guide */}
      <div className="rounded-lg border border-neon-cyan/20 bg-neon-cyan/5 p-3">
        <p className="text-xs font-bold text-neon-cyan mb-2">LAYOUT &amp; AISLES</p>
        <p className="text-xs font-mono text-muted-foreground mb-2">
          Your facility has pre-built <strong className="text-foreground">cabinet rows</strong> with cold aisles between them.
          Cabinet facing (N/S) is enforced by the row layout &mdash; no manual rotation needed.
          Colored overlays show airflow zones during placement.
        </p>
        <div className="space-y-2">
          <div className="flex gap-2 items-start">
            <div className="w-3 h-3 rounded-sm shrink-0 mt-0.5" style={{ backgroundColor: '#4488ff' }} />
            <div className="text-xs font-mono">
              <strong className="text-[#4488ff]">Cold Aisle</strong>
              <span className="text-muted-foreground"> &mdash; Intake side. Keep clear for cool air supply. Open front = <span className="text-neon-green">-{SPACING_CONFIG.openFrontCoolingBonus}&deg;C/tick</span> cooling bonus.</span>
            </div>
          </div>
          <div className="flex gap-2 items-start">
            <div className="w-3 h-3 rounded-sm shrink-0 mt-0.5" style={{ backgroundColor: '#ff8844' }} />
            <div className="text-xs font-mono">
              <strong className="text-[#ff8844]">Hot Exhaust</strong>
              <span className="text-muted-foreground"> &mdash; Exhaust side. Keep clear so heat can escape. Open rear = <span className="text-neon-green">-{SPACING_CONFIG.openRearCoolingBonus}&deg;C/tick</span> cooling bonus.</span>
            </div>
          </div>
          <div className="flex gap-2 items-start">
            <div className="w-3 h-3 rounded-sm shrink-0 mt-0.5" style={{ backgroundColor: '#aaaa44' }} />
            <div className="text-xs font-mono">
              <strong className="text-[#aaaa44]">Access</strong>
              <span className="text-muted-foreground"> &mdash; Side walkway for DC techs. No access = <span className="text-neon-red">{SPACING_CONFIG.noAccessMaintenanceCostMult}x</span> maintenance cost.</span>
            </div>
          </div>
          <div className="flex gap-2 items-start">
            <div className="w-3 h-3 rounded-sm shrink-0 mt-0.5" style={{ backgroundColor: '#ff4444' }} />
            <div className="text-xs font-mono">
              <strong className="text-[#ff4444]">Blocked</strong>
              <span className="text-muted-foreground"> &mdash; Airflow obstructed. Causes <span className="text-neon-red">+{SPACING_CONFIG.adjacentHeatPenalty}&deg;C/tick</span> heat per neighbor. Fire can spread!</span>
            </div>
          </div>
        </div>
        <div className="mt-2 pt-2 border-t border-neon-cyan/10">
          <p className="text-[10px] font-mono text-muted-foreground">
            <strong className="text-foreground">Pro tip:</strong> The row layout handles hot/cold aisle separation automatically.
            Fill both sides of an aisle to earn up to {Math.round(SPACING_CONFIG.maxAisleSpacingBonus * 100)}% cooling bonus.
            At Standard tier+, upgrade aisles with <strong className="text-foreground">containment</strong> for even better cooling.
          </p>
        </div>
      </div>

      {/* Flexible row placement */}
      <div className="rounded-lg border border-neon-orange/20 bg-neon-orange/5 p-3">
        <p className="text-xs font-bold text-neon-orange mb-2">FLEXIBLE ROW PLACEMENT</p>
        <p className="text-xs font-mono text-muted-foreground mb-2">
          Enable <strong className="text-foreground">Custom Row Mode</strong> in the <span className="text-neon-cyan">BUILD</span> panel to take full control of your floor plan.
        </p>
        <ul className="text-xs font-mono text-muted-foreground space-y-1 list-disc list-inside">
          <li><strong className="text-foreground">Move rows</strong> &mdash; Reposition rows up or down on the grid (fire code spacing enforced)</li>
          <li><strong className="text-foreground">Resize rows</strong> &mdash; Shrink or expand row slot count to fit your layout</li>
          <li><strong className="text-foreground">Flip facing</strong> &mdash; Reverse a row&rsquo;s cabinet facing direction (N&harr;S)</li>
          <li><strong className="text-foreground">Add/remove rows</strong> &mdash; Add new cabinet rows or remove empty ones</li>
        </ul>
        <div className="mt-2 pt-2 border-t border-neon-orange/10">
          <p className="text-[10px] font-mono text-muted-foreground">
            <strong className="text-foreground">Note:</strong> Rows must maintain minimum fire code spacing. Cabinets on a moved row are automatically repositioned. You can only remove rows with no placed cabinets.
          </p>
        </div>
      </div>

      {/* Cooling & thermal management strategy */}
      <div className="rounded-lg border border-neon-red/20 bg-neon-red/5 p-3">
        <p className="text-xs font-bold text-neon-red mb-2">COOLING &amp; THERMAL MANAGEMENT</p>
        <p className="text-xs font-mono text-muted-foreground mb-2">
          Every server generates <span className="text-neon-red">+{SIM.heatPerServer}&deg;C/tick</span> of heat.
          Air cooling is always active and removes <span className="text-neon-cyan">-{COOLING_CONFIG.air.coolingRate}&deg;C/tick</span> automatically &mdash; but
          it can&rsquo;t keep up as you add more servers.
        </p>

        <div className="space-y-2 mb-2">
          <p className="text-[10px] font-mono font-bold text-neon-yellow">WHY COOLING MATTERS</p>
          <ul className="text-xs font-mono text-muted-foreground space-y-1 list-disc list-inside">
            <li>
              Above <span className="text-neon-yellow">{SIM.throttleTemp}&deg;C</span>: servers are <strong className="text-neon-red">thermally throttled</strong> and earn only <strong className="text-neon-red">50% revenue</strong>
            </li>
            <li>
              Above <span className="text-neon-red">{SIM.criticalTemp}&deg;C</span>: risk of <strong className="text-neon-red">fire</strong> that can destroy equipment
            </li>
            <li>
              Higher heat = higher <strong className="text-foreground">cooling power overhead</strong>, eating into your profits
            </li>
          </ul>
        </div>

        <div className="space-y-2">
          <p className="text-[10px] font-mono font-bold text-neon-cyan">COOLING STRATEGIES (CHEAPEST FIRST)</p>
          <ol className="text-xs font-mono text-muted-foreground space-y-1.5 list-decimal list-inside">
            <li>
              <strong className="text-foreground">Fill both sides of aisles</strong> (free)
              <span className="text-muted-foreground"> &mdash; Populate cabinet rows on both sides of each aisle for up to {Math.round(SPACING_CONFIG.maxAisleSpacingBonus * 100)}% cooling bonus. Upgrade with containment ($15k/aisle) for extra efficiency.</span>
            </li>
            <li>
              <strong className="text-foreground">Management cabinets</strong> (${(2000).toLocaleString()}/cab)
              <span className="text-muted-foreground"> &mdash; Each management server cuts cooling overhead by 3% (max 30%). Great long-term investment.</span>
            </li>
            <li>
              <strong className="text-foreground">In-row cooling units</strong> (${INROW_COOLING_OPTIONS[0].cost.toLocaleString()}&ndash;${INROW_COOLING_OPTIONS[2].cost.toLocaleString()})
              <span className="text-muted-foreground"> &mdash; Place next to hot cabinets for targeted {INROW_COOLING_OPTIONS[0].coolingBonus}&ndash;{INROW_COOLING_OPTIONS[2].coolingBonus}&deg;C/tick extra cooling.</span>
            </li>
            <li>
              <strong className="text-foreground">Cooling units</strong> ($3,000&ndash;$60,000)
              <span className="text-muted-foreground"> &mdash; Placeable infrastructure with coverage zones. {COOLING_UNIT_CONFIG.map(c => `${c.label}: ${c.coolingRate}&deg;C/tick, range ${c.range}`).join('; ')}. Units degrade when serving more cabinets than their max capacity.</span>
            </li>
            <li>
              <strong className="text-foreground">Water cooling upgrade</strong> (${COOLING_CONFIG.water.upgradeCost.toLocaleString()})
              <span className="text-muted-foreground"> &mdash; Facility-wide upgrade: {COOLING_CONFIG.water.coolingRate}&deg;C/tick removal and {Math.round(COOLING_CONFIG.water.overheadReduction * 100)}% lower PUE overhead. Best for 8+ cabinets.</span>
            </li>
          </ol>
        </div>

        <div className="mt-2 pt-2 border-t border-neon-red/10">
          <p className="text-[10px] font-mono text-muted-foreground">
            <strong className="text-foreground">Rule of thumb:</strong> With air cooling, 1 cabinet handles ~1 server comfortably.
            At 3&ndash;4 servers per cabinet, you&rsquo;ll need layout bonuses or in-row cooling to stay under {SIM.throttleTemp}&deg;C.
            Water cooling is the long-term solution for any serious operation.
          </p>
        </div>
      </div>

      {/* New systems guide */}
      <div className="rounded-lg border border-[#44cc44]/20 bg-[#44cc44]/5 p-3">
        <p className="text-xs font-bold text-[#44cc44] mb-2">CARBON &amp; ENVIRONMENT</p>
        <ul className="text-xs font-mono text-muted-foreground space-y-1 list-disc list-inside">
          <li><strong className="text-foreground">Energy sources</strong> &mdash; Switch from grid to solar/wind to cut carbon.</li>
          <li><strong className="text-foreground">Carbon tax</strong> &mdash; Escalates over time. Green certs reduce it.</li>
          <li><strong className="text-foreground">E-waste</strong> &mdash; Server refreshes create e-waste. Recycle it properly!</li>
          <li><strong className="text-foreground">Green certs</strong> &mdash; Maintain low PUE &amp; clean energy for revenue bonuses.</li>
        </ul>
      </div>

      <div className="rounded-lg border border-[#ff8844]/20 bg-[#ff8844]/5 p-3">
        <p className="text-xs font-bold text-[#ff8844] mb-2">SECURITY &amp; COMPLIANCE</p>
        <ul className="text-xs font-mono text-muted-foreground space-y-1 list-disc list-inside">
          <li><strong className="text-foreground">Security tiers</strong> &mdash; Upgrade from Basic to Maximum for better defense.</li>
          <li><strong className="text-foreground">Compliance</strong> &mdash; Audit for SOC 2, HIPAA, PCI-DSS, or FedRAMP.</li>
          <li><strong className="text-foreground">Premium contracts</strong> &mdash; Compliance certs unlock high-value contracts.</li>
          <li><strong className="text-foreground">Intrusions</strong> &mdash; Security features block tailgating &amp; break-ins.</li>
        </ul>
      </div>

      <div className="rounded-lg border border-[#ff4444]/20 bg-[#ff4444]/5 p-3">
        <p className="text-xs font-bold text-[#ff4444] mb-2">NETWORK ACCESS CONTROL LISTS (NACLs)</p>
        <p className="text-xs font-mono text-muted-foreground mb-2">
          Set a NACL policy in the <span className="text-neon-cyan">SECURITY</span> panel to add network-level defense against DDoS and ransomware attacks. Higher policies provide stronger protection but reduce bandwidth throughput.
        </p>
        <div className="space-y-1.5">
          {NACL_POLICY_CONFIG.map((cfg) => (
            <div key={cfg.policy} className="flex gap-2 items-start">
              <div className="w-3 h-3 rounded-sm shrink-0 mt-0.5" style={{ backgroundColor: cfg.color }} />
              <div className="text-xs font-mono">
                <strong style={{ color: cfg.color }}>{cfg.label}</strong>
                <span className="text-muted-foreground"> &mdash; ${cfg.costPerTick}/tick, {Math.round(cfg.networkDefenseBonus * 100)}% network defense, -{Math.round(cfg.bandwidthOverhead * 100)}% bandwidth. Requires {cfg.requiredSecurityTier} security.</span>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-2 pt-2 border-t border-[#ff4444]/10">
          <p className="text-[10px] font-mono text-muted-foreground">
            <strong className="text-foreground">Tradeoff:</strong> Stricter policies cost more and reduce throughput, but block network attacks (DDoS, ransomware) automatically each tick. Zero Trust is the strongest but takes 10% bandwidth.
          </p>
        </div>
      </div>

      <div className="rounded-lg border border-neon-cyan/20 bg-neon-cyan/5 p-3">
        <p className="text-xs font-bold text-neon-cyan mb-2">MARKET &amp; COMPETITORS</p>
        <ul className="text-xs font-mono text-muted-foreground space-y-1 list-disc list-inside">
          <li><strong className="text-foreground">Competitors</strong> &mdash; AI rivals appear as you grow (up to 3).</li>
          <li><strong className="text-foreground">Contract bidding</strong> &mdash; Accept contracts before competitors win them.</li>
          <li><strong className="text-foreground">Price wars</strong> &mdash; Competitors may slash prices, reducing market revenue.</li>
          <li><strong className="text-foreground">Staff poaching</strong> &mdash; Counter-offer or lose staff to rivals.</li>
        </ul>
      </div>

      <div className="rounded-lg border border-neon-yellow/20 bg-neon-yellow/5 p-3">
        <p className="text-xs font-bold text-neon-yellow mb-2">OPERATIONS PROGRESSION</p>
        <p className="text-xs font-mono text-muted-foreground mb-2">
          Level up your operations maturity to handle incidents like a pro. Find it in the <span className="text-neon-cyan">OPERATIONS</span> panel.
        </p>
        <div className="space-y-1.5">
          {OPS_TIER_CONFIG.map((tier) => (
            <div key={tier.id} className="flex gap-2 items-start">
              <div className="w-3 h-3 rounded-sm shrink-0 mt-0.5" style={{ backgroundColor: tier.color }} />
              <div className="text-xs font-mono">
                <strong style={{ color: tier.color }}>{tier.label}</strong>
                <span className="text-muted-foreground"> &mdash; {tier.description}</span>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-2 pt-2 border-t border-neon-yellow/10">
          <p className="text-[10px] font-mono text-muted-foreground">
            <strong className="text-foreground">Key benefits:</strong> Fewer incidents, faster auto-resolve, cheaper resolve costs, and boosted staff effectiveness. Unlock higher tiers by hiring staff, researching tech, and building reputation.
          </p>
        </div>
      </div>

      {/* Server configurations */}
      <div className="rounded-lg border border-neon-green/20 bg-neon-green/5 p-3">
        <p className="text-xs font-bold text-neon-green mb-2">SERVER CONFIGURATIONS</p>
        <p className="text-xs font-mono text-muted-foreground mb-2">
          Choose a server build to match your customer base. Set in the <span className="text-neon-cyan">EQUIPMENT</span> panel.
        </p>
        <div className="space-y-1.5">
          {SERVER_CONFIG_OPTIONS.map((cfg) => (
            <div key={cfg.id} className="flex gap-2 items-start">
              <div className="w-3 h-3 rounded-sm shrink-0 mt-0.5" style={{ backgroundColor: cfg.color }} />
              <div className="text-xs font-mono">
                <strong style={{ color: cfg.color }}>{cfg.label}</strong>
                <span className="text-muted-foreground"> &mdash; {cfg.revenueMultiplier}x revenue, {cfg.heatMultiplier}x heat, {cfg.powerMultiplier}x power. Best for {cfg.bestFor.join(', ')}.</span>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-2 pt-2 border-t border-neon-green/10">
          <p className="text-[10px] font-mono text-muted-foreground">
            <strong className="text-foreground">Pro tip:</strong> Match server configs to customer types for up to 30% bonus revenue. GPU Accelerated is high risk/high reward &mdash; 2.2x heat!
          </p>
        </div>
      </div>

      {/* Zone bonuses */}
      <div className="rounded-lg border border-neon-yellow/20 bg-neon-yellow/5 p-3">
        <p className="text-xs font-bold text-neon-yellow mb-2">ZONE BONUSES</p>
        <p className="text-xs font-mono text-muted-foreground mb-2">
          Place <strong className="text-foreground">{ZONE_BONUS_CONFIG.minClusterSize}+ adjacent cabinets</strong> of the same environment or customer type to form a zone. Zones grant passive bonuses.
        </p>
        <div className="space-y-1">
          <p className="text-[10px] font-mono font-bold text-neon-yellow">ENVIRONMENT ZONES</p>
          <ul className="text-xs font-mono text-muted-foreground space-y-0.5 list-disc list-inside">
            <li><span style={{ color: ENVIRONMENT_CONFIG.production.color }}>Production</span> zone: <span className="text-neon-green">+{ZONE_BONUS_CONFIG.environmentBonus.production.revenueBonus}%</span> revenue</li>
            <li><span style={{ color: ENVIRONMENT_CONFIG.lab.color }}>Lab</span> zone: <span className="text-neon-green">-{Math.abs(ZONE_BONUS_CONFIG.environmentBonus.lab.heatReduction)}%</span> heat</li>
            <li><span style={{ color: ENVIRONMENT_CONFIG.management.color }}>Management</span> zone: <span className="text-neon-green">-{Math.abs(ZONE_BONUS_CONFIG.environmentBonus.management.heatReduction)}%</span> heat</li>
          </ul>
        </div>
        <div className="mt-1.5 space-y-1">
          <p className="text-[10px] font-mono font-bold text-neon-yellow">CUSTOMER TYPE ZONES</p>
          <p className="text-xs font-mono text-muted-foreground">
            Same customer type clusters grant <span className="text-neon-green">+5&ndash;10%</span> revenue. AI Training zones give the highest bonus (+10%).
          </p>
        </div>
      </div>

      {/* Infrastructure upgrades */}
      <div className="rounded-lg border border-[#8888ff]/20 bg-[#8888ff]/5 p-3">
        <p className="text-xs font-bold text-[#8888ff] mb-2">INFRASTRUCTURE UPGRADES</p>
        <p className="text-xs font-mono text-muted-foreground mb-2">
          Upgrade your facility&rsquo;s infrastructure in the <span className="text-neon-cyan">INFRASTRUCTURE</span> panel.
        </p>
        <div className="space-y-2">
          <div className="text-xs font-mono">
            <strong className="text-foreground">Row-end slots</strong>
            <span className="text-muted-foreground"> &mdash; Mount PDUs ($4k, +15% efficiency), coolers ($6k, -1&deg;C/row), fire panels ($3.5k), or patch panels ($2.5k) at row ends.</span>
          </div>
          <div className="text-xs font-mono">
            <strong className="text-foreground">Aisle widths</strong>
            <span className="text-muted-foreground"> &mdash; Standard (free) &rarr; Wide ($8k, +15% maint speed, +3% cooling) &rarr; Extra Wide ($15k, +30% maint, +6% cooling).</span>
          </div>
          <div className="text-xs font-mono">
            <strong className="text-foreground">Raised floor</strong>
            <span className="text-muted-foreground"> &mdash; None &rarr; Basic 12&quot; ($25k, +8% cooling) &rarr; Advanced 24&quot; ($60k, +15% cooling). Enables underfloor cable conduits.</span>
          </div>
          <div className="text-xs font-mono">
            <strong className="text-foreground">Cable management</strong>
            <span className="text-muted-foreground"> &mdash; None &rarr; Overhead trays ($15k, 40% mess reduction) &rarr; Underfloor conduits ($20k, 60% reduction, requires raised floor).</span>
          </div>
          <div className="text-xs font-mono">
            <strong className="text-foreground">Busways &amp; cross-connects</strong>
            <span className="text-muted-foreground"> &mdash; Overhead power distribution and direct physical connections between equipment.</span>
          </div>
          <div className="text-xs font-mono">
            <strong className="text-foreground">Chiller plants &amp; pipes</strong>
            <span className="text-muted-foreground"> &mdash; Connect chiller plants to CRAH units via cooling pipes for boosted cooling efficiency.</span>
          </div>
        </div>
      </div>

      {/* Workloads */}
      <div className="rounded-lg border border-[#ff44aa]/20 bg-[#ff44aa]/5 p-3">
        <p className="text-xs font-bold text-[#ff44aa] mb-2">WORKLOADS</p>
        <p className="text-xs font-mono text-muted-foreground mb-2">
          Assign temporary compute jobs to cabinets for bonus payouts. Found in the <span className="text-neon-cyan">EQUIPMENT</span> panel.
        </p>
        <div className="space-y-1.5">
          {WORKLOAD_CONFIG.map((wl) => (
            <div key={wl.type} className="flex gap-2 items-start">
              <div className="w-3 h-3 rounded-sm shrink-0 mt-0.5" style={{ backgroundColor: wl.color }} />
              <div className="text-xs font-mono">
                <strong style={{ color: wl.color }}>{wl.label}</strong>
                <span className="text-muted-foreground"> &mdash; {wl.durationTicks} ticks, ${wl.basePayout.toLocaleString()} payout, {wl.heatMultiplier}x heat.{wl.failOnOverheat ? ` Fails above ${wl.failTemp}\u00B0C!` : ''}</span>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-2 pt-2 border-t border-[#ff44aa]/10">
          <p className="text-[10px] font-mono text-muted-foreground">
            <strong className="text-foreground">Warning:</strong> Workloads multiply heat generation. Ensure adequate cooling before launching AI Training jobs &mdash; overheating kills the workload and you lose the payout.
          </p>
        </div>
      </div>

      {/* Spot compute market */}
      <div className="rounded-lg border border-neon-yellow/20 bg-neon-yellow/5 p-3">
        <p className="text-xs font-bold text-neon-yellow mb-2">SPOT COMPUTE MARKET</p>
        <p className="text-xs font-mono text-muted-foreground mb-2">
          Allocate spare server capacity to the dynamic spot market for extra revenue. Managed in <span className="text-neon-cyan">OPERATIONS</span>.
        </p>
        <ul className="text-xs font-mono text-muted-foreground space-y-1 list-disc list-inside">
          <li>Spot price fluctuates between <span className="text-neon-green">{SPOT_COMPUTE_CONFIG.minPriceMultiplier}x</span>&ndash;<span className="text-neon-green">{SPOT_COMPUTE_CONFIG.maxPriceMultiplier}x</span> base rate</li>
          <li>Prices are <strong className="text-foreground">inversely correlated</strong> with regular demand &mdash; sell when regular traffic is low</li>
          <li>Volatility: {Math.round(SPOT_COMPUTE_CONFIG.volatility * 100)}% max change per tick</li>
        </ul>
      </div>

      {/* 42U rack model */}
      <div className="rounded-lg border border-neon-cyan/20 bg-neon-cyan/5 p-3">
        <p className="text-xs font-bold text-neon-cyan mb-2">42U RACK MODEL</p>
        <p className="text-xs font-mono text-muted-foreground mb-2">
          Click any cabinet to open its detail panel. The <strong className="text-foreground">42U rack view</strong> shows per-U equipment placement &mdash; install servers, switches, UPS, patch panels, and more in specific rack positions.
        </p>
        <ul className="text-xs font-mono text-muted-foreground space-y-1 list-disc list-inside">
          <li>8 equipment types from 1U servers to 4U storage arrays</li>
          <li>Each piece has unique power draw, heat output, and revenue</li>
          <li>Plan rack layout carefully &mdash; 42U fills up fast!</li>
        </ul>
      </div>

      {/* Advanced tiers */}
      <div className="rounded-lg border border-[#ff4444]/20 bg-[#ff4444]/5 p-3">
        <p className="text-xs font-bold text-[#ff4444] mb-2">ADVANCED SCALING TIERS</p>
        <p className="text-xs font-mono text-muted-foreground mb-2">
          Beyond Enterprise, unlock ultra-late-game tiers in the <span className="text-neon-cyan">FACILITY</span> panel.
        </p>
        <div className="space-y-1.5">
          {ADVANCED_TIER_CONFIG.map((tier) => (
            <div key={tier.tier} className="text-xs font-mono">
              <strong className="text-foreground">{tier.label}</strong>
              <span className="text-muted-foreground"> &mdash; ${tier.unlockCost.toLocaleString()} unlock. {tier.maxCabinets} max cabinets, {tier.coolingRate}&deg;C/tick cooling, {tier.powerCostMultiplier}x power cost.</span>
            </div>
          ))}
        </div>
      </div>

      {/* Multi-site expansion */}
      <div className="rounded-lg border border-[#00ccff]/20 bg-[#00ccff]/5 p-3">
        <p className="text-xs font-bold text-[#00ccff] mb-2">MULTI-SITE EXPANSION</p>
        <p className="text-xs font-mono text-muted-foreground mb-2">
          Expand beyond a single facility! Open the <span className="text-neon-cyan">WORLD MAP</span> panel to build a global network.
        </p>
        <div className="space-y-2">
          <div>
            <p className="text-[10px] font-mono font-bold text-[#00ccff] mb-1">SITE TYPES</p>
            <div className="space-y-1">
              {Object.values(SITE_TYPE_CONFIG).map((st) => (
                <div key={st.type} className="text-xs font-mono">
                  <strong className="text-foreground">{st.label}</strong>
                  <span className="text-muted-foreground"> &mdash; ${st.purchaseCost.toLocaleString()}, {st.constructionTicks} tick build, up to {st.maxCabinets} cabinets.</span>
                </div>
              ))}
            </div>
          </div>
          <div>
            <p className="text-[10px] font-mono font-bold text-[#00ccff] mb-1">REGIONS</p>
            <p className="text-xs font-mono text-muted-foreground">
              15 global regions with unique profiles &mdash; power costs, labor rates, climate, demand, and disaster risks all vary by location. Research regions before expanding.
            </p>
          </div>
        </div>
      </div>

      {/* Inter-site networking */}
      <div className="rounded-lg border border-[#ff44ff]/20 bg-[#ff44ff]/5 p-3">
        <p className="text-xs font-bold text-[#ff44ff] mb-2">INTER-SITE NETWORKING</p>
        <p className="text-xs font-mono text-muted-foreground mb-2">
          Connect your sites with dedicated network links. Managed in the <span className="text-neon-cyan">WORLD MAP</span> panel.
        </p>
        <div className="space-y-1.5 mb-2">
          {Object.values(INTER_SITE_LINK_CONFIG).map((link) => (
            <div key={link.type} className="text-xs font-mono">
              <strong className="text-foreground">{link.label}</strong>
              <span className="text-muted-foreground"> &mdash; {link.bandwidthGbps} Gbps, {link.baseLatencyMs}ms, ${link.installCost.toLocaleString()} install, ${link.costPerTick}/tick. {Math.round(link.reliability * 100)}% uptime.{link.sameContinentOnly ? ' Same continent only.' : ''}{link.crossContinentOnly ? ' Cross-continent only.' : ''}</span>
            </div>
          ))}
        </div>
        <div className="mt-2 pt-2 border-t border-[#ff44ff]/10">
          <p className="text-[10px] font-mono text-muted-foreground">
            <strong className="text-foreground">Edge PoPs</strong> generate <span className="text-neon-green">${EDGE_POP_CDN_REVENUE_PER_GBPS}/Gbps</span> CDN revenue when connected with a backhaul link.
            Max {MAX_LINKS_PER_SITE} links per site.
          </p>
        </div>
      </div>

      {/* Regional incidents & disaster prep */}
      <div className="rounded-lg border border-neon-red/20 bg-neon-red/5 p-3">
        <p className="text-xs font-bold text-neon-red mb-2">REGIONAL INCIDENTS &amp; DISASTER PREP</p>
        <p className="text-xs font-mono text-muted-foreground mb-2">
          Each region faces unique natural disasters. Prepare your sites to mitigate damage and keep operations running.
        </p>
        <div className="space-y-1.5 mb-2">
          {Object.values(DISASTER_PREP_CONFIG).map((prep) => (
            <div key={prep.type} className="text-xs font-mono">
              <strong className="text-foreground">{prep.label}</strong>
              <span className="text-muted-foreground"> &mdash; ${prep.cost.toLocaleString()}, {Math.round(prep.damageReduction * 100)}% damage reduction, ${prep.maintenanceCostPerTick}/tick upkeep.</span>
            </div>
          ))}
        </div>
        <div className="mt-2 pt-2 border-t border-neon-red/10">
          <p className="text-[10px] font-mono text-muted-foreground">
            <strong className="text-foreground">Tip:</strong> Check each region&rsquo;s disaster profile before expanding. Earthquake-prone areas need seismic reinforcement; coastal regions need flood barriers.
          </p>
        </div>
      </div>

      {/* Demand growth & market trends */}
      <div className="rounded-lg border border-neon-green/20 bg-neon-green/5 p-3">
        <p className="text-xs font-bold text-neon-green mb-2">DEMAND GROWTH &amp; MARKET TRENDS</p>
        <p className="text-xs font-mono text-muted-foreground mb-2">
          Regional demand changes over time. Markets cycle through three phases:
        </p>
        <div className="space-y-1.5">
          <div className="text-xs font-mono">
            <strong className="text-neon-green">&#9650; Emerging</strong>
            <span className="text-muted-foreground"> &mdash; Demand below {Math.round(DEMAND_GROWTH_CONFIG.emergingThreshold * 100)}%. Grows at +{Math.round(DEMAND_GROWTH_CONFIG.emergingGrowthRate * 100)}% every {DEMAND_GROWTH_CONFIG.growthInterval} ticks. Get in early!</span>
          </div>
          <div className="text-xs font-mono">
            <strong className="text-neon-yellow">&#9679; Stable</strong>
            <span className="text-muted-foreground"> &mdash; Demand between {Math.round(DEMAND_GROWTH_CONFIG.emergingThreshold * 100)}&ndash;{Math.round(DEMAND_GROWTH_CONFIG.saturatedThreshold * 100)}%. Grows slowly at +{Math.round(DEMAND_GROWTH_CONFIG.stableGrowthRate * 100)}%.</span>
          </div>
          <div className="text-xs font-mono">
            <strong className="text-neon-red">&#9660; Saturated</strong>
            <span className="text-muted-foreground"> &mdash; Demand above {Math.round(DEMAND_GROWTH_CONFIG.saturatedThreshold * 100)}%. Decays at {Math.round(DEMAND_GROWTH_CONFIG.saturatedDecayRate * 100)}% &mdash; consider diversifying.</span>
          </div>
        </div>
      </div>

      {/* Data sovereignty */}
      <div className="rounded-lg border border-neon-orange/20 bg-neon-orange/5 p-3">
        <p className="text-xs font-bold text-neon-orange mb-2">DATA SOVEREIGNTY</p>
        <p className="text-xs font-mono text-muted-foreground mb-2">
          Some regions enforce data residency laws. Contracts tied to these regimes pay bonuses when you comply &mdash; or penalties if you don&rsquo;t.
        </p>
        <div className="space-y-1.5">
          {DATA_SOVEREIGNTY_CONFIG.map((rule) => (
            <div key={rule.regime} className="text-xs font-mono">
              <strong className="text-foreground">{rule.label}</strong>
              <span className="text-muted-foreground"> &mdash; {rule.description} <span className="text-neon-green">+{Math.round(rule.revenueBonus * 100)}%</span> bonus, <span className="text-neon-red">{Math.round(rule.nonCompliancePenalty * 100)}%</span> penalty.</span>
            </div>
          ))}
        </div>
      </div>

      {/* Multi-site contracts */}
      <div className="rounded-lg border border-neon-yellow/20 bg-neon-yellow/5 p-3">
        <p className="text-xs font-bold text-neon-yellow mb-2">GLOBAL CONTRACTS</p>
        <p className="text-xs font-mono text-muted-foreground mb-2">
          Land lucrative contracts that require operational sites in multiple regions. Found in the <span className="text-neon-cyan">CONTRACTS</span> panel.
        </p>
        <div className="space-y-1.5">
          {MULTI_SITE_CONTRACT_CATALOG.map((c) => (
            <div key={c.id} className="text-xs font-mono">
              <strong className="text-foreground">{c.company}</strong>
              <span className="text-muted-foreground"> &mdash; ${c.revenuePerTick}/tick for {c.durationTicks}t, ${c.completionBonus.toLocaleString()} bonus. Needs {c.requiredRegions.length} regions.{c.sovereigntyRegime ? ` ${c.sovereigntyRegime.toUpperCase()} required.` : ''}</span>
            </div>
          ))}
        </div>
        <div className="mt-2 pt-2 border-t border-neon-yellow/10">
          <p className="text-[10px] font-mono text-muted-foreground">
            <strong className="text-foreground">Tip:</strong> Max 3 active global contracts at once. Missing a required region triggers per-tick penalties and can terminate the contract after 20 consecutive violations.
          </p>
        </div>
      </div>

      {/* Staff transfers */}
      <div className="rounded-lg border border-neon-cyan/20 bg-neon-cyan/5 p-3">
        <p className="text-xs font-bold text-neon-cyan mb-2">STAFF TRANSFERS</p>
        <p className="text-xs font-mono text-muted-foreground mb-2">
          Move staff between sites to fill skill gaps. Initiate transfers from the <span className="text-neon-cyan">WORLD MAP</span> panel.
        </p>
        <ul className="text-xs font-mono text-muted-foreground space-y-1 list-disc list-inside">
          <li>Base cost: <span className="text-neon-yellow">${STAFF_TRANSFER_CONFIG.baseCost.toLocaleString()}</span> per transfer (scaled by skill level)</li>
          <li>Same continent: <span className="text-neon-green">{STAFF_TRANSFER_CONFIG.sameContinentTicks} ticks</span> travel time</li>
          <li>Cross continent: <span className="text-neon-orange">{STAFF_TRANSFER_CONFIG.crossContinentTicks} ticks</span> travel time</li>
          <li>Max <strong className="text-foreground">3</strong> transfers in transit simultaneously</li>
          <li>Staff are unavailable during transfer &mdash; plan ahead!</li>
        </ul>
      </div>

      {/* ── Phase 8A/8B — AI Infrastructure ─────────────────────── */}
      <div className="rounded-lg border border-neon-pink/20 bg-neon-pink/5 p-3">
        <p className="text-xs font-bold text-neon-pink mb-2">AI INFRASTRUCTURE (PHASE 8)</p>
        <p className="text-xs font-mono text-muted-foreground mb-2">
          Research <span className="text-neon-cyan">AI Infrastructure</span> in the R&amp;D Lab to unlock high-density GPU pods.
          Each pod groups 4&ndash;8 cabinets running the new <span className="text-neon-pink">ai_lab</span> customer type
          (4&times; revenue, 2.5&times; power, requires liquid cooling).
        </p>
        <div className="rounded border border-border/40 bg-card/40 p-2 mb-2">
          <p className="text-[10px] font-mono font-bold text-neon-pink mb-1">POD SIZES (placeable today)</p>
          <ul className="text-[11px] font-mono text-muted-foreground space-y-0.5 list-disc list-inside">
            <li><strong className="text-foreground">Small Pod</strong> &mdash; <span className="text-neon-yellow">$200K</span> &middot; 4 cabinets &middot; 64 GPUs &middot; rear-door HX cooling &middot; ~45kW/cab at full load</li>
            <li><strong className="text-foreground">Medium Pod</strong> &mdash; <span className="text-neon-yellow">$450K</span> &middot; 8 cabinets &middot; 128 GPUs &middot; direct-to-chip cooling &middot; ~45kW/cab at full load</li>
            <li><em>Large + Hyperpod</em> &mdash; multi-row footprint, coming in a follow-up release</li>
          </ul>
        </div>
        <div className="rounded border border-border/40 bg-card/40 p-2 mb-2">
          <p className="text-[10px] font-mono font-bold text-neon-cyan mb-1">LIQUID COOLING TIERS</p>
          <ul className="text-[11px] font-mono text-muted-foreground space-y-0.5 list-disc list-inside">
            <li><strong className="text-foreground">Rear-Door HX</strong> &mdash; <span className="text-neon-yellow">$30K/cab</span> &middot; handles up to 35kW &middot; standard for small pods</li>
            <li><strong className="text-foreground">Direct-to-Chip</strong> &mdash; <span className="text-neon-yellow">$80K/cab</span> &middot; handles up to 50kW &middot; required for medium pods (and prevents <span className="text-neon-red">thermal runaway</span> on high-density cabinets)</li>
            <li><strong className="text-foreground">Single-Phase Immersion</strong> &mdash; <span className="text-neon-yellow">$150K/cab</span> &middot; handles 100kW+ &middot; requires Immersion Cooling tech</li>
          </ul>
        </div>
        <div className="rounded border border-border/40 bg-card/40 p-2">
          <p className="text-[10px] font-mono font-bold text-[#aa44ff] mb-1">INFINIBAND BACKEND FABRIC</p>
          <p className="text-[11px] font-mono text-muted-foreground mb-1">
            Every pod auto-builds a rail-optimized fat-tree fabric in violet (separate from the cyan Ethernet Clos).
            4 parallel rails (8 for hyperpods) keep AllReduce running even if a single rail degrades.
          </p>
          <ul className="text-[11px] font-mono text-muted-foreground space-y-0.5 list-disc list-inside">
            <li><strong className="text-foreground">IB Leaf</strong> &mdash; 32&times; 400G NDR ports, 1 per rail per pod</li>
            <li><strong className="text-foreground">IB Spine</strong> &mdash; 64-port non-blocking, 1 per rail per pod</li>
            <li>Use the <span className="text-[#aa44ff]">InfiniBand</span> toggle along the top of the floor (or Backend Fabric in the Layers popup) to show/hide IB switches, cables, and the AllReduce ring pulse animation</li>
          </ul>
        </div>
      </div>

      {/* ── Phase 8C/8D — NOC + AI incidents ───────────────────── */}
      <div className="rounded-lg border border-[#aa44ff]/20 bg-[#aa44ff]/5 p-3">
        <p className="text-xs font-bold text-[#aa44ff] mb-2">NOC &mdash; TRAFFIC TRIAGE</p>
        <p className="text-xs font-mono text-muted-foreground mb-2">
          The <span className="text-[#aa44ff]">NOC</span> sidebar lights up once your first pod is built.
          It surfaces per-pod fabric health, a sortable link list, and a detail drawer with a 50-tick utilization sparkline.
          <strong className="text-foreground"> Click an IB cable in the scene</strong> to jump straight to that link's drawer.
        </p>
        <div className="rounded border border-border/40 bg-card/40 p-2 mb-2">
          <p className="text-[10px] font-mono font-bold text-[#aa44ff] mb-1">LINK TRIAGE ACTIONS</p>
          <ul className="text-[11px] font-mono text-muted-foreground space-y-0.5 list-disc list-inside">
            <li><strong className="text-foreground">Drain port</strong> &mdash; force utilization to 0 for 20 ticks. <em>Free.</em> Use when you need to work on a flapping link without traffic flying through it.</li>
            <li><strong className="text-foreground">Reset switch</strong> &mdash; clear errorCount on every link attached to the switch. <span className="text-neon-yellow">5-tick cooldown.</span> Won't auto-recover <span className="text-neon-red">down</span> links &mdash; those need an optic.</li>
            <li><strong className="text-foreground">Replace optic</strong> &mdash; <span className="text-neon-yellow">$2K</span> &middot; instantly resets the link to healthy and suppresses new errors for 50 ticks.</li>
            <li><strong className="text-foreground">Dispatch electrician</strong> &mdash; 10-tick hands-on repair. Requires an on-shift electrician (hire one in the Operations panel).</li>
          </ul>
        </div>
        <p className="text-xs font-mono text-muted-foreground mb-2">
          <span className="text-neon-orange">AI fabric incidents</span> spawn through the existing incident pipeline but target the IB subsystem.
          They appear in the NOC's <strong className="text-foreground">ACTIVE FABRIC INCIDENTS</strong> section with severity colors and countdowns.
        </p>
        <div className="rounded border border-border/40 bg-card/40 p-2">
          <p className="text-[10px] font-mono font-bold text-neon-orange mb-1">7 NEW INCIDENT TYPES</p>
          <ul className="text-[11px] font-mono text-muted-foreground space-y-0.5 list-disc list-inside">
            <li><strong className="text-foreground">IB link flap</strong> (minor) &mdash; errorCount climbs fast. <em>Mitigation:</em> drain + replace optic.</li>
            <li><strong className="text-foreground">NCCL collective hang</strong> (major) &mdash; pod activity forced to 0 for 20t. <em>Mitigation:</em> resolve or wait.</li>
            <li><strong className="text-foreground">Silent data corruption</strong> (critical) &mdash; activity &times;0.5 for 50t. <em>Mitigation:</em> visible only in the NOC; resolve from the Incidents panel.</li>
            <li><strong className="text-foreground">Optic failure</strong> (minor) &mdash; link hard-down. <em>Mitigation:</em> <span className="text-neon-yellow">$2K</span> replace optic.</li>
            <li><strong className="text-foreground">PFC storm</strong> (critical) &mdash; fabric throughput capped at 10%. <em>Spawns only when fabric utilization &gt; 90%.</em></li>
            <li><strong className="text-foreground">Thermal runaway</strong> (critical) &mdash; cabinet auto-shuts at 3t if unresolved. <em>Spawns only on high-density cabinets without direct-to-chip or immersion cooling.</em></li>
            <li><strong className="text-foreground">GPU ECC fault</strong> (major) &mdash; reduces a cabinet's effective GPU count. <em>Mitigation:</em> <span className="text-neon-yellow">$15K</span> Refresh GPU (button in the cabinet detail panel).</li>
          </ul>
        </div>
      </div>

      {/* ── Phase 8E — Training contracts + AI revenue ─────────── */}
      <div className="rounded-lg border border-neon-pink/20 bg-neon-pink/5 p-3">
        <p className="text-xs font-bold text-neon-pink mb-2">TRAINING CONTRACTS &amp; AI REVENUE</p>
        <p className="text-xs font-mono text-muted-foreground mb-2">
          AI tenants buy time on your GPU pods. Revenue is <strong className="text-foreground">lumpy</strong> &mdash;
          steady AI Lab base rate ticks while pods are idle, but the real money lands as a
          <strong className="text-neon-green"> lump-sum payout</strong> on completion.
        </p>
        <div className="rounded border border-border/40 bg-card/40 p-2 mb-2">
          <p className="text-[10px] font-mono font-bold text-neon-pink mb-1">JOB TYPES</p>
          <ul className="text-[11px] font-mono text-muted-foreground space-y-0.5 list-disc list-inside">
            <li><strong className="text-foreground">Pretraining</strong> &mdash; <span className="text-neon-green">$2M&ndash;$5M</span> &middot; 150&ndash;200t &middot; <span className="text-neon-red">0 restarts</span> (the whale; single hiccup forfeits)</li>
            <li><strong className="text-foreground">Fine-tuning</strong> &mdash; <span className="text-neon-green">$500K&ndash;$1M</span> &middot; 50&ndash;80t &middot; 1 restart allowed (the bread and butter)</li>
            <li><strong className="text-foreground">Inference batch</strong> &mdash; <span className="text-neon-green">$200K</span> &middot; 30t &middot; 2 restarts (steady fill between training runs)</li>
            <li><strong className="text-foreground">RL training</strong> &mdash; <span className="text-neon-green">$1M</span> &middot; 100t &middot; 1 restart (bursty, harder on the fabric)</li>
          </ul>
        </div>
        <div className="rounded border border-border/40 bg-card/40 p-2 mb-2">
          <p className="text-[10px] font-mono font-bold text-neon-yellow mb-1">PLAYER FLOW</p>
          <ol className="text-[11px] font-mono text-muted-foreground space-y-0.5 list-decimal list-inside">
            <li>Build a small or medium GPU pod.</li>
            <li>Wait for offers to populate the <strong className="text-foreground">TRAINING CONTRACTS</strong> section in the Build panel.</li>
            <li>Click <span className="text-neon-pink">Run on Pod-N</span> to assign an offer to an idle pod.</li>
            <li>Watch progress in the pod card or the NOC <strong className="text-foreground">Jobs</strong> tab &mdash; ETA, value at risk, restart budget, AllReduce ring health.</li>
            <li>On completion: lump-sum lands in cash, reputation ticks up, pod is freed.</li>
          </ol>
        </div>
        <div className="rounded border border-border/40 bg-card/40 p-2">
          <p className="text-[10px] font-mono font-bold text-neon-cyan mb-1">AI LAB REVENUE MULTIPLIERS</p>
          <ul className="text-[11px] font-mono text-muted-foreground space-y-0.5 list-disc list-inside">
            <li><strong className="text-foreground">Pod idle</strong> &mdash; <span className="text-neon-orange">0.5&times;</span> base (GPUs costing power but doing nothing)</li>
            <li><strong className="text-foreground">Training</strong> &mdash; <span className="text-neon-green">1.0&times;</span> base (lump-sum comes on completion)</li>
            <li><strong className="text-foreground">Inference batch</strong> &mdash; <span className="text-neon-cyan">0.25&times;</span> base (lumpy sum is small but ongoing fill)</li>
            <li>Failed jobs (max restarts exceeded or cancelled) cost reputation</li>
            <li>GPU ECC faults reduce the effective revenue proportionally until <span className="text-neon-yellow">$15K</span> Refresh GPU</li>
          </ul>
        </div>
      </div>

      <div className="rounded-lg border border-[#aa44ff]/20 bg-[#aa44ff]/5 p-3">
        <p className="text-xs font-bold text-[#aa44ff] mb-2">CONTRIBUTE</p>
        <p className="text-xs font-mono text-muted-foreground mb-3">
          Fabric Tycoon is open source! Help us build the ultimate data center simulator.
        </p>
        <div className="flex flex-col gap-1.5">
          <a
            href={REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 text-xs font-mono text-[#aa44ff] hover:text-[#cc66ff] transition-colors"
          >
            <Github className="size-3.5 shrink-0" />
            <span>View on GitHub</span>
          </a>
          <a
            href={`${REPO_URL}/issues/new`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 text-xs font-mono text-[#aa44ff] hover:text-[#cc66ff] transition-colors"
          >
            <Bug className="size-3.5 shrink-0" />
            <span>Report a Bug</span>
          </a>
          <a
            href={`${REPO_URL}/pulls`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 text-xs font-mono text-[#aa44ff] hover:text-[#cc66ff] transition-colors"
          >
            <GitPullRequest className="size-3.5 shrink-0" />
            <span>Submit a Pull Request</span>
          </a>
        </div>
      </div>

      <div className="text-xs text-muted-foreground space-y-1.5 font-mono">
        <p className="text-neon-green font-bold">Quick Stats</p>
        <p>Balance: <span className="text-neon-yellow">${Math.floor(money).toLocaleString()}</span></p>
        <p>Cabinets: <span className="text-foreground">{cabinets.length}</span></p>
      </div>
    </div>
  )
}

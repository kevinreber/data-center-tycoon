import { useState } from 'react'
import { ChevronDown, ChevronRight, Sparkles, Wrench, Zap } from 'lucide-react'

interface ChangeEntry {
  text: string
  type: 'new' | 'improved' | 'system'
}

interface Screenshot {
  /** Path under public/, without the base path */
  src: string
  caption: string
}

interface VersionEntry {
  version: string
  date: string
  title: string
  highlights: string
  changes: ChangeEntry[]
  /** Each inner array is one row of images shown side by side */
  screenshots?: Screenshot[][]
}

const CHANGELOG: VersionEntry[] = [
  {
    version: 'v0.6.2',
    date: 'Nov 2026',
    title: 'The Hardware Glow-Up',
    highlights: 'Every piece of hardware on the floor is redrawn in detail, racks now show what they are doing at a glance, and new quick toggles put traffic, heat and free capacity one click away.',
    changes: [
      { text: 'Detailed hardware art — racks show rails, drive bays, leaf-switch ports and blinking status LEDs; rear-facing racks show fans and power supplies', type: 'new' },
      { text: 'GPU racks get heatsinks and a light bar; liquid-cooled racks show coolant hoses, and rear-door heat exchangers show a coil door', type: 'new' },
      { text: 'Spine switches, InfiniBand switches, PDUs, cooling units, chillers and cable trays are redrawn too, including failed and powered-off looks; overloaded PDUs show hazard stripes', type: 'improved' },
      { text: 'Racks tell you their state at a glance — hot racks glow, fires and incidents pulse an outline, and GPU nodes with ECC faults light up red', type: 'improved' },
      { text: 'Quick view toggles along the top of the floor — Traffic, InfiniBand and Heat map, one click each', type: 'new' },
      { text: 'Free slots view — highlights every cabinet with room for another server, without entering install mode', type: 'new' },
      { text: 'Realistic 3D view — walk your data hall at eye level, look up at the overhead fiber, copper, power and cooling, and click any rack to trace its cables', type: 'new' },
      { text: 'See your technicians walk the 3D floor and head to incidents, or hide them with the Techs toggle; click a cooling or power machine to learn what it does', type: 'new' },
      { text: '3D hall detail — remodeled chillers, coolers, PDUs and racks, blinking server and switch lights, free server slots, and a Hide ceiling button', type: 'new' },
      { text: 'Build in 3D — place cabinets, rows, servers and leaf switches with airflow and spacing guidance on the floor, alongside more lifelike technicians', type: 'new' },
      { text: 'Open rack backs in 3D — walk the hot aisle to see power strips, A and B power cords, and management cabling', type: 'new' },
      { text: 'Aisle containment you can see in 3D — contained aisles get a glass roof, sliding doors that open for staff, and lit hot and cold signs', type: 'new' },
      { text: 'Contained aisles are drawn as glass enclosures in the regular view too, sized to the racks beside them', type: 'improved' },
      { text: 'Liquid cooling in 3D — rear-door heat exchangers, direct-to-chip hoses with a coolant distribution unit at the row end, and immersion tanks for GPU racks', type: 'new' },
      { text: 'Fire safety in the 3D hall — smoke detection, sprinklers or gas nozzles and cylinders, exit doors, an emergency power-off button, extinguishers, and a crash cart, ladder and spares cage', type: 'new' },
      { text: 'See trouble in 3D — fires smoke and set off the sprinklers or gas, failed parts show an amber light, unplugged InfiniBand cables hang loose, and overheating racks shimmer', type: 'new' },
      { text: 'More lifelike 3D halls — motion-sensed lights, earth wires and ground bars, cable straps, brush seals, a second vendor\'s racks, and rack positions on the ceiling', type: 'improved' },
      { text: 'Tidier 3D ceiling — lights, fans, trays and busways no longer pass through each other. Every tray, busway and fan tray hangs from its own rods, the copper ladder rack sits above the fiber trays it crosses, and lights move clear of whatever hangs near them', type: 'improved' },
      { text: 'Hot aisles in 3D rise to the ceiling as a chimney with return grilles above, like real hot-aisle containment; cold aisles keep a roof at rack height. Row ends show their side panels and row numbers, and aisle signs are smaller', type: 'improved' },
      { text: 'High quality 3D — soft contact shadows, glowing lights, a tiled ceiling and a polished floor that reflects the racks. On by default on desktops; switch it off in the view options if the hall stutters', type: 'new' },
      { text: '3D on phones — the toolbar folds into an Options button so you can see and build in the hall', type: 'improved' },
      { text: 'A lighter 3D hall on phones and tablets — sharper shadows and textures are saved for desktops, while rack names and signs stay crisp', type: 'system' },
      { text: 'If your browser draws 3D without a graphics card, or the hall is slow to open, the 3D view suggests Standard quality or the regular view; it never switches for you', type: 'improved' },
      { text: 'The 3D hall works less hard while technicians walk about, so it runs cooler and saves battery', type: 'system' },
      { text: 'Lifelike machines in 3D — cooling units, PDUs, in-row coolers, immersion tanks, the chiller panel, crash cart and gas cylinders are built piece by piece, with doors, breakers, fans, gauges and switches', type: 'improved' },
      { text: 'Every trade does its own job in 3D — network engineers patch cables and work at the crash cart, electricians kneel at PDUs with a clamp meter, cooling specialists sweep a thermal camera, and security patrols the doors and aisle ends', type: 'new' },
      { text: 'Technicians share the floor in 3D — they step aside, wait or squeeze past instead of walking through each other or into racks, stop to talk in pairs and threes, and jog to incidents', type: 'new' },
      { text: 'Moodier 3D hall at eye level — in Walk and Look up the room dims and each ceiling light casts a pool on the floor and the rack fronts; server, GPU and switch fronts show real relief, and thin cables and rails no longer shimmer', type: 'improved' },
      { text: 'Cables and staff look more real in 3D — free cable spans sag a little, every rack keeps a coil of spare cable on its roof, technicians move smoothly from one task to the next, and faces and hands are more shaped', type: 'improved' },
      { text: 'Follow cursor in 3D — in Walk and Look up, the view turns toward the mouse with no dragging, and keeps turning while the mouse is near the left or right edge; turn it off from the toolbar to drag instead. The camera hint now sits at the bottom of the view and can be closed', type: 'new' },
      { text: 'More natural technicians — a smoother walk, rounder legs and hips, and tablets and laptops showing live rack power, a heat map of your floor, camera feeds or the state of your spines', type: 'improved' },
      { text: 'Routers — see where your data center meets the internet. Four routers now sit above the spine switches in the regular view, and beside them in 3D. Click them for your internet connections, or look inside one in the Learning Hall.', type: 'new' },
      { text: 'Fly into the data center — in Learning Hall walkthroughs, the step from the internet into the building is now one smooth zoom from the map, through the roof and down to the racks, and Back flies out again', type: 'improved' },
      { text: 'Walk from machine to machine — in every Learning Hall walkthrough and incident, the rack and the room now fade away around a machine before it opens up, then come back around it, and the camera walks through the hall to the next one. Parts such as a GPU come out of their server the same way', type: 'improved' },
      { text: 'Learning Hall links — copy a link to any machine, part or walkthrough step and share it, or come back to the same spot later.', type: 'new' },
      { text: 'Learning Hall — walk a sample data hall and click any rack, server, switch or cooling unit to see what it is for and how it connects. Open up a whole rack, a server, a switch, an InfiniBand switch, a router, or the machines that keep it all cool. Take a GPU apart, then go inside the chip. Watch 32 GPUs train one model together. Close in a hot or cold aisle and see what it does to the air. Twelve walkthroughs follow one job from end to end, each with an everyday example in plain words. Ask an AI what color the sky is at home, follow the question across the internet and into the GPU, and see the answer come back. Every topic has links to related machines and outside reading. Find it under Learn above the floor, or on the start page', type: 'new' },
      { text: 'When things go wrong — the Learning Hall now plays out eight common incidents: a power cut, a stopped coolant pump, a hall that overheats, a dead switch, a flaky link, a failed GPU, a failed drive and a fire. See what breaks, what takes over, who comes to fix it, and how to be ready. There is also a backup power room to take a look at, with a generator, batteries and the switch between them', type: 'new' },
      { text: 'Learning Hall machines look like the real ones — they now stand in a bright hall, with the same server fronts, backs, doors, screens and labels you see in the 3D view, and finer circuit boards, fans and metal. Backup power is rebuilt for the power cut lesson: a real engine, transformer, transfer switch, UPS and battery racks, shown up close at each step', type: 'improved' },
      { text: 'Your staff go to every incident, in the regular view and in 3D — racks, spine switches, cooling units, burst pipes, power, fires and the front door. The right trade goes first, walks round the racks, and works there until it is fixed, with a name tag saying who is on what', type: 'new' },
      { text: 'Hire staff, set their shifts and see who is tired in the Operations panel', type: 'new' },
      { text: 'Alerts take you to the problem — click a power outage or fire alert to open the fix and see where it is, use Show on an incident to find its rack, and click the incident count at the bottom to list them all', type: 'new' },
      { text: 'Alerts no longer make the view flicker when they appear or clear, and sit at the bottom of the screen on phones', type: 'improved' },
      { text: 'Clear reasons when you run out of room — the Build panel and cabinet details now say what is full and what to do next', type: 'improved' },
      { text: 'Remove a cabinet or a whole GPU pod from its details panel to make room for something else', type: 'new' },
      { text: 'A banner shows when the game is paused, with a button to start it, and your staff stand still until you do', type: 'improved' },
      { text: 'Removed GPU pods no longer stay visible on the floor, and their training job ends instead of running forever', type: 'improved' },
      { text: 'Hardware stays sharp when you zoom in, and the floor renders faster than before', type: 'system' },
      { text: 'The 3D view and the Learning Hall use much less power — they redraw only as often as the picture needs, and less still while you work in another window', type: 'system' },
      { text: 'Prefer the old look? Switch back to classic hardware under Settings → Hardware style', type: 'system' },
    ],
    screenshots: [
      [
        { src: 'changelog/v0.6.2/before.jpg', caption: 'Before' },
        { src: 'changelog/v0.6.2/after.jpg', caption: 'After' },
      ],
      [{ src: 'changelog/v0.6.2/toolbar.jpg', caption: 'Quick view toggles with Free slots on' }],
    ],
  },
  {
    version: 'v0.6.1',
    date: 'Jun 2026',
    title: 'The AI Operations Era',
    highlights: 'The AI tier now plays. A new NOC sidebar turns flapping IB links into one-click triage; seven AI-specific incidents (NCCL hangs, PFC storms, thermal runaway, GPU ECC faults, more) test your operational chops; and training contracts pay lump-sum on completion with restart-budget SLAs.',
    changes: [
      { text: 'NOC panel — sidebar view with per-pod fabric health summary, sortable/filterable IB link table, and a detail drawer with a 50-tick utilization sparkline', type: 'new' },
      { text: 'Four link triage actions — drain port (20t freeze, free), reset switch (5t cooldown, clears errors on attached links), replace optic ($2K + 50t error-suppression boost), dispatch electrician (10t hands-on repair, needs on-shift staff)', type: 'new' },
      { text: 'Click an InfiniBand cable in the scene to open its NOC drawer directly — per-link hit zones layered over the violet IB cables', type: 'new' },
      { text: 'In-flight repairs persist across save/load and site switches', type: 'new' },
      { text: '7 AI-specific incidents — IB link flap, NCCL collective hang, silent data corruption, optic failure, PFC storm (only spawns when fabric utilization >90%), thermal runaway (only on high-density cabinets without direct-to-chip cooling, auto-shuts the cabinet at the 3-tick mark), GPU ECC fault', type: 'new' },
      { text: 'New Refresh GPU action ($15K) to bring an ECC-faulted GPU back online', type: 'new' },
      { text: 'Cabinet detail panel surfaces an AI Alerts section: thermal runaway countdown banner + ECC-fault card with inline Refresh', type: 'new' },
      { text: 'Training contracts — 4 job types: pretraining ($2M–$5M, 0 restarts), fine-tuning ($500K–$1M, 1 restart), inference batch ($200K, 2 restarts), RL training ($1M, 1 restart)', type: 'new' },
      { text: 'New Training Contracts section in the Build panel lists available offers; click "Run on Pod-N" to assign one to an idle pod', type: 'new' },
      { text: 'Per-pod active-job card shows customer, progress bar, ETA, value at risk, restart accounting, and inline Restart / Cancel buttons', type: 'new' },
      { text: 'NOC Jobs tab — aggregate header (jobs, total value at risk, incidents seen) and per-job detail cards with AllReduce ring health driven off fabric activity', type: 'new' },
      { text: 'AI Lab revenue model — ai_lab cabinets earn 50% baseline while pods are idle, 100% during training, 25% during inference fill; lump sums land on completion', type: 'improved' },
      { text: 'GPU ECC faults reduce a cabinet\'s effective revenue proportionally until refreshed', type: 'improved' },
      { text: 'NOC drawer countdown badges + status chips give one-glance visibility into drain timers, electrician dispatches, and optic boost windows', type: 'improved' },
    ],
  },
  {
    version: 'v0.6.0',
    date: 'Jun 2026',
    title: 'The AI Infrastructure Era',
    highlights: 'The GPU age arrives. Deploy high-density GPU pods cooled by rear-door heat exchangers or direct-to-chip liquid loops, wired together by a violet InfiniBand backend fabric with per-rail isolation and AllReduce ring pulse visualization.',
    changes: [
      { text: 'GPU pods — multi-cabinet training clusters in two sizes: Small (64 GPU, 4 cabinets, $200K) and Medium (128 GPU, 8 cabinets, $450K)', type: 'new' },
      { text: 'High-density cabinets — new `high_density` (30–35kW class) and `extreme_density` (45–50kW class) cabinet tiers with compounding power and heat multipliers', type: 'new' },
      { text: 'Liquid cooling tiers — rear-door heat exchangers ($30K/cab, ≤35kW), direct-to-chip cold plates ($80K/cab, ≤50kW), and single-phase immersion ($150K/cab, ≤100kW)', type: 'new' },
      { text: 'AI Lab customer type — 4× revenue multiplier, 2.5× power and heat, frontier training-lab tenant demanding liquid cooling', type: 'new' },
      { text: 'AI Infrastructure research — unlocks the entire GPU pod tier; immersion cooling tech gates the eventual hyperpod', type: 'new' },
      { text: 'InfiniBand backend fabric — violet rail-optimized fat-tree network auto-built per pod with IB leaf switches (32× 400G NDR ports, $30K) and non-blocking IB spines (64-port, $80K)', type: 'new' },
      { text: 'Per-rail isolation — 4 parallel rails on small/medium pods (8 on hyperpods); a single rail failure leaves the others intact for graceful AllReduce degradation', type: 'new' },
      { text: 'AllReduce ring pulse — animated packet dots travel around each pod\'s cabinets, one per rail at staggered phases, while a training job is active', type: 'new' },
      { text: 'Backend fabric layer toggle — show/hide IB switches, cables, and ring pulse from the Layers popup (auto-disabled until the first pod is built)', type: 'new' },
      { text: 'Pod removal now adds decommissioned servers to the e-waste stockpile, sharing the same dispose-or-pay-reputation path as server refreshes', type: 'improved' },
      { text: 'GPU pod tooltips show real compounded power (per-cabinet at install and at full server load, plus pod totals) instead of the misleading nominal datasheet kW', type: 'improved' },
      { text: 'Status bar version chip now reflects the live release', type: 'improved' },
    ],
  },
  {
    version: 'v0.5.3',
    date: 'Feb 2026',
    title: 'The Network Security Update',
    highlights: 'Network Access Control Lists (NACLs) add network-level defense against DDoS and ransomware. Choose from 4 NACL policies with tradeoffs between security and bandwidth.',
    changes: [
      { text: 'NACL policies — 4 tiers (Open, Standard, Strict, Zero Trust) with increasing network defense and bandwidth overhead', type: 'new' },
      { text: 'Network attack blocking — NACLs automatically block DDoS and ransomware incidents each tick based on defense rating', type: 'new' },
      { text: 'Bandwidth tradeoff — stricter NACL policies reduce effective traffic throughput (3–10% overhead)', type: 'new' },
      { text: '3 new achievements: Firewall Admin, Zero Trust Architect, DDoS Denied', type: 'new' },
      { text: 'NACL tutorial tip triggers when security tier supports filtering but no policy is set', type: 'new' },
      { text: 'Security panel updated with dedicated NACL section showing policy selection, defense stats, and attack counter', type: 'improved' },
      { text: 'In-game guide updated with NACL documentation showing all policy tiers and tradeoffs', type: 'improved' },
    ],
  },
  {
    version: 'v0.5.2',
    date: 'Feb 2026',
    title: 'The Global Strategy Update',
    highlights: 'Regional demand dynamics, data sovereignty laws, multi-site contracts, staff transfers between sites, competitor regional expansion, and regional disaster preparedness.',
    changes: [
      { text: 'Regional incidents — 13 disaster types (earthquakes, hurricanes, floods, grid collapse) affecting specific regions based on risk profiles', type: 'new' },
      { text: 'Disaster preparedness — install seismic reinforcement, flood barriers, hurricane hardening, or elevated equipment to mitigate regional disasters', type: 'new' },
      { text: 'Demand growth dynamics — regions evolve through emerging, stable, and saturated market phases over time', type: 'new' },
      { text: 'Data sovereignty — GDPR (EU), LGPD (Brazil), and PDPA (Singapore) rules grant revenue bonuses for compliant contracts', type: 'new' },
      { text: 'Multi-site contracts — 6 global contracts requiring operational presence in specific regions with completion bonuses up to $100K', type: 'new' },
      { text: 'Staff transfers — relocate staff between sites with same-continent (8 ticks) or cross-continent (15 ticks) travel time', type: 'new' },
      { text: 'Competitor regional expansion — AI competitors expand into regions, competing for market share globally', type: 'new' },
      { text: 'Regional competitor presence visualization in the Market panel', type: 'new' },
      { text: '5 new achievements for global strategy milestones (Global Deal, Data Sovereign, Staff Mobility, Demand Surfer, Global Empire)', type: 'new' },
      { text: 'In-game guide updated with demand growth, sovereignty, disaster prep, global contracts, and staff transfer sections', type: 'improved' },
      { text: '4 new tutorial tips for multi-site contracts, sovereignty, staff transfers, and demand growth', type: 'improved' },
      { text: 'World Map panel enhanced with demand trend indicators, sovereignty badges, and competitor presence', type: 'improved' },
      { text: 'Contracts panel now shows global contract offers alongside standard contracts', type: 'improved' },
    ],
  },
  {
    version: 'v0.5.1',
    date: 'Feb 2026',
    title: 'The Global Expansion Update',
    highlights: 'Build a worldwide data center empire — multi-site expansion across 15 regions, inter-site networking with 4 link types, edge PoP CDN revenue, and comprehensive in-game guide.',
    changes: [
      { text: 'Multi-site expansion — purchase and build data centers across 15 global regions from Ashburn to Tokyo', type: 'new' },
      { text: '6 site types — Headquarters, Edge PoP, Colocation, Hyperscale, Network Hub/IXP, and Disaster Recovery', type: 'new' },
      { text: 'World map panel — interactive SVG map showing all sites, links, and regional stats', type: 'new' },
      { text: 'Region profiles — unique power costs, labor rates, climate, demand patterns, and disaster risks per location', type: 'new' },
      { text: 'Inter-site networking — connect sites with IP Transit, Leased Wavelength, Dark Fiber, or Submarine Cable links', type: 'new' },
      { text: 'Edge PoP CDN revenue — edge sites earn passive income per Gbps of backhaul bandwidth', type: 'new' },
      { text: 'Link reliability — links can go down based on type reliability, with automatic recovery', type: 'new' },
      { text: 'Geographic link constraints — dark fiber/wavelength for same-continent, submarine cable for cross-continent only', type: 'new' },
      { text: '5 new achievements for inter-site networking milestones', type: 'new' },
      { text: 'In-game guide updated with 10 new sections covering all game systems', type: 'improved' },
      { text: '2 new tutorial tips for first link and edge PoP backhaul', type: 'improved' },
    ],
  },
  {
    version: 'v0.5.0',
    date: 'Feb 2026',
    title: 'The Game Feel Update',
    highlights: 'Worker sprites walk your corridors, particle effects bring events to life, weather overlays, day/night cycle, scenario select screen, and polished animations throughout.',
    changes: [
      { text: 'Animated worker sprites ("peeps") — staff walk corridors, respond to incidents, and patrol when idle with role-colored uniforms', type: 'new' },
      { text: 'Particle effects — fire flickering, PDU sparks, cooling mist, heat shimmer, server refresh sparkles, incident pulse rings, achievement gold shower', type: 'new' },
      { text: 'Weather particle overlays — rain streaks during storms, snow in winter, heat shimmer during heatwaves', type: 'new' },
      { text: 'Day/night ambient light cycle — facility darkens at night (20:00–06:00) with dawn/dusk transitions', type: 'new' },
      { text: 'Scenario select screen — dedicated panel with scenario cards, 1-3 star ratings, locked progression, and victory/defeat results', type: 'new' },
      { text: 'Server install animation — scale pulse + green particle burst when adding servers to cabinets', type: 'new' },
      { text: 'Leaf switch install animation — cyan flash effect on top of cabinet', type: 'new' },
      { text: 'Equipment removal animation — red flash + shrink effect', type: 'new' },
      { text: 'Smooth camera pan to newly placed cabinets', type: 'new' },
      { text: 'Enhanced sound effects — metallic slide for server install, switch click for leaf/spine, fire alarm, cash register ding, HVAC burst, UI click, removal sound', type: 'improved' },
      { text: 'Scenario system now tracks best completion times and calculates star ratings', type: 'improved' },
      { text: 'Scenarios panel added to sidebar with Target icon', type: 'improved' },
    ],
  },
  {
    version: 'v0.4.1',
    date: 'Feb 2026',
    title: 'Visual State Differentiation',
    highlights: 'Cabinets now visually communicate their state — see throttling, fires, incidents, maintenance, and aging at a glance.',
    changes: [
      { text: 'Throttled cabinets show red/orange tint overlay with THROTTLED label', type: 'new' },
      { text: 'Cabinets on fire display orange tint with FIRE label directly on the grid', type: 'new' },
      { text: 'Active incidents show yellow warning triangle icon above affected cabinets', type: 'new' },
      { text: 'Maintenance in progress shown with blue wrench icon and blue tint overlay', type: 'new' },
      { text: 'Powered-off cabinets appear dimmed with dark overlay and OFFLINE label', type: 'new' },
      { text: 'Aged/deprecated servers get yellowed tint with AGING label past 80% lifespan', type: 'new' },
      { text: 'Newly placed cabinets get a green highlight glow that fades over 3 seconds', type: 'new' },
      { text: 'Heat map now uses actual cabinet temperature instead of server count', type: 'improved' },
      { text: 'Heat map shows green-to-yellow-to-red gradient with per-cabinet temperature labels', type: 'improved' },
    ],
  },
  {
    version: 'v0.4.0',
    date: 'Feb 2026',
    title: 'The Infrastructure Update',
    highlights: 'Sub-floor views, 42U rack detail, workloads, advanced tiers, sound, and deep infrastructure upgrades.',
    changes: [
      { text: 'Sub-floor view mode — see cooling pipes, power conduits, and infrastructure beneath the raised floor', type: 'new' },
      { text: '42U rack model — detailed per-U equipment placement with 8 equipment types in the cabinet detail panel', type: 'new' },
      { text: 'Advanced scaling tiers — Nuclear (SMR) and Fusion/Kugelblitz late-game progression beyond Enterprise', type: 'new' },
      { text: 'Workload simulation — assign AI training, batch processing, rendering, and database migration jobs to cabinets', type: 'new' },
      { text: 'Sound effects — procedural Web Audio API synthesis for placement, alerts, achievements, and ambient hum', type: 'new' },
      { text: 'Placement animations — expanding neon ring effect when building equipment', type: 'new' },
      { text: 'Leaderboards — local leaderboard tracking revenue, uptime, and cabinet count across sessions', type: 'new' },
      { text: 'Row-end infrastructure slots — mount PDUs, coolers, fire panels, or patch panels at row ends', type: 'new' },
      { text: 'Aisle width upgrades — widen aisles for better maintenance speed and cooling airflow', type: 'new' },
      { text: 'Raised floor system — install 12" or 24" raised floors for underfloor cooling distribution', type: 'new' },
      { text: 'Cable management tiers — overhead trays or underfloor conduits to reduce cable mess incidents', type: 'new' },
      { text: 'Chiller plants & cooling pipes — connect chillers to CRAH units for boosted cooling efficiency', type: 'new' },
      { text: 'Cooling failure incidents — cooling units can now malfunction, requiring repair', type: 'new' },
      { text: 'Mixed-environment penalty and dedicated row bonus for cabinet organization', type: 'new' },
      { text: 'Zone contracts — high-tier contracts require organized cabinet zones', type: 'new' },
      { text: 'Placeable cooling units — fan trays, CRACs, CRAHs, and immersion pods with coverage zones', type: 'improved' },
      { text: 'Operations progression — 4 ops tiers from Manual to Orchestration with automation benefits', type: 'improved' },
      { text: '89 total achievements (19 new) across all game systems', type: 'improved' },
      { text: '34 contextual tutorial tips including cooling, infrastructure, and operations guidance', type: 'improved' },
      { text: 'Codebase refactored — gameStore split into modular files for maintainability', type: 'system' },
    ],
  },
  {
    version: 'v0.3.0',
    date: 'Feb 2026',
    title: 'The Longevity Update',
    highlights: 'Supply chain, weather, interconnections, and much more for long-term replayability.',
    changes: [
      { text: 'Supply chain & procurement — order hardware in bulk for discounts and manage lead times', type: 'new' },
      { text: 'Weather system — seasons and weather conditions now affect your cooling needs', type: 'new' },
      { text: 'Meet-me room & interconnections — install a shared facility and earn passive revenue from network tenants', type: 'new' },
      { text: 'Custom server configs — choose from 5 server builds (Balanced, CPU, GPU, Storage, Memory) to match customer needs', type: 'new' },
      { text: 'Network peering & transit — establish peering agreements to reduce latency and costs', type: 'new' },
      { text: 'Maintenance windows — schedule preventive maintenance for reliability and cooling boosts', type: 'new' },
      { text: 'Power redundancy tiers — upgrade from N to N+1 or 2N for backup power protection', type: 'new' },
      { text: 'Noise & community relations — manage noise levels, install sound barriers, and avoid fines', type: 'new' },
      { text: 'Spot compute market — sell spare server capacity at dynamic market prices', type: 'new' },
      { text: 'Insurance policies — protect against fire, power, cyber, and equipment incidents', type: 'new' },
      { text: 'Patent system — patent your research for ongoing royalty income', type: 'new' },
      { text: 'Scenario challenges — 5 themed challenges with unique goals and constraints', type: 'new' },
      { text: 'Sandbox mode — unlimited funds for creative building and experimentation', type: 'new' },
      { text: 'Demo mode — try a pre-built data center instantly with ?demo=true', type: 'new' },
      { text: 'Busways, cross-connects, and in-row cooling infrastructure', type: 'new' },
      { text: 'Event log with filtering — track everything happening in your data center', type: 'improved' },
      { text: 'Lifetime statistics dashboard — cumulative stats across your entire run', type: 'improved' },
      { text: 'Tutorial system — 30 contextual tips that appear as you discover new mechanics', type: 'improved' },
      { text: '30+ new achievements to unlock across all new systems', type: 'improved' },
    ],
  },
  {
    version: 'v0.2.0',
    date: 'Jan 2026',
    title: 'The Living World Update',
    highlights: 'Staff, environment, security, and AI competitors bring your data center to life.',
    changes: [
      { text: 'Staff & HR — hire engineers, electricians, cooling specialists, and security officers', type: 'new' },
      { text: 'Staff training & certifications — send your team to earn CCNA, DCIM, and more', type: 'new' },
      { text: 'Shift patterns — choose day-only, day-night, or 24/7 coverage', type: 'new' },
      { text: 'Carbon footprint tracking — monitor emissions and earn green certifications', type: 'new' },
      { text: 'Energy source selection — switch from grid power to solar or wind', type: 'new' },
      { text: 'Green certifications — earn Energy Star, LEED Silver/Gold, or Carbon Neutral status for revenue bonuses', type: 'new' },
      { text: 'E-waste management — recycle old servers responsibly or face reputation penalties', type: 'new' },
      { text: 'Security tiers — upgrade from Basic to Maximum security with 7 security features', type: 'new' },
      { text: 'Compliance certifications — audit for SOC 2, HIPAA, PCI-DSS, or FedRAMP', type: 'new' },
      { text: 'Premium contracts — compliance certs unlock high-value healthcare, finance, and government contracts', type: 'new' },
      { text: 'AI competitors — rival data centers appear, compete for contracts, and may poach your staff', type: 'new' },
      { text: 'Market share tracking — see how you stack up against the competition', type: 'new' },
      { text: 'Competitor events — price wars, staff poaching, and competitor outages add unpredictability', type: 'new' },
      { text: '16 new achievements across staff, carbon, security, and market systems', type: 'improved' },
    ],
  },
  {
    version: 'v0.1.0',
    date: 'Dec 2025',
    title: 'Launch — The Foundation',
    highlights: 'The core data center simulation with building, networking, economy, and incidents.',
    changes: [
      { text: 'Build cabinets and fill them with servers, leaf switches, and spine switches', type: 'new' },
      { text: 'Clos (spine-leaf) network fabric with ECMP traffic routing', type: 'new' },
      { text: 'Revenue from running servers — earn $12/tick per active server', type: 'new' },
      { text: 'Heat simulation — servers generate heat, cooling keeps things under control', type: 'new' },
      { text: 'Air vs water cooling trade-offs', type: 'new' },
      { text: 'Thermal throttling — overheated servers earn half revenue', type: 'new' },
      { text: 'Game speed controls — pause, 1x, 2x, or 3x simulation speed', type: 'new' },
      { text: '20+ random incidents — fiber cuts, DDoS, squirrels, and even sentient AI outbreaks', type: 'new' },
      { text: 'Backup generators with fuel management for power outages', type: 'new' },
      { text: 'Fire suppression systems — water (cheap) vs gas (minimal damage)', type: 'new' },
      { text: '5 customer types — General, AI Training, Streaming, Crypto, Enterprise', type: 'new' },
      { text: 'Day/night traffic patterns with peak hours', type: 'new' },
      { text: 'Tech tree with 9 technologies across 3 research branches', type: 'new' },
      { text: 'Dynamic power market pricing with fluctuations and spikes', type: 'new' },
      { text: 'Server depreciation and hardware refresh cycles', type: 'new' },
      { text: 'Reputation system — build your score from Unknown to Legendary', type: 'new' },
      { text: 'Loan system with 3 tiers', type: 'new' },
      { text: 'PDUs, cable trays, and hot/cold aisle management', type: 'new' },
      { text: 'Bronze, Silver, and Gold contracts with SLA requirements', type: 'new' },
      { text: 'Suite tier upgrades — grow from Starter (4x2) to Enterprise (10x5)', type: 'new' },
      { text: 'Isometric game view with traffic animations and heat map overlay', type: 'system' },
      { text: 'Save/load system with 3 save slots', type: 'system' },
    ],
  },
]

const TYPE_CONFIG = {
  new: { icon: Sparkles, label: 'New', color: '#00ff88' },
  improved: { icon: Wrench, label: 'Improved', color: '#00aaff' },
  system: { icon: Zap, label: 'System', color: '#aa44ff' },
} as const

export function BuildLogsPanel() {
  const [expandedVersion, setExpandedVersion] = useState<string | null>(CHANGELOG[0].version)

  const toggleVersion = (version: string) => {
    setExpandedVersion(prev => prev === version ? null : version)
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-muted-foreground">
        See what&apos;s been added and improved in each update.
      </p>

      {CHANGELOG.map((entry) => {
        const isExpanded = expandedVersion === entry.version
        return (
          <div
            key={entry.version}
            className="rounded-lg border border-border/60 overflow-hidden"
          >
            {/* Version header */}
            <button
              onClick={() => toggleVersion(entry.version)}
              className="w-full flex items-start gap-2 p-2.5 hover:bg-muted/30 transition-colors text-left"
            >
              {isExpanded ? (
                <ChevronDown className="size-3.5 text-neon-green mt-0.5 shrink-0" />
              ) : (
                <ChevronRight className="size-3.5 text-muted-foreground mt-0.5 shrink-0" />
              )}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-0.5">
                  <span className="text-xs font-bold text-neon-green">{entry.version}</span>
                  {entry === CHANGELOG[0] && (
                    <span className="text-[9px] font-bold tracking-wider px-1.5 py-0.5 rounded bg-neon-green/15 text-neon-green border border-neon-green/30">
                      LATEST
                    </span>
                  )}
                  <span className="text-[10px] text-muted-foreground ml-auto shrink-0">{entry.date}</span>
                </div>
                <p className="text-xs font-bold text-foreground">{entry.title}</p>
                <p className="text-[10px] text-muted-foreground leading-relaxed mt-0.5">
                  {entry.highlights}
                </p>
              </div>
            </button>

            {/* Expanded changes */}
            {isExpanded && (
              <div className="border-t border-border/40 px-2.5 py-2 flex flex-col gap-1.5">
                {entry.screenshots?.map((row, r) => (
                  <div key={r} className={`grid gap-1.5 ${row.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                    {row.map((shot) => {
                      const url = `${import.meta.env.BASE_URL}${shot.src}`
                      return (
                        <a key={shot.src} href={url} target="_blank" rel="noopener noreferrer" className="group block">
                          <img
                            src={url}
                            alt={shot.caption}
                            loading="lazy"
                            className="w-full rounded border border-border/60 group-hover:border-neon-green/50 transition-colors"
                          />
                          <span className="block text-[10px] text-muted-foreground mt-0.5">{shot.caption}</span>
                        </a>
                      )
                    })}
                  </div>
                ))}
                {entry.changes.map((change, i) => {
                  const config = TYPE_CONFIG[change.type]
                  const Icon = config.icon
                  return (
                    <div key={i} className="flex items-start gap-2 text-[11px]">
                      <Icon
                        className="size-3 mt-0.5 shrink-0"
                        style={{ color: config.color }}
                      />
                      <span className="text-muted-foreground leading-relaxed">
                        {change.text}
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

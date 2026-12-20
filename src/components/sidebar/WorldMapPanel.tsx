import { useState } from 'react'
import { useGameStore, REGION_CATALOG, SITE_TYPE_CONFIG, REGION_RESEARCH_COST, MAX_SITES, MULTI_SITE_GATE, INTER_SITE_LINK_CONFIG, MAX_LINKS_PER_SITE, DISASTER_PREP_CONFIG, REGIONAL_INCIDENT_CATALOG, DATA_SOVEREIGNTY_CONFIG, STAFF_TRANSFER_CONFIG, DEMAND_GROWTH_CONFIG } from '@/stores/gameStore'
import type { RegionId, SiteType, Region, InterSiteLinkType, InterSiteLink, DisasterPrepType, SiteDisasterPrep, StaffTransfer, CompetitorRegionalPresence, DemandTrend } from '@/stores/gameStore'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Globe, MapPin, Search, Building, Zap, Thermometer, Wifi, DollarSign, ArrowRight, Link2, Unlink, Radio, Shield, AlertTriangle, TrendingUp, Users, FileText } from 'lucide-react'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'

const CONTINENT_COLORS: Record<string, string> = {
  north_america: '#00ff88',
  south_america: '#44cc88',
  europe: '#00aaff',
  asia_pacific: '#ff66ff',
  middle_east_africa: '#ffaa00',
}

const CONTINENT_LABELS: Record<string, string> = {
  north_america: 'North America',
  south_america: 'South America',
  europe: 'Europe',
  asia_pacific: 'Asia-Pacific',
  middle_east_africa: 'Middle East & Africa',
}

const LINK_COLORS: Record<InterSiteLinkType, string> = {
  ip_transit: '#888888',
  leased_wavelength: '#ffaa00',
  dark_fiber: '#ff44ff',
  submarine_cable: '#00ccff',
}

const SITE_TYPE_OPTIONS: SiteType[] = ['edge_pop', 'colocation', 'hyperscale', 'network_hub', 'disaster_recovery']

const DEMAND_TREND_COLORS: Record<DemandTrend, string> = {
  emerging: '#00ff88',
  stable: '#ffaa00',
  saturated: '#ff4444',
}

function getDemandTrend(baseDemand: number, growth: number): DemandTrend {
  const effective = baseDemand + growth
  if (effective < DEMAND_GROWTH_CONFIG.emergingThreshold) return 'emerging'
  if (effective > DEMAND_GROWTH_CONFIG.saturatedThreshold) return 'saturated'
  return 'stable'
}

const SOVEREIGNTY_LABELS: Record<string, string> = {
  gdpr: 'GDPR',
  lgpd: 'LGPD',
  pdpa: 'PDPA',
}

// HQ is always in Ashburn
const HQ_COORDS = { x: 260, y: 195 }

function RegionDot({ region, researched, hasSite, onClick }: {
  region: Region
  researched: boolean
  hasSite: boolean
  onClick: () => void
}) {
  const color = hasSite ? '#00ff88' : researched ? CONTINENT_COLORS[region.continent] : '#556677'
  const pulseClass = hasSite ? 'animate-pulse' : ''

  return (
    <g
      onClick={onClick}
      className="cursor-pointer"
      role="button"
      tabIndex={0}
    >
      {/* Glow effect */}
      <circle
        cx={region.coordinates.x}
        cy={region.coordinates.y}
        r={hasSite ? 8 : 5}
        fill={color}
        opacity={0.2}
        className={pulseClass}
      />
      {/* Core dot */}
      <circle
        cx={region.coordinates.x}
        cy={region.coordinates.y}
        r={hasSite ? 4 : 3}
        fill={color}
        stroke={color}
        strokeWidth={1}
        opacity={researched || hasSite ? 1 : 0.5}
      />
      {/* Label */}
      <text
        x={region.coordinates.x}
        y={region.coordinates.y - 10}
        textAnchor="middle"
        fill={researched || hasSite ? '#ccddee' : '#445566'}
        fontSize="8"
        fontFamily="monospace"
      >
        {region.name.split('(')[0].trim().split('/')[0].trim()}
      </text>
    </g>
  )
}

function LinkLine({ link, sites }: { link: InterSiteLink; sites: { id: string; regionId: RegionId }[] }) {
  // Get coordinates for both endpoints
  const coordsA = link.siteAId === null
    ? HQ_COORDS
    : (() => {
        const site = sites.find((s) => s.id === link.siteAId)
        const region = site ? REGION_CATALOG.find((r) => r.id === site.regionId) : null
        return region ? region.coordinates : HQ_COORDS
      })()
  const coordsB = (() => {
    const site = sites.find((s) => s.id === link.siteBId)
    const region = site ? REGION_CATALOG.find((r) => r.id === site.regionId) : null
    return region ? region.coordinates : HQ_COORDS
  })()

  const color = LINK_COLORS[link.type]
  const opacity = link.operational ? 0.7 : 0.2

  return (
    <line
      x1={coordsA.x}
      y1={coordsA.y}
      x2={coordsB.x}
      y2={coordsB.y}
      stroke={color}
      strokeWidth={link.operational ? 1.5 : 0.5}
      opacity={opacity}
      strokeDasharray={link.operational ? 'none' : '4,4'}
    />
  )
}

function WorldMapSVG({ onRegionClick, researchedRegions, sites, links }: {
  onRegionClick: (regionId: RegionId) => void
  researchedRegions: RegionId[]
  sites: { id: string; regionId: RegionId }[]
  links: InterSiteLink[]
}) {
  const siteRegions = new Set(sites.map((s) => s.regionId))

  return (
    <svg
      viewBox="0 0 1000 500"
      className="w-full h-auto border border-border rounded bg-[#0a0f14]"
      style={{ maxHeight: '220px' }}
    >
      {/* Grid lines for terminal aesthetic */}
      {Array.from({ length: 20 }, (_, i) => (
        <line key={`vg-${i}`} x1={i * 50} y1={0} x2={i * 50} y2={500} stroke="#112233" strokeWidth={0.5} />
      ))}
      {Array.from({ length: 10 }, (_, i) => (
        <line key={`hg-${i}`} x1={0} y1={i * 50} x2={1000} y2={i * 50} stroke="#112233" strokeWidth={0.5} />
      ))}
      {/* Simplified continent outlines (neon wireframe style) */}
      {/* North America */}
      <path d="M120,80 L280,80 L300,140 L280,200 L240,240 L190,250 L160,230 L130,200 L110,150 Z" fill="none" stroke="#1a3322" strokeWidth={1} />
      {/* South America */}
      <path d="M250,270 L340,260 L360,300 L350,370 L320,400 L280,390 L260,350 L250,300 Z" fill="none" stroke="#1a3322" strokeWidth={1} />
      {/* Europe */}
      <path d="M450,100 L540,90 L560,130 L540,180 L500,190 L460,180 L440,140 Z" fill="none" stroke="#1a2233" strokeWidth={1} />
      {/* Africa */}
      <path d="M460,210 L560,200 L580,280 L560,380 L520,410 L480,390 L460,320 L450,260 Z" fill="none" stroke="#33221a" strokeWidth={1} />
      {/* Asia */}
      <path d="M570,80 L780,70 L840,140 L830,220 L760,260 L680,280 L620,250 L580,200 L560,140 Z" fill="none" stroke="#2a1a33" strokeWidth={1} />
      {/* Australia/Oceania */}
      <path d="M740,320 L800,310 L820,340 L800,370 L750,370 L730,350 Z" fill="none" stroke="#1a2233" strokeWidth={1} />
      {/* Equator line */}
      <line x1={0} y1={280} x2={1000} y2={280} stroke="#223344" strokeWidth={0.5} strokeDasharray="4,4" />
      <text x={960} y={275} fill="#334455" fontSize="7" fontFamily="monospace" textAnchor="end">EQ</text>
      {/* Inter-site links */}
      {links.map((link) => (
        <LinkLine key={link.id} link={link} sites={sites} />
      ))}
      {/* HQ dot (Ashburn area - always shown) */}
      <circle cx={HQ_COORDS.x} cy={HQ_COORDS.y} r={5} fill="#00ff88" opacity={0.3} className="animate-pulse" />
      <circle cx={HQ_COORDS.x} cy={HQ_COORDS.y} r={3} fill="#00ff88" stroke="#00ff88" strokeWidth={1} />
      {/* Region dots */}
      {REGION_CATALOG.map((region) => (
        <RegionDot
          key={region.id}
          region={region}
          researched={researchedRegions.includes(region.id)}
          hasSite={siteRegions.has(region.id)}
          onClick={() => onRegionClick(region.id)}
        />
      ))}
    </svg>
  )
}

function LinkManagement({ sites, links, money, onInstall, onRemove }: {
  sites: { id: string; name: string; type: SiteType; regionId: RegionId; operational: boolean }[]
  links: InterSiteLink[]
  money: number
  onInstall: (siteAId: string | null, siteBId: string, linkType: InterSiteLinkType) => void
  onRemove: (linkId: string) => void
}) {
  const [linkSiteA, setLinkSiteA] = useState<string>('hq')
  const [linkSiteB, setLinkSiteB] = useState<string>('')
  const [linkType, setLinkType] = useState<InterSiteLinkType>('ip_transit')

  const operationalSites = sites.filter((s) => s.operational)
  if (operationalSites.length === 0) return null

  const siteAId = linkSiteA === 'hq' ? null : linkSiteA
  const config = INTER_SITE_LINK_CONFIG[linkType]

  // Check continent constraints
  const regionA = siteAId === null ? null : REGION_CATALOG.find((r) => r.id === sites.find((s) => s.id === siteAId)?.regionId)
  const regionB = REGION_CATALOG.find((r) => r.id === sites.find((s) => s.id === linkSiteB)?.regionId)
  const continentA = siteAId === null ? 'north_america' : regionA?.continent
  const continentB = regionB?.continent
  const sameCont = continentA === continentB
  const continentMismatch = (config.crossContinentOnly && sameCont) || (config.sameContinentOnly && !sameCont)

  // Check link count limits
  const linksForA = links.filter((l) => l.siteAId === siteAId || l.siteBId === (siteAId ?? '__none__') || (siteAId === null && l.siteAId === null))
  const linksForB = links.filter((l) => l.siteAId === linkSiteB || l.siteBId === linkSiteB)
  const atLimitA = linksForA.length >= MAX_LINKS_PER_SITE
  const atLimitB = linksForB.length >= MAX_LINKS_PER_SITE

  // Check duplicate
  const isDuplicate = links.some((l) =>
    (l.siteAId === siteAId && l.siteBId === linkSiteB) ||
    (l.siteAId === linkSiteB && l.siteBId === (siteAId ?? '')) ||
    (siteAId === null && l.siteAId === null && l.siteBId === linkSiteB)
  )

  const canInstall = linkSiteB && linkSiteB !== linkSiteA && !isDuplicate && !continentMismatch && !atLimitA && !atLimitB && (money >= config.installCost)

  return (
    <div className="border border-border rounded p-2 bg-card">
      <div className="flex items-center gap-2 mb-2">
        <Link2 className="size-3 text-neon-cyan" />
        <span className="text-[10px] font-bold text-neon-cyan">INTER-SITE LINKS</span>
        <Badge className="ml-auto text-[8px] font-mono bg-cyan-900/30 text-cyan-400 border-cyan-800">
          {links.length} LINKS
        </Badge>
      </div>

      {/* Existing links */}
      {links.length > 0 && (
        <div className="flex flex-col gap-1 mb-2">
          {links.map((link) => {
            const linkCfg = INTER_SITE_LINK_CONFIG[link.type]
            const siteAName = link.siteAId === null ? 'HQ' : sites.find((s) => s.id === link.siteAId)?.name ?? '?'
            const siteBName = sites.find((s) => s.id === link.siteBId)?.name ?? '?'
            return (
              <div key={link.id} className="flex items-center gap-1 text-[10px] font-mono p-1 rounded border border-border bg-background">
                <div
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: link.operational ? LINK_COLORS[link.type] : '#ff4444' }}
                />
                <span className="truncate flex-1">
                  {siteAName} ↔ {siteBName}
                </span>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="text-muted-foreground whitespace-nowrap">
                      {linkCfg.label} · {link.latencyMs}ms · {(link.utilization * 100).toFixed(0)}%
                    </span>
                  </TooltipTrigger>
                  <TooltipContent side="top" className="font-mono text-xs">
                    <div>{linkCfg.bandwidthGbps} Gbps capacity</div>
                    <div>${link.costPerTick}/tick</div>
                    <div>{link.operational ? 'Operational' : 'OFFLINE'}</div>
                  </TooltipContent>
                </Tooltip>
                <button
                  className="text-red-400 hover:text-red-300 ml-1"
                  onClick={() => onRemove(link.id)}
                >
                  <Unlink className="size-3" />
                </button>
              </div>
            )
          })}
        </div>
      )}

      {/* Install new link */}
      <div className="flex flex-col gap-1">
        <span className="text-[10px] text-muted-foreground">New link:</span>
        <div className="grid grid-cols-2 gap-1">
          <select
            className="text-[10px] font-mono bg-background border border-border rounded p-1 text-foreground"
            value={linkSiteA}
            onChange={(e) => setLinkSiteA(e.target.value)}
          >
            <option value="hq">HQ (Ashburn)</option>
            {operationalSites.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
          <select
            className="text-[10px] font-mono bg-background border border-border rounded p-1 text-foreground"
            value={linkSiteB}
            onChange={(e) => setLinkSiteB(e.target.value)}
          >
            <option value="">Select site...</option>
            {operationalSites.filter((s) => s.id !== linkSiteA).map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>
        <select
          className="text-[10px] font-mono bg-background border border-border rounded p-1 text-foreground"
          value={linkType}
          onChange={(e) => setLinkType(e.target.value as InterSiteLinkType)}
        >
          {(Object.keys(INTER_SITE_LINK_CONFIG) as InterSiteLinkType[]).map((lt) => {
            const cfg = INTER_SITE_LINK_CONFIG[lt]
            return (
              <option key={lt} value={lt}>
                {cfg.label} — {cfg.bandwidthGbps}Gbps · {cfg.baseLatencyMs}ms · ${cfg.installCost.toLocaleString()}
              </option>
            )
          })}
        </select>
        {continentMismatch && linkSiteB && (
          <span className="text-[10px] text-red-400 font-mono">
            {config.sameContinentOnly ? 'Same continent only' : 'Cross-continent only'}
          </span>
        )}
        <Button
          size="sm"
          variant="outline"
          className="w-full text-xs font-mono text-neon-cyan border-neon-cyan/40 hover:bg-cyan-900/20"
          disabled={!canInstall}
          onClick={() => onInstall(siteAId, linkSiteB, linkType)}
        >
          <Link2 className="size-3 mr-1" />
          INSTALL — ${config.installCost.toLocaleString()}
        </Button>
      </div>
    </div>
  )
}

function DisasterRiskBar({ label, risk }: { label: string; risk: number }) {
  const color = risk >= 0.5 ? '#ff4444' : risk >= 0.2 ? '#ffaa00' : risk > 0 ? '#66cc66' : '#334455'
  return (
    <div className="flex items-center gap-1 text-[10px]">
      <span className="text-muted-foreground w-16 truncate">{label}:</span>
      <div className="flex-1 h-1.5 bg-background rounded-full overflow-hidden border border-border">
        <div className="h-full rounded-full" style={{ width: `${Math.max(risk * 100, 2)}%`, backgroundColor: color }} />
      </div>
      <span className="text-[9px] w-6 text-right" style={{ color }}>{(risk * 100).toFixed(0)}%</span>
    </div>
  )
}

function DisasterPrepSection({ site, sitePreps, onInstall, onRemove, money, regionId }: {
  site: { id: string }
  sitePreps: SiteDisasterPrep[]
  onInstall: (siteId: string, prepType: DisasterPrepType) => void
  onRemove: (siteId: string, prepType: DisasterPrepType) => void
  money: number
  regionId: RegionId
}) {
  const prepTypes = Object.keys(DISASTER_PREP_CONFIG) as DisasterPrepType[]
  // Filter to only show preps relevant to this region's risks
  const relevantPreps = prepTypes.filter((pt) => {
    const riskKey = DISASTER_PREP_CONFIG[pt].mitigates
    const region = REGION_CATALOG.find((r) => r.id === regionId)
    return region && region.disasterProfile[riskKey] > 0
  })
  if (relevantPreps.length === 0) return null

  // What regional incidents can affect this region?
  const regionIncidents = REGIONAL_INCIDENT_CATALOG.filter((ri) => ri.regions.includes(regionId))

  return (
    <div className="border border-border rounded p-2 bg-background mt-1">
      <div className="flex items-center gap-2 mb-1.5">
        <Shield className="size-3 text-neon-cyan" />
        <span className="text-[10px] font-bold text-neon-cyan">DISASTER PREPAREDNESS</span>
      </div>
      {/* Regional threats */}
      {regionIncidents.length > 0 && (
        <div className="mb-1.5">
          <span className="text-[9px] text-muted-foreground">Regional threats:</span>
          <div className="flex flex-wrap gap-0.5 mt-0.5">
            {regionIncidents.map((ri) => (
              <span key={ri.type} className={`text-[8px] font-mono px-1 py-0.5 rounded border ${ri.severity === 'critical' ? 'border-red-800 text-red-400 bg-red-900/10' : ri.severity === 'major' ? 'border-orange-800 text-orange-400 bg-orange-900/10' : 'border-yellow-800 text-yellow-400 bg-yellow-900/10'}`}>
                {ri.label}
              </span>
            ))}
          </div>
        </div>
      )}
      {/* Prep options */}
      <div className="flex flex-col gap-1">
        {relevantPreps.map((pt) => {
          const config = DISASTER_PREP_CONFIG[pt]
          const installed = sitePreps.some((p) => p.type === pt)
          return (
            <div key={pt} className={`flex items-center gap-1.5 p-1 rounded border text-[10px] font-mono ${installed ? 'border-neon-green bg-green-900/10' : 'border-border bg-card'}`}>
              <div className="flex-1">
                <div className="flex items-center gap-1">
                  {installed && <Shield className="size-2.5 text-neon-green" />}
                  <span className={installed ? 'text-neon-green' : 'text-foreground'}>{config.label}</span>
                </div>
                <span className="text-[9px] text-muted-foreground">{config.description.split('.')[0]}.</span>
              </div>
              {installed ? (
                <button
                  className="text-[9px] text-red-400 hover:text-red-300 px-1 py-0.5 border border-red-800 rounded"
                  onClick={() => onRemove(site.id, pt)}
                >
                  Remove
                </button>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  className="text-[9px] h-5 px-1.5 font-mono"
                  disabled={money < config.cost}
                  onClick={() => onInstall(site.id, pt)}
                >
                  ${config.cost.toLocaleString()}
                </Button>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function RegionDetail({ region, researched, site, sitePreps, onResearch, onPurchase, onInstallPrep, onRemovePrep, money, demandGrowth, competitorPresence }: {
  region: Region
  researched: boolean
  site: { id: string; type: SiteType; operational: boolean; constructionTicksRemaining: number; cabinets: number; servers: number; revenue: number; expenses: number } | null
  sitePreps: SiteDisasterPrep[]
  onResearch: () => void
  onPurchase: (siteType: SiteType, name: string) => void
  onInstallPrep: (siteId: string, prepType: DisasterPrepType) => void
  onRemovePrep: (siteId: string, prepType: DisasterPrepType) => void
  money: number
  demandGrowth: Record<string, number>
  competitorPresence: CompetitorRegionalPresence[]
}) {
  const [selectedType, setSelectedType] = useState<SiteType>('edge_pop')
  const continentColor = CONTINENT_COLORS[region.continent]

  if (!researched) {
    return (
      <div className="border border-border rounded p-3 bg-card">
        <div className="flex items-center gap-2 mb-2">
          <MapPin className="size-3" style={{ color: continentColor }} />
          <span className="text-xs font-bold" style={{ color: continentColor }}>{region.name}</span>
        </div>
        <p className="text-xs text-muted-foreground mb-2">Region not yet scouted. Research to reveal full profile.</p>
        <Button
          size="sm"
          variant="outline"
          className="w-full text-xs font-mono"
          disabled={money < REGION_RESEARCH_COST}
          onClick={onResearch}
        >
          <Search className="size-3 mr-1" />
          RESEARCH — ${REGION_RESEARCH_COST.toLocaleString()}
        </Button>
      </div>
    )
  }

  const p = region.profile

  return (
    <div className="border border-border rounded p-3 bg-card">
      <div className="flex items-center gap-2 mb-2">
        <MapPin className="size-3" style={{ color: continentColor }} />
        <span className="text-xs font-bold" style={{ color: continentColor }}>{region.name}</span>
        <Badge className="ml-auto text-[10px] font-mono border" style={{ backgroundColor: `${continentColor}20`, color: continentColor, borderColor: `${continentColor}40` }}>
          {CONTINENT_LABELS[region.continent]}
        </Badge>
      </div>
      <p className="text-[10px] text-muted-foreground mb-2">{region.description}</p>

      {/* Region Profile Stats */}
      <div className="grid grid-cols-2 gap-1 mb-2 text-[10px]">
        <div className="flex items-center gap-1">
          <Zap className="size-2.5 text-neon-orange" />
          <span className="text-muted-foreground">Power:</span>
          <span className={p.powerCostMultiplier <= 0.8 ? 'text-neon-green' : p.powerCostMultiplier >= 1.3 ? 'text-red-400' : 'text-foreground'}>
            {p.powerCostMultiplier.toFixed(1)}x
          </span>
        </div>
        <div className="flex items-center gap-1">
          <DollarSign className="size-2.5 text-neon-orange" />
          <span className="text-muted-foreground">Labor:</span>
          <span className={p.laborCostMultiplier <= 0.8 ? 'text-neon-green' : p.laborCostMultiplier >= 1.3 ? 'text-red-400' : 'text-foreground'}>
            {p.laborCostMultiplier.toFixed(1)}x
          </span>
        </div>
        <div className="flex items-center gap-1">
          <Thermometer className="size-2.5 text-neon-cyan" />
          <span className="text-muted-foreground">Cooling:</span>
          <span className={p.coolingEfficiency <= -3 ? 'text-neon-green' : p.coolingEfficiency >= 5 ? 'text-red-400' : 'text-foreground'}>
            {p.coolingEfficiency > 0 ? '+' : ''}{p.coolingEfficiency}°C
          </span>
        </div>
        <div className="flex items-center gap-1">
          <Wifi className="size-2.5 text-neon-cyan" />
          <span className="text-muted-foreground">Network:</span>
          <span className={p.networkConnectivity >= 0.9 ? 'text-neon-green' : p.networkConnectivity <= 0.5 ? 'text-red-400' : 'text-foreground'}>
            {(p.networkConnectivity * 100).toFixed(0)}%
          </span>
        </div>
        <div className="flex items-center gap-1">
          <Building className="size-2.5 text-muted-foreground" />
          <span className="text-muted-foreground">Land:</span>
          <span className={p.landCostMultiplier <= 0.8 ? 'text-neon-green' : p.landCostMultiplier >= 2.0 ? 'text-red-400' : 'text-foreground'}>
            {p.landCostMultiplier.toFixed(1)}x
          </span>
        </div>
        <div className="flex items-center gap-1">
          <span className="text-muted-foreground">Tax:</span>
          <span className={p.taxIncentiveDiscount >= 0.2 ? 'text-neon-green' : 'text-foreground'}>
            -{(p.taxIncentiveDiscount * 100).toFixed(0)}%
          </span>
        </div>
      </div>

      {/* Demand Profile with Growth Trends */}
      <div className="mb-2">
        <div className="flex items-center gap-1 mb-0.5">
          <TrendingUp className="size-2.5 text-neon-cyan" />
          <span className="text-[10px] text-muted-foreground">Demand & Growth:</span>
        </div>
        <div className="flex flex-col gap-0.5">
          {Object.entries(region.demandProfile).map(([key, val]) => {
            const growth = demandGrowth[key] || 0
            const effective = Math.min(1, Math.max(0, val + growth))
            const trend = getDemandTrend(val, growth)
            return (
              <div key={key} className="flex items-center gap-1 text-[10px]">
                <span className="text-muted-foreground w-14 truncate text-[9px]">{key.replace('_', ' ')}:</span>
                <div className="flex-1 h-1.5 bg-background rounded-full overflow-hidden border border-border">
                  <div className="h-full rounded-full" style={{ width: `${effective * 100}%`, backgroundColor: effective >= 0.7 ? '#00ff88' : effective >= 0.4 ? '#ffaa00' : '#445566' }} />
                </div>
                <span className="text-[9px] w-8 text-right">{(effective * 100).toFixed(0)}%</span>
                <span className="text-[8px] w-10 text-right" style={{ color: DEMAND_TREND_COLORS[trend] }}>
                  {trend === 'emerging' ? '▲ grow' : trend === 'saturated' ? '▼ sat' : '● stbl'}
                </span>
              </div>
            )
          })}
        </div>
      </div>

      {/* Data Sovereignty */}
      {DATA_SOVEREIGNTY_CONFIG.some((r) => r.regions.includes(region.id)) && (
        <div className="mb-2 p-1.5 border border-blue-800 rounded bg-blue-900/10">
          <div className="flex items-center gap-1 mb-0.5">
            <FileText className="size-2.5 text-blue-400" />
            <span className="text-[10px] font-bold text-blue-400">DATA SOVEREIGNTY</span>
          </div>
          {DATA_SOVEREIGNTY_CONFIG.filter((r) => r.regions.includes(region.id)).map((rule) => (
            <div key={rule.regime} className="text-[10px] font-mono">
              <span className="text-blue-300">{rule.label}</span>
              <span className="text-muted-foreground"> — {rule.description.split('.')[0]}.</span>
              <div className="flex gap-2 mt-0.5">
                <span className="text-neon-green text-[9px]">+{(rule.revenueBonus * 100).toFixed(0)}% revenue bonus</span>
                <span className="text-red-400 text-[9px]">-{(rule.nonCompliancePenalty * 100).toFixed(0)}% if non-compliant</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Competitor Presence */}
      {competitorPresence.length > 0 && (
        <div className="mb-2">
          <div className="flex items-center gap-1 mb-0.5">
            <Users className="size-2.5 text-orange-400" />
            <span className="text-[10px] text-orange-400 font-bold">COMPETITORS HERE</span>
          </div>
          <div className="flex flex-col gap-0.5">
            {competitorPresence.map((cp) => (
              <div key={cp.competitorId} className="flex items-center gap-1 text-[10px] font-mono">
                <span className="text-muted-foreground flex-1 truncate">{cp.competitorId}</span>
                <div className="w-12 h-1.5 bg-background rounded-full overflow-hidden border border-border">
                  <div className="h-full rounded-full bg-orange-400" style={{ width: `${cp.strength * 100}%` }} />
                </div>
                <span className="text-[9px] text-orange-400 w-8 text-right">{(cp.strength * 100).toFixed(0)}%</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Disaster Risk Profile */}
      {(region.disasterProfile.earthquakeRisk > 0 || region.disasterProfile.floodRisk > 0 || region.disasterProfile.hurricaneRisk > 0 || region.disasterProfile.heatwaveRisk > 0 || region.disasterProfile.gridInstability > 0) && (
        <div className="mb-2">
          <div className="flex items-center gap-1 mb-0.5">
            <AlertTriangle className="size-2.5 text-orange-400" />
            <span className="text-[10px] text-orange-400 font-bold">DISASTER RISK</span>
          </div>
          <div className="flex flex-col gap-0.5">
            {region.disasterProfile.earthquakeRisk > 0 && <DisasterRiskBar label="Seismic" risk={region.disasterProfile.earthquakeRisk} />}
            {region.disasterProfile.floodRisk > 0 && <DisasterRiskBar label="Flood" risk={region.disasterProfile.floodRisk} />}
            {region.disasterProfile.hurricaneRisk > 0 && <DisasterRiskBar label="Storm" risk={region.disasterProfile.hurricaneRisk} />}
            {region.disasterProfile.heatwaveRisk > 0 && <DisasterRiskBar label="Heat" risk={region.disasterProfile.heatwaveRisk} />}
            {region.disasterProfile.gridInstability > 0 && <DisasterRiskBar label="Grid" risk={region.disasterProfile.gridInstability} />}
          </div>
        </div>
      )}

      {/* Existing site or purchase options */}
      {site ? (
        <>
          <div className="border border-border rounded p-2 bg-background">
            <div className="flex items-center gap-2 mb-1">
              <Building className="size-3 text-neon-green" />
              <span className="text-xs font-bold text-neon-green">{SITE_TYPE_CONFIG[site.type].label}</span>
              <Badge className={`ml-auto text-[10px] font-mono ${site.operational ? 'bg-green-900/30 text-green-400 border-green-800' : 'bg-yellow-900/30 text-yellow-400 border-yellow-800'}`}>
                {site.operational ? 'ONLINE' : `BUILDING (${site.constructionTicksRemaining}t)`}
              </Badge>
            </div>
            {site.operational && (
              <div className="grid grid-cols-2 gap-1 text-[10px]">
                <span className="text-muted-foreground">Cabinets: {site.cabinets}</span>
                <span className="text-muted-foreground">Servers: {site.servers}</span>
                <span className="text-neon-green">Rev: ${site.revenue.toFixed(0)}/t</span>
                <span className="text-red-400">Exp: ${site.expenses.toFixed(0)}/t</span>
              </div>
            )}
          </div>
          {/* Disaster Preparedness (only for operational sites) */}
          {site.operational && (
            <DisasterPrepSection
              site={site}
              sitePreps={sitePreps}
              onInstall={onInstallPrep}
              onRemove={onRemovePrep}
              money={money}
              regionId={region.id}
            />
          )}
        </>
      ) : (
        <div>
          <span className="text-[10px] text-muted-foreground block mb-1">Purchase site:</span>
          <div className="flex flex-col gap-1">
            {SITE_TYPE_OPTIONS.map((st) => {
              const cfg = SITE_TYPE_CONFIG[st]
              const cost = Math.round(cfg.purchaseCost * p.landCostMultiplier)
              const isSelected = selectedType === st
              return (
                <button
                  key={st}
                  className={`text-left p-1.5 rounded border text-[10px] font-mono transition-colors ${isSelected ? 'border-neon-green bg-green-900/20' : 'border-border bg-background hover:border-muted-foreground'}`}
                  onClick={() => setSelectedType(st)}
                >
                  <div className="flex items-center justify-between">
                    <span className={isSelected ? 'text-neon-green' : 'text-foreground'}>{cfg.label}</span>
                    <span className="text-muted-foreground">${cost.toLocaleString()}</span>
                  </div>
                  <span className="text-muted-foreground">{cfg.maxCabinets} cabs · {cfg.constructionTicks}t build</span>
                </button>
              )
            })}
          </div>
          <Button
            size="sm"
            variant="outline"
            className="w-full text-xs font-mono mt-2 text-neon-green border-neon-green/40 hover:bg-green-900/20"
            disabled={money < Math.round(SITE_TYPE_CONFIG[selectedType].purchaseCost * p.landCostMultiplier)}
            onClick={() => onPurchase(selectedType, `${region.name.split('(')[0].trim()} ${SITE_TYPE_CONFIG[selectedType].label}`)}
          >
            <ArrowRight className="size-3 mr-1" />
            PURCHASE — ${Math.round(SITE_TYPE_CONFIG[selectedType].purchaseCost * p.landCostMultiplier).toLocaleString()}
          </Button>
        </div>
      )}
    </div>
  )
}

function StaffTransferSection({ staffTransfers, sites, onCancel }: {
  staffTransfers: StaffTransfer[]
  sites: { id: string; name: string }[]
  onCancel: (transferId: string) => void
}) {
  if (staffTransfers.length === 0) return null
  return (
    <div className="border border-border rounded p-2 bg-card">
      <div className="flex items-center gap-2 mb-1.5">
        <Users className="size-3 text-neon-cyan" />
        <span className="text-[10px] font-bold text-neon-cyan">STAFF IN TRANSIT</span>
        <Badge className="ml-auto text-[8px] font-mono bg-cyan-900/30 text-cyan-400 border-cyan-800">
          {staffTransfers.length}
        </Badge>
      </div>
      <div className="flex flex-col gap-1">
        {staffTransfers.map((t) => {
          const fromName = t.fromSiteId ? sites.find((s) => s.id === t.fromSiteId)?.name ?? '?' : 'HQ'
          const toName = t.toSiteId ? sites.find((s) => s.id === t.toSiteId)?.name ?? '?' : 'HQ'
          return (
            <div key={t.id} className="flex items-center gap-1 text-[10px] font-mono p-1 rounded border border-border bg-background">
              <span className="text-neon-cyan truncate flex-1">
                {t.staffName} ({t.staffRole.replace('_', ' ')})
              </span>
              <span className="text-muted-foreground text-[9px]">{fromName} → {toName}</span>
              <span className="text-yellow-400 text-[9px]">{t.ticksRemaining}t</span>
              <button
                className="text-red-400 hover:text-red-300 text-[9px] px-1 border border-red-800 rounded"
                onClick={() => onCancel(t.id)}
              >
                X
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function WorldMapPanel() {
  const {
    multiSiteUnlocked, worldMapOpen, sites, activeSiteId,
    researchedRegions, money, suiteTier, reputationScore,
    researchRegion, purchaseSite, switchSite, toggleWorldMap,
    totalSiteRevenue, totalSiteExpenses,
    interSiteLinks, interSiteLinkCost, edgePopCDNRevenue,
    installInterSiteLink, removeInterSiteLink,
    siteDisasterPreps, disasterPrepMaintenanceCost,
    regionalIncidentsBlocked,
    installDisasterPrep, removeDisasterPrep,
    // Phase 6D
    demandGrowthMultipliers, multiSiteContracts, multiSiteContractRevenue,
    staffTransfers, competitorRegionalPresence,
    transferStaff, cancelStaffTransfer, staff,
  } = useGameStore()
  const [selectedRegion, setSelectedRegion] = useState<RegionId | null>(null)

  const selectedRegionData = selectedRegion ? REGION_CATALOG.find((r) => r.id === selectedRegion) : null
  const selectedSite = selectedRegion ? sites.find((s) => s.regionId === selectedRegion) ?? null : null
  const operationalSites = sites.filter((s) => s.operational)

  if (!multiSiteUnlocked) {
    const suiteTierOrder = ['starter', 'standard', 'professional', 'enterprise']
    const hasTier = suiteTierOrder.indexOf(suiteTier) >= suiteTierOrder.indexOf(MULTI_SITE_GATE.minSuiteTier)
    const hasCash = money >= MULTI_SITE_GATE.minCash
    const hasRep = reputationScore >= MULTI_SITE_GATE.minReputation

    return (
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <Globe className="size-4 text-muted-foreground" />
          <span className="text-xs font-bold text-muted-foreground">MULTI-SITE EXPANSION</span>
          <Badge className="ml-auto text-[10px] font-mono bg-red-900/30 text-red-400 border-red-800">LOCKED</Badge>
        </div>
        <p className="text-xs text-muted-foreground">
          Expand from a single data center to a global empire. Unlock requirements:
        </p>
        <div className="flex flex-col gap-1 text-xs font-mono">
          <div className={`flex items-center gap-2 ${hasTier ? 'text-neon-green' : 'text-red-400'}`}>
            <span>{hasTier ? '✓' : '✗'}</span>
            <span>Enterprise Suite Tier</span>
          </div>
          <div className={`flex items-center gap-2 ${hasCash ? 'text-neon-green' : 'text-red-400'}`}>
            <span>{hasCash ? '✓' : '✗'}</span>
            <span>$500,000+ Cash</span>
          </div>
          <div className={`flex items-center gap-2 ${hasRep ? 'text-neon-green' : 'text-red-400'}`}>
            <span>{hasRep ? '✓' : '✗'}</span>
            <span>Excellent Reputation (75+)</span>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Header */}
      <div className="flex items-center gap-2">
        <Globe className="size-4 text-neon-cyan" />
        <span className="text-xs font-bold text-neon-cyan">GLOBAL OPERATIONS</span>
        <Badge className="ml-auto text-[10px] font-mono bg-cyan-900/30 text-cyan-400 border-cyan-800">
          {sites.length}/{MAX_SITES} SITES
        </Badge>
      </div>

      {/* Aggregate Stats */}
      {operationalSites.length > 0 && (
        <div className="grid grid-cols-2 gap-1 text-[10px] font-mono p-2 border border-border rounded bg-background">
          <span className="text-muted-foreground">Active Sites:</span>
          <span className="text-neon-green">{operationalSites.length}</span>
          <span className="text-muted-foreground">Site Revenue:</span>
          <span className="text-neon-green">${totalSiteRevenue.toFixed(0)}/t</span>
          <span className="text-muted-foreground">Site Expenses:</span>
          <span className="text-red-400">${totalSiteExpenses.toFixed(0)}/t</span>
          {interSiteLinks.length > 0 && (
            <>
              <span className="text-muted-foreground">Link Costs:</span>
              <span className="text-red-400">${interSiteLinkCost.toFixed(0)}/t</span>
            </>
          )}
          {edgePopCDNRevenue > 0 && (
            <>
              <span className="text-muted-foreground">CDN Revenue:</span>
              <span className="text-neon-green">${edgePopCDNRevenue.toFixed(0)}/t</span>
            </>
          )}
          {disasterPrepMaintenanceCost > 0 && (
            <>
              <span className="text-muted-foreground">Disaster Prep:</span>
              <span className="text-red-400">${disasterPrepMaintenanceCost.toFixed(0)}/t</span>
            </>
          )}
          {siteDisasterPreps.length > 0 && (
            <>
              <span className="text-muted-foreground">Incidents Blocked:</span>
              <span className="text-neon-cyan">{regionalIncidentsBlocked}</span>
            </>
          )}
          {multiSiteContractRevenue > 0 && (
            <>
              <span className="text-muted-foreground">Global Contracts:</span>
              <span className="text-neon-green">${multiSiteContractRevenue.toFixed(0)}/t</span>
            </>
          )}
          {staffTransfers.length > 0 && (
            <>
              <span className="text-muted-foreground">Staff In Transit:</span>
              <span className="text-neon-cyan">{staffTransfers.length}</span>
            </>
          )}
          <span className="text-muted-foreground">Regions Scouted:</span>
          <span>{researchedRegions.length}/{REGION_CATALOG.length}</span>
        </div>
      )}

      {/* World Map Toggle */}
      <Button
        size="sm"
        variant={worldMapOpen ? 'default' : 'outline'}
        className="w-full text-xs font-mono"
        onClick={toggleWorldMap}
      >
        <Globe className="size-3 mr-1" />
        {worldMapOpen ? 'CLOSE WORLD MAP' : 'OPEN WORLD MAP'}
      </Button>

      {/* Inline Map */}
      <WorldMapSVG
        onRegionClick={setSelectedRegion}
        researchedRegions={researchedRegions}
        sites={sites}
        links={interSiteLinks}
      />

      {/* Edge PoP CDN indicator */}
      {edgePopCDNRevenue > 0 && (
        <div className="flex items-center gap-2 p-1.5 border border-border rounded bg-green-900/10 text-[10px] font-mono">
          <Radio className="size-3 text-neon-green" />
          <span className="text-neon-green">CDN Revenue: ${edgePopCDNRevenue.toFixed(2)}/tick from Edge PoPs</span>
        </div>
      )}

      {/* Inter-Site Link Management */}
      {operationalSites.length > 0 && (
        <LinkManagement
          sites={sites}
          links={interSiteLinks}
          money={money}
          onInstall={installInterSiteLink}
          onRemove={removeInterSiteLink}
        />
      )}

      {/* Site Switcher */}
      {operationalSites.length > 0 && (
        <div>
          <span className="text-[10px] text-muted-foreground font-bold mb-1 block">SITE SWITCHER</span>
          <div className="flex flex-col gap-1">
            <button
              className={`text-left p-1.5 rounded border text-[10px] font-mono transition-colors ${activeSiteId === null ? 'border-neon-green bg-green-900/20 text-neon-green' : 'border-border bg-background text-foreground hover:border-muted-foreground'}`}
              onClick={() => switchSite(null)}
            >
              HQ (Original Site)
            </button>
            {operationalSites.map((site) => {
              const region = REGION_CATALOG.find((r) => r.id === site.regionId)
              const hasLink = interSiteLinks.some((l) => l.operational && (l.siteAId === site.id || l.siteBId === site.id))
              return (
                <button
                  key={site.id}
                  className={`text-left p-1.5 rounded border text-[10px] font-mono transition-colors ${activeSiteId === site.id ? 'border-neon-green bg-green-900/20 text-neon-green' : 'border-border bg-background text-foreground hover:border-muted-foreground'}`}
                  onClick={() => switchSite(site.id)}
                >
                  <div className="flex items-center justify-between">
                    <span>{site.name}</span>
                    <div className="flex items-center gap-1">
                      {hasLink && <Link2 className="size-2.5 text-neon-cyan" />}
                      {site.type === 'edge_pop' && !hasLink && (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span className="text-yellow-400">!</span>
                          </TooltipTrigger>
                          <TooltipContent side="top" className="font-mono text-xs">
                            No backhaul link — no CDN revenue
                          </TooltipContent>
                        </Tooltip>
                      )}
                      <Badge className="text-[8px] font-mono" style={{ backgroundColor: `${CONTINENT_COLORS[region?.continent ?? 'north_america']}20`, color: CONTINENT_COLORS[region?.continent ?? 'north_america'] }}>
                        {SITE_TYPE_CONFIG[site.type].label}
                      </Badge>
                    </div>
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* Staff Transfers */}
      {staffTransfers.length > 0 && (
        <StaffTransferSection
          staffTransfers={staffTransfers}
          sites={sites}
          onCancel={cancelStaffTransfer}
        />
      )}

      {/* Staff Transfer Quick Action (when viewing a remote site) */}
      {activeSiteId !== null && staff.length > 0 && operationalSites.length > 0 && (
        <div className="border border-border rounded p-2 bg-card">
          <div className="flex items-center gap-2 mb-1.5">
            <Users className="size-3 text-neon-cyan" />
            <span className="text-[10px] font-bold text-neon-cyan">TRANSFER STAFF</span>
          </div>
          <p className="text-[9px] text-muted-foreground mb-1">Send staff from current site to another location.</p>
          <div className="flex flex-col gap-0.5">
            {staff.slice(0, 4).map((s) => (
              <div key={s.id} className="flex items-center gap-1 text-[10px] font-mono">
                <span className="flex-1 truncate">{s.name} ({s.title ?? s.role.replace('_', ' ')} L{s.skillLevel})</span>
                <select
                  className="text-[9px] bg-background border border-border rounded px-0.5 py-0 text-foreground"
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) {
                      transferStaff(s.id, e.target.value === 'hq' ? null : e.target.value)
                      e.target.value = ''
                    }
                  }}
                >
                  <option value="">Send to...</option>
                  <option value="hq">HQ</option>
                  {operationalSites.filter((os) => os.id !== activeSiteId).map((os) => (
                    <option key={os.id} value={os.id}>{os.name}</option>
                  ))}
                </select>
              </div>
            ))}
            {staff.length > 4 && (
              <span className="text-[9px] text-muted-foreground">+{staff.length - 4} more staff</span>
            )}
            <span className="text-[9px] text-muted-foreground">Cost: ${STAFF_TRANSFER_CONFIG.baseCost.toLocaleString()}/person</span>
          </div>
        </div>
      )}

      {/* Active Multi-Site Contracts */}
      {multiSiteContracts.filter((c) => c.status === 'active').length > 0 && (
        <div className="border border-border rounded p-2 bg-card">
          <div className="flex items-center gap-2 mb-1.5">
            <FileText className="size-3 text-neon-green" />
            <span className="text-[10px] font-bold text-neon-green">GLOBAL CONTRACTS</span>
          </div>
          <div className="flex flex-col gap-1">
            {multiSiteContracts.filter((c) => c.status === 'active').map((c) => (
              <div key={c.id} className="p-1 rounded border border-border bg-background text-[10px] font-mono">
                <div className="flex items-center justify-between">
                  <span className="text-neon-green">{c.def.label}</span>
                  <span className="text-muted-foreground">{c.ticksRemaining}t left</span>
                </div>
                <div className="flex items-center gap-2 text-[9px]">
                  <span className="text-neon-green">${c.def.revenuePerTick}/t</span>
                  {c.def.sovereigntyRegime && c.def.sovereigntyRegime !== 'none' && (
                    <Badge className="text-[8px] bg-blue-900/20 text-blue-400 border-blue-800">{SOVEREIGNTY_LABELS[c.def.sovereigntyRegime] ?? c.def.sovereigntyRegime}</Badge>
                  )}
                  {c.consecutiveViolations > 0 && (
                    <span className="text-red-400">!! {c.consecutiveViolations} violations</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Region Detail */}
      {selectedRegionData && (
        <RegionDetail
          region={selectedRegionData}
          researched={researchedRegions.includes(selectedRegionData.id)}
          site={selectedSite}
          sitePreps={selectedSite ? siteDisasterPreps.filter((p) => p.siteId === selectedSite.id) : []}
          onResearch={() => researchRegion(selectedRegionData.id)}
          onPurchase={(siteType, name) => purchaseSite(selectedRegionData.id, siteType, name)}
          onInstallPrep={installDisasterPrep}
          onRemovePrep={removeDisasterPrep}
          money={money}
          demandGrowth={demandGrowthMultipliers[selectedRegionData.id] ?? {}}
          competitorPresence={competitorRegionalPresence.filter((cp) => cp.regionId === selectedRegionData.id)}
        />
      )}
    </div>
  )
}

import { describe, expect, it, vi } from 'vitest'
import { enclosures } from '@/game3d/containment'
import { buildModel } from '@/game3d/layout'
import { AIR, airState, INTAKE_C, SUPPLY_C } from './airflow'
import { buildAisle } from './aisle'
import { buildCrac, buildCrah } from './air'
import { buildBackup } from './backup'
import { buildBlock } from './block'
import { buildCdu } from './cdu'
import { buildChiller } from './chiller'
import { BLOCK_STEPS, GPU_STEPS, MACHINES, partName, placeName, STATIONS, TOPICS } from './content'
import type { Machine, PartInfo } from './content'
import { buildIb, CAGES } from './ib'
import { buildInternet } from './internet'
import { INCIDENTS } from './incidents'
import { incidentsAbout, isIncident, journey, JOURNEYS, whereName } from './journeys'
import { linkTo, readLink, sceneAt } from './links'
import type { At } from './links'
import { easeSpin } from './kit'
import type { Spin } from './kit'
import { buildNode } from './node'
import { buildRack, RACK_SERVERS } from './rack'
import { buildRouter } from './router'
import { buildSwitch } from './switch'
import { BLOCKS, buildGpu, isSpare } from './gpu'
import { buildServer } from './server'
import { gpuNow, PER_SERVER, ROUND_S, SERVERS, SLOW } from './round'
import { buildTeam } from './team'
import { BUILDING, DOOR, moveBetween, PATH } from './travel'
import { busyShare, GROUPS_PER_QUARTER, newQuarter, QUARTERS, turn } from './warps'
import { learningHall } from './hall'
import { COOLANT_IN_C, FLOW, gpuState, THROTTLE_C } from './thermal'

const BUILD = { internet: buildInternet, team: buildTeam, server: buildServer, gpu: buildGpu, block: buildBlock, node: buildNode, switch: buildSwitch, ib: buildIb, router: buildRouter,
  rack: buildRack, aisle: buildAisle, crah: buildCrah, crac: buildCrac, cdu: buildCdu, chiller: buildChiller, backup: buildBackup }
const machines = Object.keys(MACHINES) as Machine[]
// Racks are not machines, so there is no single one to go and stand at
const standing = [...STATIONS.map((s) => s.id as string), 'storage', 'crac']

// No 2D canvas here, so exhibits fall back to plain colors
vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)

describe('learning hall', () => {
  it('holds everything the lessons talk about, all of it connected', () => {
    const hall = learningHall()
    const m = buildModel(hall)
    const leaves = hall.cabinets.filter((c) => c.hasLeafSwitch).length
    expect(m.fiber).toHaveLength(leaves * hall.spineSwitches.length)
    expect(m.ib.length).toBeGreaterThan(0)
    const kinds = new Set<string>([...m.wall.map((u) => u.kind), 'gpu', 'server', 'leaf', 'spine', 'router', 'ib', 'cdu', 'aisle'])
    // One aisle closed to walk into, and an open one beside it to compare
    expect(enclosures(hall).map((e) => e.type)).toEqual(['cold'])
    expect(hall.layout.aisles.map((a) => a.type)).toContain('hot')
    for (const s of STATIONS) {
      expect(kinds).toContain(s.id)
      expect(TOPICS[s.id]).toBeDefined()
    }
    for (const u of m.wall) expect(TOPICS[u.kind]).toBeDefined()
    // No two racks share a floor position
    expect(new Set(hall.cabinets.map((c) => `${c.col},${c.row}`)).size).toBe(hall.cabinets.length)
  })
})

describe('exhibits', () => {
  it('has a description for every part and a part for every description', () => {
    for (const id of machines) expect(BUILD[id]().parts.map((p) => p.id).sort(), id).toEqual(MACHINES[id].parts.map((p) => p.id).sort())
  })

  it('points each step at a view, part and flow that exist', () => {
    for (const [exhibit, steps] of [[buildGpu(), GPU_STEPS], [buildBlock(), BLOCK_STEPS]] as const) {
      for (const s of steps) {
        expect(exhibit.views).toHaveProperty(s.view)
        if (s.part) expect(exhibit.parts.map((p) => p.id)).toContain(s.part)
        for (const f of s.flows) expect(exhibit.flows.map((x) => x.flow)).toContain(f)
      }
    }
  })

  it('switches on 132 of 144 blocks, as the lesson says', () => {
    expect(Array.from({ length: BLOCKS }, (_, i) => i).filter((i) => !isSpare(i))).toHaveLength(132)
  })
})

describe('keep learning', () => {
  const all = [...Object.entries(TOPICS).map(([id, t]) => ({ id: `hall:${id}`, more: t.more })),
    ...machines.flatMap((m) => MACHINES[m].parts.map((p) => ({ id: `${m}:${p.id}`, more: p.more })))]

  it('gives everything somewhere to go next, never back to itself', () => {
    for (const { id, more } of all) {
      expect(more?.see.length, id).toBeGreaterThan(0)
      expect(more?.read.length, id).toBeGreaterThan(0)
      expect(more?.see, id).not.toContain(id)
      for (const r of more!.read) expect(new URL(r.url).protocol).toBe('https:')
    }
  })

  it('only points at places that exist, and in the hall only at things to walk up to', () => {
    for (const { id, more } of all) for (const place of more!.see) {
      expect(placeName(place), `${id} -> ${place}`).toBeTruthy()
      if (place.startsWith('hall:')) expect(standing).toContain(place.slice(5))
    }
  })
})

describe('walkthroughs', () => {
  const built = Object.fromEntries(machines.map((id) => [id, BUILD[id]()]))
  const scenes = [...JOURNEYS, ...INCIDENTS].flatMap((j) => j.scenes.map((s) => ({ s, name: `${j.id}: ${s.title}` })))

  it('only shows machines, parts, views and movement that exist', () => {
    for (const { s, name } of scenes) {
      if (s.at.startsWith('hall:')) {
        expect(standing, name).toContain(s.at.slice(5))
        continue
      }
      const e = built[s.at]
      const ids = e.parts.map((p) => p.id)
      expect(s.active.length, name).toBeGreaterThan(0)
      for (const id of [...s.active, ...(s.hidden ?? [])]) expect(ids, name).toContain(id)
      for (const f of s.flows ?? []) expect(e.flows.map((x) => x.flow), name).toContain(f)
      if (s.view) expect(e.views, name).toHaveProperty(s.view)
    }
  })

  it('never hides a part that is at work, and names everyone who talks', () => {
    for (const { s, name } of scenes) {
      for (const id of s.active) expect(s.hidden ?? [], name).not.toContain(id)
      expect(s.links.length, name).toBeGreaterThan(0)
      for (const [from, to] of s.links) expect(partName(from) && partName(to), `${name}: ${from} ${to}`).toBeTruthy()
    }
  })

  it('can be started from every machine and every card in the hall', () => {
    const about = JOURNEYS.flatMap((j) => j.about)
    for (const place of about) expect(place.startsWith('hall:') ? TOPICS[place.slice(5) as keyof typeof TOPICS] : MACHINES[place as Machine], place).toBeDefined()
    for (const m of machines) expect(about).toContain(m)
    for (const s of STATIONS) expect(about).toContain(`hall:${s.id}`)
  })
})

describe('thread groups', () => {
  it('keeps the cores as busy as the readout says', () => {
    for (const groups of [1, 4, 8, 10, GROUPS_PER_QUARTER]) {
      let q = newQuarter()
      for (let i = 0; i < 50; i++) q = turn(q, groups)
      let busy = 0
      for (let i = 0; i < 100; i++) {
        q = turn(q, groups)
        if (q.running >= 0) busy++
      }
      expect(busy / 100).toBeCloseTo(busyShare(groups * QUARTERS))
    }
  })

  it('never runs a group that is still waiting', () => {
    let q = newQuarter()
    for (let i = 0; i < 60; i++) {
      const next = turn(q, 7)
      if (next.running >= 0) expect(q.wait[next.running]).toBeLessThanOrEqual(1)
      q = next
    }
  })
})

describe('GPU heat model', () => {
  it('stays cool at full load with normal flow', () => {
    const s = gpuState(1, FLOW.normal)
    expect(s.watts).toBe(700)
    expect(s.throttled).toBe(false)
    expect(s.chipC).toBeGreaterThan(50)
    expect(s.chipC).toBeLessThan(70)
  })

  it('slows itself to hold the limit when the coolant is turned down', () => {
    const s = gpuState(1, FLOW.min)
    expect(s.throttled).toBe(true)
    expect(s.chipC).toBeCloseTo(THROTTLE_C)
    expect(s.speed).toBeLessThan(1)
    expect(s.speed).toBeGreaterThan(0)
  })

  it('gets hotter with more load and less flow, and never below the coolant', () => {
    for (const flow of [0.2, 0.5, 1, 2]) {
      expect(gpuState(0, flow).chipC).toBeGreaterThan(COOLANT_IN_C)
      expect(gpuState(0.8, flow).chipC).toBeGreaterThanOrEqual(gpuState(0.4, flow).chipC)
    }
    expect(gpuState(0.5, 0.5).chipC).toBeGreaterThan(gpuState(0.5, 2).chipC)
  })
})

describe('aisle air model', () => {
  const normal = (mode: 'open' | 'cold' | 'hot') => airState(mode, AIR.normal, SUPPLY_C.normal)

  it('keeps the servers in range in every mode to start with, and closer to the supply when an aisle is closed', () => {
    for (const mode of ['open', 'cold', 'hot'] as const) {
      expect(normal(mode).intakeC).toBeGreaterThanOrEqual(INTAKE_C.min)
      expect(normal(mode).intakeC).toBeLessThanOrEqual(INTAKE_C.max)
    }
    expect(normal('cold').intakeC).toBeLessThan(normal('open').intakeC - 3)
  })

  it('makes the hall hot when the cold aisle is closed, and keeps it cool when the hot one is', () => {
    expect(normal('cold').roomC).toBeGreaterThan(normal('hot').roomC + 8)
  })

  it('lets a closed aisle run on less fan power than an open one could', () => {
    const least = (mode: 'open' | 'cold') => {
      for (let air = AIR.min; air <= AIR.max; air += 0.01) if (airState(mode, air, 22).intakeC <= INTAKE_C.max) return airState(mode, air, 22).fanPower
      return Infinity
    }
    expect(least('cold')).toBeLessThan(least('open') / 2)
  })

  it('never gives a temperature below the air sent out, whatever the sliders say', () => {
    for (const mode of ['open', 'cold', 'hot'] as const) for (const air of [AIR.min, 1, AIR.max]) for (const c of [SUPPLY_C.min, SUPPLY_C.max]) {
      const s = airState(mode, air, c)
      expect(s.intakeC).toBeGreaterThanOrEqual(c)
      expect(s.roomC).toBeGreaterThanOrEqual(c)
      expect(s.fanPower).toBeLessThanOrEqual(1)
    }
  })
})

it('has as many servers in the rack as the lesson says', () => {
  expect(MACHINES.rack.parts.find((p) => p.id === 'servers')!.fact).toContain(String(RACK_SERVERS))
})

it('moves in, out and sideways the way the machines sit inside each other', () => {
  expect(moveBetween('router', 'switch')).toBe('next')
  expect(moveBetween('switch', 'router', true)).toBe('back')
  expect(moveBetween('server', 'gpu')).toBe('in')
  expect(moveBetween('block', 'server')).toBe('out')
  expect(moveBetween('hall', 'chiller')).toBe('in')
  // The internet is around the building, so coming from there is a step in and going there a step out
  expect(moveBetween('internet', 'router')).toBe('in')
  expect(moveBetween('hall', 'internet')).toBe('out')
  expect(moveBetween('server', 'internet')).toBe('out')
  expect(MACHINES.internet.parts.map((p) => p.id)).toContain(BUILDING)
  expect(moveBetween('node', 'node')).toBe('same')
  // The part you go in through is a real part of the machine around it
  for (const [inner, door] of Object.entries(DOOR)) {
    const around = PATH[inner as Machine].at(-2) as Machine
    expect(MACHINES[around].parts.map((p) => p.id), inner).toContain(door)
  }
})

describe('incidents', () => {
  const steps = INCIDENTS.flatMap((j) => j.scenes.map((s) => ({ s, name: `${j.id}: ${s.title}` })))

  it('only breaks things that exist, and shows every way a machine can break', () => {
    const used = new Set<string>()
    for (const { s, name } of steps) {
      if (!s.faults) continue
      const faults = Object.keys(BUILD[s.at as Machine]().faults ?? {})
      for (const f of s.faults) {
        expect(faults, name).toContain(f)
        used.add(`${s.at}:${f}`)
      }
    }
    // The air conditioner shares its cabinet, and so its faults, with the air handler
    for (const id of machines.filter((m) => m !== 'crac')) for (const f of Object.keys(BUILD[id]().faults ?? {})) expect([...used]).toContain(`${id}:${f}`)
  })

  it('has real equipment behind everything that goes wrong in the hall', () => {
    const hall = learningHall()
    const racks = hall.cabinets.map((c) => c.id)
    const units = [...hall.coolingUnits, ...hall.chillerPlants, ...hall.pdus, ...hall.spineSwitches].map((u) => u.id)
    for (const { s, name } of steps) {
      expect(!!s.trouble, name).toBe(s.at.startsWith('hall:'))
      const t = s.trouble
      if (!t) continue
      expect([...racks, ...units], name).toContain(t.watch)
      for (const id of [...(Array.isArray(t.dark) ? t.dark : []), ...(t.faults ?? []), ...(t.hot ?? []), ...(t.fire ? [t.fire] : [])]) expect(racks, name).toContain(id)
      for (const id of t.down ?? []) expect(units, name).toContain(id)
      for (const id of t.flapping ?? []) expect(hall.ibLinks.map((l) => l.id), name).toContain(id)
      // Nobody is sent into a burning hall
      if (t.fire) expect(t.who, name).toBeUndefined()
    }
  })

  it('tells each one from the first sign to how to be ready', () => {
    for (const j of INCIDENTS) {
      expect(j.signs?.length, j.id).toBeGreaterThan(1)
      expect(j.inGame, j.id).toBeTruthy()
      expect(j.read.length, j.id).toBeGreaterThan(1)
      expect(j.scenes.at(-1)!.title, j.id).toBe('How to be ready')
      expect(j.scenes.at(-1)!.faults, j.id).toBeUndefined()
      expect(journey(j.id)).toBe(j)
      expect(isIncident(j)).toBe(true)
      for (const place of j.about) expect(place.startsWith('hall:') ? TOPICS[place.slice(5) as keyof typeof TOPICS] : MACHINES[place as Machine], place).toBeDefined()
      for (const s of j.scenes) expect(s.clock, s.title).toBeTruthy()
    }
    expect(JOURNEYS.some(isIncident)).toBe(false)
  })

  it('can be started from every machine in the building and every card in the hall', () => {
    // The internet model is outside the building, and these all happen inside it
    for (const id of machines.filter((m) => m !== 'internet')) expect(incidentsAbout(id).length, id).toBeGreaterThan(0)
    for (const { id } of STATIONS) expect(incidentsAbout(`hall:${id}`).length, id).toBeGreaterThan(0)
  })
})

describe('a round of training', () => {
  const all = Array.from({ length: SERVERS * PER_SERVER }, (_, i) => i)
  const now = (stage: Parameters<typeof gpuNow>[0], t: number) => all.map((g) => gpuNow(stage, t, g))

  it('picks up each stage where the one before it ended', () => {
    const settled = [['rest', 9, 'deal'], ['deal', 9, 'learn'], ['learn', 9, 'nvlink'], ['nvlink', 5, 'rails'], ['rails', 5, 'apply']] as const
    for (const [before, t, after] of settled) all.forEach((g) => {
      const a = gpuNow(before, t, g)
      const b = gpuNow(after, 0, g)
      expect(b.corrections, after).toBeCloseTo(a.corrections)
      expect(b.shared, after).toBeCloseTo(a.shared)
      expect(b.version, after).toBeCloseTo(a.version)
    })
  })

  it('makes everyone wait for the slowest, and nobody adds up before it is done', () => {
    const during = now('wait', 4)
    expect(during.filter((g) => !g.waiting)).toEqual([during[SLOW]])
    for (let t = 0; t < ROUND_S; t += 0.05) if (now('wait', t).some((g) => g.shared > 0)) return expect(gpuNow('wait', t, SLOW).corrections).toBe(1)
  })

  it('leaves every GPU with the same model after each round', () => {
    for (const t of [ROUND_S - 0.01, ROUND_S * 2 - 0.01]) expect(new Set(now('wait', t).map((g) => g.version.toFixed(2))).size).toBe(1)
  })
})

it('does not leave a place in a walkthrough just to come straight back, except on a real round trip', () => {
  const returns = [...JOURNEYS, ...INCIDENTS].filter((j) => {
    const places = j.scenes.map((s) => s.at).filter((at, i, all) => at !== all[i - 1])
    return new Set(places).size < places.length
  })
  // A question goes in and its answer comes out; a web server asks the database and carries on
  expect(returns.map((j) => j.id).sort()).toEqual(['ask', 'page'])
})

it('has two links in every InfiniBand cage, as the lesson says', () => {
  expect(MACHINES.ib.parts.find((p) => p.id === 'ports')!.fact).toContain(String(CAGES * 2))
})

it('follows one everyday example through every step, written only on parts that are at work', () => {
  for (const j of [...JOURNEYS, ...INCIDENTS]) {
    expect(j.example, j.id).toBeTruthy()
    for (const s of j.scenes) {
      expect(s.now, `${j.id}: ${s.title}`).toBeTruthy()
      for (const [part, text] of Object.entries(s.shows ?? {})) {
        expect(s.active, `${j.id}: ${s.title}`).toContain(part)
        // Longer than this does not fit on a phone
        expect(text.length, text).toBeLessThanOrEqual(34)
      }
    }
  }
})

it('says where each step happens, and never just "Hall"', () => {
  for (const j of [...JOURNEYS, ...INCIDENTS]) for (const s of j.scenes) {
    expect(whereName(s), `${j.id}: ${s.title}`).toBeTruthy()
    expect(whereName(s)).not.toBe('Hall')
  }
  const ask = journey('ask')!
  // The question starts at home and the answer ends there
  expect(ask.scenes[0].at).toBe('internet')
  expect(ask.scenes.at(-1)!.at).toBe('internet')
})

describe('links', () => {
  const same = (at: At) => expect(readLink(linkTo(at)), linkTo(at)).toEqual(at)
  it('lead back to every step, machine, part and spot in the hall', () => {
    for (const j of [...JOURNEYS, ...INCIDENTS]) j.scenes.forEach((_, step) => same(sceneAt(j.id, step)))
    for (const [level, { parts }] of Object.entries(MACHINES) as [Machine, { parts: PartInfo[] }][]) {
      same({ level, start: null })
      for (const p of parts) same({ level, start: p.id })
    }
    for (const topic of Object.keys(TOPICS)) same({ level: 'hall', start: topic })
    GPU_STEPS.forEach((_, i) => same({ level: 'gpu', start: `step-${i + 1}` }))
    same({ level: 'hall', start: null })
  })
  it('open the nearest place when they are out of date', () => {
    expect(readLink('#learn/walkthrough/ask/999')).toEqual(sceneAt('ask', journey('ask')!.scenes.length - 1))
    for (const step of ['', '/0', '/-3', '/x']) expect(readLink(`#learn/walkthrough/ask${step}`)).toEqual(sceneAt('ask', 0))
    expect(readLink('#learn/gpu/gone')).toEqual({ level: 'gpu', start: null })
    expect(readLink('#learn/gpu/step-99')).toEqual({ level: 'gpu', start: null })
    for (const bad of ['walkthrough/gone/2', 'gone', 'constructor', 'hall/toString', '']) expect(readLink(`#learn/${bad}`)).toEqual({ level: 'hall', start: null })
  })
  it('leave other addresses to the game', () => {
    for (const other of ['', '#', '#learning', '#play/gpu']) expect(readLink(other)).toBeNull()
  })
})

describe('fans', () => {
  it('never turn far enough between draws to look like they run backwards, and still show who is busier', () => {
    let rotors = 0
    for (const id of machines) {
      BUILD[id]().root.traverse(({ userData }) => {
        const spin = userData.spin as Spin | undefined
        if (!spin) return
        rotors++
        const turned = (speed: number) => easeSpin(speed * 0.01, 0.01, spin.most) / 0.01
        expect(turned(18)).toBeLessThan(spin.most)
        expect(turned(18)).toBeGreaterThan(turned(6))
        expect(turned(0)).toBe(0)
      })
    }
    expect(rotors).toBeGreaterThan(10)
  })
})

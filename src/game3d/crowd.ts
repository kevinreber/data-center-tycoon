/**
 * Everyone on the hall floor as plain data: where they are, where they are going, who they are
 * talking to and what they are doing. No Three.js here, so the whole crowd can be run in tests;
 * the scene only draws what this decides.
 */
import type { Model3D, RackPos } from './layout'
import { dispatch } from '@/game/dispatch'
import type { IncidentCall } from '@/stores/incidentCalls'
import { jobFor, PASS_STEP, pickStop, standAt, steer, stopForCall, talkSpot, walkPath } from './techs'
import type { FloorPoint, Job, Pose, Spot, Stop, TechInput } from './techs'

/** Walking pace in m/s, before each person's own pace */
export const WALK_SPEED = 1.15
/** Heading to an incident is a jog */
const JOG_SPEED = 1.6
/** Stride phase advance per meter walked, in radians: about 0.7 m per step */
export const STRIDE_PER_METER = 4.4
/** Two bodies closer than this, middle to middle, would be passing through each other */
export const BODY_GAP = 0.36
/** How far a rack reaches from its middle across and along its row, plus a body's half width */
const RACK_REACH: FloorPoint = [0.3 + 0.2, 0.55 + 0.2]

export interface Member {
  input: TechInput
  /** Where the body is, and which way it faces (radians about the vertical, 0 along +z) */
  pos: FloorPoint
  yaw: number
  path: FloorPoint[]
  stop: Stop | null
  /** The incident they have been sent to, kept until they have been there and done some work */
  call: IncidentCall | null
  /** Seconds spent at the scene of it */
  worked: number
  wait: number
  stride: number
  job: Job | null
  /** Where the route has them; the body stands `dodge` to one side of it to let others by */
  base: FloorPoint
  heading: FloorPoint
  dodge: number
  /** Standing aside, or leaning in to the rack, while someone squeezes past */
  aside: FloorPoint
  huddle: Huddle | null
  speed: number
  /** Own walking pace: some people are brisker than others */
  pace: number
  passSide: number
  passHold: number
  /** Seconds spent held up, and how long they then go on regardless so nobody waits forever */
  waited: number
  pushing: number
  pose: Pose
}

/** People stopped to talk: the first is the one the others walked over to */
export interface Huddle { members: Member[]; until: number; active: boolean }

/** Small deterministic hash so the same person always keeps the same pace */
const hash = (id: string, n: number) => [...id].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7) % n

const turnToward = (yaw: number, to: number, rate: number) => yaw + Math.atan2(Math.sin(to - yaw), Math.cos(to - yaw)) * Math.min(1, rate)

export class Crowd {
  members: Member[] = []
  huddles: Huddle[] = []
  clock = 0
  private model: Model3D | null = null
  private spots: Spot[] = []
  private calls: IncidentCall[] = []
  private attended = new Set<string>()

  private random: () => number

  constructor(random: () => number = Math.random) {
    this.random = random
  }

  /** The hall people walk in; a new floor plan puts everyone back at work somewhere valid */
  setHall(model: Model3D, spots: Spot[], replace: boolean) {
    this.model = model
    this.spots = spots
    if (!replace) return
    this.huddles = []
    for (const m of this.members) {
      m.huddle = null
      m.call = null
      const stop = pickStop(model, m.input.role, this.random, spots, this.taken(m))
      if (stop) this.place(m, stop)
    }
  }

  /** Where people are needed; someone goes to each, the right trade first */
  setIncidents(calls: IncidentCall[]) { this.calls = calls }

  add(input: TechInput): Member {
    const m: Member = {
      input, pos: [0, 0], yaw: 0, path: [], stop: null, call: null, worked: 0, wait: this.random() * 2, stride: 0, job: null,
      base: [0, 0], heading: [0, 1], dodge: 0, aside: [0, 0], huddle: null, speed: 0, pace: 0.88 + hash(input.id, 25) / 100,
      passSide: 1, passHold: 0, waited: 0, pushing: 0, pose: 'reading',
    }
    this.members.push(m)
    const start = this.model && pickStop(this.model, input.role, this.random, this.spots, this.taken(m))
    if (start) this.place(m, start)
    return m
  }

  remove(m: Member) {
    this.leaveHuddle(m)
    this.members = this.members.filter((o) => o !== m)
  }

  /** Stands someone at a stop straight away, already at work */
  place(m: Member, stop: Stop) {
    const [x, z] = standAt(stop)
    m.base = [x, z]
    m.pos = [x, z]
    m.yaw = Math.atan2(stop.face[0], stop.face[1])
    m.stop = stop
    m.path = []
    m.dodge = 0
    m.aside = [0, 0]
    m.job = jobFor(m.input.role, stop, false, this.random)
    m.pose = m.job.pose
  }

  /** Where everyone else is standing, or is on the way to */
  taken(except: Member): FloorPoint[] {
    return this.members.filter((o) => o !== except).map((o) => o.path[o.path.length - 1] ?? o.base)
  }

  send(m: Member, stop: Stop | null) {
    if (!stop || !this.model) return
    const [x, z] = m.base
    // Leaving a machine means stepping back out to the walkway first
    const prev = m.stop
    const backOut = !!prev?.step && Math.abs(z - prev.step[1]) < 0.05 && (x - prev.at[0]) * (x - prev.step[0]) <= 1e-6
    const from: FloorPoint = backOut ? prev!.at : [x, z]
    m.path = [...(backOut ? [prev!.at] : []), ...walkPath(this.model, from, stop.at), ...(stop.step ? [stop.step] : [])]
    m.stop = stop
    m.job = null
  }

  /** Walks over to a colleague, or joins a conversation already going */
  startTalk(m: Member): boolean {
    const model = this.model
    if (!model) return false
    const open = this.huddles.filter((h) => h.members.length < 3)
    // Only with someone out of the rack aisles, which are too narrow to pass a group standing in them
    const free = this.members.filter((o) => o !== m && !o.call && !o.huddle && !o.path.length && o.stop && o.stop.kind !== 'rack' && o.stop.kind !== 'spine')
    const joining = open.length && this.random() < 0.5
    const host = joining ? open[Math.floor(this.random() * open.length)].members[0] : free[Math.floor(this.random() * free.length)]
    if (!host?.stop) return false
    const anchor = host.stop.at
    // No room beside them: nobody squeezes in on top of someone else
    const spot = talkSpot(model, anchor, m.base, this.taken(m))
    if (!spot) return false
    let h = host.huddle
    if (!h) {
      h = { members: [host], until: Infinity, active: false }
      this.huddles.push(h)
      host.huddle = h
    }
    const len = Math.hypot(anchor[0] - spot[0], anchor[1] - spot[1]) || 1
    h.members.push(m)
    m.huddle = h
    this.send(m, { id: `talk-${host.input.id}`, at: spot, face: [(anchor[0] - spot[0]) / len, (anchor[1] - spot[1]) / len], kind: 'talk' })
    return true
  }

  leaveHuddle(m: Member) {
    const h = m.huddle
    if (!h) return
    m.huddle = null
    h.members = h.members.filter((o) => o !== m)
    if (h.members.length < 2) this.endHuddle(h)
  }

  private endHuddle(h: Huddle) {
    this.huddles = this.huddles.filter((x) => x !== h)
    for (const o of h.members) {
      o.huddle = null
      o.wait = 0.4 + this.random() * 1.6
    }
    h.members = []
  }

  /** Who is going where this moment, and who is busy, so others can keep out of the way */
  private walkersFor(m: Member, remaining: number) {
    return this.members
      // Everyone but the people being walked over to
      .filter((o) => o !== m && !(m.huddle && o.huddle === m.huddle && remaining < 1.5))
      .map((o) => ({
        pos: o.pos, heading: o.heading, walking: o.path.length > 0, speed: o.speed,
        // Only someone at their work has a back to pass behind
        face: o.huddle || o.path.length ? undefined : o.stop?.face, first: o.input.id < m.input.id,
      }))
  }

  private answerCalls(model: Model3D) {
    if (!this.calls.length && !this.members.some((m) => m.call)) return
    const stops = new Map(this.calls.map((c) => [c.id, stopForCall(model, c, this.spots)]))
    const people = this.members.map((m) => ({ m, id: m.input.id, role: m.input.role, call: m.call, worked: m.worked }))
    const orders = dispatch(this.calls.filter((c) => stops.get(c.id)), people, this.attended, ({ m }, c) => {
      const { at } = stops.get(c.id)!
      return Math.hypot(m.pos[0] - at[0], m.pos[1] - at[1])
    })
    for (const [{ m }, call] of orders) {
      m.call = call
      m.worked = 0
      if (!call) {
        m.wait = 1
        continue
      }
      this.leaveHuddle(m)
      const stop = stops.get(call.id)!
      this.send(m, stop)
      // Whoever is standing there on their rounds makes room
      const [x, z] = standAt(stop)
      for (const o of this.members) {
        if (o !== m && !o.call && !o.path.length && Math.hypot(o.base[0] - x, o.base[1] - z) < BODY_GAP * 2) {
          this.leaveHuddle(o)
          o.wait = 0
        }
      }
    }
  }

  step(dt: number) {
    const model = this.model
    if (!model || !this.members.length) return
    this.clock += dt
    this.answerCalls(model)
    // A conversation starts once everyone in it has arrived, and runs for a while
    for (const h of [...this.huddles]) {
      if (!h.active && h.members.every((o) => !o.path.length)) {
        h.active = true
        h.until = this.clock + 7 + this.random() * 7
      }
      if (this.clock > h.until) this.endHuddle(h)
    }
    for (const m of [...this.members]) this.move(m, dt)
    this.separate(model, dt)
  }

  /** Whether a body has room to stand at a point */
  private clear(model: Model3D, [x, z]: FloorPoint): boolean {
    const { minX, maxX, minZ, maxZ } = model.room
    const beside = (r: RackPos) => Math.abs(x - r.x) > RACK_REACH[0] || Math.abs(z - r.z) > RACK_REACH[1]
    return x > minX + 0.25 && x < maxX - 0.25 && z > minZ + 0.25 && z < maxZ - 0.25
      && model.routers.every(beside) && [...model.racks.values()].every(beside) && [...model.spines.values()].every(beside)
  }

  /**
   * Last word on overlaps: anyone the steering left too close is eased apart, a little each frame
   * so it reads as shuffling aside, and never into a rack or the wall.
   */
  private separate(model: Model3D, dt: number) {
    const clear = (p: FloorPoint) => this.clear(model, p)
    const most = dt * 1.2
    // How far each person has been eased this frame: between several people the pushes add up to a lurch
    const eased = new Map<Member, number>()
    const people = this.members
    for (let a = 0; a < people.length; a++) {
      for (let b = a + 1; b < people.length; b++) {
        const [p, q] = [people[a], people[b]]
        if (p.huddle && p.huddle === q.huddle) continue
        let dx = q.pos[0] - p.pos[0]
        let dz = q.pos[1] - p.pos[1]
        let d = Math.hypot(dx, dz)
        if (d >= BODY_GAP) continue
        if (d < 1e-6) {
          // Exactly on top of each other: part across the way one of them is facing
          ;[dx, dz, d] = [Math.cos(p.yaw), -Math.sin(p.yaw), 1]
        }
        const push = Math.min(most, (BODY_GAP - d) / 2)
        const ux = dx / d
        const uz = dz / d
        // Whoever is on the move gives way to someone at work, where they can
        const share = !p.path.length && q.path.length ? [0, 2] : p.path.length && !q.path.length ? [2, 0] : [1, 1]
        const nudge = (m: Member, k: number, sign: number) => {
          const step = Math.min(push * k, most * 1.5 - (eased.get(m) ?? 0))
          const to: FloorPoint = [m.pos[0] + ux * step * sign, m.pos[1] + uz * step * sign]
          if (step <= 0 || !clear(to)) return false
          eased.set(m, (eased.get(m) ?? 0) + step)
          m.pos = to
          m.base = [m.base[0] + ux * step * sign, m.base[1] + uz * step * sign]
          return true
        }
        // If one cannot move, the other takes the whole step
        if (!nudge(p, share[0], -1)) nudge(q, share[0] + share[1], 1)
        else if (!nudge(q, share[1], 1)) nudge(p, share[1], -1)
      }
    }
  }

  private move(m: Member, dt: number) {
    const next = m.path[0]
    let face: FloorPoint | null = m.stop?.face ?? null
    let offset: FloorPoint = [0, 0]
    let want = 0
    let aside: FloorPoint = [0, 0]
    if (next) {
      const dx = next[0] - m.base[0]
      const dz = next[1] - m.base[1]
      const left = Math.hypot(dx, dz)
      const dir: FloorPoint = left > 1e-6 ? [dx / left, dz / left] : m.heading
      let remaining = left
      for (let i = 1; i < m.path.length; i++) remaining += Math.hypot(m.path[i][0] - m.path[i - 1][0], m.path[i][1] - m.path[i - 1][1])
      const way = steer(m.pos, dir, m.dodge, this.walkersFor(m, remaining), Math.max(m.speed, 0.6))
      // Keep the step aside until well past, so nobody drifts back into them
      if (way.give) {
        m.passSide = Math.sign(way.give)
        m.passHold = 1.2
      } else m.passHold -= dt
      want = m.passHold > 0 ? m.passSide * PASS_STEP : 0
      // Near a corner or the stop people keep to the route, where a sideways step would reach into a rack,
      // except to let someone coming the other way by
      const tight = (m.path.length > 1 && left < 0.9) || remaining < 0.9
      if (tight && !way.meet) want = 0
      offset = [-dir[1], dir[0]]
      m.heading = dir
      // With no room to step round someone standing, wait for them to move
      const held = way.blocked || way.squeezed || (tight && (way.inTheWay || way.yields))
      m.waited = held ? m.waited + dt : 0
      if (m.waited > 1.6 + m.pace) {
        m.pushing = 2.5
        m.waited = 0
      }
      if (m.pushing > 0) {
        m.pushing -= dt
        if (way.give) want = m.passSide * PASS_STEP
      }
      // Squeezing by someone is done slowly
      const target = held ? (m.pushing > 0 ? 0.45 : 0) : WALK_SPEED * m.pace * (m.call ? JOG_SPEED : 1)
      m.speed += Math.max(-dt * 3, Math.min(dt * 2.2, target - m.speed))
      const step = m.speed * dt
      if (left <= step) {
        m.base = [next[0], next[1]]
        m.path.shift()
        if (!m.path.length) {
          m.wait = 3 + this.random() * 5
          if (m.stop) m.job = jobFor(m.input.role, m.stop, !!m.call, this.random)
        }
      } else if (step > 0) {
        m.base = [m.base[0] + dir[0] * step, m.base[1] + dir[1] * step]
      }
    } else {
      m.speed = 0
      m.passHold = 0
      m.waited = 0
      m.pushing = 0
      if (m.call) m.worked += dt
      if (!m.call && !m.huddle && (m.wait -= dt) <= 0) {
        m.wait = 2
        if (this.random() < 0.22 && this.startTalk(m)) return
        if (this.model) this.send(m, pickStop(this.model, m.input.role, this.random, this.spots, this.taken(m)))
        return
      }
      const byRack = m.stop?.kind === 'rack' || m.stop?.kind === 'spine'
      const passer = this.passerBy(m)
      if (passer && byRack && !m.huddle && m.stop) {
        // Lean in to the rack while someone squeezes past behind
        aside = [m.stop.face[0] * 0.2, m.stop.face[1] * 0.2]
      } else if (passer) {
        // A half step off their line, turned side-on to them so there is more room
        const right: FloorPoint = [-passer.heading[1], passer.heading[0]]
        const side = (m.base[0] - passer.pos[0]) * right[0] + (m.base[1] - passer.pos[1]) * right[1]
        const away = side >= 0 ? 1 : -1
        aside = [right[0] * away * 0.18, right[1] * away * 0.18]
        if (!m.huddle) face = [-right[0] * away, -right[1] * away]
      }
      if (m.huddle?.active) {
        // Face the middle of the group
        const others = m.huddle.members.filter((o) => o !== m)
        const cx = others.reduce((sum, o) => sum + o.base[0], 0) / others.length - m.base[0]
        const cz = others.reduce((sum, o) => sum + o.base[1], 0) / others.length - m.base[1]
        const len = Math.hypot(cx, cz)
        if (len > 0.05) face = [cx / len, cz / len]
      }
    }
    // Stepping sideways eases in and out at a walking pace
    m.dodge += Math.max(-dt * 0.55, Math.min(dt * 0.55, want - m.dodge))
    for (const k of [0, 1] as const) m.aside[k] += Math.max(-dt * 0.6, Math.min(dt * 0.6, aside[k] - m.aside[k]))
    const [fromX, fromZ] = m.pos
    // The body trails its route point a little, which rounds off any change of direction
    const follow = Math.min(1, dt * 7)
    let goal: FloorPoint = [m.base[0] + offset[0] * m.dodge + m.aside[0], m.base[1] + offset[1] * m.dodge + m.aside[1]]
    // Someone eased off their line in a crowd may have no room left to step aside as well
    if (next && m.dodge && this.model && !this.clear(this.model, goal)) goal = m.base
    let gx = (goal[0] - fromX) * follow
    let gz = (goal[1] - fromZ) * follow
    // Catching up never outpaces the walk, so a body that fell behind closes the gap without a lurch
    const most = dt * (m.speed * 1.15 + 0.35)
    const gap = Math.hypot(gx, gz)
    if (gap > most) [gx, gz] = [(gx / gap) * most, (gz / gap) * most]
    const [x, z] = [fromX + gx, fromZ + gz]
    m.pos = [x, z]
    const moved = Math.hypot(x - fromX, z - fromZ)
    const walking = !!next && m.speed > 0.12
    // Face where the body is actually going, and while standing, the work
    const heading: FloorPoint | null = walking && moved > 1e-4 ? [(x - fromX) / moved, (z - fromZ) / moved] : walking ? m.heading : face
    if (heading) m.yaw = turnToward(m.yaw, Math.atan2(heading[0], heading[1]), dt * (walking ? 5 : 4))
    m.stride += moved * STRIDE_PER_METER
    m.pose = walking ? (m.call ? 'jogging' : 'walking') : m.huddle?.active ? 'talking' : m.job?.pose ?? (m.call ? 'working' : 'reading')
  }

  /** Someone walking close by who is about to pass this person */
  private passerBy(m: Member): Member | null {
    let best: Member | null = null
    let bestDist = 1.1
    for (const o of this.members) {
      // Someone held up on the way still needs the room
      if (o === m || !o.path.length || (m.huddle && o.huddle === m.huddle)) continue
      const rx = m.base[0] - o.pos[0]
      const rz = m.base[1] - o.pos[1]
      const d = Math.hypot(rx, rz)
      // Only someone coming towards them, not already past
      if (d < bestDist && rx * o.heading[0] + rz * o.heading[1] > -0.2) {
        best = o
        bestDist = d
      }
    }
    return best
  }
}

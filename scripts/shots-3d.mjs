// Screenshots of the realistic 3D view from fixed camera positions, for before/after comparisons.
// Each shot is read back from the WebGL canvas, so the view's buttons and labels are left out.
//
// Usage:
//   npm run dev                                          # in another shell
//   PORT=5173 OUT=shots/before node scripts/shots-3d.mjs
//   QUALITY=standard DPR=1 ONLY=lookup,roof PORT=5173 OUT=dir node scripts/shots-3d.mjs
//
// Shots: overview, walk, lookup, gpu-front, gpu-rear, wall, rack-rear, roof, gpu-roof, rack-top, techs, tech-close.
// The hall is the standard-tier hall from hall-3d.mjs on a raised floor with N+1 power, paused,
// with Math.random seeded so the same staff stand in the same places on every run.

import { chromium } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'
import { buildHall, fillHall, open3D, openGame } from './hall-3d.mjs'

const PORT = process.env.PORT ?? '5173'
const OUT = process.env.OUT ?? 'shots'
const QUALITY = process.env.QUALITY ?? 'high'
const DPR = Number(process.env.DPR ?? 2)
const ONLY = process.env.ONLY?.split(',')

/** Camera position and target for each shot, worked out in the page from the built hall */
function shotList() {
  const s = window.__scene3d
  const m = s.model
  const store = window.__store.getState()
  const gpuCab = store.cabinets.find((c) => c.podId)
  const leafCab = store.cabinets.find((c) => !c.podId && c.hasLeafSwitch && m.racks.get(c.id).x < 0) ?? store.cabinets.find((c) => !c.podId)
  const g = m.racks.get(gpuCab.id)
  const r = m.racks.get(leafCab.id)
  const unit = m.wall[0]
  const out = unit.side === 'A' ? 1 : -1
  const aisle = r.z + r.front * 1.2
  return {
    overview: { preset: 'overview' },
    walk: { preset: 'walk' },
    lookup: { preset: 'ceiling' },
    'gpu-front': { pos: [g.x + 0.55, 1.35, g.z + g.front * 1.75], target: [g.x, 1.0, g.z + g.front * 0.5] },
    'gpu-rear': { pos: [g.x - 0.4, 1.45, g.z - g.front * 1.6], target: [g.x + 0.1, 1.1, g.z - g.front * 0.45] },
    wall: { pos: [unit.x + out * 2.8, 1.65, unit.z + 1.4], target: [unit.x, 1.0, unit.z] },
    'rack-rear': { pos: [r.x + 0.3, 1.55, r.z - r.front * 1.6], target: [r.x, 1.3, r.z - r.front * 0.45] },
    roof: { pos: [r.x - 1.3, 1.85, aisle], target: [r.x + 0.9, 2.7, r.z + r.front * 0.25] },
    'gpu-roof': { pos: [g.x + 1.4, 1.9, g.z + g.front * 1.2], target: [g.x - 0.1, 2.35, g.z] },
    // From a ladder in front of the racks, looking down onto their roofs
    'rack-top': { pos: [r.x + 0.9, 2.95, r.z + r.front * 1.35], target: [r.x - 0.3, 2.05, r.z] },
    techs: { pos: [r.x - 2.1, 1.35, aisle - r.front * 0.05], target: [r.x + 0.7, 0.85, aisle - r.front * 0.2], staging: { rack: leafCab.id } },
    'tech-close': { pos: [r.x - 0.05, 1.45, aisle + r.front * 0.15], target: [r.x + 1.05, 1.3, aisle - r.front * 0.05], staging: { rack: leafCab.id, close: true } },
  }
}

/** Stands three staff in the aisle in front of a rack: one walking, one kneeling, one patching or talking */
function stage({ rack, close }) {
  const s = window.__scene3d
  const p = s.model.racks.get(rack)
  const aisle = p.z + p.front * 1.2
  // Facing the rack: their forward (+z) points from the aisle back towards it
  const toRack = p.front === 1 ? Math.PI : 0
  const cast = close
    ? [{ x: p.x + 1.05, z: aisle - p.front * 0.05, yaw: -Math.PI / 2, pose: 'talking', stride: 0 }]
    : [
        { x: p.x + 0.62, z: aisle + p.front * 0.12, yaw: Math.PI / 2, pose: 'walking', stride: 0.9 },
        { x: p.x, z: aisle - p.front * 0.28, yaw: toRack, pose: 'kneeling', stride: 0 },
        { x: p.x + 1.24, z: aisle - p.front * 0.3, yaw: toRack, pose: 'patching', stride: 0 },
      ]
  s.techs.forEach((t, i) => {
    const c = cast[i]
    if (!c) { t.group.position.set(0, -50, 0); return }
    t.group.position.set(c.x, 0, c.z)
    t.group.rotation.y = c.yaw
    for (let k = 0; k < 60; k++) t.person.pose(1 / 30, c.pose, c.stride, 1.1)
  })
}

async function main() {
  await mkdir(OUT, { recursive: true })
  const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: DPR })
  // Same staff positions, sway and looks on every run
  await ctx.addInitScript(() => {
    let a = 12345
    Math.random = () => {
      a = (a + 0x6d2b79f5) >>> 0
      let t = a
      t = Math.imul(t ^ (t >>> 15), t | 1)
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
    localStorage.setItem('dct-3d-quality', 'high')
  })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => console.error('[page]', e.message))
  await openGame(page, `http://localhost:${PORT}/`)
  await buildHall(page, 'standard', { raisedFloorTier: 'basic', powerRedundancy: 'N+1' })
  await fillHall(page)
  // GPU racks as full as they go, so their fronts, rears and roofs show every system
  await page.evaluate(() => {
    const get = () => window.__store.getState()
    for (const c of get().cabinets) if (c.podId) for (let i = 0; i < 4; i++) get().addServerToCabinet(c.id)
    // Direct-to-chip rather than a rear-door coil, so the back of each GPU system and its cabling show
    window.__store.setState({ cabinets: get().cabinets.map((c) => (c.podId ? { ...c, liquidCooling: 'direct_to_chip' } : c)) })
  })
  await open3D(page)
  await page.waitForTimeout(1500)
  await page.evaluate((q) => {
    const s = window.__scene3d
    s.setQuality(q)
    s.setTimeStopped(true)
  }, QUALITY)
  await page.waitForTimeout(500)
  const shots = await page.evaluate(`(${shotList.toString()})()`)
  for (const [name, shot] of Object.entries(shots)) {
    if (ONLY && !ONLY.includes(name)) continue
    const png = await page.evaluate(async ({ shot, stageSrc }) => {
      const s = window.__scene3d
      // Put everyone back where the crowd last left them, then stage this shot's cast
      for (const t of s.techs) s.showTech(t, 0)
      if (shot.staging) new Function(`return (${stageSrc})`)()(shot.staging)
      // Equipment close-ups leave staff out, so nobody stands in front of what is being compared
      else if (!shot.preset) for (const t of s.techs) t.group.position.y = -50
      if (shot.preset) s.setCamera(shot.preset, false)
      else {
        // From Walk, so the view is lit as it is at eye level, then aimed at the shot's target
        s.setCamera('walk', false)
        s.camera.fov = 58
        s.camera.updateProjectionMatrix()
        s.camera.position.set(...shot.pos)
        s.controls.target.set(...shot.target)
        s.controls.update()
      }
      // Let motion-sensed lights and camera-dependent state settle over a few frames
      for (let i = 0; i < 40; i++) await new Promise((r) => requestAnimationFrame(r))
      s.tween = null
      if (shot.staging) new Function(`return (${stageSrc})`)()(shot.staging)
      if (s.fx) s.fx.render()
      else s.renderer.render(s.scene, s.camera)
      return s.renderer.domElement.toDataURL('image/png')
    }, { shot, stageSrc: stage.toString() })
    await writeFile(`${OUT}/${name}.png`, Buffer.from(png.split(',')[1], 'base64'))
    console.log('saved', `${OUT}/${name}.png`)
  }
  await browser.close()
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})

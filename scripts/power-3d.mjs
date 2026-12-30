// Measures how hard the realistic 3D view works while it is just open: how many times a second it
// draws, and what each draw costs. Together those decide how much power the view uses.
//
// Usage:
//   npm run dev                                  # in another shell
//   PORT=5173 node scripts/power-3d.mjs          # about a minute; HZ=60 for a 60 Hz display (default 120)
//   TIER=standard PASSES=0 node scripts/power-3d.mjs   # a smaller hall, draw rates only
//
// Draw rates come from stepping the view's own loop with a made-up clock and drawing nothing, so
// they are what a fast graphics card would do, whatever this machine is. Pass times are real, and on
// a machine with no graphics card only their proportions mean anything.

import { chromium } from 'playwright'
import { buildHall, fillHall, open3D, openGame } from './hall-3d.mjs'

const PORT = process.env.PORT ?? '5173'
const HZ = Number(process.env.HZ ?? 120)
const SECONDS = 5

/** Draws and full redraws of the hall's geometry per second in one situation */
async function rate(page, situation) {
  return page.evaluate(({ situation, HZ, SECONDS }) => {
    const s = window.__scene3d
    const store = window.__store.getState()
    cancelAnimationFrame(s.frame)
    const raf = window.requestAnimationFrame
    window.requestAnimationFrame = () => 0
    const focus = document.hasFocus
    document.hasFocus = () => !situation.unfocused
    s.setTimeStopped(!situation.running)
    s.setCamera(situation.walk ? 'walk' : 'overview', false)
    s.setDisplay({ ...s.display, selectedCabinetId: situation.traced ? store.cabinets[0].id : null })
    const fxRender = s.fx?.render
    const render = s.renderer.render
    let draws = 0
    let mirrors = 0
    const fake = () => { draws++; if (s.mirror.visible && s.mirror.stale !== false) mirrors++ }
    if (s.fx) s.fx.render = fake
    s.renderer.render = fake
    let t = (s.powerClock ?? performance.now()) + 1000
    const step = () => {
      t += 1000 / HZ
      if (situation.orbit) { s.camera.position.x += 0.002; s.controls.update() }
      s.loop(t)
    }
    // Let lights, doors and the camera settle first
    for (let i = 0; i < HZ * 6; i++) step()
    draws = mirrors = 0
    const cpu = performance.now()
    for (let i = 0; i < HZ * SECONDS; i++) step()
    const cpuMs = (performance.now() - cpu) / SECONDS
    s.powerClock = t
    if (s.fx) s.fx.render = fxRender
    s.renderer.render = render
    document.hasFocus = focus
    window.requestAnimationFrame = raf
    return { situation: situation.name, drawsPerSecond: draws / SECONDS, mirrorsPerSecond: mirrors / SECONDS, scriptMsPerSecond: +cpuMs.toFixed(1) }
  }, { situation, HZ, SECONDS })
}

/** Time, draw calls and triangles for each part of one High quality draw */
async function passes(page) {
  return page.evaluate(() => {
    const s = window.__scene3d
    cancelAnimationFrame(s.frame)
    const r = s.renderer
    const gl = r.getContext()
    const px = new Uint8Array(4)
    const flush = () => { const t = r.getRenderTarget(); r.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); r.setRenderTarget(t) }
    r.info.autoReset = false
    const rows = {}
    const timed = (name, fn) => {
      flush()
      const [t, c, n] = [performance.now(), r.info.render.calls, r.info.render.triangles]
      fn()
      flush()
      const row = (rows[name] ??= { ms: [], calls: 0, triangles: 0 })
      row.ms.push(performance.now() - t)
      row.calls = r.info.render.calls - c
      row.triangles = r.info.render.triangles - n
    }
    const list = s.fx.composer.passes
    const originals = list.map((p) => p.render)
    const names = ['hall', 'contact shadows', 'glow', 'tone', 'smoothing', 'vignette']
    list.forEach((p, i) => { p.render = (...a) => timed(names[i], () => originals[i].apply(p, a)) })
    const mirrorDraw = s.mirror.onBeforeRender
    s.mirror.onBeforeRender = (...a) => timed('floor reflection (inside hall)', () => mirrorDraw.apply(s.mirror, a))
    for (let i = 0; i < 4; i++) { s.mirror.stale = true; s.fx.render() }
    list.forEach((p, i) => { p.render = originals[i] })
    s.mirror.onBeforeRender = mirrorDraw
    r.info.autoReset = true
    s.frame = requestAnimationFrame(s.loop)
    return Object.entries(rows).map(([part, { ms, calls, triangles }]) => ({ part, ms: Math.round(ms.slice(1).sort((a, b) => a - b)[1]), calls, triangles }))
  })
}

const browser = await chromium.launch({ args: process.env.GPU === '1' ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] : [] })
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })).newPage()
page.on('pageerror', (e) => console.error('[page]', e.message))
await openGame(page, `http://localhost:${PORT}/`)
await buildHall(page, process.env.TIER ?? 'enterprise', { raisedFloorTier: 'advanced' })
await fillHall(page)
await open3D(page)
await page.evaluate(() => cancelAnimationFrame(window.__scene3d.frame))
const rows = []
for (const situation of process.env.RATES === "0" ? [] : [
  { name: 'game paused' },
  { name: 'game running, camera still', running: true },
  { name: 'running, window in the background', running: true, unfocused: true },
  { name: 'running, a rack selected', running: true, traced: true },
  { name: 'paused, a rack selected', traced: true },
  { name: 'moving the camera', running: true, orbit: true },
]) rows.push(await rate(page, situation))
console.log(`Draws a second on a ${HZ} Hz display`)
console.table(rows)
if (process.env.PASSES !== '0') {
  await page.evaluate(() => { const s = window.__scene3d; s.setDisplay({ ...s.display, selectedCabinetId: null }); s.setCamera('overview', false); s.controls.update() })
  console.log('One High quality draw')
  console.table(await passes(page))
}
await browser.close()

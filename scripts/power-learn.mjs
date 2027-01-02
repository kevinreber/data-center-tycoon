// Counts how hard the Learning Hall's opened-up machines work: how many times a second each draws the
// machine, its shadows and the table's reflection. Steps the view's own loop with a made-up clock and
// draws nothing, as power-3d.mjs does, so the rates are what a fast graphics card would do.
//
// Usage:
//   npm run dev                                       # in another shell
//   PORT=5173 node scripts/power-learn.mjs            # HZ=60 for a 60 Hz display (default 120)
//   MACHINES=server,chiller node scripts/power-learn.mjs

import { chromium } from 'playwright'

const PORT = process.env.PORT ?? '5173'
const HZ = Number(process.env.HZ ?? 120)
const MACHINES = (process.env.MACHINES ?? 'server,chiller').split(',')

const browser = await chromium.launch()
const rows = []
for (const machine of MACHINES) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('pageerror', (e) => console.error('[page]', e.message))
  await page.goto(`http://localhost:${PORT}/#learn/${machine}`, { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => window.__exhibit3d?.frame > 0, null, { timeout: 60_000 })
  rows.push(...await page.evaluate(({ machine, HZ }) => {
    const s = window.__exhibit3d
    cancelAnimationFrame(s.frame)
    window.requestAnimationFrame = () => 0
    const calm = s.calm
    const shadows = s.renderer.shadowMap
    const mirror = s.scene.children.find((o) => o.getRenderTarget)
    let n
    const count = () => {
      n.draws++
      if (shadows.autoUpdate || shadows.needsUpdate) n.shadows++
      if (mirror && mirror.stale !== false) n.reflections++
      shadows.needsUpdate = false
    }
    if (s.fx) s.fx.render = count
    s.renderer.render = count
    let t = performance.now() + 1000
    const run = (situation, { focused = true, orbit = false, still = false } = {}) => {
      document.hasFocus = () => focused
      s.calm = still ? { matches: true } : calm
      const step = () => {
        t += 1000 / HZ
        if (orbit) s.camera.position.x += 0.002
        s.loop(t)
      }
      n = { draws: 0, shadows: 0, reflections: 0 }
      for (let i = 0; i < HZ * 4; i++) step()
      n = { draws: 0, shadows: 0, reflections: 0 }
      for (let i = 0; i < HZ * 3; i++) step()
      return { machine, situation, ...Object.fromEntries(Object.entries(n).map(([k, v]) => [k, +(v / 3).toFixed(1)])) }
    }
    return [
      run('open, camera still'), run('window in the background', { focused: false }),
      run('turning the camera', { orbit: true }), run('reduced motion', { still: true }),
    ]
  }, { machine, HZ }))
  await page.close()
}
console.log(`A second, on a ${HZ} Hz display`)
console.table(rows)
await browser.close()

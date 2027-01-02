// Screenshots of the Learning Hall's opened-up machines from fixed camera positions, for before/after comparisons.
// Each shot is read back from the WebGL canvas, so markers and panels are left out.
//
// Usage:
//   npm run dev                                            # in another shell
//   PORT=5173 OUT=shots/before node scripts/shots-learn.mjs
//   ONLY=server,rack:front DPR=1 SIZE=900x560 OUT=dir node scripts/shots-learn.mjs
//
// ONLY takes machines, each with an optional view or part to look at. EXPLODE=0 to 1 sets how far apart they are.

import { chromium } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'

const PORT = process.env.PORT ?? '5173'
const OUT = process.env.OUT ?? 'shots'
const DPR = Number(process.env.DPR ?? 1)
const QUALITY = process.env.QUALITY ?? 'high'
const [width, height] = (process.env.SIZE ?? '1000x640').split('x').map(Number)
const ALL = 'server,gpu,block,team,node,switch,ib,backup,router,rack,aisle,crah,crac,cdu,chiller,internet'
const shots = (process.env.ONLY ?? ALL).split(',')

await mkdir(OUT, { recursive: true })
const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } })
await ctx.addInitScript((q) => localStorage.setItem('dct-3d-quality', q), QUALITY)
for (const shot of shots) {
  const [machine, view] = shot.split(':')
  const page = await ctx.newPage()
  page.on('pageerror', (e) => console.error('[page]', machine, e.message))
  await page.goto(`http://localhost:${PORT}/#learn/${machine}`, { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => window.__exhibit3d?.frame > 0, null, { timeout: 90_000 })
  const png = await page.evaluate(({ view, width, height, dpr, explode }) => {
    const s = window.__exhibit3d
    cancelAnimationFrame(s.frame)
    window.requestAnimationFrame = () => 0
    s.observer.disconnect()
    s.open()
    if (explode) s.setView({ ...s.view, explode: Number(explode) })
    s.renderer.setPixelRatio(dpr)
    s.renderer.setSize(width, height, false)
    s.fx?.setSize(width, height, dpr)
    s.camera.aspect = width / height
    s.camera.updateProjectionMatrix()
    const named = s.exhibit.views[view]
    if (view && !named) s.lookAtParts([view])
    else s.lookFrom(view ?? 'whole', false)
    // Let parts and camera settle without paying for the pictures in between
    const draw = s.draw
    s.draw = () => {}
    let t = performance.now() + 1000
    for (let i = 0; i < 200; i++) s.loop(t += 34)
    s.draw = draw
    s.reshaped = s.dirty = true
    s.mirrorAt = s.shadowAt = -Infinity
    s.draw()
    return s.renderer.domElement.toDataURL('image/png')
  }, { view, width, height, dpr: DPR, explode: process.env.EXPLODE })
  await writeFile(`${OUT}/${shot.replace(':', '-')}.png`, Buffer.from(png.split(',')[1], 'base64'))
  console.log(shot)
  await page.close()
}
await browser.close()

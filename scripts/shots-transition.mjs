// Pictures of one step change in a Learning Hall walkthrough, on a clock of its own, so that a slow
// computer shows the same moments as a fast one. See .claude/skills/learning-transitions.
//
// Usage:
//   npm run dev                                                  # in another shell
//   PORT=5173 OUT=shots node scripts/shots-transition.mjs ask 5  # from step 5 to 6
//   BACK=1 node scripts/shots-transition.mjs ask 6               # from step 6 back to 5
//
// SIZE=390x700 sets the window, EVERY=400 the milliseconds between pictures, and QUALITY=high the full effects.
// Without a graphics card one trip takes a minute or two.

import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'

const [id, step] = process.argv.slice(2)
if (!id || !step) throw new Error('Say which walkthrough and step, such as: ask 5')
const PORT = process.env.PORT ?? '5173'
const OUT = process.env.OUT ?? 'shots'
const QUALITY = process.env.QUALITY ?? 'standard'
const EVERY = Number(process.env.EVERY ?? 400)
const [width, height] = (process.env.SIZE ?? '1100x640').split('x').map(Number)
const FRAME_MS = 40

await mkdir(OUT, { recursive: true })
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width, height } })
page.on('pageerror', (e) => console.error('[page]', e.message))
await page.addInitScript((quality) => {
  localStorage.setItem('dct-3d-quality', quality)
  const waiting = new Map()
  const [raf, cancel, later] = [window.requestAnimationFrame, window.cancelAnimationFrame, window.setTimeout].map((f) => f.bind(window))
  let next = 1e6
  let now = null
  window.requestAnimationFrame = (f) => (now === null ? raf(f) : (waiting.set(++next, f), next))
  window.cancelAnimationFrame = (n) => { waiting.delete(n); cancel(n) }
  // The safety timers would go off while pictures are taken
  window.setTimeout = (f, ms, ...rest) => (ms >= 8000 ? 0 : later(f, ms, ...rest))
  window.__hold = () => { now = performance.now() }
  window.__run = (ms, frame) => {
    for (const end = now + ms; now < end;) {
      now += frame
      const due = [...waiting.values()]
      waiting.clear()
      for (const f of due) f(now)
    }
  }
}, QUALITY)
await page.goto(`http://localhost:${PORT}/#learn/walkthrough/${id}/${step}`)
await page.waitForFunction(() => window.__learn3d, null, { timeout: 90_000 })
await page.waitForTimeout(5000)
await page.evaluate(() => window.__hold())
await page.getByRole('button', { name: process.env.BACK ? 'Back' : 'Next', exact: true }).click({ noWaitAfter: true })
await page.waitForTimeout(1500)
const name = `${OUT}/${id}-${step}${process.env.BACK ? '-back' : ''}`
let moving = true
for (let i = 0; moving && i < 60; i++) {
  await page.evaluate(([ms, frame]) => window.__run(ms, frame), [EVERY, FRAME_MS])
  // Time for the next view to be built when the trip waits for it
  await page.waitForTimeout(150)
  moving = await page.evaluate(() => !!document.querySelector('[data-testid=travel]'))
  await page.screenshot({ path: `${name}-${String(i).padStart(2, '0')}.png` })
}
console.log(name, moving ? 'never landed' : 'landed')
await browser.close()

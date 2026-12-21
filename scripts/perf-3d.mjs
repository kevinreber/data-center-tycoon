// Measures the realistic 3D view: draw calls, triangles, textures, render time,
// hall rebuild time and time to first frame, for a standard and an enterprise hall.
//
// Usage:
//   npm run dev                                   # in another shell
//   PORT=5173 node scripts/perf-3d.mjs            # GPU (Metal) Chromium
//   PORT=5173 GPU=0 node scripts/perf-3d.mjs      # no GPU flags: software rendering
//   PORT=5173 OUT=perf.json node scripts/perf-3d.mjs
//   SHOTS=dir DEVICE="iPhone 15" node scripts/perf-3d.mjs   # also save a screenshot per hall
//
// Drives the dev-only hooks window.__store and window.__scene3d, through hall-3d.mjs.

import { chromium, devices } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'
import { buildHall, fillHall, open3D, openGame } from './hall-3d.mjs'

const PORT = process.env.PORT ?? '5173'
const URL = `http://localhost:${PORT}/`
const GPU = process.env.GPU !== '0'
const FRAMES = Number(process.env.FRAMES ?? 40)
const DEVICE = process.env.DEVICE
const SHOTS = process.env.SHOTS

const GPU_ARGS = ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']

/** Holds the scene's own loop and draws frames back to back, each one waited on with a pixel read */
async function measure(page, quality, frames) {
  return page.evaluate(({ quality, frames }) => {
    const s = window.__scene3d
    s.setQuality(quality)
    cancelAnimationFrame(s.frame)
    const r = s.renderer
    const gl = r.getContext()
    const px = new Uint8Array(4)
    const draw = () => {
      if (s.fx) s.fx.render()
      else r.render(s.scene, s.camera)
      r.setRenderTarget(null)
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
    }
    for (let i = 0; i < 5; i++) draw()
    r.info.autoReset = false
    r.info.reset()
    draw()
    const calls = r.info.render.calls
    const triangles = r.info.render.triangles
    r.info.autoReset = true
    const times = []
    for (let i = 0; i < frames; i++) {
      const t = performance.now()
      draw()
      times.push(performance.now() - t)
    }
    times.sort((a, b) => a - b)
    s.frame = requestAnimationFrame(s.loop)

    // Every texture the scene can reach, sized from its image; render targets are counted apart
    const seen = new Set()
    const addTex = (t) => { if (t?.isTexture) seen.add(t) }
    const scan = (m) => {
      if (!m) return
      for (const v of Object.values(m)) addTex(v)
      for (const u of Object.values(m.uniforms ?? {})) addTex(u?.value)
    }
    s.scene.traverse((o) => { for (const m of [o.material].flat()) scan(m) })
    for (const f of Object.values(s.faces)) for (const t of Object.values(f)) addTex(t)
    addTex(s.scene.environment)
    let bytes = 0
    const bySize = new Map()
    for (const t of seen) {
      const img = t.image
      const w = img?.width ?? 0
      const h = img?.height ?? 0
      const bpp = t.type === 1016 /* HalfFloat */ ? 8 : t.type === 1015 /* Float */ ? 16 : 4
      const b = w * h * bpp * (t.generateMipmaps === false ? 1 : 4 / 3)
      bytes += b
      const key = `${w}x${h}`
      const e = bySize.get(key) ?? { size: key, count: 0, MB: 0 }
      e.count++
      e.MB += b / 2 ** 20
      bySize.set(key, e)
    }
    const largest = [...bySize.values()].sort((a, b) => b.MB - a.MB).slice(0, 8).map((e) => ({ ...e, MB: +e.MB.toFixed(1) }))
    const shadow = s.sun.shadow.mapSize
    return {
      quality,
      drawCalls: calls,
      triangles,
      textures: r.info.memory.textures,
      textureMB: +(bytes / 2 ** 20).toFixed(1),
      shadowMap: `${shadow.x}x${shadow.y}`,
      // The RGBA8 colour target; its depth renderbuffer takes as much again
      shadowMB: +((shadow.x * shadow.y * 4) / 2 ** 20).toFixed(0),
      medianMs: +times[times.length >> 1].toFixed(2),
      p90Ms: +times[Math.floor(times.length * 0.9)].toFixed(2),
      largest,
    }
  }, { quality, frames })
}

/** Times setWorld for a one-cabinet change, the way the game triggers it */
async function rebuild(page, samples = 5) {
  return page.evaluate(async (samples) => {
    const s = window.__scene3d
    const original = s.setWorld
    const times = []
    s.setWorld = function (input) {
      const t = performance.now()
      const out = original.call(this, input)
      times.push(performance.now() - t)
      return out
    }
    const store = window.__store
    const id = store.getState().cabinets.find((c) => !c.podId)?.id
    for (let i = 0; i < samples; i++) {
      store.getState().toggleCabinetPower(id)
      await new Promise((r) => setTimeout(r, 120))
    }
    if (samples % 2) store.getState().toggleCabinetPower(id)
    await new Promise((r) => setTimeout(r, 120))
    s.setWorld = original
    times.sort((a, b) => a - b)
    return { rebuildMs: +times[times.length >> 1].toFixed(1), rebuildSamples: times.length }
  }, samples)
}

async function rendererInfo(page) {
  return page.evaluate(() => {
    const gl = window.__scene3d.renderer.getContext()
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)
  })
}

async function main() {
  const browser = await chromium.launch({ args: GPU ? GPU_ARGS : [] })
  const ctxOpts = DEVICE ? { ...devices[DEVICE] } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }
  const results = []
  for (const tier of ['standard', 'enterprise']) {
    const ctx = await browser.newContext(ctxOpts)
    const page = await ctx.newPage()
    page.on('pageerror', (e) => console.error('[page]', e.message))
    await openGame(page, URL)
    await buildHall(page, tier)
    const hall = await fillHall(page)
    const firstFrameMs = await open3D(page)
    await page.waitForTimeout(1500)
    const gpu = await rendererInfo(page)
    const startQuality = await page.evaluate(() => window.__scene3d.quality)
    // From creating the scene to its first frame, as the scene timed it (absent before that was added)
    const sceneFirstFrameMs = await page.evaluate(() => window.__scene3d.firstFrameMs ?? null)
    const notice = await page.locator('[data-testid="slow-3d-notice"]').count()
    // At the quality the view opened in: High also recaptures the hall's reflections
    const rb = await rebuild(page)
    const high = await measure(page, 'high', FRAMES)
    const standard = await measure(page, 'standard', FRAMES)
    if (SHOTS) {
      await mkdir(SHOTS, { recursive: true })
      await page.evaluate((q) => window.__scene3d.setQuality(q), startQuality)
      await page.waitForTimeout(800)
      await page.screenshot({ path: `${SHOTS}/${tier}.png` })
    }
    const row = { tier, ...hall, startQuality, renderer: gpu, firstFrameMs: Math.round(firstFrameMs), sceneFirstFrameMs: sceneFirstFrameMs && Math.round(sceneFirstFrameMs), slowNotice: notice > 0, high, standard, ...rb }
    results.push(row)
    console.log(JSON.stringify(row, null, 2))
    await ctx.close()
  }
  await browser.close()
  if (process.env.TEXTURES) for (const r of results) console.log(r.tier, 'largest textures by image size:', JSON.stringify(r.standard.largest))
  console.log('\n tier        | quality  | draws | tris (M) | tex | tex MB | shadow    | median ms | p90 ms')
  for (const r of results) {
    for (const q of [r.high, r.standard]) {
      console.log(` ${r.tier.padEnd(11)} | ${q.quality.padEnd(8)} | ${String(q.drawCalls).padStart(5)} | ${(q.triangles / 1e6).toFixed(2).padStart(8)} | ${String(q.textures).padStart(3)} | ${String(q.textureMB).padStart(6)} | ${q.shadowMap.padEnd(9)} | ${String(q.medianMs).padStart(9)} | ${String(q.p90Ms).padStart(6)}`)
    }
    console.log(` ${r.tier.padEnd(11)} | rebuild ${r.rebuildMs} ms, first frame ${r.firstFrameMs} ms (scene ${r.sceneFirstFrameMs ?? '?'} ms), notice shown: ${r.slowNotice}`)
  }
  if (process.env.OUT) await writeFile(process.env.OUT, JSON.stringify(results, null, 2))
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})

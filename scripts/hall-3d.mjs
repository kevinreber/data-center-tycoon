// Shared set-up for the 3D view scripts (perf-3d.mjs, shots-3d.mjs): opens the game and fills a hall.
// Drives the dev-only hooks window.__store and window.__scene3d.

export async function openGame(page, url) {
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => !!window.__store, null, { timeout: 30_000 })
  await page.evaluate(() => window.__store.getState().skipTutorial?.())
  const play = page.locator('button:has-text("PLAY NOW")')
  if (await play.count()) await play.first().click().catch(() => {})
  await page.waitForTimeout(500)
  const build = page.locator('button:has-text("Build Here")').first()
  if (await build.count()) await build.click().catch(() => {})
  await page.waitForTimeout(300)
  await page.keyboard.press('Escape').catch(() => {})
}

export async function buildHall(page, tier, extra = {}) {
  return page.evaluate(({ tier, extra }) => {
    const store = window.__store
    let s = store.getState()
    if (s.realisticView) s.toggleRealisticView()
    if (!s.sandboxMode) s.toggleSandboxMode()
    store.setState({
      money: 1e9, gameSpeed: 0, gameHour: 12, shiftPattern: 'round_the_clock', techsVisible: true,
      unlockedTech: [...new Set([...(s.unlockedTech ?? []), 'ai_infrastructure', 'immersion_cooling', 'hot_aisle'])],
    })
    store.getState().upgradeSuite(tier)
    store.setState(extra)
    return store.getState().suiteTier
  }, { tier, extra })
}

/** A full hall: every slot racked and filled, a GPU pod, all spines, ~8 staff and wall cooling */
export async function fillHall(page) {
  return page.evaluate(() => {
    const store = window.__store
    const get = () => store.getState()
    // Probe rows: try a pod on each grid row until one sticks
    for (let row = 0; row < 20 && get().gpuPods.length === 0; row++) get().createGPUPod('small', 0, row)
    // Rack every free tile the store accepts
    for (let row = 0; row < 20; row++) for (let col = 0; col < 20; col++) get().addCabinet(col, row, 'production')
    for (const c of get().cabinets) {
      if (c.podId) continue
      for (let i = 0; i < 4; i++) get().addServerToCabinet(c.id)
      get().addLeafToCabinet(c.id)
    }
    for (let i = 0; i < 8; i++) get().addSpineSwitch()
    const roles = ['network_engineer', 'electrician', 'cooling_specialist', 'security_officer']
    for (let i = 0; i < 8; i++) get().hireStaff(roles[i % 4], 2)
    store.setState({ staff: get().staff.map((p) => ({ ...p, onShift: true, fatigueLevel: 0 })) })
    // Wall plant: CRACs and CRAHs on both sides, spread down the hall
    const rows = [...new Set(get().cabinets.map((c) => c.row))].sort((a, b) => a - b)
    const cols = Math.max(...get().cabinets.map((c) => c.col)) + 1
    rows.forEach((row, i) => {
      get().placeCoolingUnit(i % 2 ? 'crah' : 'crac', 0, row)
      get().placeCoolingUnit(i % 2 ? 'crac' : 'crah', cols - 1, row)
    })
    const s = get()
    return {
      cabinets: s.cabinets.length, servers: s.cabinets.reduce((a, c) => a + c.serverCount, 0),
      spines: s.spineSwitches.length, staff: s.staff.length, pods: s.gpuPods.length, coolingUnits: s.coolingUnits.length,
    }
  })
}

/**
 * Opens the 3D view and times it to the first frame its loop draws. The constructor and hall
 * build already render reflection maps, so the frame counter is not zero once the scene exists:
 * wait for the scene and its hall, then for the next frame after that (at most one frame late).
 */
export async function open3D(page) {
  return page.evaluate(() => new Promise((resolve) => {
    const t0 = performance.now()
    window.__scene3d = undefined
    window.__store.getState().toggleRealisticView()
    let seen = -1
    const poll = () => {
      const s = window.__scene3d
      if (s?.model && seen < 0) {
        seen = s.renderer.info.render.frame
        s.dirty = true
      } else if (seen >= 0 && s.renderer.info.render.frame > seen) return resolve(performance.now() - t0)
      requestAnimationFrame(poll)
    }
    requestAnimationFrame(poll)
  }))
}

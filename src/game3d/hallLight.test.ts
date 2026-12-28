import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { HallLight, moodFor, moodLevels } from './hallLight'

describe('fixture light', () => {
  it('keeps Overview and Top in the even light they had before', () => {
    expect(moodFor('overview')).toBe(0)
    expect(moodFor('top')).toBe(0)
    expect(moodFor('walk')).toBe(1)
    expect(moodFor('ceiling')).toBe(1)
    const even = moodLevels(0)
    expect([even.sun, even.sky, even.env, even.ceiling]).toEqual([1.5, 0.55, 1, 0.6])
    const walk = moodLevels(1)
    expect(walk.sun).toBeLessThan(even.sun)
    expect(walk.pools).toBeGreaterThan(even.pools)
  })

  it('adds the pools to a material once, after its own shader changes', () => {
    const hall = new HallLight()
    const mat = new THREE.MeshStandardMaterial()
    const own = (shader: { fragmentShader: string }) => { shader.fragmentShader += '\n// own change' }
    mat.onBeforeCompile = own as unknown as typeof mat.onBeforeCompile
    hall.light(mat)
    const patched = mat.onBeforeCompile
    hall.light(mat)
    expect(mat.onBeforeCompile).toBe(patched)
    const shader = {
      uniforms: {} as Record<string, unknown>,
      vertexShader: '#include <common>\n#include <project_vertex>',
      fragmentShader: '#include <common>\n#include <lights_fragment_end>',
    }
    mat.onBeforeCompile(shader as never, {} as never)
    expect(shader.fragmentShader).toContain('// own change')
    expect(shader.fragmentShader).toContain('hallPool')
    expect(shader.vertexShader).toContain('vHallPos')
    expect(shader.uniforms.hallLight).toBe(hall.uniforms.hallLight)
    expect(mat.customProgramCacheKey()).toContain('own change')
    hall.dispose()
  })
})

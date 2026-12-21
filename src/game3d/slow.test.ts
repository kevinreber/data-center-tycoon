import { describe, expect, it } from 'vitest'
import { isSoftwareRenderer, SLOW_FIRST_FRAME_MS, slowReason } from './slow'

describe('weak 3D renderer', () => {
  it('recognises renderers that run on the CPU', () => {
    for (const name of [
      'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (LLVM 10.0.0) (0x0000C0DE)), SwiftShader driver)',
      'llvmpipe (LLVM 15.0.7, 256 bits)',
      'Mesa softpipe',
      'ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0)',
      'Software Rasterizer',
    ]) expect(isSoftwareRenderer(name)).toBe(true)
  })

  it('leaves graphics cards alone', () => {
    for (const name of [
      'ANGLE (Apple, ANGLE Metal Renderer: Apple M5 Max, Unspecified Version)',
      'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)',
      'Adreno (TM) 740',
      'Apple GPU',
    ]) expect(isSoftwareRenderer(name)).toBe(false)
  })

  it('flags a software renderer, or else a very slow first frame', () => {
    expect(slowReason(true, 100)).toBe('software')
    expect(slowReason(false, SLOW_FIRST_FRAME_MS + 1)).toBe('first-frame')
    expect(slowReason(false, 400)).toBeNull()
  })
})

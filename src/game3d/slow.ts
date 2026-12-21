// Spotting a machine that will struggle with the 3D view, so the player can be offered a lighter one

export type SlowReason = 'software' | 'first-frame'

/** A first frame slower than this means the device will struggle; a desktop GPU takes a few hundred ms */
export const SLOW_FIRST_FRAME_MS = 2500

/** Renderers that run on the CPU: Chrome's SwiftShader, Mesa's llvmpipe and softpipe, Windows' basic driver */
const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render/i

export function isSoftwareRenderer(name: string): boolean {
  return SOFTWARE.test(name)
}

/** True when WebGL is drawn on the CPU rather than a graphics card */
export function usesSoftwareRenderer(gl: WebGL2RenderingContext): boolean {
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  if (info) return isSoftwareRenderer(String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)))
  // The renderer's name is hidden; a browser still refuses a context that would be far slower than usual
  const probe = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true })
  probe?.getExtension('WEBGL_lose_context')?.loseContext()
  return !probe
}

export function slowReason(software: boolean, firstFrameMs: number): SlowReason | null {
  return software ? 'software' : firstFrameMs > SLOW_FIRST_FRAME_MS ? 'first-frame' : null
}

const DISMISSED_KEY = 'dct-3d-slow-notice'

export function slowNoticeDismissed(): boolean {
  try { return localStorage.getItem(DISMISSED_KEY) === '1' } catch { return false }
}

export function dismissSlowNotice() {
  try { localStorage.setItem(DISMISSED_KEY, '1') } catch { /* storage blocked */ }
}

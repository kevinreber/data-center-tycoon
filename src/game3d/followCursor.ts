// Whether Walk and Look up turn toward the mouse, remembered in this browser
const FOLLOW_OFF_KEY = 'dc-3d-follow-cursor-off'
export function followCursorOn(): boolean {
  try { return localStorage.getItem(FOLLOW_OFF_KEY) !== '1' } catch { return true }
}
export function saveFollowCursor(on: boolean) {
  try { if (on) localStorage.removeItem(FOLLOW_OFF_KEY); else localStorage.setItem(FOLLOW_OFF_KEY, '1') } catch { /* storage blocked */ }
}

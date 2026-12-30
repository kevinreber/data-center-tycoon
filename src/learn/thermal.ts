// A small steady-state model of one liquid-cooled GPU, for the sliders in the GPU lesson.
// Illustrative, not a data sheet: the resistances are chosen to land near published figures
// for a 700 W GPU on 1 to 2 L/min of coolant.

export const GPU_IDLE_W = 90
export const GPU_MAX_W = 700
export const COOLANT_IN_C = 30
/** Where the lesson's GPU starts slowing itself down */
export const THROTTLE_C = 85
export const FLOW = { min: 0.2, max: 2, normal: 1.5 }

/** Heat carried per degree by one L/min of water and glycol, in watts */
const W_PER_K_LPM = 67
/** From the chip to the coolant, °C per watt: a fixed part through the metal, and a part that grows as the flow slows */
const plateResistance = (lpm: number) => 0.02 + 0.015 / lpm

export interface GpuState {
  /** Power actually drawn, after any slowdown */
  watts: number
  chipC: number
  coolantOutC: number
  throttled: boolean
  /** Share of full speed it is really running at, 0 to 1 */
  speed: number
}

export function gpuState(load: number, lpm: number): GpuState {
  const l = Math.min(1, Math.max(0, load))
  const flow = Math.min(FLOW.max, Math.max(FLOW.min, lpm))
  const perWatt = plateResistance(flow) + 1 / (W_PER_K_LPM * flow)
  const wanted = GPU_IDLE_W + (GPU_MAX_W - GPU_IDLE_W) * l
  const allowed = (THROTTLE_C - COOLANT_IN_C) / perWatt
  const throttled = wanted > allowed
  const watts = Math.min(wanted, allowed)
  return {
    watts,
    chipC: COOLANT_IN_C + watts * perWatt,
    coolantOutC: COOLANT_IN_C + watts / (W_PER_K_LPM * flow),
    throttled,
    speed: Math.max(0, (watts - GPU_IDLE_W) / (GPU_MAX_W - GPU_IDLE_W)),
  }
}

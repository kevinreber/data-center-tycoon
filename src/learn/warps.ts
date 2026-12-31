// How one quarter of a core block keeps busy: while one group of threads waits for data, another runs.
// The wait is an example. Real waits vary from a few turns to hundreds.

export const QUARTERS = 4
export const GROUPS_PER_QUARTER = 16
export const MAX_GROUPS = QUARTERS * GROUPS_PER_QUARTER
/** A group runs for one turn, then waits this many turns for its data */
export const WAIT_TURNS = 9

export interface Quarter {
  /** Turns left before each group can run again */
  wait: number[]
  /** The group running this turn, or -1 when all of them are waiting */
  running: number
}
export const newQuarter = (): Quarter => ({ wait: Array(GROUPS_PER_QUARTER).fill(0), running: -1 })

/** Plays one turn with the first `groups` groups in use. Picks the next ready group after the last one that ran */
export function turn(q: Quarter, groups: number): Quarter {
  const wait = q.wait.map((w) => Math.max(0, w - 1))
  let running = -1
  for (let i = 1; i <= groups; i++) {
    const g = (Math.max(q.running, 0) + i) % groups
    if (wait[g] === 0) {
      running = g
      wait[g] = WAIT_TURNS + 1
      break
    }
  }
  return { wait, running }
}

/** Share of turns with something to run, once it has settled */
export const busyShare = (groups: number) => Math.min(1, groups / QUARTERS / (WAIT_TURNS + 1))

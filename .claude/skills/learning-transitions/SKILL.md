# /learning-transitions — Move Between Learning Hall Views Without a Cut

Use this skill so that a change of view in a Learning Hall walkthrough is one camera move: the surroundings fade away until only the machine is left, and come back around it on the way out.

## When to Use

- When adding a machine to the Learning Hall, or a walkthrough step that goes to another machine
- When a machine's front changes, in the lesson or in the 3D hall, and the two no longer line up
- When the user says a step change is jumpy, or "just a fade"

## The Rule

Keep the thing both views share exactly where it is, and change everything else around it. Then move the camera through the real place to the next thing. Never cut, and never fade between two pictures that don't line up.

| From and to | What happens | Kind in `wayBetween()` |
|---|---|---|
| Hall and machine, or two machines in the hall | The room fades around the machine; between two, the camera walks from one to the other | `'hall'` |
| A machine and a part inside it | The camera goes up to the part, and the rest of the machine fades | `'inside'` |
| Internet and anything | The camera goes through the roof of the building | `'hall'` or `'sky'` ends |

You describe **where a machine belongs**. The path, the fades, Back, clicks halfway and reduced motion all follow from that.

## Instructions

### Step 1: Find Out Where It Belongs

- It stands in the hall: add it to `IN_HALL` in `src/learn/fits.ts`.
- It is a part of another lesson machine: add it to `INSIDE`. It can be in both, like `switch`.
- It stands nowhere, like `team`: leave it out. Steps to and from it keep the picture zoom in `travel.ts`. Ask first whether the walkthrough could show a real machine instead.

If the hall has no such machine, add its kind to `plan()` in `src/game3d/DataCenter3D.ts` and to the same list at the top of `src/learn/trip.test.ts`.

### Step 2: Line It Up

Measure both models rather than guessing: `new THREE.Box3().setFromObject(part.group)` in a throwaway test gives the lesson's sizes, and `src/game3d/layout.ts` (`DIM`) and `machines.ts` (`WALL_STYLE`) give the hall's.

| Field | Meaning |
|---|---|
| `size` | Meters per unit of the lesson's machine (`IN_HALL`), or units of the outer machine per unit of its own (`INSIDE`) |
| `front` | The point of the lesson's machine that goes on the middle of the front in the hall |
| `face` | Width and height that must fit in the picture |
| `out` | Which way to step back. Leave it out for straight in front, a little to the side |
| `part`, `spot` | `INSIDE` only: the part of the outer machine, and the place on it |
| `clear` | `INSIDE` only: parts of the outer machine that would be in the way, such as a lid |

Match the widest thing people recognize, such as the front panel, and not the outline with handles and cables.

The outside has to look the same in both, hoses, labels and lids included. Otherwise a copper box seems to turn into something else. When one model shows a machine closed and the other shows it cut open, draw it closed in both and let the cover come off on screen: give the exhibit `unbox` (seconds) and move the cover with `unboxed` in its `update()`. `gpu.ts` and `block.ts` do this. Don't draw the small version again by hand: put copies of the real model in the larger machine with `stamp()` from `kit.ts`, as `server.ts` does, and mark what can't be seen from outside with `inside`.

### Step 3: Run the Tests

```bash
npx vitest run src/learn/trip.test.ts src/learn/dive.test.ts
```

They find every step change in `journeys.ts` and `incidents.ts` by themselves, both ways, at desktop, phone and wide shapes. They fail if one has no camera move, jumps, spins too fast, goes through a rack, wall machine or door frame, or takes over 9 seconds. Fix the fit or the path. Don't loosen the limits.

### Step 4: Look at It

The tests can't see whether two machines line up. With `npm run dev` running:

```bash
OUT=shots node scripts/shots-transition.mjs ask 5        # step 5 to 6, in pictures
OUT=shots BACK=1 node scripts/shots-transition.mjs ask 6 # and back
SIZE=390x700 OUT=shots node scripts/shots-transition.mjs ask 5
```

Look at the pictures in the middle of each fade. The machine must not shift, grow or double. Also check that nothing blocks the view and no cables or flow dots fill the picture.

### Step 5: Update the Docs

Update the coverage in `docs/LEARNING_HALL.md` if the machine is new, and add a line to What's New (`/update-build-logs`) if players will notice.

## Files

- `src/learn/fits.ts`: where each machine belongs. Usually the only file to change
- `src/learn/trip.ts`: the camera's path, its pace and when views fade
- `src/learn/dive.ts`: plays a trip with the views that take part, and waits for one that isn't ready
- `src/learn/travel.ts`: chooses between a trip and the picture zoom

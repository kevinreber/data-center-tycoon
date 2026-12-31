# Realistic 3D View

The **3D** button above the floor (or `?view=3d`) shows the current data hall at real-world scale. You can build in it as well as look around.

![Looking up in the cold aisle](images/realistic-3d/after-3d-look-up.jpg)

## What hangs from the ceiling

| Layer | What it is | Where it comes from |
|-------|------------|---------------------|
| Fiber (yellow raceway) | One run per leaf-to-spine link. It leaves the leaf switch, rises over the lip of the row raceway, follows a trunk to the network row, and drops into the spine. Odd-numbered spines use trunk A, even-numbered spines use trunk B. | Game state: leaf and spine switches |
| Routers (yellow raceway, network row) | Four chassis routers, two in each of the first two racks of the network row, so a whole rack can fail. Every hall has them, so they are not saved state (`ROUTER_ID` in `src/stores/constants.ts`). Each has a run to every spine and one out through the back wall. Click either rack to trace them. |
| InfiniBand (purple raceway) | GPU pod links, on a separate level above the fiber. | Game state: InfiniBand links |
| Copper (ladder rack) | Out-of-band management cable from each rack to the first management cabinet, on a ladder rack above the fiber trays and feed B busway it crosses. | Illustrative: standard practice, not simulated |
| Power (busway) | A busbar over each row, with a tap-off box and whip per rack. Feed B appears at N+1 or 2N, fed from the other end of the row so the two risers never cross. | Feeds follow power redundancy; tap-offs are illustrative |
| Cooling (pipes) | Chilled water supply (blue) and return (green). | Drawn where water-fed cooling units exist |

Cable trays placed by the player become ladder bridges across their aisle, on their own level above the row ladder racks, busways become feeder sections, and cross-connects become patch enclosures above the aisle.

Everything overhead hangs from its own threaded rods: trays from trapezes on the seams between racks, busways from struts, fan trays from four rods. Nothing passes through anything else. Fiber trunks have a tee opening where each row tray joins. A tray that crosses a hot-aisle chimney wall gets a sealed collar. Light strips are laid out last: each one slides along its line, or steps beside it, to stay clear of rods, fans, chimney frames and anything hung in line below it. A light with no clear spot is left out. Return grilles then take the ceiling tiles the lights leave free, and spot smoke detectors take any free tile between lights.

Cable is not pulled tight between supports. Where fiber and InfiniBand climb from a rack to their raceway they bow out a little, and where they cross the raceway lip they droop, never into a rack or below the raceway wall. Each rack keeps a loose coil of spare cable on its roof: InfiniBand on GPU racks, fiber on the rest. Jackets in a bundle differ slightly in thickness and shade. Colors that carry meaning (by spine, by load, or a traced path) stay exact. The routes in `layout.ts` stay straight and are shaped only for drawing, in `slack.ts`.

Lights are motion-sensed by zone, as in many real halls. Lights within 5 m of a tech, or of you in **Walk** and **Look up**, stay full; the rest dim. With nobody on the floor, or during a fire alarm, every light is full.

## Fire protection and safety

- **Smoke detection:** every hall has an air-sampling (VESDA) pipe at the ceiling over each row, with white sampling points, a header along the wall and a detector unit by the main door.
- **Sprinklers or gas:** with **Water suppression** (Incidents panel), red branch lines run over each row with pendant heads, fed from a riser and pre-action valve by the main door. **Gas suppression** swaps the heads for discharge nozzles and adds a bank of clean-agent cylinders. Each branch line takes the first clear line over its row, so it never runs through a tray or rod.
- **Doors and wall gear:** a double main door in the far end wall and an emergency exit in the near one, each with a lit exit sign, strobes and emergency lights. Beside the main door are a card reader, the emergency power-off (EPO) button and extinguishers. Contained aisles get a card reader at each doorway.
- **Tech gear:** a crash cart, a step ladder, a floor-tile lifter on raised floors, and a locked spares cage stand along the main-door wall wherever there is room.

Geometry is in `src/game3d/fixtures.ts`, with tests.

## Liquid cooling

![GPU racks with each liquid cooling type](images/realistic-3d/after-3d-liquid-front.jpg)

A cabinet's **liquid cooling** choice changes how it looks:

- **Rear-door heat exchanger:** a finned coil door on the back of the rack, with blue supply and red return hoses into the floor.
- **Direct-to-chip:** supply and return manifolds stand in the back of the rack, with a hose pair and quick-disconnect couplings to each GPU system. A coolant distribution unit (CDU) stands at the end of each row that has these racks.
- **Immersion:** the rack becomes a tank of fluid. The servers stand upright in it, with lifting handles above the surface, and an open frame above carries the leaf switch and power.

Geometry is in `src/game3d/liquid.ts`, with tests.

## Incidents you can see

The hall shows what the game is going through, without a rebuild (`src/game3d/effects.ts`):

- **Fire:** the game tracks one fire for the hall, so it burns in the hottest rack. It glows, smoke rises and spreads under the ceiling, and the strobes flash. After a second the suppression goes off: sprinklers within about 3 m of the fire spray water, or gas fogs the whole room from every nozzle.
- **Failed parts:** a rack with a hardware failure or GPU memory (ECC) fault shows a steady amber light on the front and on its top.
- **InfiniBand links:** a link that is down hangs unplugged below its empty port with a blinking red light; a flapping link just blinks.
- **Overheating:** racks at the throttle temperature shimmer at the back.

With reduced motion set in the system, strobes and port lights stay lit instead of flashing.

## Behind the racks

Racks have no rear doors unless they have a heat-exchanger door (see below), so the hot aisle shows their cabling. Vertical power strips stand on each side: red for feed A, and blue for feed B at N+1 or 2N. Every device has a cord to each strip. Management leads (blue and white) run up to a small switch near the top, whose uplink joins the overhead ladder rack. This is illustrative, like the overhead copper; server data cables are drawn at the front. Geometry is in `rear.ts`.

Each row is bonded to a copper ground bar on its end rack by a green earth conductor along the rack tops. On a raised floor, each rack has a brush seal over its cable cutout. Hook-and-loop straps hold the fiber down in each row tray. Lab cabinets come from a second vendor in pale grey, and the odd rack is missing a blanking panel, so rows don't look cloned. A grid position (A01, A02…) is printed on the ceiling above each rack.

## Contained aisles

![A contained hot aisle](images/realistic-3d/after-3d-containment-hot.jpg)

Buying **Aisle Containment** (Facility panel) builds an enclosure around that aisle: sliding doors with a sign at each end, and panels across empty rack positions. The top follows how each kind is built in real halls. A cold aisle gets a roof at rack height, because its cold air comes up through the floor. A hot aisle is a chimney: frosted panels rise from the rack tops to the suspended ceiling, and the hot air leaves through return grilles into the space above the ceiling, back to the cooling units. The chimney hides with the ceiling. Hot aisles are tinted orange and cold aisles blue. The tint is a game cue; real containment is clear or grey.

The outer side panel at each end of a row shows its seams, latches and a row number. It is sized to the racks beside the aisle, so it grows as racks are added. Doors slide open for staff, and for you in **Walk**. The doors are visual only; the simulation still applies a fixed cooling bonus per contained aisle. Geometry is in `src/game3d/containment.ts`. Which racks an enclosure covers comes from `src/game/containment.ts`, shared with the isometric view so both draw the same one. Both have tests.

## Differences from the game grid

- Cooling units, PDUs and chillers stand along the side walls, not in the aisles where the grid puts them.
- One game server is drawn as four 2U nodes, or as one GPU chassis in high-density racks.
- Cable lengths are measured along the 3D route and do not feed back into the simulation.
- Weather, fires and incident effects only appear in the isometric view.

## Building

Start from the Build panel as usual. The 3D view uses the same store actions and rules as the isometric grid.

- **Cabinet:** open positions glow green on the floor. Pointing at one shows a see-through rack, cold air entering its front, hot air leaving its rear, side access, and the same strategy hints as the isometric view. Yellow and orange mean crowded, red means occupied, gray means walkway.
- **Row** (custom layouts): the view moves to **Top**. Valid strips glow green, and an invalid one says why.
- **Server or leaf switch:** racks that can take one are outlined. Click one to install.
- Airflow follows the row's real facing. Racks always take their facing from the row.
- From **Overview** and **Top**, the ceiling hides itself until the item is placed. On a touchscreen the first tap previews a floor position and the second builds.

Spines, cooling, PDUs and other equipment place themselves from their panels and appear straight away.

## View options

- **Hide ceiling** removes the slab, lights, hangers and every overhead layer, so the floor and racks are easy to see. **Hide racks** does the opposite. Choosing **Look up** brings the ceiling back.
- **Free slots** (shared with the isometric view) marks each empty server position in green, with a green cap on the rack so it can be found from above.
- Activity lights on servers and switches flicker in the shader, six steps a second. They are decorative and do not follow real traffic. Cooling and power machines mostly show steady lights, with a few slow indicators; a failed machine flashes a red lamp. All of them stay still when the system asks for reduced motion.

- On phones, either way up, only the camera buttons stay on screen. Layers, hiding, labels, fiber colors and **High quality** open from **Options**.

## Light

In **Walk** and **Look up** the hall is lit from its fixtures: the room is a little darker, each ceiling light casts a pool on the floor and on the rack fronts facing it, and the floor around each rack's base is in its shade. Lights dimmed by the motion sensors dim their pools too. **Overview** and **Top** keep the even light, so the layout stays easy to read, and switching between them fades over about a second. Phones and tablets keep the even light everywhere.

On desktops, **Walk** and **Look up** follow the cursor: the view turns toward the mouse without dragging, up to about 40 degrees either side and 25 degrees up or down, and keeps turning while the mouse is near the left or right edge. The pointer stays free, so a click still selects what is under it. Taking over from a drag, a fly-to or a mouse that just came back over the view starts from where the view already looks, so it never jumps. **Follow cursor** in the toolbar turns this off for drag-to-look, and the choice is remembered. The camera hint at the bottom of the view can be closed, and stays closed.

The pools are baked from above into one small texture that every surface reads once (`hallLight.ts`), instead of a light per fixture, so they cost about 0.1 ms a frame.

## High quality

**High quality**, in the view options, adds effects that make the hall look closer to a real one:

- Soft contact shadows where racks meet the floor and under trays (ground-truth ambient occlusion).
- Glowing light strips and status lights (bloom), and a slight darkening at the edges of the picture.
- A polished raised floor that softly reflects the racks and lights, stronger at low angles. A floor without raised tiles stays matte.
- Reflections taken from inside this hall, captured again whenever the hall is rebuilt, in place of a generic studio.
- Smoothed edges (SMAA) after the contact shadows, which are worked out without antialiasing and otherwise leave stair steps along thin cables and rails.

It is on by default on desktops and off on phones and tablets, and the choice is saved in the browser. On an Apple M5 Max a frame of a standard hall takes about 4.8 ms with it on and 1.9 ms with it off (measured with `scripts/perf-3d.mjs`). Slower graphics chips will see a bigger difference, so turn it off if the view stutters. The effects live in `src/game3d/quality.ts`.

Both settings now use a suspended tile ceiling, bevelled floor tiles, and roughness maps that keep painted metal from shining evenly. On desktops both also add relief (normal maps, drawn in code like every other texture) to server, GPU and switch fronts and backs, blanking panels, perforated tiles and floor tile edges. Phones and tablets skip it.

## Power use

A draw costs about the same however little changed, so what the view uses is mostly decided by how often it draws. `src/game3d/pace.ts` sets the limits:

| What changed | Draws a second, at most |
|---|---|
| The camera, the hall or the options (`dirty` in `DataCenter3D.ts`) | 60 |
| Only staff, lights, doors, effects or traced traffic (`stirred`) | 30 |
| The same, in a window that isn't the one in use | 15 |

Something new that moves by itself should set `stirred`, not `dirty`. While the camera is still, the floor's reflection, which draws the whole hall again, is refreshed ten times a second. Contact shadows are worked out at three quarters of the picture's width and height. The isometric view underneath updates ten times a second and draws nothing.

## Selection, machines and techs

- Hovering outlines an item in white and names it. Selecting draws a bright frame, a floor pad and a name tag that stay visible through other racks.
- Clicking a wall machine explains it and outlines the racks it serves in amber, using the simulation's own coverage rules (`wallInfo.ts`).
- Staff on shift walk the aisles and go to every active incident, in this view and the isometric one. `src/stores/incidentCalls.ts` decides where each incident needs someone: the rack, switch, cooling unit or pipe at fault, or for facility-wide trouble the equipment it is dealt with from (a PDU for a power surge, a spine for a DDoS attack, the main door for a break-in). `src/game/dispatch.ts` decides who goes: the right trade first, security last. They stay until it is resolved, and always finish the trip with a few seconds of work, even if it is resolved on the way. With more incidents than staff, people move on to one nobody has seen yet. The **Techs** toggle hides them in both views. Build, height, face, hair, beard, glasses, headwear and clothes vary per person (`look.ts`); a staff member's `look` can fix any of them. An SRE wears purple, other titles wear their role's color. Their names follow **Labels**, with the job title added at eye level. They stand still while the game is paused. Moving from one task to the next blends over a third of a second to a second, depending on how far the joints have to go, so nobody snaps from kneeling to walking. Faces have eye sockets under a brow, cheekbones and a jaw, and hands have fingers and a thumb. They are visual only: the simulation resolves incidents on its own schedule.

## Code

- `src/game3d/layout.ts` holds positions and routes as pure functions, with tests in `layout.test.ts`.
- `src/game3d/DataCenter3D.ts` renders them. Call `setWorld()` only when equipment changes; `setTraffic()` and `setHeat()` are cheap enough for every tick. It draws a frame only when something changed, which with blinking lights means about six a second in an idle hall. See [Power use](#power-use) before adding anything that moves.
- `src/game3d/placement.ts` holds the building guidance as pure functions, and `person.ts` builds and poses the technicians (`person.test.ts` fails if any joint jumps between frames).
- `src/game3d/slack.ts` shapes cables for drawing (sag, spare coils, per-cable variation), with tests in `slack.test.ts`, and `hallLight.ts` bakes the fixtures' light.
- `scripts/shots-3d.mjs` takes screenshots from fixed camera positions, and `scripts/perf-3d.mjs` measures frame and rebuild time; both build their halls with `scripts/hall-3d.mjs`. `scripts/power-3d.mjs` counts how often the view redraws and times each part of a draw.
- `src/game3d/machines.ts` builds the cooling and power machines, and `textures.ts` draws every face.
- `src/game3d/fixtures.ts` (fire protection, doors and tech gear) and `liquid.ts` (rack liquid cooling) are pure geometry with tests; `effects.ts` animates fires, faults and overheating.
- `src/components/Realistic3DView.tsx` connects the store and the controls.

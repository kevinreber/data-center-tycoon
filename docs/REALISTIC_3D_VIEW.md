# Realistic 3D View

The **3D** button above the floor (or `?view=3d`) shows the current data hall at real-world scale. You can build in it as well as look around.

![Looking up in the cold aisle](images/realistic-3d/after-3d-look-up.jpg)

## What hangs from the ceiling

| Layer | What it is | Where it comes from |
|-------|------------|---------------------|
| Fiber (yellow raceway) | One run per leaf-to-spine link. It leaves the leaf switch, rises over the lip of the row raceway, follows a trunk to the network row, and drops into the spine. Odd-numbered spines use trunk A, even-numbered spines use trunk B. | Game state: leaf and spine switches |
| InfiniBand (purple raceway) | GPU pod links, on a separate level above the fiber. | Game state: InfiniBand links |
| Copper (ladder rack) | Out-of-band management cable from each rack to the first management cabinet, on a ladder rack above the fiber trays and feed B busway it crosses. | Illustrative: standard practice, not simulated |
| Power (busway) | A busbar over each row, with a tap-off box and whip per rack. Feed B appears at N+1 or 2N, fed from the other end of the row so the two risers never cross. | Feeds follow power redundancy; tap-offs are illustrative |
| Cooling (pipes) | Chilled water supply (blue) and return (green). | Drawn where water-fed cooling units exist |

Cable trays placed by the player become ladder bridges across their aisle, on their own level above the row ladder racks, busways become feeder sections, and cross-connects become patch enclosures above the aisle.

Everything overhead hangs from its own threaded rods: trays from trapezes on the seams between racks, busways from struts, fan trays from four rods. Nothing passes through anything else. Fiber trunks have a tee opening where each row tray joins. A tray that crosses a hot-aisle chimney wall gets a sealed collar. Light strips are laid out last: each one slides along its line, or steps beside it, to stay clear of rods, fans, chimney frames and anything hung in line below it. A light with no clear spot is left out. Return grilles then take the ceiling tiles the lights leave free.

## Behind the racks

Racks have no rear doors, so the hot aisle shows their cabling. Vertical power strips stand on each side: red for feed A, and blue for feed B at N+1 or 2N. Every device has a cord to each strip. Management leads (blue and white) run up to a small switch near the top, whose uplink joins the overhead ladder rack. This is illustrative, like the overhead copper; server data cables are drawn at the front. Geometry is in `rear.ts`.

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

## High quality

**High quality**, in the view options, adds effects that make the hall look closer to a real one:

- Soft contact shadows where racks meet the floor and under trays (ground-truth ambient occlusion).
- Glowing light strips and status lights (bloom), and a slight darkening at the edges of the picture.
- A polished raised floor that softly reflects the racks and lights, stronger at low angles. A floor without raised tiles stays matte.
- Reflections taken from inside this hall, captured again whenever the hall is rebuilt, in place of a generic studio.

It is on by default on desktops and off on phones and tablets, and the choice is saved in the browser. On an Apple M-series Mac a frame takes about 6.5 ms with it on and 3.9 ms with it off. Slower graphics chips will see a bigger difference, so turn it off if the view stutters. The effects live in `src/game3d/quality.ts`.

Both settings now use a suspended tile ceiling, bevelled floor tiles, and roughness maps that keep painted metal from shining evenly.

## Selection, machines and techs

- Hovering outlines an item in white and names it. Selecting draws a bright frame, a floor pad and a name tag that stay visible through other racks.
- Clicking a wall machine explains it and outlines the racks it serves in amber, using the simulation's own coverage rules (`wallInfo.ts`).
- Staff on shift walk the aisles and go to equipment with an active incident (`techs.ts`). The **Techs** toggle hides them in both views. Build, height, face, hair, beard, glasses, headwear and clothes vary per person (`look.ts`); a staff member's `look` can fix any of them. An SRE wears purple, other titles wear their role's color. Their names follow **Labels**, with the job title added at eye level. They stand still while the game is paused. They are visual only: the simulation resolves incidents on its own schedule.

## Code

- `src/game3d/layout.ts` holds positions and routes as pure functions, with tests in `layout.test.ts`.
- `src/game3d/DataCenter3D.ts` renders them. Call `setWorld()` only when equipment changes; `setTraffic()` and `setHeat()` are cheap enough for every tick. It draws a frame only when something changed, which with blinking lights means about six a second in an idle hall.
- `src/game3d/placement.ts` holds the building guidance as pure functions, and `person.ts` builds and poses the technicians.
- `src/game3d/machines.ts` builds the cooling and power machines, and `textures.ts` draws every face.
- `src/components/Realistic3DView.tsx` connects the store and the controls.

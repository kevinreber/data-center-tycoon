# Learning Hall

A sample data hall for learning how the hardware works. It is separate from the player's game: it has its own fixed hall, and the game waits while it is open. Open it with **Learn** above the floor, from the start page, or with `#learn` in the address (`?learn` still works).

![Inside the GPU chip](images/learning-hall/gpu-cores.jpg)

## How it works

You zoom in one level at a time. Escape, or the trail at the top, goes back out.

1. **Hall.** Walk the aisles in the same 3D view the game uses. Every rack, server, switch and wall machine is clickable and answers three questions: what it is for, how it connects, and how it shows up in the game. Selecting something in a rack also lights up that rack's cables.
2. **Machine.** Pull a rack, a server, a switch, a router or a cooling machine apart with a slider and click its parts. The cooling machines run while you look, with colored dots for each liquid, gas and air stream and a slider for how hard they work. The camera moves in on the chosen part, and anything covering it steps aside.
3. **Chip.** A seven-step tour of one GPU: the module, its layers, work arriving, memory, cores, NVLink, and heat. Load and coolant sliders change the model as you watch.
4. **Core block.** Inside one of the chip's 132 blocks: an instruction arriving, numbers being fetched, 32 cores doing one sum, a tensor core doing a whole grid (with a small one to try by hand), and how switching between groups of threads hides the waiting.

![Inside one core block](images/learning-hall/block.jpg)

## Hot and cold aisles

The hall has one contained cold aisle to walk into, next to a hot aisle that was left open. **Compare hot and cold** opens a model of three rows with a switch between open, cold contained and hot contained. Two sliders set how much cold air is sent and how cold it is, and readouts show the air going into the servers, the air where people walk, and the fan power.

![Hot aisle containment](images/learning-hall/graphics/aisle-after.jpg)

## Racks and cooling machines

![The back of a server rack](images/learning-hall/graphics/rack-after.jpg)
![Coolant distribution unit](images/learning-hall/graphics/cdu-after.jpg)
![Air handler](images/learning-hall/graphics/crah-after.jpg)
![Chiller](images/learning-hall/chiller.jpg)
![InfiniBand switch](images/learning-hall/ib.jpg)

## Walkthroughs

A walkthrough follows one job from end to end, moving between the hall and the insides of the machines. At each step the parts at work are lit and named while the rest dim, dots show what is moving, and the panel lists who talks to whom.

The steps have a panel of their own (`StepRail`), apart from the words about the current step. On wide screens it is a column to the left of the view: Back, Play and Next at the top, then every step with its number, grouped by the machine it happens in. Below 1024 pixels a third column would squeeze the view, so it becomes one row above it, and the current step's title opens the list. The step panel and the sidebar both sit outside the view, so they hold still while one machine makes way for another.

Each walkthrough also follows one everyday example, so people with no technical background can keep up. Every step first says what is happening to the example in plain words (`now`), then how it works (`text`). The example's own data is written on the part that holds it (`shows`), such as "What color is the sky?" on the router's ports.

The steps are grouped by place, named after what you are looking at. Where the name of the machine or hall card says too little, a scene gives its own (`place`), such as "At home" or "Network cables".

The AI question and the web page start outside the building, on the **Internet route** (`internet.ts`): a model landscape with a home, the fiber, the internet provider, an exchange and the data center. The AI answer ends there too, back on the laptop. It is built like an architect's scale model: real materials in muted colors, with strong color kept for the fiber the question takes. The person at the desk is the hall's own technician body, seated and out of uniform (`PersonKit.atDesk`).

![A question typed at home](images/learning-hall/home.jpg)
![From a home to the data center](images/learning-hall/internet.jpg)

![The example, in plain words and on the part that holds it](images/learning-hall/example.jpg)

| Walkthrough | Goes through |
|-------------|--------------|
| An AI answers a question | A laptop at home, the internet, the router racks, inside a router, leaf, CPU, drives, GPUs, memory stacks, core block, tensor cores, NVLink, and back home |
| GPUs learn together | One view of four servers and 32 GPUs: examples, corrections, NVLink, InfiniBand rails, the same change everywhere, the slowest GPU |
| A web page loads | A home, the internet, router, switch, server, memory, database server, drives |
| How a switch moves a packet | Port, switching chip, port, control computer, leaf and spine |
| What makes InfiniBand different | Ports, waiting rooms for packets, GPU memory to GPU memory, one manager, adding up inside the switch |
| How a router finds the way | Port, lookup chip, packet memory, fabric, route processors |
| Power, from the wall to the chip | Transformer, UPS, PDU, power supplies, copper bars, power stages |
| Heat, from the chip to the sky | Cold plate, coolant, fans, CRAH, CDU, chiller |
| How a rack is wired | Servers, top of rack switch, two power feeds, uplinks, spine |
| How liquid cooling works | Cold plate, warm pipe, heat exchanger, water valve, pumps, filter |
| Keeping hot and cold air apart | Raised floor, mixing, cold containment, hot containment, blanking panels, the real aisle, savings |
| How a chiller makes cold | Evaporator, compressors, condenser, expansion valve, and the same loop in a CRAC |

![An AI walkthrough](images/learning-hall/journey-ask.jpg)

Training is about many GPUs at once, so it does not follow the parts around. It stays on one model, the **GPU team** (`team.ts`): four servers opened out flat, with colors for what each GPU has learned. The colors blend as the corrections are added up, first inside each server and then between them. `round.ts` holds what every GPU has at each moment, as plain numbers.

![32 GPUs adding up what they learned](images/learning-hall/team.jpg)

A walkthrough should not leave a place just to come straight back. Use `closer` on a scene to offer the real part as a side trip instead. A test names the two that really are round trips.

## When things go wrong

Eight common incidents, told like the walkthroughs: what you would notice, what breaks, what takes over, who comes to fix it, and how to be ready next time. The broken part is framed in red and the model acts it out. A small panel shows how long it has been going on, and the numbers that matter as they change. Out in the hall the lights go off, the fire burns, or a technician comes running.

| Incident | What you see | In the game |
|----------|--------------|-------------|
| The power goes out | Grid lost, batteries, generator start, transfer switch; then the same with a generator that fails; a dark hall; one of two feeds failing, and the overload trap | Power incidents, generators, power redundancy |
| A coolant pump stops | Spare pump takes over; both stop; the GPU overheats | Thermal Runaway |
| The hall gets too hot | One fan, then the whole air handler; servers breathe their own heat | CRAC Unit Failure, Compressor Failure, Chiller Plant Malfunction |
| A rack drops off the network | 14 silent servers, the dead switch above them, the spare | Leaf Switch Failure |
| A link that keeps dropping | Why one link slows a whole GPU job, the flickering port, pulling and cleaning the module | Link Flap, IB Link Flap, Optic Failure |
| A GPU fails during training | The job stops, checkpoint, a bad memory cell, spare rows, replacement | GPU ECC Fault |
| A drive fails | Red light, swap while running, rebuild | None: servers age instead |
| Fire in a rack | Smouldering power supply, early detection, fire, gas, and the clean-up | Fires and fire suppression |

![A power cut, with the batteries holding](images/learning-hall/incident-power-cut.jpg)

![A second coolant pump takes over](images/learning-hall/incident-coolant-pump.jpg)

They start from the hall's **When things go wrong** list, or from any machine or card they involve.

## Links

Every place has its own address, so it can be shared, bookmarked or reloaded. **Copy link** at the top copies it, and the browser's Back and Forward buttons work too.

| Address | Opens |
|---|---|
| `#learn` | The hall |
| `#learn/hall/cdu` | The hall, in front of the coolant unit |
| `#learn/rack`, `#learn/gpu/die` | A machine, or one of its parts |
| `#learn/gpu/step-3` | A step of the tour of the GPU or the core block |
| `#learn/walkthrough/ask/5` | A step of a walkthrough |
| `#learn/walkthrough/blackout/3` | A step of an incident, which counts as a walkthrough here |

`src/learn/links.ts` reads and writes them. People keep links, so renaming the id of a walkthrough, incident, machine or part breaks the ones already shared. An address that no longer exists opens the nearest place that does. Slider positions are not part of a link.

## Keep learning

Every card and part ends with **Keep learning**: jumps to related things in the hall (the GPU's cold plate leads to the coolant distribution unit, and so on) and links to outside pages. After a jump, **Back** returns to where you were.

## What is covered

| Component | Hall card | Opens up |
|-----------|-----------|----------|
| Internet route (home to data center) | No, it is outside the building | Yes, as a model landscape |
| GPU server | Yes | Yes |
| GPU | From the server | Yes |
| Core block (SM) | From the GPU | Yes |
| GPU team (four servers training together) | From the InfiniBand switch and the GPU rack | Yes, as a diagram |
| Server, storage server | Yes | Yes, one shared model |
| Server rack with top of rack switch | Yes | Yes |
| Leaf and spine switches | Yes | Yes, one shared model |
| Router | Yes, four in two racks beside the spine switches | Yes |
| InfiniBand switch | Yes | Yes, and as part of the GPU team |
| CDU, CRAH, CRAC, chiller | Yes | Yes |
| Hot and cold aisle containment | Yes | Yes, with sliders |
| PDU | Yes, and in the power walkthrough | Not yet |
| Backup power (transformer, transfer switch, generator, UPS, batteries) | No, it opens from the PDU card or the **Open up** list | Yes |
| Busway, fire protection | Not yet | Not yet |

Suggested next: open the PDU.

## Moving between views

Nothing cuts. `src/learn/travel.ts` covers each change with a still picture of the view being left, moves it in the direction of travel, and hands over once the next view has drawn. Going deeper zooms in on the part you enter, coming out zooms back, and two neighbors (a router, then a switch) slide past. The internet route counts as outside everything else, so you enter the building through it. A new machine arrives whole and closed for about a second, then opens, and a caption names it and the place before it. Within one machine the camera swings around it, and parts that step aside rise and dissolve. With reduced motion all of this becomes a short fade.

Between two steps of a walkthrough or incident there is no picture: the camera makes the trip itself. The rule is that the thing both views share stays exactly where it is while everything else around it changes.

- **Hall and machine.** The camera stops in front of the machine, and the rack and the room fade from the edges inwards until only the machine is left. Then it comes apart. On the way back it closes up and the room returns around it.
- **Two machines in the hall.** The first goes back into its place, the camera walks to the second, around the ends of rows and through the aisle doors, and that one is taken out.
- **A machine and a part inside it.** The camera goes up to the part and the rest of the machine fades, such as from the GPU server to one GPU. The GPU arrives closed, as it sits in the server: the lid of its cold plate slides off, the plate lifts with its hoses, and the chip is underneath. The eight GPUs in the server are copies of that same model. On the chip, the color of a core block's tile says what it is doing. Up close the tiles turn into small pictures of the core block model (`tile.ts`, which has to follow any change to the layout in `block.ts`), and the model fades in from one of them.
- **The internet.** The camera closes in on the data center, the roof clears to show the racks, and it comes down to the machine the step is about.

![From the map into the data center](images/learning-hall/dive-after.jpg)

![A router out of its rack and back](images/learning-hall/router-after.jpg)

![A GPU server and a coolant unit, each out of its place in the hall](images/learning-hall/machines-after.jpg)

Both 3D views follow the same path, each in its own measures, so they line up at every moment. `src/learn/fits.ts` says where each machine belongs and how large it is there, `trip.ts` works out the path, its pace and when the views fade, and `dive.ts` plays it. The next view gets ready on the way, and the trip waits in front of the machine if it needs longer. Pressing a button halfway cuts the trip short with the usual picture.

`trip.test.ts` tries every change of place in every walkthrough and incident, both ways, and fails if one has no camera move, jumps, spins, bumps into something or takes too long. The **GPU team** has no place in the hall, so a step to or from it would use the picture. To add a machine, or line one up again after its front changed, follow `.claude/skills/learning-transitions/SKILL.md`.

## Where the numbers come from

- Internet route: the stops come from [Cloudflare](https://www.cloudflare.com/learning/network-layer/how-does-the-internet-work), [T-Mobile](https://www.t-mobile.com/home-internet/the-signal/isp/how-does-fiber-internet-work) and the [Internet Society](https://www.internetsociety.org/resources/doc/2020/explainer-what-is-an-internet-exchange-point-ixp/). About 200,000 km per second in fiber, and 21 ms from New York to San Francisco, come from [High Performance Browser Networking](https://hpbn.co/primer-on-latency-and-bandwidth/). It is not to scale and leaves out most stops, which the lesson says.
- GPU: NVIDIA H100 SXM. 80 billion transistors, 814 mm², 132 of 144 blocks (SMs) enabled, 16,896 cores, 80 GB of HBM3 in five stacks at 3.35 TB/s, 900 GB/s NVLink, 128 GB/s PCIe Gen 5, 700 W.
- Server: [NVIDIA DGX H100 user guide](https://docs.nvidia.com/dgx/dgxh100-user-guide/introduction-to-dgxh100.html). The DGX H100 itself is air-cooled; it is shown with cold plates because the game's GPU racks use direct-to-chip cooling.
- Core block: [NVIDIA's Hopper article](https://developer.nvidia.com/blog/nvidia-hopper-architecture-in-depth/). Per block: 128 FP32 and 64 FP64 cores, 4 tensor cores, 256 KB of registers, 256 KB of shared memory, 64 groups and 2,048 threads. The 512 multiply-adds per tensor core per turn is worked out from [4,096 FP16 operations per clock per block](https://forums.developer.nvidia.com/t/how-to-calculate-the-tensor-core-fp16-performance-of-h100/244727/2). The four equal quarters follow NVIDIA's block diagram; the layout, the 8 × 8 tensor grid and the 9-turn wait are illustrations.
- Ordinary server, switch and router: generic machines with typical figures, not one product. The switch follows a [32-port 400G teardown](https://www.servethehome.com/inside-an-innovium-teralynx-7-based-32x-400gbe-switch/2); the router follows [Princeton's lecture on router design](https://www.cs.princeton.edu/courses/archive/spr20/cos461/docs/lec04-routers.pdf).
- InfiniBand switch: NVIDIA's [QM9700](https://docs.nvidia.com/networking/display/qm97x0um/introduction), with 64 ports of 400 Gb/s in 32 cages, 51.2 Tb/s counting both directions, seven fans, two power supplies and a manager for up to 2,000 nodes. Sending only when there is room, and the manager's job, come from [Ubuntu](https://ubuntu.com/blog/what-is-infiniband). Adding up in the switch, and halving the data, come from [NVIDIA](https://developer.nvidia.com/blog/advancing-performance-with-nvidia-sharp-in-network-computing). The chip's inside is a drawing of what it does.
- AI walkthrough: tokens of about four letters, reading the question in one go, and writing being limited by memory all come from [NVIDIA's inference article](https://developer.nvidia.com/blog/mastering-llm-techniques-inference-optimization). 140 GB is 70 billion weights at 2 bytes each. The answer shown is scripted, not generated.
- Temperatures: a small model in `src/learn/thermal.ts`, tuned to land near published figures for 1 to 2 L/min per GPU. The lesson says so on screen.
- Cooling machines and the rack: generic machines with typical figures. The CDU's 50 micron filter and staying above the dew point come from [Vertiv](https://www.vertiv.com/en-us/about/news-and-insights/articles/blog-posts/deploying-liquid-cooling-in-data-centers-installing-and-managing-coolant-distribution-units-cdus/); the chiller's steps from [LG](https://www.lg.com/global/business/insights/hvac/blog/how-does-a-chiller-work/).
- Containment: up to 30 percent less cooling energy with cold aisles closed, and the hot aisle comparison (a study by APC, which sells both), are both from [ENERGY STAR](https://www.energystar.gov/products/containmentenclosures). So is the [18 to 27 °C range](https://www.energystar.gov/products/raise_temperature) for air going into servers.
- Aisle temperatures: a small mixing model in `src/learn/airflow.ts`. The share of air that leaks past (35% open, 5% closed) is chosen for illustration. The lesson says on screen that it is a simple model.
- Incidents: the clocks and moving numbers on screen are examples, not measurements. The facts in the text come from these pages, all opened on 2026-12-30:
  - Power: [what causes outages](https://www.businesswire.com/news/home/20260513289344/en/Uptime-Announces-Annual-Outage-Analysis-Report-2026) (Uptime Institute, 2026) and [UPS and generator timing](https://contabo.com/blog/data-centers-explained-how-does-redundant-power-supply-work/). The 5 kW limit is a 30 A, 208 V strip used at 80 percent.
  - Pumps: [Vertiv](https://www.datacenterdynamics.com/en/opinions/why-your-liquid-cooling-investment-needs-dedicated-power-protection/) (sponsored) and [Schneider Electric](https://blog.se.com/datacenter/2026/07/15/liquid-cooling-failures-ai-data-centers-causes-risks-prevention/).
  - Hall heating up by about 2 °C a minute: [one real failure](https://datacenterknowledge.com/cooling/how-much-time-once-the-cooling-fails-). Other halls are slower or faster.
  - Switches: [ipSpace.net](https://blog.ipspace.net/2015/10/what-happens-when-data-center-fabric/). Dirty connectors: [Accu-Tech](https://accu-tech.com/accu-insider/fiber-connectors-when-a-speck-of-dust-looms-as-large-as-an-iceberg).
  - GPUs: 419 stops in 54 days on 16,384 GPUs, from [Tom's Hardware on Meta's Llama 3 paper](https://www.tomshardware.com/tech-industry/artificial-intelligence/faulty-nvidia-h100-gpus-and-hbm3-memory-caused-half-of-the-failures-during-llama-3-training-one-failure-every-three-hours-for-metas-16384-gpu-training-cluster), and [NVIDIA's triage guide](https://docs.nvidia.com/deploy/gpu-debug-guidelines/latest/gpu-node-triage.html).
  - Drives: [Backblaze, Q3 2026](https://www.backblaze.com/blog/backblaze-drive-stats-for-q3-2026/), 1.30 percent a year. Fire: [Consulting-Specifying Engineer](https://www.csemag.com/data-center-fire-suppression/).
- Shapes, positions and the exact blocks that are switched off are simplified, which the lesson also says.

## How it is drawn

`studio.ts` stands the machines in a bright hall like the game's own: rows of ceiling lights for metal to reflect, and the game's raised floor tiles, a concrete slab or a workbench underneath (`GROUND` in `Exhibit3D.ts`). In a walkthrough the room dims so the parts at work stand out. Machines wear the game's own pictures: `device()` in `kit.ts` takes any front or back from `src/game3d/textures.ts`, `crop()` cuts one piece out of it, and `hallMachine()` builds a whole wall machine with the game's code. Use these before drawing something new, so a lesson shows the machine the player knows. On computers the room adds contact shadows, a slight glow and the floor's reflection (the game's own High quality effects). Phones and tablets skip those, and so does any computer whose frames take longer than 45 ms. Backup power has no twin in the game, so `backup.ts` builds it at the same level of detail.

Incident steps pick a `view` close to what breaks, and the red frame around a fault stays nearly clear, so the broken part can still be seen.

Redraws follow the same limits as the 3D view ([Power use](REALISTIC_3D_VIEW.md#power-use)): 60 a second while the camera or the machine's shape changes, 30 for fans and flows, 15 in a window in the background, and none at rest for people who ask for reduced motion. Shadows and the table's reflection each draw the whole machine again, so while nothing but fans and flows moves they refresh ten times a second. Turning the camera leaves the shadows alone, because the light stays put. Build fans with `fan()`, `propeller()` or `blower()` in `kit.ts`, which keep them from seeming to turn backwards at 30 draws a second. `scripts/power-learn.mjs` counts all of this. `scripts/shots-learn.mjs` photographs every machine from a fixed spot, for before and after pictures.

## Adding a machine

1. Describe its parts in `src/learn/content.ts`, `machines.ts` or `cooling.ts`, and add it to `Machine` and `MACHINES`.
2. Build it in its own file in `src/learn/` (see `switch.ts`; the tools are in `kit.ts`) with `part(id, lift, anchor)`. `lift` is where the part goes when pulled apart. Use the same ids as the descriptions; a test checks that they match.
3. Add it to `BUILD` and `FLOOR_Y` in `Exhibit3D.ts`, to `PATH` in `travel.ts`, and to `MACHINE_TEXT` and `OPENS` in `LearningHall.tsx`.
4. Give each part `more`: at least one place to jump to and one outside page in `reading.ts`. Open the page first: it should be free to read and about what the lesson says. A test checks that jumps lead somewhere; nothing checks that outside pages stay up.
5. Give it a walkthrough in `journeys.ts`. Each scene names a machine or hall card, the parts at work, who talks to whom, and which of the model's flows to show. Give it an `example`, and each scene a `now` that someone with no technical background would understand. A test checks all of these exist.

## Adding an incident

1. Give the machine a fault: an entry in the `faults` its builder returns, with a label and the box to frame. Act it out in `update`, which gets the names of the faults that are on. Use `lamp` for lights that go off or change color.
2. Write it in `incidents.ts` with the same scenes as a walkthrough, plus `faults`, `clock` and `gauges`. The everyday example runs through these too. End with "How to be ready".
3. Scenes in the hall need a `trouble`: which rack to look at, what is dark, stopped, hot or burning, and who comes. Nobody is sent to a rack that is on fire. Give them a `place` too, such as "Behind the GPU racks", when the hall card's name says too little.
4. Tests check that every fault, rack and link exists, and that every fault is used somewhere.

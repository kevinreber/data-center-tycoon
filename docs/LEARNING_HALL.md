# Learning Hall

A sample data hall for learning how the hardware works. It is separate from the player's game: it has its own fixed hall, and the game waits while it is open. Open it with **Learn** above the floor, from the start page, or with `?learn`.

![Inside the GPU chip](images/learning-hall/gpu-cores.jpg)

## How it works

You zoom in one level at a time. Escape, or the trail at the top, goes back out.

1. **Hall.** Walk the aisles in the same 3D view the game uses. Every rack, server, switch and wall machine is clickable and answers three questions: what it is for, how it connects, and how it shows up in the game. Selecting something in a rack also lights up that rack's cables.
2. **Machine.** Pull a GPU server apart with a slider and click its ten parts. The camera moves in on the chosen part, and anything covering it steps aside.
3. **Chip.** A seven-step tour of one GPU: the module, its layers, work arriving, memory, cores, NVLink, and heat. Load and coolant sliders change the model as you watch.
4. **Core block.** Inside one of the chip's 132 blocks: an instruction arriving, numbers being fetched, 32 cores doing one sum, a tensor core doing a whole grid (with a small one to try by hand), and how switching between groups of threads hides the waiting.

![Inside one core block](images/learning-hall/block.jpg)

Every card and part ends with **Keep learning**: jumps to related things in the hall (the GPU's cold plate leads to the coolant distribution unit, and so on) and links to outside pages. After a jump, **Back** returns to where you were.

## What is covered

| Component | Hall card | Opens up |
|-----------|-----------|----------|
| GPU server | Yes | Yes |
| GPU | From the server | Yes |
| Core block (SM) | From the GPU | Yes |
| Server, storage server | Yes | Not yet |
| Leaf, spine and InfiniBand switches | Yes | Not yet |
| CDU, CRAH, CRAC, chiller | Yes | Not yet |
| PDU | Yes | Not yet |
| Busway, generators, fire protection, containment | Not yet | Not yet |

Suggested order for the rest: the cooling loop from chip to chiller, then a switch with a packet crossing leaf and spine, then the power chain, then the ordinary server.

## Where the numbers come from

- GPU: NVIDIA H100 SXM. 80 billion transistors, 814 mm², 132 of 144 blocks (SMs) enabled, 16,896 cores, 80 GB of HBM3 in five stacks at 3.35 TB/s, 900 GB/s NVLink, 128 GB/s PCIe Gen 5, 700 W.
- Server: [NVIDIA DGX H100 user guide](https://docs.nvidia.com/dgx/dgxh100-user-guide/introduction-to-dgxh100.html). The DGX H100 itself is air-cooled; it is shown with cold plates because the game's GPU racks use direct-to-chip cooling.
- Core block: [NVIDIA's Hopper article](https://developer.nvidia.com/blog/nvidia-hopper-architecture-in-depth/). Per block: 128 FP32 and 64 FP64 cores, 4 tensor cores, 256 KB of registers, 256 KB of shared memory, 64 groups and 2,048 threads. The 512 multiply-adds per tensor core per turn is worked out from [4,096 FP16 operations per clock per block](https://forums.developer.nvidia.com/t/how-to-calculate-the-tensor-core-fp16-performance-of-h100/244727/2). The four equal quarters follow NVIDIA's block diagram; the layout, the 8 × 8 tensor grid and the 9-turn wait are illustrations.
- Temperatures: a small model in `src/learn/thermal.ts`, tuned to land near published figures for 1 to 2 L/min per GPU. The lesson says so on screen.
- Shapes, positions and the exact blocks that are switched off are simplified, which the lesson also says.

## Adding a machine

1. Describe its parts in `src/learn/content.ts`.
2. Build it in its own file in `src/learn/` (see `gpu.ts`; the tools are in `kit.ts`) with `part(id, lift, anchor)`. `lift` is where the part goes when pulled apart. Use the same ids as the descriptions; a test checks that they match.
3. Add it to `ExhibitId` in `Exhibit3D.ts`, and a level and panel in `LearningHall.tsx`.
4. Give each part `more`: at least one place to jump to and one outside page. Open the page first: it should be free to read and about what the lesson says. A test checks that jumps lead somewhere; nothing checks that outside pages stay up.

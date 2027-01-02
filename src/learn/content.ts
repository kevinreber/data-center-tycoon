// Everything the Learning Hall says. Hardware figures are the published ones for NVIDIA's
// H100 SXM and DGX H100, the class of machine the game's GPU server is modeled on.
import type { UnitKind } from '@/game3d/DataCenter3D'
import type { WallKind } from '@/game3d/layout'
import { BACKUP_PARTS } from './backupParts'
import { AISLE_PARTS, CDU_PARTS, CHILLER_PARTS, CRAC_PARTS, CRAH_PARTS } from './cooling'
import { IB_PARTS, INTERNET_PARTS, NODE_PARTS, RACK_PARTS, ROUTER_PARTS, SWITCH_PARTS, TEAM_PARTS } from './machines'
import { READ } from './reading'
import type { Reading } from './reading'

export type TopicId = 'rack' | 'gpu_rack' | UnitKind | WallKind
export interface Topic {
  title: string
  /** What it is for */
  what: string
  /** How it connects to the things around it */
  connects: string
  /** How it shows up in the game */
  inGame: string
  more?: More
}

/** A place in the Learning Hall to jump to: `hall:cdu`, `server:fans`, `gpu:die`, `node:cpus` */
export type Machine = 'internet' | 'team' | 'server' | 'gpu' | 'block' | 'rack' | 'node' | 'switch' | 'ib' | 'router' | 'aisle' | 'crah' | 'crac' | 'cdu' | 'chiller' | 'backup'
export type Place = `${'hall' | Machine}:${string}`
export interface More {
  see: Place[]
  read: Reading[]
}

export const TOPICS: Partial<Record<TopicId, Topic>> = {
  rack: {
    title: 'Server rack',
    what: 'A standard steel frame that holds equipment in a stack. Height is counted in rack units (U): 1U is 44 mm, and a full rack is about 42U. Everything slides in on rails, so a broken server can be swapped without touching its neighbors.',
    connects: 'Cold air enters the front and hot air leaves the back. Power strips run up the rear, on two separate feeds so one can fail. The switch at the top links every server in the rack to the rest of the hall.',
    inGame: 'A cabinet holds four servers and one leaf switch. Rows face each other so they share cold air.',
    more: { see: ['rack:leaf', 'rack:servers', 'hall:aisle'], read: [READ.racks, READ.tor] },
  },
  gpu_rack: {
    title: 'GPU rack',
    what: 'A rack filled with GPU servers. One of these servers can use about 10 kW, as much as eight average US homes, so the rack draws several times what a normal one does.',
    connects: 'It has two networks: the normal one through the leaf switch, and a much faster InfiniBand network just for GPUs to talk to each other. Coolant hoses at the back carry most of the heat away.',
    inGame: 'You get these by building a GPU pod. They need liquid cooling and earn far more than normal racks.',
    more: { see: ['server:gpus', 'hall:cdu', 'hall:ib'], read: [READ.liquid, READ.rails] },
  },
  server: {
    title: 'Server',
    what: 'A computer built to run all day in a rack: one or two CPUs, memory, drives, fans and two power supplies. It runs websites, databases and apps, with no screen or keyboard.',
    connects: 'Two power cords at the back, one to each feed. Network cables run to the leaf switch at the top of the rack, and from there it can reach every other server.',
    inGame: 'Servers earn your revenue. They also make the heat you have to remove.',
    more: { see: ['hall:leaf', 'hall:storage', 'node:cpus'], read: [READ.servers, READ.webpage] },
  },
  storage: {
    title: 'Storage server',
    what: 'A server whose front is mostly drive bays. It keeps the files and databases that the other servers read and write.',
    connects: 'It connects exactly like any other server. Others reach its drives over the network, so a file does not have to live on the machine that uses it.',
    inGame: 'Part of a normal server slot. The storage-dense server type leans toward these.',
    more: { see: ['hall:server', 'node:drives', 'hall:leaf'], read: [READ.servers] },
  },
  gpu: {
    title: 'GPU server',
    what: 'Eight GPUs and two CPUs in one 8U box, used to train and run AI models. The CPUs prepare the work; the GPUs do the math.',
    connects: 'The eight GPUs talk to each other inside the box over NVLink. To reach GPUs in other servers, each one has its own 400 Gb/s port on the InfiniBand network.',
    inGame: 'Four of these fill a high-density rack.',
    more: { see: ['server:gpus', 'gpu:die', 'hall:cdu', 'hall:ib'], read: [READ.dgx, READ.gpuTour] },
  },
  leaf: {
    title: 'Leaf switch',
    what: 'The network switch at the top of the rack, also called top-of-rack. It passes data between the servers below it and the rest of the hall.',
    connects: 'Short copper cables go down to the servers. Yellow fiber goes up and over to every spine switch, so there is always more than one way out.',
    inGame: 'Without a leaf switch, a rack has no fiber to the spines.',
    more: { see: ['rack:copper', 'switch:chip', 'hall:spine'], read: [READ.tor, READ.switches] },
  },
  router: {
    title: 'Router',
    what: 'The front door of the building. Switches move data around inside; the router joins this network to all the others that make up the internet, and picks the best way out for every packet. There are four, two in each of these racks, so a router or even a whole rack can fail.',
    connects: 'Fiber from the street comes in through the back wall and ends here. More fiber runs along the raceway to every spine switch, and from there to every rack.',
    inGame: 'The routers come with every data center and sit above the spine switches in the regular view. Better internet connections in the Network panel cut the delay.',
    more: { see: ['router:lookup', 'internet:cables', 'hall:spine'], read: [READ.routers, READ.internet] },
  },
  spine: {
    title: 'Spine switch',
    what: 'A large switch that connects the racks to each other. It talks to the leaf switches and the routers, never directly to servers.',
    connects: 'Every leaf connects to every spine. Any two racks are therefore the same short distance apart, and traffic is shared across all the spines. If one spine fails, the others carry on with less capacity.',
    inGame: 'Add spines to carry more traffic. This leaf and spine design is called a Clos fabric.',
    more: { see: ['switch:chip', 'hall:leaf', 'hall:router'], read: [READ.fabric, READ.teardown] },
  },
  ib: {
    title: 'InfiniBand switch',
    what: 'A switch for the GPU network. When GPUs train a model together, they must swap results many times a second, and the slowest link holds everyone up. InfiniBand is built for that: very fast, with very little delay.',
    connects: 'Each switch serves one "rail": the same numbered GPU ports in every server. The purple cables overhead are these links.',
    inGame: 'Built with a GPU pod. Watch its links in the NOC panel.',
    more: { see: ['ib:adder', 'team:rails', 'server:nics', 'hall:spine'], read: [READ.infiniband, READ.rails, READ.nccl] },
  },
  cdu: {
    title: 'CDU: coolant distribution unit',
    what: 'Pumps coolant to the GPU servers and takes the heat back out of it. Liquid carries far more heat than air, which is why racks this powerful need it.',
    connects: 'There are two separate loops. One runs through the cold plates on the GPUs; the other goes to the building\'s cooling. They meet here in a heat exchanger, where heat crosses but the liquids never mix.',
    inGame: 'Appears at the end of a row when its GPU racks use direct-to-chip cooling.',
    more: { see: ['cdu:exchanger', 'server:coolant', 'hall:chiller'], read: [READ.cdu, READ.liquid] },
  },
  crac: {
    title: 'CRAC: room air conditioner',
    what: 'Cools the room with its own refrigerant, like a very large home air conditioner. The name is short for computer room air conditioner.',
    connects: 'It pulls in warm air at the top and pushes cold air under the raised floor. The cold air comes up through perforated tiles in front of the racks.',
    inGame: 'Cools the racks near it. Too many racks and it is stretched thin.',
    more: { see: ['crac:compressors', 'hall:crah', 'hall:aisle'], read: [READ.crac, READ.cooling] },
  },
  crah: {
    title: 'CRAH: air handler',
    what: 'Cools air by blowing it over a coil of chilled water. It has no refrigerant of its own, so it needs a chiller somewhere else. The name is short for computer room air handler.',
    connects: 'The blue pipe overhead brings cold water in and the green pipe takes warmer water back to the chiller.',
    inGame: 'Stronger when it is piped to a chiller plant.',
    more: { see: ['crah:coil', 'hall:chiller', 'hall:aisle'], read: [READ.crah, READ.crac] },
  },
  chiller: {
    title: 'Chiller plant',
    what: 'Makes the cold water that the air handlers use. It moves heat out of the water and passes it outside.',
    connects: 'Cold water goes out to the CRAH units and comes back warmer, in a closed loop.',
    inGame: 'Boosts every CRAH connected to it by pipe. In a real building it usually stands outside or on the roof.',
    more: { see: ['chiller:compressors', 'hall:crah', 'hall:cdu'], read: [READ.chiller, READ.cooling] },
  },
  aisle: {
    title: 'Contained cold aisle',
    what: 'Glass doors and a roof around the aisle where the racks breathe in. They keep cold air in and hot air out, so the cooling machines do not waste work on air that never reaches a server.',
    connects: 'Cold air comes up through the floor tiles, and the only way out is through the servers. The next aisle over is where they all blow their hot air. That one is left open here, so you can compare.',
    inGame: 'Aisle containment is an upgrade under Infrastructure, from the Standard suite up. Each contained aisle adds 6% cooling.',
    more: { see: ['aisle:cold', 'aisle:hot', 'hall:crah'], read: [READ.contain, READ.hotCold] },
  },
  pdu: {
    title: 'PDU: power distribution',
    what: 'Takes the building\'s large power feed and splits it into smaller protected circuits. Each breaker can switch off one circuit without affecting the others.',
    connects: 'Power flows from the utility or generator, through battery backup, to this unit, then along the overhead busway to the strips in each rack.',
    inGame: 'Each PDU has a power limit. Overload it and the racks it feeds run hot and earn less.',
    more: { see: ['backup:ups', 'server:psus', 'gpu:power'], read: [READ.power] },
  },
}

/** Quick jumps along the bottom of the hall */
export const STATIONS: { id: TopicId; label: string }[] = [
  { id: 'gpu', label: 'GPU server' }, { id: 'server', label: 'Server' }, { id: 'leaf', label: 'Leaf switch' },
  { id: 'spine', label: 'Spine switch' }, { id: 'router', label: 'Router' }, { id: 'ib', label: 'InfiniBand' }, { id: 'cdu', label: 'Liquid cooling' }, { id: 'crah', label: 'Air cooling' }, { id: 'aisle', label: 'Containment' },
  { id: 'chiller', label: 'Chiller' }, { id: 'pdu', label: 'Power' },
]

export interface PartInfo {
  id: string
  name: string
  fact: string
  text: string
  /** What the model shows up close */
  look: string
  more?: More
}

export type ServerPart = 'lid' | 'gpus' | 'nvswitch' | 'coolant' | 'cpus' | 'memory' | 'nics' | 'ethernet' | 'drives' | 'psus' | 'fans'
export const SERVER_PARTS: (PartInfo & { id: ServerPart })[] = [
  { id: 'gpus', name: 'GPUs', fact: '8 × 700 W', text: 'The reason this server exists. Eight identical modules, each under its own copper cold plate. Together they can use more than half of the server\'s power.',
    look: 'Each copper plate has two fittings, for coolant in and out. The rows of grey blocks beside it are coils that steady the power.',
    more: { see: ['gpu:board', 'hall:cdu'], read: [READ.dgx, READ.gpuTour] } },
  { id: 'nvswitch', name: 'NVSwitch', fact: '4 chips', text: 'A small network inside the server. It lets every GPU send data to every other GPU at 900 GB/s, so the eight can work as one.',
    look: 'The thin upright fins are heatsinks. These four chips stay air-cooled here.',
    more: { see: ['gpu:die', 'hall:ib'], read: [READ.nvlink] } },
  { id: 'coolant', name: 'Coolant pipes', fact: '30 °C in', text: 'Cool liquid comes in through the blue pipes, runs across the GPUs, and leaves warmer through the red ones. Many servers like this use tall air heatsinks instead.',
    look: 'Two main pipes, called manifolds, feed a pair of hoses per GPU. The metal couplings at the back let the server be unplugged without draining it.',
    more: { see: ['hall:cdu', 'gpu:plate'], read: [READ.liquid] } },
  { id: 'cpus', name: 'CPUs', fact: '2 × 56 cores', text: 'The managers. They run the operating system, load data from the drives and hand work to the GPUs.',
    look: 'Copper pipes carry heat from each CPU up into a stack of flat fins. The small blue boards are drives that hold the operating system.',
    more: { see: ['hall:server', 'server:memory'], read: [READ.servers] } },
  { id: 'memory', name: 'System memory', fact: '32 sticks, 2 TB', text: 'Where the CPUs keep data that is about to go to the GPUs. It is separate from the much faster memory inside each GPU.',
    look: 'Each stick has a row of memory chips, gold contacts along the bottom edge, and a white latch at each end.',
    more: { see: ['gpu:hbm', 'server:cpus'], read: [READ.servers] } },
  { id: 'nics', name: 'GPU network cards', fact: '8 × 400 Gb/s', text: 'One InfiniBand link per GPU. This is how a GPU here works with GPUs in other racks.',
    look: 'Every card has its own heatsink and one metal cage at the back, where a fiber or copper cable plugs in.',
    more: { see: ['hall:ib', 'hall:leaf'], read: [READ.rails] } },
  { id: 'ethernet', name: 'Ethernet card', fact: 'The way in', text: 'Connects the server to the ordinary network. Questions from users arrive here and answers leave here. The GPU network next to it only carries GPU traffic.',
    look: 'It has two cages, so the server stays connected if one cable or switch fails.',
    more: { see: ['hall:leaf', 'server:cpus', 'node:network'], read: [READ.dgx, READ.switches] } },
  { id: 'drives', name: 'Drives', fact: '8 × 3.84 TB', text: 'Fast flash drives that hold a local copy of the training data, so the GPUs are not left waiting for the network.',
    look: 'Each drive sits in a carrier with a handle, so it can be pulled out from the front while the server runs.',
    more: { see: ['hall:storage'], read: [READ.servers] } },
  { id: 'psus', name: 'Power supplies', fact: '6 × 3.3 kW', text: 'They turn the hall\'s AC power into DC for the electronics. Four can run the server, so two can fail or be swapped while it stays on.',
    look: 'Behind the grille is a small fan. The blue tab releases the unit, and the copper bars in front carry the power to the GPUs.',
    more: { see: ['hall:pdu', 'gpu:power'], read: [READ.power] } },
  { id: 'fans', name: 'Fans', fact: 'Front to back', text: 'They pull cold air from the aisle. Even with liquid on the GPUs, the memory, drives and network cards still need air.',
    look: 'Curved blades push air straight through to the back. The wire rings keep fingers and cables out.',
    more: { see: ['hall:crah', 'hall:crac'], read: [READ.cooling] } },
  { id: 'lid', name: 'Case', fact: '8U, 356 mm tall', text: 'Steel box that slides into the rack on rails. A full server like this weighs about 130 kg, so it takes a lift to install.',
    look: 'The bars on the sides are slide rails. The holes near the back let warm air out.',
    more: { see: ['hall:gpu', 'hall:pdu'], read: [READ.racks] } },
]

export type GpuPart = 'plate' | 'die' | 'hbm' | 'interposer' | 'substrate' | 'power' | 'board'
export const GPU_PARTS: (PartInfo & { id: GpuPart })[] = [
  { id: 'plate', name: 'Cold plate', fact: 'Copper', text: 'Sits on the chip and takes its heat. Coolant runs between thin copper fins inside. Part of the lid is cut away here so you can see them.',
    look: '64 fins stand in the coolant to give it more copper to touch. The black line is a rubber seal, and the four springs press the plate down evenly.',
    more: { see: ['hall:cdu', 'server:coolant'], read: [READ.liquid] } },
  { id: 'die', name: 'GPU chip', fact: '80 billion transistors', text: 'One piece of silicon, 814 mm², where all the math happens. It is close to the largest chip that can be made in one piece.',
    look: 'The tiles are core blocks, in eight neighborhoods: green is working, dark is idle, and red is switched off. The strips between and around them move data.',
    more: { see: ['block:cores', 'gpu:hbm'], read: [READ.hopper, READ.gpuTour] } },
  { id: 'hbm', name: 'Memory stacks (HBM)', fact: '80 GB, 3.35 TB/s', text: 'High-bandwidth memory: thin memory chips stacked like floors of a building, right beside the GPU. There are six positions and five are used; the grey one is a blank that keeps the package flat.',
    look: 'Pull it apart to see eight memory layers per stack. The copper lines are vertical wires that run right through the silicon.',
    more: { see: ['gpu:interposer', 'server:memory'], read: [READ.hbm, READ.brrr] } },
  { id: 'interposer', name: 'Interposer', fact: 'Silicon', text: 'A thin sheet of silicon under the chip and memory, with thousands of tiny wires between them. A normal circuit board could not fit that many.',
    look: 'The fine stripes are the wires between each memory stack and the chip. The dots are solder bumps the chip sits on.',
    more: { see: ['gpu:hbm', 'gpu:substrate'], read: [READ.hbm] } },
  { id: 'substrate', name: 'Package base', fact: 'Fans out', text: 'Spreads the very fine connections above into larger ones the circuit board can use.',
    look: 'Underneath is a grid of solder balls that joins it to the board. The metal ring stops it bending as it heats up.',
    more: { see: ['gpu:board'], read: [READ.gpuTour] } },
  { id: 'power', name: 'Power stages', fact: '48 V down to about 1 V', text: 'The chip needs a very low voltage and hundreds of amps. These parts surround it because current that large can only travel a short distance without waste.',
    look: 'Each stage is a black switching chip and a grey coil. The tan specks are capacitors, which smooth out sudden changes.',
    more: { see: ['server:psus', 'hall:pdu'], read: [READ.power] } },
  { id: 'board', name: 'Module board', fact: 'Plugs in below', text: 'Carries everything and plugs into the server through connectors underneath: power, PCIe to the CPUs, and NVLink to the other GPUs.',
    look: 'Lines are copper wiring, gold dots are holes that join the layers, and the tiny blocks are resistors and capacitors.',
    more: { see: ['server:gpus', 'server:nvswitch'], read: [READ.nvlink, READ.hopper] } },
]

export type Flow = 'in' | 'memory' | 'out' | 'heat' | 'coolant' | 'instructions' | 'load' | 'sums' | 'tensor' | 'keep' | 'power' | 'air'
  | 'question' | 'answer' | 'ram' | 'drive' | 'store' | 'pcie' | 'back' | 'nvlink' | 'rails' | 'watch'
  | 'local' | 'uplink' | 'supply' | 'exhaust' | 'recirc' | 'bypass' | 'ducted' | 'facility' | 'refrigerant' | 'outside'
  | 'standby' | 'feedB' | 'lost' | 'rebuild' | 'flaky' | 'utility' | 'genset' | 'charge' | 'battery' | 'output'
  | 'packet' | 'forward' | 'traffic' | 'lookup' | 'queue' | 'fabric'
  | 'deal' | 'learn' | 'apply' | 'wait' | 'credit' | 'sum' | 'total'
export interface Step {
  title: string
  text: string
  /** The one number worth remembering, and where it comes from */
  stat: string
  part: string | null
  explode: number
  flows: Flow[]
  view: string
}
export const GPU_STEPS: Step[] = [
  { title: 'One GPU module', text: 'This is one of the eight GPUs from the server. It is about the size of your hand. Almost everything you see is there to feed, power or cool the one chip in the middle.', stat: '700 W: about as much heat as a small space heater', part: null, explode: 0, flows: ['coolant'], view: 'whole' },
  { title: 'Take it apart', text: 'The layers lift away in the order they are built: board, package base, interposer, then the chip with its memory, and the cold plate on top. Drag the slider to move them yourself.', stat: 'Click any layer to see what it does', part: null, explode: 1, flows: [], view: 'side' },
  { title: 'Work arrives', text: 'The CPU sends instructions and data up through the connectors under the board. They pass through the package and into the chip.', stat: 'PCIe carries 128 GB/s in total, both ways together', part: 'board', explode: 1, flows: ['in'], view: 'side' },
  { title: 'Memory feeds the chip', text: 'The AI model itself sits in the memory stacks. The chip reads it across the interposer, over and over. For many AI jobs this is the real speed limit, not the math.', stat: '3.35 TB/s: it can read all 80 GB about 40 times a second', part: 'hbm', explode: 0.35, flows: ['memory'], view: 'die' },
  { title: 'Thousands of small cores', text: 'A CPU has a few dozen clever cores. A GPU has 16,896 simple ones, in 132 blocks, all doing the same kind of multiply and add at once. AI is mostly that one sum, repeated. Green blocks are busy, dark ones are waiting. Change the load to see it.', stat: '144 blocks are made and 132 are switched on (the red ones are off), so a chip with a few flaws can still be used', part: 'die', explode: 0.15, flows: ['memory'], view: 'top' },
  { title: 'Results go to the other GPUs', text: 'Big models are split across many GPUs. After each step they swap results over NVLink, then start the next one together.', stat: 'NVLink carries 900 GB/s, about 7 times PCIe', part: 'board', explode: 1, flows: ['out'], view: 'side' },
  { title: 'Heat leaves', text: 'Nearly all the power turns into heat. The cold plate passes it to the coolant. Set the load to 100%, then turn the coolant down and watch the chip slow itself to stay safe.', stat: 'The temperatures here come from a simple model, not a measurement', part: 'plate', explode: 0.45, flows: ['heat', 'coolant'], view: 'whole' },
]

/** What the colored areas of the chip are; colors come from the model */
export const CHIP_KEY = [
  { color: 'busy', name: 'Core blocks', text: '132 in use, doing the math' },
  { color: 'cache', name: 'Shared cache', text: '50 MB every block can reach' },
  { color: 'memory', name: 'Memory controllers', text: 'fetch from the HBM stacks' },
  { color: 'nvlink', name: 'NVLink', text: '18 links to other GPUs' },
  { color: 'pcie', name: 'PCIe', text: 'the way in from the CPUs' },
] as const

export type BlockPart = 'fetch' | 'scheduler' | 'registers' | 'cores' | 'tensor' | 'precise' | 'loadstore' | 'l1' | 'texture'
export const BLOCK_PARTS: (PartInfo & { id: BlockPart })[] = [
  { id: 'cores', name: 'Cores', fact: '4 × 32', text: 'Each one multiplies two numbers and adds a third, once per turn. All 32 in a quarter do the same sum at the same moment, on different numbers.',
    look: 'Bright green tiles are working this turn. A whole quarter lights up or goes dark together, never one core alone.',
    more: { see: ['block:tensor', 'server:cpus'], read: [READ.lecture, READ.gpuTour] } },
  { id: 'tensor', name: 'Tensor cores', fact: '4', text: 'Built for one job: multiplying whole grids of numbers. With 16-bit numbers, one tensor core does 512 multiply-adds per turn. The 32 ordinary cores beside it do 32.',
    look: 'Shown as an 8 by 8 grid to suggest the idea. The real arrangement is not public.',
    more: { see: ['block:cores', 'gpu:hbm'], read: [READ.hopper, READ.lecture] } },
  { id: 'scheduler', name: 'Schedulers', fact: '4 × 16 groups', text: 'Threads travel in groups of 32. Every turn, each scheduler picks one group that has its data ready and runs it. The rest wait without costing anything.',
    look: 'Each lamp is one group: green is running, blue is ready, amber is waiting for data.',
    more: { see: ['block:registers'], read: [READ.lecture] } },
  { id: 'registers', name: 'Registers', fact: '256 KB', text: 'The fastest storage on the chip, right beside the cores. It holds the numbers of every waiting group, so switching between groups takes no time.',
    look: 'Each quarter has 64 KB, drawn as a row of small cells.',
    more: { see: ['block:l1', 'gpu:hbm'], read: [READ.hopper] } },
  { id: 'l1', name: 'Shared memory', fact: '256 KB', text: 'A small store that all four quarters can use. Data comes here from the GPU\'s memory stacks, and threads leave results here for each other.',
    look: 'It works partly as a cache and partly as space a program manages itself.',
    more: { see: ['gpu:hbm', 'block:loadstore'], read: [READ.hopper, READ.brrr] } },
  { id: 'loadstore', name: 'Load and store units', fact: 'Moves data', text: 'They fetch numbers into the registers and write results back. A trip to the memory stacks can take hundreds of turns, which is why there are so many groups to switch between.',
    look: 'One column in each quarter. The number drawn is only an example.',
    more: { see: ['block:l1', 'block:scheduler'], read: [READ.brrr] } },
  { id: 'fetch', name: 'Instruction cache', fact: 'The program', text: 'Keeps the next steps of the program close by, so the schedulers never wait for them.',
    look: 'One strip feeds all four quarters.',
    more: { see: ['block:scheduler'], read: [READ.lecture] } },
  { id: 'precise', name: 'High-precision cores', fact: '4 × 16', text: 'They work with 64-bit numbers, for science such as weather models. AI training rarely uses them.',
    look: 'Half as many as the ordinary cores.',
    more: { see: ['block:cores'], read: [READ.hopper] } },
  { id: 'texture', name: 'Texture units', fact: '4', text: 'They look up colors from images, a job left over from drawing games. This is a reminder of where GPUs came from.',
    look: 'They read through the same shared memory.',
    more: { see: ['block:l1'], read: [READ.gpuTour] } },
]

export const BLOCK_STEPS: Step[] = [
  { title: 'One core block', text: 'This is one of the 132 blocks on the chip. NVIDIA calls it a streaming multiprocessor, or SM. It has four matching quarters that share one memory along the front.', stat: '128 cores and 4 tensor cores in each block', part: null, explode: 0, flows: [], view: 'whole' },
  { title: 'An instruction arrives', text: 'A CPU core follows its own list of instructions. Here one instruction is sent to 32 threads at once. That is why a GPU can fit so many cores: they share the parts that decide what to do.', stat: 'One instruction, 32 results', part: 'scheduler', explode: 0.5, flows: ['instructions'], view: 'side' },
  { title: 'Numbers are fetched', text: 'The numbers come from the memory stacks into the shared memory, then into the registers beside the cores. Each hop closer is smaller and much faster.', stat: '80 GB in the stacks, 50 MB in the shared cache, 256 KB here', part: 'registers', explode: 0.25, flows: ['load'], view: 'whole' },
  { title: '32 cores, one sum', text: 'All 32 cores in a quarter do the same thing at the same moment: multiply two numbers and add a third. Each has its own numbers.', stat: 'All the ordinary cores together reach about 60 trillion operations a second', part: 'cores', explode: 0, flows: ['sums'], view: 'quarter' },
  { title: 'Whole grids at once', text: 'AI models are huge grids of numbers multiplied together. A tensor core takes in two small grids and does all the sums together. Try one by hand below.', stat: '512 multiply-adds per turn in one tensor core, against 32 in the cores beside it', part: 'tensor', explode: 0, flows: ['tensor'], view: 'tensor' },
  { title: 'Waiting, hidden', text: 'Fetching data is slow. So when one group has to wait, the scheduler runs another. Turn the groups down and watch the cores go dark. Turn them up and the waiting disappears.', stat: 'Up to 64 groups, or 2,048 threads, live in one block', part: 'scheduler', explode: 0, flows: ['sums'], view: 'groups' },
]

export const MACHINES: Record<Machine, { label: string; /** What it is, in a few words */ is: string; parts: PartInfo[] }> = {
  internet: { label: 'Internet route', is: 'From a home to the data center', parts: INTERNET_PARTS },
  team: { label: 'GPU team', is: 'Four servers with eight GPUs each, working as one', parts: TEAM_PARTS },
  server: { label: 'GPU server', is: 'Eight GPUs and an ordinary server in one box', parts: SERVER_PARTS },
  gpu: { label: 'GPU', is: 'The chip that does the math for AI, on its own board', parts: GPU_PARTS },
  block: { label: 'Core block', is: 'One of the 132 small engines inside the chip', parts: BLOCK_PARTS },
  node: { label: 'Server', is: 'An ordinary computer for websites and databases', parts: NODE_PARTS },
  switch: { label: 'Switch', is: 'Joins the machines inside the building', parts: SWITCH_PARTS },
  ib: { label: 'InfiniBand switch', is: 'Joins GPUs in different servers, and sends only when there is room', parts: IB_PARTS },
  router: { label: 'Router', is: 'Where the building meets the internet', parts: ROUTER_PARTS },
  rack: { label: 'Server rack', is: 'Fourteen servers and the switch that joins them', parts: RACK_PARTS },
  aisle: { label: 'Aisle containment', is: 'Rows of racks, and the air between them', parts: AISLE_PARTS },
  crah: { label: 'Air handler', is: 'Cools the air in the hall with cold water', parts: CRAH_PARTS },
  crac: { label: 'Air conditioner', is: 'Cools the air in the hall by itself', parts: CRAC_PARTS },
  cdu: { label: 'Coolant unit', is: 'Hands heat from the servers to the building', parts: CDU_PARTS },
  chiller: { label: 'Chiller', is: 'Makes the cold water, outside the hall', parts: CHILLER_PARTS },
  backup: { label: 'Backup power', is: 'Keeps the hall running when the grid fails', parts: BACKUP_PARTS },
}
/** The part a place names, without which machine it is in */
export function partName(place: Place): string | null {
  const [level, id] = place.split(':')
  if (level === 'hall') return TOPICS[id as TopicId]?.title ?? null
  return MACHINES[level as Machine].parts.find((p) => p.id === id)?.name ?? null
}
/** What a jump is called, or null if there is nothing there */
export function placeName(place: Place): string | null {
  const name = partName(place)
  const level = place.split(':')[0]
  return name && level !== 'hall' ? `${MACHINES[level as Machine].label}: ${name}` : name
}

// Everything the Learning Hall says. Hardware figures are the published ones for NVIDIA's
// H100 SXM and DGX H100, the class of machine the game's GPU server is modeled on.
import type { UnitKind } from '@/game3d/DataCenter3D'
import type { WallKind } from '@/game3d/layout'

export type TopicId = 'rack' | 'gpu_rack' | UnitKind | WallKind
export interface Topic {
  title: string
  /** What it is for */
  what: string
  /** How it connects to the things around it */
  connects: string
  /** How it shows up in the game */
  inGame: string
}

export const TOPICS: Partial<Record<TopicId, Topic>> = {
  rack: {
    title: 'Server rack',
    what: 'A standard steel frame that holds equipment in a stack. Height is counted in rack units (U): 1U is 44 mm, and a full rack is about 42U. Everything slides in on rails, so a broken server can be swapped without touching its neighbors.',
    connects: 'Cold air enters the front and hot air leaves the back. Power strips run up the rear, on two separate feeds so one can fail. The switch at the top links every server in the rack to the rest of the hall.',
    inGame: 'A cabinet holds four servers and one leaf switch. Rows face each other so they share cold air.',
  },
  gpu_rack: {
    title: 'GPU rack',
    what: 'A rack filled with GPU servers. One of these servers can use about 10 kW, as much as eight average US homes, so the rack draws several times what a normal one does.',
    connects: 'It has two networks: the normal one through the leaf switch, and a much faster InfiniBand network just for GPUs to talk to each other. Coolant hoses at the back carry most of the heat away.',
    inGame: 'You get these by building a GPU pod. They need liquid cooling and earn far more than normal racks.',
  },
  server: {
    title: 'Server',
    what: 'A computer built to run all day in a rack: one or two CPUs, memory, drives, fans and two power supplies. It runs websites, databases and apps, with no screen or keyboard.',
    connects: 'Two power cords at the back, one to each feed. Network cables run to the leaf switch at the top of the rack, and from there it can reach every other server.',
    inGame: 'Servers earn your revenue. They also make the heat you have to remove.',
  },
  storage: {
    title: 'Storage server',
    what: 'A server whose front is mostly drive bays. It keeps the files and databases that the other servers read and write.',
    connects: 'It connects exactly like any other server. Others reach its drives over the network, so a file does not have to live on the machine that uses it.',
    inGame: 'Part of a normal server slot. The storage-dense server type leans toward these.',
  },
  gpu: {
    title: 'GPU server',
    what: 'Eight GPUs and two CPUs in one 8U box, used to train and run AI models. The CPUs prepare the work; the GPUs do the math.',
    connects: 'The eight GPUs talk to each other inside the box over NVLink. To reach GPUs in other servers, each one has its own 400 Gb/s port on the InfiniBand network.',
    inGame: 'Four of these fill a high-density rack.',
  },
  leaf: {
    title: 'Leaf switch',
    what: 'The network switch at the top of the rack, also called top-of-rack. It passes data between the servers below it and the rest of the hall.',
    connects: 'Short copper cables go down to the servers. Yellow fiber goes up and over to every spine switch, so there is always more than one way out.',
    inGame: 'Without a leaf switch, a rack has no fiber to the spines.',
  },
  spine: {
    title: 'Spine switch',
    what: 'A large switch that connects the racks to each other. It only talks to leaf switches, never directly to servers.',
    connects: 'Every leaf connects to every spine. Any two racks are therefore the same short distance apart, and traffic is shared across all the spines. If one spine fails, the others carry on with less capacity.',
    inGame: 'Add spines to carry more traffic. This leaf and spine design is called a Clos fabric.',
  },
  ib: {
    title: 'InfiniBand switch',
    what: 'A switch for the GPU network. When GPUs train a model together, they must swap results many times a second, and the slowest link holds everyone up. InfiniBand is built for that: very fast, with very little delay.',
    connects: 'Each switch serves one "rail": the same numbered GPU ports in every server. The purple cables overhead are these links.',
    inGame: 'Built with a GPU pod. Watch its links in the NOC panel.',
  },
  cdu: {
    title: 'CDU: coolant distribution unit',
    what: 'Pumps coolant to the GPU servers and takes the heat back out of it. Liquid carries far more heat than air, which is why racks this powerful need it.',
    connects: 'There are two separate loops. One runs through the cold plates on the GPUs; the other goes to the building\'s cooling. They meet here in a heat exchanger, where heat crosses but the liquids never mix.',
    inGame: 'Appears at the end of a row when its GPU racks use direct-to-chip cooling.',
  },
  crac: {
    title: 'CRAC: room air conditioner',
    what: 'Cools the room with its own refrigerant, like a very large home air conditioner. The name is short for computer room air conditioner.',
    connects: 'It pulls in warm air at the top and pushes cold air under the raised floor. The cold air comes up through perforated tiles in front of the racks.',
    inGame: 'Cools the racks near it. Too many racks and it is stretched thin.',
  },
  crah: {
    title: 'CRAH: air handler',
    what: 'Cools air by blowing it over a coil of chilled water. It has no refrigerant of its own, so it needs a chiller somewhere else. The name is short for computer room air handler.',
    connects: 'The blue pipe overhead brings cold water in and the green pipe takes warmer water back to the chiller.',
    inGame: 'Stronger when it is piped to a chiller plant.',
  },
  chiller: {
    title: 'Chiller plant',
    what: 'Makes the cold water that the air handlers use. It moves heat out of the water and passes it outside.',
    connects: 'Cold water goes out to the CRAH units and comes back warmer, in a closed loop.',
    inGame: 'Boosts every CRAH connected to it by pipe. In a real building it usually stands outside or on the roof.',
  },
  pdu: {
    title: 'PDU: power distribution',
    what: 'Takes the building\'s large power feed and splits it into smaller protected circuits. Each breaker can switch off one circuit without affecting the others.',
    connects: 'Power flows from the utility or generator, through battery backup, to this unit, then along the overhead busway to the strips in each rack.',
    inGame: 'Each PDU has a power limit. Overload it and the racks it feeds run hot and earn less.',
  },
}

/** Quick jumps along the bottom of the hall */
export const STATIONS: { id: TopicId; label: string }[] = [
  { id: 'gpu', label: 'GPU server' }, { id: 'server', label: 'Server' }, { id: 'leaf', label: 'Leaf switch' },
  { id: 'spine', label: 'Spine switch' }, { id: 'ib', label: 'InfiniBand' }, { id: 'cdu', label: 'Liquid cooling' }, { id: 'crah', label: 'Air cooling' },
  { id: 'chiller', label: 'Chiller' }, { id: 'pdu', label: 'Power' },
]

export interface PartInfo { id: string; name: string; fact: string; text: string }

export type ServerPart = 'lid' | 'gpus' | 'nvswitch' | 'coolant' | 'cpus' | 'memory' | 'nics' | 'drives' | 'psus' | 'fans'
export const SERVER_PARTS: (PartInfo & { id: ServerPart })[] = [
  { id: 'gpus', name: 'GPUs', fact: '8 × 700 W', text: 'The reason this server exists. Eight identical modules, each under its own copper cold plate. Together they can use more than half of the server\'s power.' },
  { id: 'nvswitch', name: 'NVSwitch', fact: '4 chips', text: 'A small network inside the server. It lets every GPU send data to every other GPU at 900 GB/s, so the eight can work as one.' },
  { id: 'coolant', name: 'Coolant pipes', fact: '30 °C in', text: 'Cool liquid comes in through the blue pipes, runs across the GPUs, and leaves warmer through the red ones. Many servers like this use tall air heatsinks instead.' },
  { id: 'cpus', name: 'CPUs', fact: '2 × 56 cores', text: 'The managers. They run the operating system, load data from the drives and hand work to the GPUs.' },
  { id: 'memory', name: 'System memory', fact: '32 sticks, 2 TB', text: 'Where the CPUs keep data that is about to go to the GPUs. It is separate from the much faster memory inside each GPU.' },
  { id: 'nics', name: 'Network cards', fact: '8 × 400 Gb/s', text: 'One InfiniBand link per GPU. This is how a GPU here works with GPUs in other racks.' },
  { id: 'drives', name: 'Drives', fact: '8 × 3.84 TB', text: 'Fast flash drives that hold a local copy of the training data, so the GPUs are not left waiting for the network.' },
  { id: 'psus', name: 'Power supplies', fact: '6 × 3.3 kW', text: 'They turn the hall\'s AC power into DC for the electronics. Four can run the server, so two can fail or be swapped while it stays on.' },
  { id: 'fans', name: 'Fans', fact: 'Front to back', text: 'They pull cold air from the aisle. Even with liquid on the GPUs, the memory, drives and network cards still need air.' },
  { id: 'lid', name: 'Case', fact: '8U, 356 mm tall', text: 'Steel box that slides into the rack on rails. A full server like this weighs about 130 kg, so it takes a lift to install.' },
]

export type GpuPart = 'plate' | 'die' | 'hbm' | 'interposer' | 'substrate' | 'power' | 'board'
export const GPU_PARTS: (PartInfo & { id: GpuPart })[] = [
  { id: 'plate', name: 'Cold plate', fact: 'Copper', text: 'Sits on the chip and takes its heat. Coolant runs between thin copper fins inside, shown here with part of the lid cut away.' },
  { id: 'die', name: 'GPU chip', fact: '80 billion transistors', text: 'One piece of silicon, 814 mm², where all the math happens. It is close to the largest chip that can be made in one piece.' },
  { id: 'hbm', name: 'Memory stacks (HBM)', fact: '80 GB, 3.35 TB/s', text: 'High-bandwidth memory: thin memory chips stacked like floors of a building, right beside the GPU. There are six positions and five are used; the grey one is a blank that keeps the package flat.' },
  { id: 'interposer', name: 'Interposer', fact: 'Silicon', text: 'A thin sheet of silicon under the chip and memory, with thousands of tiny wires between them. A normal circuit board could not fit that many.' },
  { id: 'substrate', name: 'Package base', fact: 'Fans out', text: 'Spreads the very fine connections above into larger ones the circuit board can use.' },
  { id: 'power', name: 'Power stages', fact: '48 V down to about 1 V', text: 'The chip needs a very low voltage and hundreds of amps. These parts surround it because current that large can only travel a short distance without waste.' },
  { id: 'board', name: 'Module board', fact: 'Plugs in below', text: 'Carries everything and plugs into the server through connectors underneath: power, PCIe to the CPUs, and NVLink to the other GPUs.' },
]

export type Flow = 'in' | 'memory' | 'out' | 'heat' | 'coolant'
export interface GpuStep {
  title: string
  text: string
  /** The one number worth remembering, and where it comes from */
  stat: string
  part: GpuPart | null
  explode: number
  flows: Flow[]
  view: 'whole' | 'side' | 'die' | 'top'
}
export const GPU_STEPS: GpuStep[] = [
  { title: 'One GPU module', text: 'This is one of the eight GPUs from the server. It is about the size of your hand. Almost everything you see is there to feed, power or cool the one chip in the middle.', stat: '700 W: about as much heat as a small space heater', part: null, explode: 0, flows: ['coolant'], view: 'whole' },
  { title: 'Take it apart', text: 'The layers lift away in the order they are built: board, package base, interposer, then the chip with its memory, and the cold plate on top. Drag the slider to move them yourself.', stat: 'Click any layer to see what it does', part: null, explode: 1, flows: [], view: 'side' },
  { title: 'Work arrives', text: 'The CPU sends instructions and data up through the connectors under the board. They pass through the package and into the chip.', stat: 'PCIe carries 128 GB/s in total, both ways together', part: 'board', explode: 1, flows: ['in'], view: 'side' },
  { title: 'Memory feeds the chip', text: 'The AI model itself sits in the memory stacks. The chip reads it across the interposer, over and over. For many AI jobs this is the real speed limit, not the math.', stat: '3.35 TB/s: it can read all 80 GB about 40 times a second', part: 'hbm', explode: 0.35, flows: ['memory'], view: 'die' },
  { title: 'Thousands of small cores', text: 'A CPU has a few dozen clever cores. A GPU has 16,896 simple ones, in 132 blocks, all doing the same kind of multiply and add at once. AI is mostly that one sum, repeated. Green blocks are busy, dark ones are waiting. Change the load to see it.', stat: '144 blocks are made and 132 are switched on (the red ones are off), so a chip with a few flaws can still be used', part: 'die', explode: 0.15, flows: ['memory'], view: 'top' },
  { title: 'Results go to the other GPUs', text: 'Big models are split across many GPUs. After each step they swap results over NVLink, then start the next one together.', stat: 'NVLink carries 900 GB/s, about 7 times PCIe', part: 'board', explode: 1, flows: ['out'], view: 'side' },
  { title: 'Heat leaves', text: 'Nearly all the power turns into heat. The cold plate passes it to the coolant. Set the load to 100%, then turn the coolant down and watch the chip slow itself to stay safe.', stat: 'The temperatures here come from a simple model, not a measurement', part: 'plate', explode: 0.45, flows: ['heat', 'coolant'], view: 'whole' },
]

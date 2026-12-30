// Walkthroughs: one real job followed from end to end. Each scene says where we are, which parts
// are working, and who is talking to whom. The player in LearningHall.tsx does the rest.
import type { StaffRole } from '@/stores/types'
import type { Flow, Machine, Place } from './content'
import { INCIDENTS } from './incidents'
import { READ } from './reading'
import { KEY } from './round'
import type { Reading } from './reading'

/** What has gone wrong in the hall itself. Ids are the ones in hall.ts */
export interface Trouble {
  /** Rack or machine to look at, from a few steps to the side or from the hot aisle */
  watch: string
  from?: 'front' | 'rear'
  /** Racks without power, or every one of them */
  dark?: string[] | 'all'
  /** Cooling machines and spine switches that have stopped */
  down?: string[]
  /** Racks with an amber fault light, and racks with overheated air behind them */
  faults?: string[]
  hot?: string[]
  /** InfiniBand links that keep dropping */
  flapping?: string[]
  /** Rack on fire, and whether the gas goes off */
  fire?: string
  gas?: boolean
  /** Who comes, and what they are doing at `watch` */
  who?: { name: string; role: StaffRole; what: string }
}
/** A number that moves while the scene plays */
export interface Gauge {
  label: string
  from: number
  to: number
  unit?: string
  digits?: number
  /** Turns orange past one of these */
  above?: number
  below?: number
}

export interface Scene {
  /** Which machine is on screen, or the hall and what to stand in front of */
  at: Machine | `hall:${string}`
  title: string
  text: string
  /** Parts at work, lit while the others dim */
  active: string[]
  /** From, to, and how or what */
  links: [Place, Place, string][]
  explode?: number
  flows?: Flow[]
  hidden?: string[]
  /** A named view of the machine; without one the camera frames the working parts */
  view?: string
  /** 0 to 1: how hard the machine is working */
  speed?: number
  /** What the colors mean, as a color and its meaning */
  key?: [string, string][]
  /** The real thing inside what is on screen, for a closer look */
  closer?: Place
  /** What the person using it sees at this moment */
  screen?: string
  /** Incidents: what is broken in the machine on screen */
  faults?: string[]
  /** Incidents: time since it started, in words */
  clock?: string
  gauges?: Gauge[]
  trouble?: Trouble
}
export interface Journey {
  id: string
  title: string
  blurb: string
  /** Machines (`gpu`) and hall cards (`hall:cdu`) that offer this walkthrough */
  about: string[]
  /** What the person asked for, shown with each scene's `screen` */
  asks?: string
  scenes: Scene[]
  read: Reading[]
  /** Incidents: what people notice first, and where the game has the same thing */
  signs?: string[]
  inGame?: string
}

const TOP = ['lid', 'coolant', 'fans']
const UPPER = ['lid', 'coolant', 'gpus', 'nvswitch', 'psus', 'fans']

export const JOURNEYS: Journey[] = [
  {
    id: 'ask', title: 'An AI answers a question', blurb: 'From the question arriving to the words coming back, through every part that touches it.',
    about: ['server', 'gpu', 'block', 'hall:gpu', 'hall:gpu_rack'], asks: 'Why is the sky blue?', read: [READ.transformer, READ.llm],
    scenes: [
      { at: 'server', title: 'Before any question: load the model', active: ['drives', 'cpus', 'memory', 'gpus'], flows: ['drive', 'ram', 'pcie'], hidden: TOP, explode: 1, view: 'whole', speed: 0.2,
        text: 'An AI model is a huge list of numbers, called weights. They are read from the drives once and copied into the memory of the GPUs, where they stay. A model with 70 billion of them needs about 140 GB, more than one of these GPUs can hold, so it is split across several.',
        links: [['server:drives', 'server:cpus', 'reads the model'], ['server:cpus', 'server:gpus', 'copies it over PCIe']], screen: '' },
      { at: 'router', title: 'The question comes in', active: ['optics', 'lookup', 'fabric', 'cards'], flows: ['packet', 'fabric', 'forward'], explode: 1, view: 'whole',
        text: 'Someone presses Enter. The question crosses the internet as a few small packets and reaches the building\'s router, which reads the address and picks the way in.',
        links: [['router:optics', 'router:lookup', 'where does this go?'], ['router:lookup', 'router:cards', 'across the fabric']], screen: '' },
      { at: 'hall:leaf', title: 'Through the network to the rack', active: [],
        text: 'It passes through a spine switch, then the leaf switch at the top of the right rack. Together the hops inside the building take a tiny fraction of a millisecond.',
        links: [['hall:spine', 'hall:leaf', 'fiber'], ['hall:leaf', 'hall:gpu', 'cable to the server']], screen: '' },
      { at: 'server', title: 'The CPU takes the question', active: ['ethernet', 'cpus', 'memory'], flows: ['question', 'ram'], hidden: UPPER, explode: 0.3, speed: 0.2,
        text: 'The Ethernet card puts the packets into memory and a CPU picks them up. It checks the request and cuts the text into tokens. A token is a word or part of one, about four letters on average. Each becomes a number.',
        links: [['server:ethernet', 'server:memory', 'the question'], ['server:cpus', 'server:memory', 'text into tokens']], screen: '' },
      { at: 'server', title: 'The CPU hands over to the GPUs', active: ['cpus', 'gpus'], flows: ['pcie'], hidden: TOP, explode: 1, view: 'whole', speed: 0.4,
        text: 'The CPU sends the tokens to the GPUs, with the program to run on them. It is a tiny amount of data. The heavy part, the model, is already there.',
        links: [['server:cpus', 'server:gpus', 'tokens and instructions, over PCIe']], screen: '' },
      { at: 'gpu', title: 'Into the chip', active: ['board', 'die'], flows: ['in'], hidden: ['plate'], explode: 0.8, view: 'side', speed: 0.3,
        text: 'The tokens come up through the connectors under the board, through the package, and into the chip. A unit on the chip shares the work out among the 132 core blocks.',
        links: [['gpu:board', 'gpu:die', 'work arrives']], screen: '' },
      { at: 'gpu', title: 'The model streams out of memory', active: ['hbm', 'interposer', 'die'], flows: ['memory'], hidden: ['plate'], explode: 0.35, view: 'die', speed: 1,
        text: 'The model works in layers, one after another. For each layer, the chip pulls that layer\'s weights out of the memory stacks.',
        links: [['gpu:hbm', 'gpu:die', 'weights, at 3.35 TB/s']], screen: '' },
      { at: 'block', title: 'Every block gets its instruction', active: ['fetch', 'scheduler', 'l1', 'loadstore', 'registers'], flows: ['instructions', 'load'], explode: 0.25, view: 'whole', speed: 0.75,
        text: 'Inside each block, the schedulers pick groups of threads that are ready. The numbers they need move from shared memory into the registers, right beside the cores.',
        links: [['block:fetch', 'block:scheduler', 'what to do'], ['block:l1', 'block:registers', 'the numbers to do it with']], screen: '' },
      { at: 'block', title: 'The tensor cores do the math', active: ['registers', 'tensor'], flows: ['tensor'], explode: 0, view: 'tensor', speed: 0.75,
        text: 'This is where the thinking happens, and it is only multiplying and adding. Grids of tokens are multiplied by grids of weights. That is how the model works out how much "sky" has to do with "blue".',
        links: [['block:registers', 'block:tensor', 'two grids in, one grid out']], screen: '' },
      { at: 'server', title: 'The GPUs compare notes', active: ['gpus', 'nvswitch'], flows: ['nvlink'], hidden: TOP, explode: 0.6, speed: 1,
        text: 'Each GPU has only a part of the model, so it only has a part of the result. After each piece of a layer, they swap parts over NVLink. Then they all move on together.',
        links: [['server:gpus', 'server:nvswitch', 'my part'], ['server:nvswitch', 'server:gpus', 'everyone else\'s parts']], screen: '' },
      { at: 'gpu', title: 'Out comes one token', active: ['die', 'hbm'], flows: ['keep'], hidden: ['plate'], explode: 0.35, view: 'die', speed: 0.9,
        text: 'After the last layer, the model has a score for every token it knows, and one is picked. The GPU also saves its notes about the conversation so far, so it does not have to read it all again. These notes are called the KV cache.',
        links: [['gpu:die', 'gpu:hbm', 'saves its notes']], screen: 'Sunlight' },
      { at: 'gpu', title: 'Now do it all again', active: ['hbm', 'die'], flows: ['memory', 'keep'], hidden: ['plate'], explode: 0.15, view: 'top', speed: 0.45,
        text: 'That new token goes back in, and the whole model runs again to get the next one. Reading the question happened in one go. Writing happens one token at a time, so now the chip mostly waits for its memory. That is why many of the blocks are dark.',
        links: [['gpu:hbm', 'gpu:die', 'the whole model, once per token'], ['gpu:die', 'gpu:hbm', 'updated notes']], screen: 'Sunlight is made of many' },
      { at: 'server', title: 'Back to the CPU, then out', active: ['gpus', 'cpus', 'ethernet'], flows: ['back', 'answer'], hidden: TOP, explode: 1, view: 'whole', speed: 0.6,
        text: 'Each token goes back to the CPU, which turns the number into text and sends it straight out. It does not wait for the rest. That is why AI answers appear a few words at a time.',
        links: [['server:gpus', 'server:cpus', 'a token'], ['server:cpus', 'server:ethernet', 'a few letters of text']], screen: 'Sunlight is made of many colors, and air scatters' },
      { at: 'hall:gpu', title: 'The answer goes home', active: [],
        text: 'The words leave the way the question came: leaf, spine, router, internet. Meanwhile the same GPUs are answering many other people, mixed together in one batch.',
        links: [['hall:gpu', 'hall:leaf', 'the answer'], ['hall:leaf', 'hall:spine', 'towards the internet']], screen: 'Sunlight is made of many colors, and air scatters blue the most.' },
    ],
  },
  {
    id: 'train', title: 'GPUs learn together', blurb: 'One round of training, seen from above: 32 GPUs, one model.', about: ['team', 'server', 'gpu', 'hall:ib', 'hall:gpu', 'hall:gpu_rack'], read: [READ.nccl, READ.rails, READ.brrr],
    scenes: [
      { at: 'team', title: 'Many GPUs, one model', active: ['gpus', 'servers'], view: 'whole', key: [KEY.model],
        text: 'Here are four servers with eight GPUs each, opened out flat. Training one model on a single GPU could take years, so they share the work. All 32 start with the same copy of the model. The blue tiles show it.',
        links: [['team:servers', 'team:gpus', 'eight in each']] },
      { at: 'team', title: 'Everyone reads something different', active: ['host', 'examples', 'gpus'], flows: ['deal'], view: 'whole', speed: 0.6, key: [KEY.model, KEY.examples],
        text: 'The CPUs in each server read examples from the drives and deal them out. No two GPUs get the same ones.',
        links: [['team:host', 'team:gpus', 'a different share each']], closer: 'server:drives' },
      { at: 'team', title: 'Each one learns on its own', active: ['examples', 'gpus'], flows: ['learn'], view: 'whole', speed: 0.3, key: [KEY.own],
        text: 'Every GPU tries the model on its examples, checks its guesses, and works out how the model should change. The growing bars are those corrections. Their colors differ because each GPU has seen something different.',
        links: [['team:examples', 'team:gpus', 'something to learn from'], ['team:gpus', 'team:gpus', 'corrections, called the gradient']], closer: 'gpu:die' },
      { at: 'team', title: 'First, add up inside the server', active: ['gpus', 'nvswitch'], flows: ['nvlink'], view: 'whole', speed: 0.6, key: [KEY.own, KEY.server],
        text: 'Now they have to agree. The eight GPUs in a server combine their corrections over NVLink, the fastest link they have. Watch eight colors become one in each server.',
        links: [['team:gpus', 'team:nvswitch', 'my corrections'], ['team:nvswitch', 'team:gpus', 'our server\'s total']], closer: 'server:nvswitch' },
      { at: 'team', title: 'Then, add up between servers', active: ['gpus', 'rails'], flows: ['rails'], view: 'whole', speed: 0.8, key: [KEY.server, KEY.everyone],
        text: 'Four servers still have four different totals. Each GPU sends its part over InfiniBand to the GPUs with the same number in the other servers. Every number has a switch of its own, called a rail. Now all 32 hold the same total.',
        links: [['team:gpus', 'team:rails', 'our server\'s total'], ['team:rails', 'team:gpus', 'everyone\'s total']], closer: 'server:nics' },
      { at: 'team', title: 'Everyone makes the same change', active: ['gpus'], flows: ['apply'], view: 'whole', speed: 0.3, key: [KEY.everyone, KEY.model],
        text: 'Each GPU applies the total to its own copy of the model. They started the same and changed the same way, so the copies still match. The model is now slightly better. That is one round.',
        links: [['team:gpus', 'team:gpus', 'corrections go into the model']], closer: 'gpu:hbm' },
      { at: 'team', title: 'Go again, at the pace of the slowest', active: ['gpus', 'examples'], flows: ['wait'], view: 'whole', speed: 0.3, key: [KEY.slow, ['#ffb02e', 'Light in front: done, and waiting']],
        text: 'Then it repeats, often for weeks. Nobody can add up until the last GPU is done, so one slow GPU or bad cable holds up all the others. The model is saved every so often, so a crash only loses the work since then. In the game, that is what a training job\'s restarts are about.',
        links: [['team:gpus', 'team:gpus', '31 wait for one']], closer: 'server:nics' },
    ],
  },
  {
    id: 'page', title: 'A web page loads', blurb: 'What ordinary servers do all day, from a tap on a phone to a page on the screen.', about: ['node', 'switch', 'router', 'hall:server', 'hall:leaf', 'hall:storage', 'hall:rack'], asks: 'Opens a shop\'s website', read: [READ.webpage, READ.servers],
    scenes: [
      { at: 'router', title: 'A request arrives', active: ['optics', 'lookup', 'fabric', 'cards'], flows: ['packet', 'fabric', 'forward'], explode: 1, view: 'whole',
        text: 'The phone asks for a page. The router is the edge of the building. It joins this network to all the others.',
        links: [['router:optics', 'router:lookup', 'reads the address'], ['router:lookup', 'router:cards', 'out towards the servers']], screen: 'Loading' },
      { at: 'switch', title: 'The switch passes it on', active: ['ports', 'chip'], flows: ['packet', 'forward'], explode: 0.7, view: 'whole',
        text: 'Inside the building, switches take over. The chip knows which port leads to the right server and sends the packet there, and nowhere else.',
        links: [['switch:ports', 'switch:chip', 'in on one port'], ['switch:chip', 'switch:ports', 'out on one port']], screen: 'Loading' },
      { at: 'node', title: 'The web server wakes up', active: ['network', 'memory', 'cpus'], flows: ['question', 'ram'], hidden: ['lid'], explode: 0.5, view: 'back',
        text: 'The network card puts the request into memory and tells a CPU. One core picks it up while the others carry on with other visitors.',
        links: [['node:network', 'node:memory', 'the request'], ['node:memory', 'node:cpus', 'one core takes it']], screen: 'Loading' },
      { at: 'node', title: 'Is it already in memory?', active: ['cpus', 'memory'], flows: ['ram'], hidden: ['lid', 'fans'], explode: 0.6,
        text: 'Pages that many people want are kept in memory, ready to go. This is called a cache. If the page is there, the drives are not needed at all.',
        links: [['node:cpus', 'node:memory', 'have we got this?']], screen: 'Loading' },
      { at: 'hall:storage', title: 'If not, ask the database', active: [],
        text: 'Prices and stock change, so those come from a database, usually on another server. That is a second trip through the leaf switch, all inside the building.',
        links: [['hall:server', 'hall:leaf', 'what does this cost?'], ['hall:leaf', 'hall:storage', 'passed along']], screen: 'Loading' },
      { at: 'node', title: 'The drives are read', active: ['drives', 'cpus', 'memory'], flows: ['drive', 'ram'], hidden: ['lid', 'fans'], explode: 0.6,
        text: 'The database server reads the record from its drives, and keeps a copy in memory in case someone asks again. Reading memory is hundreds of times quicker than reading even a fast drive.',
        links: [['node:drives', 'node:cpus', 'the record'], ['node:cpus', 'node:memory', 'a copy for next time']], screen: 'Loading' },
      { at: 'node', title: 'Build the page and send it', active: ['cpus', 'network'], flows: ['answer'], hidden: ['lid'], explode: 0.5, view: 'back',
        text: 'The web server puts the page together and sends it back the same way. The phone draws it, then asks for the pictures. Each one is another trip like this.',
        links: [['node:cpus', 'node:network', 'the finished page']], screen: 'Welcome to the shop!' },
    ],
  },
  {
    id: 'switching', title: 'How a switch moves a packet', blurb: 'In one port, out another, in under a millionth of a second.', about: ['switch', 'hall:leaf', 'hall:spine'], read: [READ.switches, READ.teardown, READ.fabric],
    scenes: [
      { at: 'switch', title: 'Light becomes signal', active: ['ports'], flows: ['packet'], hidden: ['lid'], explode: 0.4, view: 'front',
        text: 'A packet arrives as flashes of light. The module in the port turns them into electrical signals. A packet is a small piece of data with an address on the front.',
        links: [['switch:ports', 'switch:chip', 'signals over the board']] },
      { at: 'switch', title: 'Read the address, find the port', active: ['chip'], flows: ['packet'], hidden: ['lid'], explode: 0.7,
        text: 'The chip reads only the front of the packet. It looks the address up in a table in its own memory, which says which port leads there.',
        links: [['switch:ports', 'switch:chip', 'who is this for?']] },
      { at: 'switch', title: 'Out of exactly one port', active: ['chip', 'ports'], flows: ['forward'], hidden: ['lid'], explode: 0.7,
        text: 'The packet leaves on that port only. If the port is busy, it waits briefly in the chip\'s own memory. If that is full, it is dropped, and the sender usually sends it again.',
        links: [['switch:chip', 'switch:ports', 'this way']] },
      { at: 'switch', title: 'All ports at once', active: ['chip', 'ports'], flows: ['traffic'], hidden: ['lid'], explode: 0.5, view: 'whole', speed: 1,
        text: 'The chip does this for every port at the same time, billions of times a second. That is why it needs the biggest cooler in the box.',
        links: [['switch:ports', 'switch:chip', '12.8 Tb/s']] },
      { at: 'switch', title: 'Who fills in the table?', active: ['manager', 'chip'], flows: ['watch'], hidden: ['lid'], explode: 0.7,
        text: 'The switch learns from the traffic: when a packet comes in from someone, it notes which port they are on. The control computer keeps the tables in order and shares routes with other switches.',
        links: [['switch:manager', 'switch:chip', 'updates the table']] },
      { at: 'hall:spine', title: 'Leaf to spine to leaf', active: [],
        text: 'To reach another rack, the packet goes up to a spine and down to that rack\'s leaf. It is always exactly three switches, so every rack is equally close. The leaf spreads its traffic over all the spines.',
        links: [['hall:leaf', 'hall:spine', 'up'], ['hall:spine', 'hall:leaf', 'and down to another rack']] },
    ],
  },
  {
    id: 'routing', title: 'How a router finds the way', blurb: 'Picking one road out of about a million, for every single packet.', about: ['router'], read: [READ.routers, READ.hardware, READ.switches],
    scenes: [
      { at: 'router', title: 'A packet from another network', active: ['optics', 'card'], flows: ['packet'], explode: 1, view: 'card',
        text: 'A switch joins machines inside one network. A router joins networks. This packet came from an internet provider and could be meant for anywhere.',
        links: [['router:optics', 'router:lookup', 'a packet comes in']] },
      { at: 'router', title: 'Find the best match', active: ['lookup'], flows: ['lookup'], explode: 1, view: 'card',
        text: 'The lookup chip checks the address against about a million routes. Several may fit, just as a letter could match a country, a city and a street. The most specific one wins.',
        links: [['router:lookup', 'router:lookup', 'which route fits best?']] },
      { at: 'router', title: 'Wait for a turn', active: ['lookup', 'buffers'], flows: ['queue'], explode: 1, view: 'card',
        text: 'If the way out is busy, the packet waits in memory. There is a separate queue for each exit, so one busy road does not hold up packets going elsewhere.',
        links: [['router:lookup', 'router:buffers', 'joins the queue for its exit']] },
      { at: 'router', title: 'Across the fabric', active: ['buffers', 'card', 'fabric', 'cards'], flows: ['fabric'], explode: 1, view: 'whole',
        text: 'The way out is usually on a different card. Large routers cut the packet into pieces, spread them over all the fabric cards, and put them together again on the other side.',
        links: [['router:card', 'router:fabric', 'in pieces'], ['router:fabric', 'router:cards', 'whole again']] },
      { at: 'router', title: 'On its way', active: ['cards'], flows: ['forward'], explode: 1, view: 'whole',
        text: 'It leaves for the next router, which does the same again. A trip across the internet is often ten to twenty hops like this one.',
        links: [['router:cards', 'router:cards', 'out to the next hop']] },
      { at: 'router', title: 'Where the map comes from', active: ['processors', 'cards', 'card'], flows: ['watch'], explode: 0.8, view: 'whole',
        text: 'Routers tell each other which networks they can reach. The route processors listen, choose the best routes, and copy the map to every card. When a cable is cut somewhere, the map changes and traffic goes around it.',
        links: [['router:processors', 'router:cards', 'a fresh copy of the map']] },
    ],
  },
  {
    id: 'power', title: 'Power, from the wall to the chip', blurb: 'The voltage falls at each stop, and the current grows.', about: ['server', 'gpu', 'backup', 'hall:pdu'], read: [READ.power],
    scenes: [
      { at: 'backup', title: 'Before it reaches the hall', active: ['utility', 'transfer', 'ups', 'batteries', 'panel'], flows: ['utility', 'charge', 'output'], view: 'whole', speed: 0.6,
        text: 'A transformer brings the grid\'s high voltage down. The power then goes through a switch that can choose a generator instead, and through a UPS with batteries behind it, ready for the moment the grid fails.',
        links: [['backup:utility', 'backup:transfer', 'from the grid'], ['backup:transfer', 'backup:ups', 'all of it'], ['backup:ups', 'backup:batteries', 'keeps them full'], ['backup:panel', 'hall:pdu', 'clean power']] },
      { at: 'hall:pdu', title: 'Into the hall', active: [],
        text: 'From there it reaches this unit. Here it is split into circuits, each with its own breaker.',
        links: [['hall:pdu', 'hall:gpu', 'along the busway to the rack']] },
      { at: 'server', title: 'AC becomes DC', active: ['psus'], flows: ['power'], hidden: TOP, explode: 0.6, view: 'back',
        text: 'Wall power swings back and forth, called AC. Chips need a steady push, called DC. Six supplies do the change, and four are enough, so two can fail.',
        links: [['hall:pdu', 'server:psus', 'AC in, on separate feeds']] },
      { at: 'server', title: 'Along the copper bars', active: ['psus', 'gpus'], flows: ['power'], hidden: TOP, explode: 0.5,
        text: 'About 50 volts travels along thick copper to the GPUs. Higher voltage means less current for the same power, and less current means less waste on the way.',
        links: [['server:psus', 'server:gpus', 'about 50 V DC']] },
      { at: 'gpu', title: 'The last few centimeters', active: ['board', 'power', 'die'], flows: ['power'], hidden: ['plate'], explode: 0.3, view: 'whole', speed: 1,
        text: 'Around the chip, these stages bring it down to about 1 volt. At 700 watts that is hundreds of amps, more current than a whole house draws. Current like that can only travel a few centimeters without wasting a lot.',
        links: [['gpu:board', 'gpu:power', 'about 50 V'], ['gpu:power', 'gpu:die', 'about 1 V, hundreds of amps']] },
      { at: 'gpu', title: 'And then it is heat', active: ['die', 'plate'], flows: ['heat'], explode: 0.45, view: 'whole', speed: 1,
        text: 'Billions of tiny switches flip on and off, and nearly all of the energy ends up as heat. Getting it out again is the other half of the job. The next walkthrough follows it.',
        links: [['gpu:die', 'gpu:plate', 'up to 700 W of heat']] },
    ],
  },
  {
    id: 'heat', title: 'Heat, from the chip to the sky', blurb: 'Where all that power goes in the end.', about: ['gpu', 'server', 'hall:cdu', 'hall:chiller', 'hall:crah', 'hall:crac'], read: [READ.liquid, READ.cooling],
    scenes: [
      { at: 'gpu', title: 'Out of the chip', active: ['die', 'plate'], flows: ['heat', 'coolant'], explode: 0.45, view: 'whole', speed: 1,
        text: 'The chip makes as much heat as a small heater, in an area smaller than a matchbox. A copper plate presses against it, and coolant runs between thin fins inside.',
        links: [['gpu:die', 'gpu:plate', 'through copper'], ['gpu:plate', 'server:coolant', 'into the coolant']] },
      { at: 'server', title: 'Out of the server', active: ['gpus', 'coolant'], flows: ['coolant'], hidden: ['lid', 'fans'], explode: 0.5, speed: 1,
        text: 'Each GPU has a cool hose in and a warm hose out. They all join two large pipes that leave at the back.',
        links: [['server:coolant', 'server:gpus', 'cool, about 30 °C'], ['server:gpus', 'server:coolant', 'warmer']] },
      { at: 'server', title: 'The rest goes by air', active: ['fans', 'memory', 'cpus', 'nics'], flows: ['air'], hidden: ['lid', 'coolant'], explode: 0.6, view: 'whole', speed: 1,
        text: 'Memory, drives, network cards and power supplies get warm too. Fans pull cold air in at the front and push it out hot at the back.',
        links: [['server:fans', 'server:nics', 'air, front to back']] },
      { at: 'crah', title: 'Air handlers cool the air', active: ['filters', 'coil', 'fans'], flows: ['air', 'facility'], explode: 0.2, view: 'whole', speed: 0.8,
        text: 'The hot air goes back to these machines. They blow it across a coil of cold water and send it out again under the floor.',
        links: [['server:fans', 'crah:filters', 'hot air'], ['crah:coil', 'chiller:pipes', 'heat, now in water']] },
      { at: 'cdu', title: 'The coolant hands over its heat', active: ['exchanger', 'pipes', 'pumps'], flows: ['coolant', 'facility', 'heat'], hidden: ['controls'], explode: 0.4, view: 'whole', speed: 0.8,
        text: 'The warm coolant comes here. Its heat passes through thin metal plates into the building\'s own water. The two liquids never mix. The cooled liquid is pumped back to the servers.',
        links: [['server:coolant', 'cdu:exchanger', 'warm coolant'], ['cdu:pumps', 'server:coolant', 'cool again']] },
      { at: 'chiller', title: 'Outside', active: ['evaporator', 'compressors', 'condenser', 'fans', 'pipes'], flows: ['facility', 'outside'], explode: 0.1, view: 'whole', speed: 0.8,
        text: 'The chiller moves the heat out of the water and into the air outside. Every watt that went into the chips leaves here. The less power this last part uses, the better the building\'s PUE, the efficiency score you see in the game.',
        links: [['chiller:pipes', 'chiller:evaporator', 'warm water'], ['chiller:fans', 'chiller:condenser', 'air, taking the heat away']] },
    ],
  },
  {
    id: 'rack', title: 'How a rack is wired', blurb: 'What the switch at the top does for the servers below it.', about: ['rack', 'node', 'switch', 'hall:rack', 'hall:leaf', 'hall:server'], read: [READ.tor, READ.racks, READ.fabric],
    scenes: [
      { at: 'rack', title: 'One rack, fourteen computers', active: ['servers', 'server', 'blanks'], flows: ['air'], explode: 1, view: 'server', speed: 0.5,
        text: 'From the front you see servers, with covers over the empty spaces. One server is pulled out so you can see inside. Each one breathes in cold air here and blows it out at the back, where all the cables are.',
        links: [['rack:servers', 'rack:frame', 'held on rails']] },
      { at: 'rack', title: 'Two servers talk to each other', active: ['copper', 'leaf', 'servers'], flows: ['local'], explode: 0, view: 'whole', speed: 0.4,
        text: 'A web server needs something from the database server below it. The message goes up one cable to the switch, which reads the address and sends it down the right one. It never leaves the rack, and no other server sees it.',
        closer: 'switch:chip',
        links: [['rack:servers', 'rack:leaf', 'up its own cable'], ['rack:leaf', 'rack:servers', 'down to the right one']] },
      { at: 'rack', title: 'Two of everything that matters', active: ['pdus', 'servers'], flows: ['power'], explode: 0, view: 'whole', speed: 0.5,
        text: 'Each server has a cord on both power strips, so losing one feed turns nothing off. This rack has only one switch, though. If it fails, all fourteen servers are cut off. That is why important racks have two.',
        links: [['hall:pdu', 'rack:pdus', 'feeds A and B'], ['rack:pdus', 'rack:servers', 'a cord from each']] },
      { at: 'rack', title: 'Out to the rest of the hall', active: ['copper', 'leaf', 'fiber'], flows: ['uplink'], explode: 0, view: 'leaf', speed: 0.6,
        text: 'If the other server is in a different rack, the message goes out on one of the fibers. All fourteen servers share these four. That works because they are rarely all busy at once.',
        links: [['rack:servers', 'rack:leaf', 'one cable each'], ['rack:leaf', 'rack:fiber', 'shared by everyone']] },
      { at: 'hall:spine', title: 'Up to a spine, down to another rack', active: [],
        text: 'Each fiber leads to a spine switch, and every rack is connected to all of them. From here it is one more hop down to any other rack in the hall.',
        links: [['hall:leaf', 'hall:spine', 'fiber'], ['hall:spine', 'hall:leaf', 'to the other rack']] },
    ],
  },
  {
    id: 'liquid', title: 'How liquid cooling works', blurb: 'One loop through the servers, another through the building, and the place where they meet.', about: ['cdu', 'server', 'gpu', 'hall:cdu', 'hall:gpu_rack'], read: [READ.cdu, READ.liquid, READ.cduParts],
    scenes: [
      { at: 'gpu', title: 'The coolant picks up heat', active: ['die', 'plate'], flows: ['heat', 'coolant'], explode: 0.45, view: 'whole', speed: 1,
        text: 'Liquid carries far more heat than air. It runs through a copper plate pressed onto the chip and leaves about ten degrees warmer.',
        links: [['gpu:die', 'gpu:plate', 'heat']] },
      { at: 'cdu', title: 'Warm liquid arrives', active: ['pipes', 'tank'], flows: ['coolant'], hidden: ['controls'], explode: 0.4, view: 'whole', speed: 0.7,
        text: 'The hoses from every server join into one pipe that ends here. A small tank gives the liquid room to grow as it warms, so the pressure stays steady.',
        links: [['server:coolant', 'cdu:pipes', 'warm, through the red pipe']] },
      { at: 'cdu', title: 'Heat crosses, liquids do not', active: ['exchanger', 'pipes'], flows: ['coolant', 'facility', 'heat'], hidden: ['controls'], explode: 0.4, view: 'exchanger', speed: 0.7,
        text: 'Warm coolant flows on one side of each thin plate and cooler building water on the other. The heat goes through the metal. Keeping them apart means dirt in the building\'s pipes never reaches the narrow channels on the chips.',
        links: [['cdu:pipes', 'cdu:exchanger', 'warm coolant'], ['chiller:pipes', 'cdu:exchanger', 'cool building water']] },
      { at: 'cdu', title: 'The valve holds the temperature', active: ['valve', 'controls', 'pipes'], flows: ['facility'], explode: 0.6, view: 'whole', speed: 0.7,
        text: 'The controls open or close the water valve to keep the coolant steady. Colder is not better. Below the dew point, water from the air would form on the pipes, the way it does on a cold glass.',
        links: [['cdu:controls', 'cdu:valve', 'a little more, a little less']] },
      { at: 'cdu', title: 'Pumped back, and filtered', active: ['pumps', 'filters', 'pipes'], flows: ['coolant'], hidden: ['controls'], explode: 0.4, view: 'whole', speed: 1,
        text: 'One pump pushes the cool liquid through the filter and out to the servers. The other waits. If the flow stopped, the chips would have to slow down or shut off within seconds.',
        links: [['cdu:exchanger', 'cdu:pumps', 'cool liquid'], ['cdu:pumps', 'cdu:filters', 'catches the dirt'], ['cdu:filters', 'server:coolant', 'back to the servers']] },
    ],
  },
  {
    id: 'air', title: 'Keeping hot and cold air apart', blurb: 'What goes wrong in an open hall, and two ways to fix it.', about: ['aisle', 'rack', 'crah', 'crac', 'hall:aisle', 'hall:crah', 'hall:crac', 'hall:rack'], read: [READ.contain, READ.hotCold, READ.airflow],
    scenes: [
      { at: 'aisle', title: 'Cold air comes up through the floor', active: ['handler', 'floor', 'racks'], flows: ['supply'], hidden: ['cold', 'hot'], view: 'whole', speed: 0.6,
        text: 'The air handler blows cold air under the raised floor. It comes up through tiles with holes, right where the racks breathe in.',
        links: [['aisle:handler', 'aisle:floor', 'cold air'], ['aisle:floor', 'aisle:racks', 'into the fronts']] },
      { at: 'aisle', title: 'In an open hall, it mixes', active: ['racks', 'handler'], flows: ['supply', 'exhaust', 'recirc', 'bypass'], hidden: ['cold', 'hot'], view: 'cold', speed: 0.7,
        text: 'Hot air drifts over the racks and is breathed in again, so the servers at the top run hottest. Some cold air also floats off without cooling anything. Staff often answer by making the whole hall colder, which costs a lot.',
        links: [['aisle:racks', 'aisle:racks', 'their own hot air, again'], ['aisle:floor', 'aisle:handler', 'cold air that did no work']] },
      { at: 'aisle', title: 'Fix one: close in the cold aisle', active: ['cold', 'racks', 'floor'], flows: ['supply', 'exhaust'], hidden: ['hot'], view: 'cold', speed: 0.5,
        text: 'Doors and a roof turn the cold aisle into a small room. The only way out is through the servers. It is easy to add to an older hall, but everywhere else gets hot.',
        links: [['aisle:floor', 'aisle:cold', 'fills with cold air'], ['aisle:cold', 'aisle:racks', 'the only way out']] },
      { at: 'aisle', title: 'Fix two: close in the hot aisle', active: ['hot', 'racks', 'ceiling'], flows: ['supply', 'ducted'], hidden: ['cold'], view: 'hot', speed: 0.5,
        text: 'Now the hot aisle is the closed room, with a chimney to the ceiling. The hall stays cool and nice to work in. The air also comes back hotter, which makes the cooling more efficient. New buildings often choose this.',
        links: [['aisle:racks', 'aisle:hot', 'hot air'], ['aisle:hot', 'aisle:ceiling', 'straight up'], ['aisle:ceiling', 'aisle:handler', 'and back']] },
      { at: 'aisle', title: 'Close the small gaps too', active: ['blanks', 'racks'], flows: ['supply'], hidden: ['cold', 'hot', 'ceiling'], view: 'whole', speed: 0.5,
        text: 'Doors and walls do much less if air slips through empty spaces inside the racks. Plain covers fix that for a few dollars each.',
        links: [['aisle:blanks', 'aisle:racks', 'no way through']] },
      { at: 'hall:aisle', title: 'What that looks like for real', active: [],
        text: 'Here is a cold aisle with its doors shut. Walk up and they slide open. The next aisle over is a hot one that was left open, so you can see the difference.',
        links: [['hall:crah', 'hall:aisle', 'cold air, under the floor']] },
      { at: 'crah', title: 'Where the savings come from', active: ['fans', 'coil', 'valve', 'controls'], flows: ['air', 'facility'], explode: 0.2, view: 'whole', speed: 0.3,
        text: 'With no air wasted, the fans can slow down and the water can be warmer. Closing the cold aisle can cut the energy for cooling by up to 30 percent. A study by one maker of these systems found that closing the hot aisle saves even more.',
        links: [['crah:controls', 'crah:fans', 'slower'], ['crah:controls', 'crah:valve', 'less cold water']] },
    ],
  },
  {
    id: 'cold', title: 'How a chiller makes cold', blurb: 'The trick inside every fridge, at the size of a bus.', about: ['chiller', 'crac', 'hall:chiller', 'hall:crac'], read: [READ.chiller, READ.crac, READ.warmer],
    scenes: [
      { at: 'chiller', title: 'Warm water comes back', active: ['pipes', 'evaporator'], flows: ['facility'], explode: 0.1, view: 'whole', speed: 0.7,
        text: 'Water has been through the air handlers and the coolant units and picked up the hall\'s heat. Now it goes into a long barrel full of tubes.',
        links: [['crah:coil', 'chiller:pipes', 'warm water'], ['chiller:pipes', 'chiller:evaporator', 'into the barrel']] },
      { at: 'chiller', title: 'Boiling something cold', active: ['evaporator'], flows: ['facility', 'refrigerant'], explode: 0.2, view: 'evaporator', speed: 0.7,
        text: 'The tubes hold a refrigerant that boils when it is still very cold. Boiling takes heat, and it takes that heat from the water around it. The water leaves colder and the refrigerant leaves as gas.',
        links: [['chiller:evaporator', 'chiller:pipes', 'cold water, back to the hall']] },
      { at: 'chiller', title: 'Squeeze it until it is hot', active: ['compressors'], flows: ['refrigerant'], explode: 0.2, view: 'compressors', speed: 0.8,
        text: 'The compressors press the gas together, like a bicycle pump that gets warm. Now it is hotter than the air outside. This is where most of the chiller\'s electricity goes.',
        links: [['chiller:evaporator', 'chiller:compressors', 'cold gas'], ['chiller:compressors', 'chiller:condenser', 'hot gas']] },
      { at: 'chiller', title: 'Let the heat go', active: ['condenser', 'fans'], flows: ['refrigerant', 'outside'], explode: 0.2, view: 'whole', speed: 0.9,
        text: 'Fans pull outside air past the hot coils. The heat moves into that air and blows away, and the gas turns back into a liquid. The colder it is outside, the easier this gets.',
        links: [['chiller:fans', 'chiller:condenser', 'outside air']] },
      { at: 'chiller', title: 'And make it cold again', active: ['valve', 'evaporator'], flows: ['refrigerant'], explode: 0.2, view: 'valve', speed: 0.7,
        text: 'The liquid is forced through a narrow valve. Its pressure falls, its temperature drops, and it is ready to boil again. Then the circle starts over.',
        links: [['chiller:condenser', 'chiller:valve', 'warm liquid'], ['chiller:valve', 'chiller:evaporator', 'very cold']] },
      { at: 'crac', title: 'The same trick in a smaller box', active: ['coil', 'compressors', 'condenser', 'valve'], flows: ['refrigerant', 'air', 'outside'], explode: 0.2, view: 'whole', speed: 0.7,
        text: 'An air conditioner does all of this by itself. It cools the air directly, with no water in between. That is simpler for a small hall. A big one is cheaper to run with one large chiller and many air handlers.',
        links: [['crac:coil', 'crac:compressors', 'cold gas'], ['crac:compressors', 'crac:condenser', 'hot gas'], ['crac:condenser', 'crac:valve', 'warm liquid'], ['crac:valve', 'crac:coil', 'very cold']] },
    ],
  },
]
export const isIncident = (j: Journey) => INCIDENTS.includes(j)
export const journey = (id: string) => [...JOURNEYS, ...INCIDENTS].find((j) => j.id === id)
export const journeysAbout = (what: string) => JOURNEYS.filter((j) => j.about.includes(what))
export const incidentsAbout = (what: string) => INCIDENTS.filter((j) => j.about.includes(what))

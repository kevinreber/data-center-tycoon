// Walkthroughs: one real job followed from end to end. Each scene says where we are, which parts
// are working, and who is talking to whom. The player in LearningHall.tsx does the rest.
import type { Flow, Machine, Place } from './content'
import { READ } from './reading'
import type { Reading } from './reading'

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
  /** What the person using it sees at this moment */
  screen?: string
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
    id: 'train', title: 'GPUs learn together', blurb: 'How racks of GPUs train one model, step after step.', about: ['server', 'gpu', 'hall:ib', 'hall:gpu', 'hall:gpu_rack'], read: [READ.nccl, READ.rails, READ.brrr],
    scenes: [
      { at: 'server', title: 'A batch of examples', active: ['drives', 'cpus', 'gpus'], flows: ['drive', 'pcie'], hidden: TOP, explode: 1, view: 'whole', speed: 0.3,
        text: 'The CPUs read examples from the drives and give a different share to each GPU. Every GPU has the same model, but sees different text.',
        links: [['server:drives', 'server:cpus', 'examples'], ['server:cpus', 'server:gpus', 'a different share each']] },
      { at: 'gpu', title: 'Guess, then find the mistakes', active: ['die', 'hbm'], flows: ['memory', 'keep'], hidden: ['plate'], explode: 0.15, view: 'top', speed: 1,
        text: 'The GPU runs its examples through the model and compares the guesses with the right answers. Then it works backwards to find how each weight should change. That list of small corrections is called the gradient.',
        links: [['gpu:hbm', 'gpu:die', 'weights and examples'], ['gpu:die', 'gpu:hbm', 'corrections']] },
      { at: 'server', title: 'Add up inside the server', active: ['gpus', 'nvswitch'], flows: ['nvlink'], hidden: TOP, explode: 0.6, speed: 0.6,
        text: 'Each GPU learned something different, so their corrections have to be combined. The eight in this server add theirs up first, over NVLink.',
        links: [['server:gpus', 'server:nvswitch', 'corrections'], ['server:nvswitch', 'server:gpus', 'the running total']] },
      { at: 'server', title: 'Out to the other racks', active: ['gpus', 'nics'], flows: ['rails'], hidden: TOP, explode: 0.8, view: 'back', speed: 0.6,
        text: 'Then the total has to include every other server. Each GPU has its own network card, and the card reads the GPU\'s memory directly. The CPUs are not involved.',
        links: [['server:gpus', 'server:nics', '400 Gb/s each']] },
      { at: 'hall:ib', title: 'Across the InfiniBand network', active: [],
        text: 'GPU number 1 in every server uses one switch, number 2 the next, and so on. These lanes are called rails. They keep GPUs that talk the most only one switch apart.',
        links: [['hall:gpu', 'hall:ib', 'one rail per GPU number'], ['hall:ib', 'hall:gpu', 'the total from everyone']] },
      { at: 'gpu', title: 'Everyone updates, and waits', active: ['die', 'hbm'], flows: ['keep'], hidden: ['plate'], explode: 0.35, view: 'die', speed: 0.15,
        text: 'Now every GPU has the same total and changes its weights the same way, so the copies stay identical. Nobody can start the next step until the slowest one is done. One bad cable can hold up the whole group.',
        links: [['gpu:die', 'gpu:hbm', 'new weights']] },
      { at: 'server', title: 'Save, then repeat', active: ['gpus', 'cpus', 'drives'], flows: ['back'], hidden: TOP, explode: 1, view: 'whole', speed: 0.8,
        text: 'This repeats, often for weeks. Every so often the model is saved, so that a failure costs a little time and not the whole run. In the game, that is what a training job\'s restarts are about.',
        links: [['server:gpus', 'server:cpus', 'the model so far'], ['server:cpus', 'server:drives', 'a saved copy']] },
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
    id: 'power', title: 'Power, from the wall to the chip', blurb: 'The voltage falls at each stop, and the current grows.', about: ['server', 'gpu', 'hall:pdu'], read: [READ.power],
    scenes: [
      { at: 'hall:pdu', title: 'Into the hall', active: [],
        text: 'Power comes from the utility, passes through batteries that cover the first moments of an outage, and reaches this unit. Here it is split into circuits, each with its own breaker.',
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
      { at: 'hall:crah', title: 'Air handlers cool the air', active: [],
        text: 'The hot air goes back to these machines. They blow it across a coil of cold water and send it out again under the floor.',
        links: [['server:fans', 'hall:crah', 'hot air'], ['hall:crah', 'hall:chiller', 'heat, now in water']] },
      { at: 'hall:cdu', title: 'The coolant hands over its heat', active: [],
        text: 'The warm coolant comes here. Its heat passes through thin metal plates into the building\'s own water. The two liquids never mix. The cooled liquid is pumped back to the servers.',
        links: [['server:coolant', 'hall:cdu', 'warm coolant'], ['hall:cdu', 'server:coolant', 'cool again']] },
      { at: 'hall:chiller', title: 'Outside', active: [],
        text: 'The chiller moves the heat out of the water and into the air outside. Every watt that went into the chips leaves here. The less power this last part uses, the better the building\'s PUE, the efficiency score you see in the game.',
        links: [['hall:crah', 'hall:chiller', 'warm water'], ['hall:chiller', 'hall:crah', 'cold water']] },
    ],
  },
]
export const journey = (id: string) => JOURNEYS.find((j) => j.id === id)
export const journeysAbout = (what: string) => JOURNEYS.filter((j) => j.about.includes(what))

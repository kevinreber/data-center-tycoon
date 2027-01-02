// Walkthroughs: one real job followed from end to end. Each scene says where we are, which parts
// are working, and who is talking to whom. The player in LearningHall.tsx does the rest.
import type { StaffRole } from '@/stores/types'
import { MACHINES, partName } from './content'
import type { Flow, Machine, Place } from './content'
import { INCIDENTS } from './incidents'
import { READ } from './reading'
import { EVERYONE, KEY, SERVER_COLORS } from './round'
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
  /** What to call this place, where the name of the machine does not say enough */
  place?: string
  title: string
  text: string
  /** The walkthrough's everyday example at this moment, in words that need no technical knowledge */
  now: string
  /** The example's own data, written on the parts that hold it */
  shows?: Record<string, string>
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
  /** One everyday example, followed through every scene's `now` */
  example: string
  /** What the person typed or did, shown with each scene's `screen` */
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
    id: 'ask', title: 'An AI answers a question', blurb: 'From your home to the data center and back, through every part that touches your question.', example: 'You ask an AI: What color is the sky?',
    about: ['internet', 'server', 'gpu', 'block', 'router', 'hall:router', 'hall:gpu', 'hall:gpu_rack'], asks: 'What color is the sky?', read: [READ.internet, READ.transformer, READ.llm],
    scenes: [
      { at: 'internet', place: 'At home', title: 'You ask a question', active: ['laptop', 'wifi', 'home'], flows: ['question'], view: 'home', speed: 0.15,
        now: 'You are at home. You type "What color is the sky?" on your laptop and press Enter.', shows: { laptop: '"What color is the sky?"' },
        text: 'Your laptop scrambles the question so nobody on the way can read it, and cuts it into a few small packets with the data center\'s address on them. They go over Wi-Fi to your home router, and leave the house as flashes of light in a glass fiber.',
        links: [['internet:laptop', 'internet:wifi', 'over Wi-Fi'], ['internet:wifi', 'internet:cables', 'out to the street']], screen: '' },
      { at: 'internet', place: 'Across the internet', title: 'From your street to the data center', active: ['home', 'cables', 'provider', 'exchange', 'datacenter', 'land'], flows: ['question', 'traffic'], view: 'whole', speed: 0.35,
        now: 'Your question leaves your street and may cross half the country. It gets there in less time than a blink.', shows: { cables: '"What color is the sky?"' },
        text: 'The fiber leads to your internet provider. From there routers pass the packets on, one stop at a time. At an exchange, your provider\'s network meets the others and hands them over. Even New York to San Francisco takes light only about 21 thousandths of a second.',
        links: [['internet:wifi', 'internet:provider', 'fiber under the street'], ['internet:provider', 'internet:exchange', 'long-distance fiber'], ['internet:exchange', 'internet:datacenter', 'to the right building']], screen: '' },
      { at: 'hall:router', place: 'Router racks', title: 'Into the building', active: [],
        now: 'Your question arrives at the data center. The fiber comes in through the back wall and ends at these two racks, the front door for everything from outside.',
        text: 'Two racks hold four routers. They stand beside the spine switches, the big switches that lead to every other rack. Each router connects to every spine, so a router, or even a whole rack, can fail without cutting the building off.',
        links: [['internet:cables', 'hall:router', 'fiber through the wall'], ['hall:router', 'hall:spine', 'fiber to the next racks']], screen: '' },
      { at: 'router', title: 'In at the front door', active: ['optics', 'lookup', 'fabric', 'cards'], flows: ['packet', 'fabric', 'forward'], explode: 1, view: 'whole',
        now: 'Here is one of the four routers, pulled apart. It reads where your question is going and passes it on.', shows: { optics: '"What color is the sky?"' },
        text: 'The fiber plugs into a card at the front. A chip on the card reads the address on each packet, looks up the way, and sends it across the back of the router to the card that leads there.',
        links: [['internet:cables', 'router:optics', 'light from outside'], ['router:optics', 'router:lookup', 'where does this go?'], ['router:lookup', 'router:cards', 'across the fabric']], screen: '' },
      { at: 'hall:leaf', place: 'Network cables', title: 'Along the cables to the rack', active: [],
        now: 'Your question is passed along, like a letter through a sorting office, to a computer that can answer it.',
        text: 'More fiber runs above the racks. The question passes through a spine switch, then the leaf switch at the top of the right rack. Together the hops inside the building take a tiny fraction of a millisecond.',
        links: [['router:cards', 'hall:spine', 'fiber'], ['hall:spine', 'hall:leaf', 'fiber above the racks'], ['hall:leaf', 'hall:gpu', 'cable to the server']], screen: '' },
      { at: 'server', title: 'The CPU takes the question', active: ['ethernet', 'cpus', 'memory'], flows: ['question', 'ram'], hidden: UPPER, explode: 0.3, speed: 0.2,
        now: 'The computer opens your message and cuts it into small pieces: What, color, is, the, sky, and the question mark.', shows: { cpus: 'What | color | is | the | sky | ?' },
        text: 'The Ethernet card puts the packets into memory and a CPU picks them up. It checks the request and cuts the text into tokens. A token is a word or part of one, about four letters on average. Each becomes a number.',
        links: [['server:ethernet', 'server:memory', 'the question'], ['server:cpus', 'server:memory', 'text into tokens']], screen: '' },
      { at: 'server', title: 'The model is already here', active: ['drives', 'cpus', 'memory', 'gpus'], flows: ['drive', 'ram', 'pcie'], hidden: TOP, explode: 1, view: 'whole', speed: 0.2,
        now: 'The AI did its learning before you asked. What it learned is stored right beside the chips, ready to use.', shows: { gpus: 'everything the AI learned' },
        text: 'An AI model is a huge list of numbers, called weights. Long before you asked, they were read from the drives and copied into the memory of the GPUs, where they stay. A model with 70 billion of them needs about 140 GB, more than one of these GPUs can hold, so it is split across several.',
        links: [['server:drives', 'server:cpus', 'reads the model'], ['server:cpus', 'server:gpus', 'copies it over PCIe']], screen: '' },
      { at: 'server', title: 'The CPU hands over to the GPUs', active: ['cpus', 'gpus'], flows: ['pcie'], hidden: TOP, explode: 1, view: 'whole', speed: 0.4,
        now: 'Your six little pieces go to the GPUs, the chips that will do the thinking.', shows: { gpus: '6 pieces of your question' },
        text: 'The CPU sends the tokens to the GPUs, with the program to run on them. It is a tiny amount of data. The heavy part, the model, is already there.',
        links: [['server:cpus', 'server:gpus', 'tokens and instructions, over PCIe']], screen: '' },
      { at: 'gpu', title: 'Into the chip', active: ['board', 'die'], flows: ['in'], hidden: ['plate'], explode: 0.8, view: 'side', speed: 0.3,
        now: 'Your question is now inside one chip. The work is split between many small teams, so it goes faster.', shows: { die: '6 pieces of your question' },
        text: 'First the lid of the copper cold plate slides off, then the whole plate lifts away. It carries the coolant that keeps the chip under it from overheating. The tokens come up through the connectors under the board, through the package, and into the chip. A unit on the chip shares the work out among the 132 core blocks.',
        links: [['gpu:board', 'gpu:die', 'work arrives']], screen: '' },
      { at: 'gpu', title: 'The model streams out of memory', active: ['hbm', 'interposer', 'die'], flows: ['memory'], hidden: ['plate'], explode: 0.35, view: 'die', speed: 1,
        now: 'The AI goes through what it knows, one layer after another, to make sense of your question.', shows: { hbm: 'what the AI learned' },
        text: 'The model works in layers, one after another. For each layer, the chip pulls that layer\'s weights out of the memory stacks. The tiles on the chip are its core blocks. Their color says what they are doing: green is working, dark is idle, and red is a spare that is switched off.',
        links: [['gpu:hbm', 'gpu:die', 'weights, at 3.35 TB/s']], screen: '' },
      { at: 'block', title: 'Every block gets its instruction', active: ['fetch', 'scheduler', 'l1', 'loadstore', 'registers'], flows: ['instructions', 'load'], explode: 0.25, view: 'whole', speed: 0.75,
        now: 'Each team gets its small share of the sums for "What color is the sky?"', shows: { registers: 'its share of the numbers' },
        text: 'This is one of the green tiles from the chip, up close. The colors now tell its parts apart; on a real chip nothing is colored like this. The schedulers pick groups of threads that are ready. The numbers they need move from shared memory into the registers, right beside the cores.',
        links: [['block:fetch', 'block:scheduler', 'what to do'], ['block:l1', 'block:registers', 'the numbers to do it with']], screen: '' },
      { at: 'block', title: 'The tensor cores do the math', active: ['registers', 'tensor'], flows: ['tensor'], explode: 0, view: 'tensor', speed: 0.75,
        now: 'The AI connects "color" with "sky". It now has a sense that you want the color of the sky, not of something else.', shows: { tensor: '"color" goes with "sky"' },
        text: 'This is where the thinking happens, and it is only multiplying and adding. Grids of tokens are multiplied by grids of weights. That is how the model works out which words matter to each other.',
        links: [['block:registers', 'block:tensor', 'two grids in, one grid out']], screen: '' },
      { at: 'server', title: 'The GPUs compare notes', active: ['gpus', 'nvswitch'], flows: ['nvlink'], hidden: TOP, explode: 0.6, speed: 1,
        now: 'Each chip worked on one part of your question. They put their parts together before going on.', shows: { nvswitch: 'parts of the same answer' },
        text: 'Each GPU has only a part of the model, so it only has a part of the result. After each piece of a layer, they swap parts over NVLink. Then they all move on together.',
        links: [['server:gpus', 'server:nvswitch', 'my part'], ['server:nvswitch', 'server:gpus', 'everyone else\'s parts']], screen: '' },
      { at: 'gpu', title: 'Out comes one token', active: ['die', 'hbm'], flows: ['keep'], hidden: ['plate'], explode: 0.35, view: 'die', speed: 0.9,
        now: 'The AI scores every word it knows as the next one. "Blue" comes out on top, so that is the first word of your answer.', shows: { die: 'next word: "Blue"' },
        text: 'After the last layer, the model has a score for every token it knows, and one is picked. The GPU also saves its notes about the conversation so far, so it does not have to read it all again. These notes are called the KV cache.',
        links: [['gpu:die', 'gpu:hbm', 'saves its notes']], screen: 'Blue' },
      { at: 'gpu', title: 'Now do it all again', active: ['hbm', 'die'], flows: ['memory', 'keep'], hidden: ['plate'], explode: 0.15, view: 'top', speed: 0.45,
        now: 'To find the next word, the AI goes through everything again, this time with "Blue" added to the end.', shows: { die: '"Blue. On a clear ..."' },
        text: 'That new token goes back in, and the whole model runs again to get the next one. Reading the question happened in one go. Writing happens one token at a time, so now the chip mostly waits for its memory. That is why many of the blocks are dark.',
        links: [['gpu:hbm', 'gpu:die', 'the whole model, once per token'], ['gpu:die', 'gpu:hbm', 'updated notes']], screen: 'Blue. On a clear' },
      { at: 'server', title: 'Back to the CPU, then out', active: ['gpus', 'cpus', 'ethernet'], flows: ['back', 'answer'], hidden: TOP, explode: 1, view: 'whole', speed: 0.6,
        now: 'Each new word is sent to you as soon as it is ready. That is why you see the answer appear bit by bit.', shows: { ethernet: '"day, air scatters"' },
        text: 'Each token goes back to the CPU, which turns the number into text and sends it straight out. It does not wait for the rest. That is why AI answers appear a few words at a time.',
        links: [['server:gpus', 'server:cpus', 'a token'], ['server:cpus', 'server:ethernet', 'a few letters of text']], screen: 'Blue. On a clear day, air scatters' },
      { at: 'internet', place: 'Back home', title: 'The answer goes home', active: ['laptop', 'home', 'cables', 'provider', 'exchange', 'datacenter', 'land'], flows: ['answer'], view: 'whole', speed: 0.35,
        now: 'The words travel back to your laptop. You have your answer, and you have seen every place it went through.', shows: { laptop: '"Blue. On a clear day ..."' },
        text: 'The words leave the way the question came: leaf, spine, router, and then the fiber to your street. The way back may use different cables. Meanwhile the same GPUs are answering many other people, mixed together in one batch.',
        links: [['router:cards', 'internet:cables', 'out of the building'], ['internet:cables', 'internet:wifi', 'back to your street'], ['internet:wifi', 'internet:laptop', 'onto your screen']], screen: 'Blue. On a clear day, air scatters blue light the most.' },
    ],
  },
  {
    id: 'train', title: 'GPUs learn together', blurb: 'One round of training, seen from above: 32 GPUs, one model.', example: 'An AI learns to finish the sentence: The sky is ...', about: ['team', 'server', 'gpu', 'hall:ib', 'hall:gpu', 'hall:gpu_rack'], read: [READ.nccl, READ.rails, READ.brrr],
    scenes: [
      { at: 'team', title: 'Many GPUs, one model', active: ['gpus', 'servers'], view: 'whole', key: [KEY.model],
        now: 'Nobody is asking questions yet. This is the practice that comes first. Right now, all 32 copies of the AI finish "The sky is" with "loud".', shows: { gpus: '"The sky is loud"' },
        text: 'Here are four servers with eight GPUs each, opened out flat. Training one model on a single GPU could take years, so they share the work. All 32 start with the same copy of the model. The blue tiles show it.',
        links: [['team:servers', 'team:gpus', 'eight in each']] },
      { at: 'team', title: 'Everyone reads something different', active: ['host', 'examples', 'gpus'], flows: ['deal'], view: 'whole', speed: 0.6, key: [KEY.model, KEY.examples],
        now: 'One GPU gets "The sky is blue today". Another gets "Grass is green". Every GPU gets different sentences to practice on.', shows: { examples: '"The sky is blue today"' },
        text: 'The CPUs in each server read examples from the drives and deal them out. No two GPUs get the same ones.',
        links: [['team:host', 'team:gpus', 'a different share each']], closer: 'server:drives' },
      { at: 'team', title: 'Each one learns on its own', active: ['examples', 'gpus'], flows: ['learn'], view: 'whole', speed: 0.3, key: [KEY.own],
        now: 'The first GPU covers up the next word and guesses "loud". The sentence says "blue", so it writes a note: after "The sky is", make "blue" more likely.', shows: { gpus: 'note: more "blue"' },
        text: 'Every GPU tries the model on its examples, checks its guesses, and works out how the model should change. The growing bars are those corrections. Their colors differ because each GPU has seen something different.',
        links: [['team:examples', 'team:gpus', 'something to learn from'], ['team:gpus', 'team:gpus', 'corrections, called the gradient']], closer: 'gpu:die' },
      { at: 'team', title: 'First, add up inside the server', active: ['gpus', 'nvswitch'], flows: ['nvlink'], view: 'whole', speed: 0.6, key: [KEY.own, KEY.server],
        now: 'One GPU has a note about the sky, the next has one about grass. The eight of them combine their notes into one.', shows: { nvswitch: '"sky" + "grass" + 6 more' },
        text: 'Now they have to agree. The eight GPUs in a server combine their corrections over NVLink, the fastest link they have. Watch eight colors become one in each server.',
        links: [['team:gpus', 'team:nvswitch', 'my corrections'], ['team:nvswitch', 'team:gpus', 'our server\'s total']], closer: 'server:nvswitch' },
      { at: 'team', title: 'Then, add up between servers', active: ['gpus', 'rails'], flows: ['rails'], view: 'whole', speed: 0.8, key: [KEY.server, KEY.everyone],
        now: 'The other three servers read about other things. Now all the notes become one, so every GPU gains from what all 32 have read.', shows: { rails: 'notes from all 32' },
        text: 'Four servers still have four different totals. Each GPU sends its part over InfiniBand to the GPUs with the same number in the other servers. Every number has a switch of its own, called a rail. Now all 32 hold the same total.',
        links: [['team:gpus', 'team:rails', 'our server\'s total'], ['team:rails', 'team:gpus', 'everyone\'s total']], closer: 'server:nics' },
      { at: 'team', title: 'Everyone makes the same change', active: ['gpus'], flows: ['apply'], view: 'whole', speed: 0.3, key: [KEY.everyone, KEY.model],
        now: 'Every copy of the AI now leans a little more towards "blue". It is only a nudge. One round does not teach it much.', shows: { gpus: '"The sky is" ... a bit more "blue"' },
        text: 'Each GPU applies the total to its own copy of the model. They started the same and changed the same way, so the copies still match. The model is now slightly better. That is one round.',
        links: [['team:gpus', 'team:gpus', 'corrections go into the model']], closer: 'gpu:hbm' },
      { at: 'team', title: 'Go again, at the pace of the slowest', active: ['gpus', 'examples'], flows: ['wait'], view: 'whole', speed: 0.3, key: [KEY.slow, ['#ffb02e', 'Light in front: done, and waiting']],
        now: 'After a great many rounds, "The sky is" nearly always ends in "blue". Then the AI is ready for people, which is where "An AI answers a question" begins.', shows: { gpus: '"The sky is blue"' },
        text: 'Then it repeats, often for weeks. Nobody can add up until the last GPU is done, so one slow GPU or bad cable holds up all the others. The model is saved every so often, so a crash only loses the work since then. In the game, that is what a training job\'s restarts are about.',
        links: [['team:gpus', 'team:gpus', '31 wait for one']], closer: 'server:nics' },
    ],
  },
  {
    id: 'page', title: 'A web page loads', blurb: 'What ordinary servers do all day, from a tap on a phone to a page on the screen.', example: 'Someone taps a link to a pair of red shoes.', about: ['internet', 'node', 'switch', 'router', 'hall:router', 'hall:server', 'hall:leaf', 'hall:storage', 'hall:rack'], asks: 'Taps a link to a pair of red shoes', read: [READ.webpage, READ.servers],
    scenes: [
      { at: 'internet', place: 'Across the internet', title: 'A tap on a link', active: ['home', 'wifi', 'cables', 'provider', 'exchange', 'datacenter', 'land'], flows: ['question', 'traffic'], view: 'whole', speed: 0.35,
        now: 'Someone at home taps the link. Their phone asks the shop for the page about the red shoes.', shows: { cables: '"Show me the red shoes"' },
        text: 'The request goes over Wi-Fi to the home router and out as light in a glass fiber. The internet provider and an exchange pass it on until it reaches the building where the shop\'s computers are.',
        links: [['internet:home', 'internet:wifi', 'over Wi-Fi'], ['internet:wifi', 'internet:provider', 'fiber under the street'], ['internet:exchange', 'internet:datacenter', 'to the right building']], screen: 'Loading' },
      { at: 'router', title: 'A request arrives', active: ['optics', 'lookup', 'fabric', 'cards'], flows: ['packet', 'fabric', 'forward'], explode: 1, view: 'whole',
        now: 'The request reaches the data center where the shop keeps its website.', shows: { optics: '"Show me the red shoes"' },
        text: 'The router is the edge of the building. It joins this network to all the others.',
        links: [['router:optics', 'router:lookup', 'reads the address'], ['router:lookup', 'router:cards', 'out towards the servers']], screen: 'Loading' },
      { at: 'switch', title: 'The switch passes it on', active: ['ports', 'chip'], flows: ['packet', 'forward'], explode: 0.7, view: 'whole',
        now: 'The request is handed to the one computer that looks after the shop\'s website.', shows: { chip: 'to the shop\'s web server' },
        text: 'Inside the building, switches take over. The chip knows which port leads to the right server and sends the packet there, and nowhere else.',
        links: [['switch:ports', 'switch:chip', 'in on one port'], ['switch:chip', 'switch:ports', 'out on one port']], screen: 'Loading' },
      { at: 'node', title: 'The web server wakes up', active: ['network', 'memory', 'cpus'], flows: ['question', 'ram'], hidden: ['lid'], explode: 0.5, view: 'back',
        now: 'The shop\'s computer notices that someone wants to see the red shoes and starts putting the page together.', shows: { network: '"Show me the red shoes"' },
        text: 'The network card puts the request into memory and tells a CPU. One core picks it up while the others carry on with other visitors.',
        links: [['node:network', 'node:memory', 'the request'], ['node:memory', 'node:cpus', 'one core takes it']], screen: 'Loading' },
      { at: 'node', title: 'Is it already in memory?', active: ['cpus', 'memory'], flows: ['ram'], hidden: ['lid', 'fans'], explode: 0.6,
        now: 'The photo of the shoes is popular, so it is already at hand. The price has to be looked up.', shows: { memory: 'photo: yes, price: no' },
        text: 'Pages that many people want are kept in memory, ready to go. This is called a cache. If the page is there, the drives are not needed at all.',
        links: [['node:cpus', 'node:memory', 'have we got this?']], screen: 'Loading' },
      { at: 'hall:storage', title: 'If not, ask the database', active: [],
        now: 'The shop\'s computer asks another one: what do the red shoes cost, and are there any left?',
        text: 'Prices and stock change, so those come from a database, usually on another server. That is a second trip through the leaf switch, all inside the building.',
        links: [['hall:server', 'hall:leaf', 'what does this cost?'], ['hall:leaf', 'hall:storage', 'passed along']], screen: 'Loading' },
      { at: 'node', title: 'The drives are read', active: ['drives', 'cpus', 'memory'], flows: ['drive', 'ram'], hidden: ['lid', 'fans'], explode: 0.6,
        now: 'The second computer looks up the red shoes, like finding a card in a filing cabinet.', shows: { drives: 'red shoes: $60, 4 left' },
        text: 'The database server reads the record from its drives, and keeps a copy in memory in case someone asks again. Reading memory is hundreds of times quicker than reading even a fast drive.',
        links: [['node:drives', 'node:cpus', 'the record'], ['node:cpus', 'node:memory', 'a copy for next time']], screen: 'Loading' },
      { at: 'node', title: 'Build the page and send it', active: ['cpus', 'network'], flows: ['answer'], hidden: ['lid'], explode: 0.5, view: 'back',
        now: 'Photo, price and stock go onto one page and back to the phone. All of this usually takes less than a second.', shows: { network: 'the finished page' },
        text: 'The web server puts the page together and sends it back the same way. The phone draws it, then asks for the pictures. Each one is another trip like this.',
        links: [['node:cpus', 'node:network', 'the finished page']], screen: 'Red shoes, $60. In stock.' },
    ],
  },
  {
    id: 'switching', title: 'How a switch moves a packet', blurb: 'In one port, out another, in under a millionth of a second.', example: 'A photo is sent from one computer to another.', about: ['switch', 'hall:leaf', 'hall:spine'], read: [READ.switches, READ.teardown, READ.fabric],
    scenes: [
      { at: 'switch', title: 'Light becomes signal', active: ['ports'], flows: ['packet'], hidden: ['lid'], explode: 0.4, view: 'front',
        now: 'The photo is too big to send in one go, so it is cut into about a thousand small pieces. Here comes the first one.', shows: { ports: 'piece 1 of the photo' },
        text: 'A packet arrives as flashes of light. The module in the port turns them into electrical signals. A packet is a small piece of data with an address on the front.',
        links: [['switch:ports', 'switch:chip', 'signals over the board']] },
      { at: 'switch', title: 'Read the address, find the port', active: ['chip'], flows: ['packet'], hidden: ['lid'], explode: 0.7,
        now: 'The switch does not look at the photo. It only reads the label, like someone sorting parcels.', shows: { chip: 'label: "to computer 12"' },
        text: 'The chip reads only the front of the packet. It looks the address up in a table in its own memory, which says which port leads there.',
        links: [['switch:ports', 'switch:chip', 'who is this for?']] },
      { at: 'switch', title: 'Out of exactly one port', active: ['chip', 'ports'], flows: ['forward'], hidden: ['lid'], explode: 0.7,
        now: 'The piece goes out on computer 12\'s cable and no other. The rest of the photo follows the same way.', shows: { ports: 'out to computer 12' },
        text: 'The packet leaves on that port only. If the port is busy, it waits briefly in the chip\'s own memory. If that is full, it is dropped, and the sender usually sends it again.',
        links: [['switch:chip', 'switch:ports', 'this way']] },
      { at: 'switch', title: 'All ports at once', active: ['chip', 'ports'], flows: ['traffic'], hidden: ['lid'], explode: 0.5, view: 'whole', speed: 1,
        now: 'Meanwhile, everyone else\'s photos, messages and videos are passing through too, without mixing.', shows: { chip: 'everyone\'s pieces at once' },
        text: 'The chip does this for every port at the same time, billions of times a second. That is why it needs the biggest cooler in the box.',
        links: [['switch:ports', 'switch:chip', '12.8 Tb/s']] },
      { at: 'switch', title: 'Who fills in the table?', active: ['manager', 'chip'], flows: ['watch'], hidden: ['lid'], explode: 0.7,
        now: 'How did it know where computer 12 is? It remembered from the last time that computer sent something.', shows: { chip: 'computer 12: that cable' },
        text: 'The switch learns from the traffic: when a packet comes in from someone, it notes which port they are on. The control computer keeps the tables in order and shares routes with other switches.',
        links: [['switch:manager', 'switch:chip', 'updates the table']] },
      { at: 'hall:spine', title: 'Leaf to spine to leaf', active: [],
        now: 'If computer 12 were in another rack, each piece would go up to a bigger switch and down again. At the other end, the pieces become a photo again.',
        text: 'To reach another rack, the packet goes up to a spine and down to that rack\'s leaf. It is always exactly three switches, so every rack is equally close. The leaf spreads its traffic over all the spines.',
        links: [['hall:leaf', 'hall:spine', 'up'], ['hall:spine', 'hall:leaf', 'and down to another rack']] },
    ],
  },
  {
    id: 'infiniband', title: 'What makes InfiniBand different', blurb: 'Why GPUs get a network of their own, and the switch that helps with the math.', example: 'One GPU tells another what it learned: after "The sky is", say "blue".', about: ['ib', 'team', 'hall:ib'], read: [READ.infiniband, READ.sharp, READ.ibSwitch],
    scenes: [
      { at: 'ib', title: 'It looks like any other switch', active: ['ports', 'chip'], flows: ['traffic'], hidden: ['lid', 'cooler'], explode: 0.35, view: 'whole', speed: 0.8,
        now: 'Many GPUs are teaching one AI together. They keep sending each other notes, and this box passes the notes along.', shows: { ports: 'note: more "blue"' },
        text: 'Ports in front, one big chip in the middle, fans at the back. Data comes in on one port and leaves on another, 64 links at 400 Gb/s. The difference is in how it behaves.',
        links: [['ib:ports', 'ib:chip', '25.6 Tb/s each way']], closer: 'switch:chip' },
      { at: 'ib', title: 'Nothing is sent until there is room', active: ['ports', 'buffers'], flows: ['credit', 'packet'], hidden: ['lid', 'cooler'], explode: 0.35, view: 'chip', speed: 0.4, key: [['#ffd166', 'Data coming in'], ['#5dffa8', 'Word going back: room for more'], ['#ffb02e', 'Space taken']],
        now: 'It works like a parking garage with a counter at the gate. The note about "blue" only sets off when there is a space for it, so it never gets turned away.', shows: { buffers: 'free or taken' },
        text: 'An ordinary switch that runs out of space throws packets away, and they are sent again. Here each port keeps telling the other end how much space it has, and the sender waits until there is some. Waiting a moment is far quicker than sending twice.',
        links: [['ib:ports', 'ib:buffers', 'a packet takes a space'], ['ib:buffers', 'ib:ports', 'a space is free again']] },
      { at: 'ib', title: 'From one GPU\'s memory to another\'s', active: ['ports', 'chip'], flows: ['packet', 'forward'], hidden: ['lid', 'cooler'], explode: 0.35, view: 'chip', speed: 0.9,
        now: 'The note goes straight from one GPU\'s desk to the other\'s. Nobody has to open it and copy it out on the way.', shows: { chip: 'note: more "blue"' },
        text: 'The network cards at both ends read and write GPU memory directly. No CPU has to copy the data or even look at it. That saves time on every message, and training sends a great many.',
        links: [['server:nics', 'ib:ports', 'straight out of GPU memory'], ['ib:ports', 'server:nics', 'straight into another\'s']], closer: 'server:nics' },
      { at: 'ib', title: 'One manager draws the map', active: ['manager', 'chip'], flows: ['watch'], hidden: ['lid', 'cooler'], explode: 0.6, view: 'whole', speed: 0.3,
        now: 'One planner has drawn the map for the whole network. The note never has to ask for directions.', shows: { manager: 'the map' },
        text: 'Ordinary switches each work out for themselves who is where. An InfiniBand network has one subnet manager that finds everything, gives out addresses and writes the routes into every switch. It can run right here. Others stand by in case it fails.',
        links: [['ib:manager', 'ib:chip', 'the routes'], ['ib:manager', 'ib:ports', 'and to every other switch']], closer: 'switch:manager' },
      { at: 'ib', title: 'The switch can do the adding', active: ['ports', 'adder'], flows: ['sum', 'total'], hidden: ['lid', 'cooler'], explode: 0.35, view: 'chip', speed: 0.6, key: [...SERVER_COLORS.map((c, i): [string, string] => [c, `Server ${i + 1}`]), [EVERYONE, 'The total']],
        now: 'Four servers send four notes. Instead of passing on all four, the switch adds them up and gives everyone one combined note.', shows: { adder: '4 notes in, 1 out' },
        text: 'When GPUs train together, they keep adding up each other\'s corrections. This chip can add the numbers as they pass through and send everyone the total. NVIDIA says that halves the data on the network.',
        links: [['ib:ports', 'ib:adder', 'corrections from each server'], ['ib:adder', 'ib:ports', 'one total for all']], closer: 'team:gpus' },
      { at: 'hall:ib', place: 'InfiniBand cables', title: 'A network of its own', active: [],
        now: 'The GPUs have a private road for their notes. Your questions and answers travel on the ordinary one.',
        text: 'Here they are in the hall, with the purple cables. The GPU servers are also on the ordinary network, for everything else. This one is kept free, so that nothing slows the GPUs down while they work together.',
        links: [['hall:gpu', 'hall:ib', 'GPU traffic only'], ['hall:gpu', 'hall:leaf', 'everything else']] },
    ],
  },
  {
    id: 'routing', title: 'How a router finds the way', blurb: 'Picking one road out of about a million, for every single packet.', example: 'An email is on its way to a friend in Japan.', about: ['router'], read: [READ.routers, READ.hardware, READ.switches],
    scenes: [
      { at: 'router', title: 'A packet from another network', active: ['optics', 'card'], flows: ['packet'], explode: 1, view: 'card',
        now: 'A piece of the email arrives here. Its label has the address of your friend\'s mail server in Japan.', shows: { optics: 'email for Japan' },
        text: 'A switch joins machines inside one network. A router joins networks. This packet came from an internet provider and could be meant for anywhere.',
        links: [['router:optics', 'router:lookup', 'a packet comes in']] },
      { at: 'router', title: 'Find the best match', active: ['lookup'], flows: ['lookup'], explode: 1, view: 'card',
        now: 'Which road leads there? One sign says "Asia", another "Japan" and another "Tokyo". The router follows the most exact one.', shows: { lookup: 'Asia? Japan? Tokyo!' },
        text: 'The lookup chip checks the address against about a million routes. Several may fit, just as a letter could match a country, a city and a street. The most specific one wins.',
        links: [['router:lookup', 'router:lookup', 'which route fits best?']] },
      { at: 'router', title: 'Wait for a turn', active: ['lookup', 'buffers'], flows: ['queue'], explode: 1, view: 'card',
        now: 'The road to Tokyo is busy, so the email waits in that line. Mail for Paris has its own line and goes ahead.', shows: { buffers: 'in line for Tokyo' },
        text: 'If the way out is busy, the packet waits in memory. There is a separate queue for each exit, so one busy road does not hold up packets going elsewhere.',
        links: [['router:lookup', 'router:buffers', 'joins the queue for its exit']] },
      { at: 'router', title: 'Across the fabric', active: ['buffers', 'card', 'fabric', 'cards'], flows: ['fabric'], explode: 1, view: 'whole',
        now: 'The way to Tokyo leaves from another part of the machine. The email is cut up, rushed across and put together again.', shows: { fabric: 'the email, in pieces' },
        text: 'The way out is usually on a different card. Large routers cut the packet into pieces, spread them over all the fabric cards, and put them together again on the other side.',
        links: [['router:card', 'router:fabric', 'in pieces'], ['router:fabric', 'router:cards', 'whole again']] },
      { at: 'router', title: 'On its way', active: ['cards'], flows: ['forward'], explode: 1, view: 'whole',
        now: 'Off it goes to the next router, which does the same. After a dozen or so of these, it is in Japan.', shows: { cards: 'on the way to Tokyo' },
        text: 'It leaves for the next router, which does the same again. A trip across the internet is often ten to twenty hops like this one.',
        links: [['router:cards', 'router:cards', 'out to the next hop']] },
      { at: 'router', title: 'Where the map comes from', active: ['processors', 'cards', 'card'], flows: ['watch'], explode: 0.8, view: 'whole',
        now: 'If a cable under the sea breaks, routers tell each other. The next email to Japan takes another road.', shows: { processors: 'the latest map' },
        text: 'Routers tell each other which networks they can reach. The route processors listen, choose the best routes, and copy the map to every card. When a cable is cut somewhere, the map changes and traffic goes around it.',
        links: [['router:processors', 'router:cards', 'a fresh copy of the map']] },
    ],
  },
  {
    id: 'power', title: 'Power, from the wall to the chip', blurb: 'The voltage falls at each stop, and the current grows.', example: 'The electricity a GPU needs to answer: What color is the sky?', about: ['server', 'gpu', 'backup', 'hall:pdu'], read: [READ.power],
    scenes: [
      { at: 'backup', title: 'Before it reaches the hall', active: ['utility', 'transfer', 'ups', 'batteries', 'panel'], flows: ['utility', 'charge', 'output'], view: 'whole', speed: 0.6,
        now: 'The power for your answer starts like the power in your home, at a line from the grid. Here there are batteries and an engine behind it, just in case.', shows: { panel: 'power for your answer' },
        text: 'A transformer brings the grid\'s high voltage down. The power then goes through a switch that can choose a generator instead, and through a UPS with batteries behind it, ready for the moment the grid fails.',
        links: [['backup:utility', 'backup:transfer', 'from the grid'], ['backup:transfer', 'backup:ups', 'all of it'], ['backup:ups', 'backup:batteries', 'keeps them full'], ['backup:panel', 'hall:pdu', 'clean power']] },
      { at: 'hall:pdu', title: 'Into the server room', active: [],
        now: 'Next it reaches the server room. This cabinet is a very big version of the box with the breakers.',
        text: 'From there it reaches this unit. Here it is split into circuits, each with its own breaker.',
        links: [['hall:pdu', 'hall:gpu', 'along the busway to the rack']] },
      { at: 'server', title: 'AC becomes DC', active: ['psus'], flows: ['power'], hidden: TOP, explode: 0.6, view: 'back',
        now: 'This is the job of the brick on your laptop\'s charger. The server has six of them, much bigger.', shows: { psus: 'like a laptop charger' },
        text: 'Wall power swings back and forth, called AC. Chips need a steady push, called DC. Six supplies do the change, and four are enough, so two can fail.',
        links: [['hall:pdu', 'server:psus', 'AC in, on separate feeds']] },
      { at: 'server', title: 'Along the copper bars', active: ['psus', 'gpus'], flows: ['power'], hidden: TOP, explode: 0.5,
        now: 'The power for your answer now runs along bars of copper, because a normal wire would get far too hot.', shows: { gpus: 'waiting for power' },
        text: 'About 50 volts travels along thick copper to the GPUs. Higher voltage means less current for the same power, and less current means less waste on the way.',
        links: [['server:psus', 'server:gpus', 'about 50 V DC']] },
      { at: 'gpu', title: 'The last few centimeters', active: ['board', 'power', 'die'], flows: ['power'], hidden: ['plate'], explode: 0.3, view: 'whole', speed: 1,
        now: 'Right beside the chip, the push is turned down to less than that of an AA battery, but with an enormous flow behind it.', shows: { die: 'less push than an AA battery' },
        text: 'Around the chip, these stages bring it down to about 1 volt. At 700 watts that is hundreds of amps, more current than a whole house draws. Current like that can only travel a few centimeters without wasting a lot.',
        links: [['gpu:board', 'gpu:power', 'about 50 V'], ['gpu:power', 'gpu:die', 'about 1 V, hundreds of amps']] },
      { at: 'gpu', title: 'And then it is heat', active: ['die', 'plate'], flows: ['heat'], explode: 0.45, view: 'whole', speed: 1,
        now: 'The chip works out "blue". The electricity that did it is now warmth, like in a phone that has been busy.', shows: { die: '"Blue", and a lot of heat' },
        text: 'Billions of tiny switches flip on and off, and nearly all of the energy ends up as heat. Getting it out again is the other half of the job. The next walkthrough follows it.',
        links: [['gpu:die', 'gpu:plate', 'up to 700 W of heat']] },
    ],
  },
  {
    id: 'heat', title: 'Heat, from the chip to the sky', blurb: 'Where all that power goes in the end.', example: 'The warmth left over after a GPU has answered: What color is the sky?', about: ['gpu', 'server', 'hall:cdu', 'hall:chiller', 'hall:crah', 'hall:crac'], read: [READ.liquid, READ.cooling],
    scenes: [
      { at: 'gpu', title: 'Out of the chip', active: ['die', 'plate'], flows: ['heat', 'coolant'], explode: 0.45, view: 'whole', speed: 1,
        now: 'The answer has gone out, but the chip is hot from working on it. Liquid flows past to carry the heat away, like in a car engine.', shows: { die: 'warm from answering' },
        text: 'The chip makes as much heat as a small heater, in an area smaller than a matchbox. A copper plate presses against it, and coolant runs between thin fins inside.',
        links: [['gpu:die', 'gpu:plate', 'through copper'], ['gpu:plate', 'server:coolant', 'into the coolant']] },
      { at: 'server', title: 'Out of the server', active: ['gpus', 'coolant'], flows: ['coolant'], hidden: ['lid', 'fans'], explode: 0.5, speed: 1,
        now: 'The liquid is now warm, and it takes the heat from your answer out through the back of the server.', shows: { coolant: 'warm going out' },
        text: 'Each GPU has a cool hose in and a warm hose out. They all join two large pipes that leave at the back.',
        links: [['server:coolant', 'server:gpus', 'cool, about 30 °C'], ['server:gpus', 'server:coolant', 'warmer']] },
      { at: 'server', title: 'The rest goes by air', active: ['fans', 'memory', 'cpus', 'nics'], flows: ['air'], hidden: ['lid', 'coolant'], explode: 0.6, view: 'whole', speed: 1,
        now: 'The smaller parts warmed up a little too. For them, a strong fan is enough, like the one in a desktop computer.', shows: { fans: 'blowing the rest out' },
        text: 'Memory, drives, network cards and power supplies get warm too. Fans pull cold air in at the front and push it out hot at the back.',
        links: [['server:fans', 'server:nics', 'air, front to back']] },
      { at: 'crah', title: 'Air handlers cool the air', active: ['filters', 'coil', 'fans'], flows: ['air', 'facility'], explode: 0.2, view: 'whole', speed: 0.8,
        now: 'The warm air is blown past cold pipes and comes out cool. An air conditioner at home feels the same.', shows: { coil: 'warm air in, cool air out' },
        text: 'The hot air goes back to these machines. They blow it across a coil of cold water and send it out again under the floor.',
        links: [['server:fans', 'crah:filters', 'hot air'], ['crah:coil', 'chiller:pipes', 'heat, now in water']] },
      { at: 'cdu', title: 'The coolant hands over its heat', active: ['exchanger', 'pipes', 'pumps'], flows: ['coolant', 'facility', 'heat'], hidden: ['controls'], explode: 0.4, view: 'whole', speed: 0.8,
        now: 'The warm liquid passes its heat to the building\'s water, the way a hot drink warms your hands through the cup.', shows: { exchanger: 'heat changes hands' },
        text: 'The warm coolant comes here. Its heat passes through thin metal plates into the building\'s own water. The two liquids never mix. The cooled liquid is pumped back to the servers.',
        links: [['server:coolant', 'cdu:exchanger', 'warm coolant'], ['cdu:pumps', 'server:coolant', 'cool again']] },
      { at: 'chiller', title: 'Outside', active: ['evaporator', 'compressors', 'condenser', 'fans', 'pipes'], flows: ['facility', 'outside'], explode: 0.1, view: 'whole', speed: 0.8,
        now: 'The heat from your answer ends up in the open air above the building. If you stood there, you would feel a warm wind.', shows: { fans: 'a warm wind' },
        text: 'The chiller moves the heat out of the water and into the air outside. Every watt that went into the chips leaves here. The less power this last part uses, the better the building\'s PUE, the efficiency score you see in the game.',
        links: [['chiller:pipes', 'chiller:evaporator', 'warm water'], ['chiller:fans', 'chiller:condenser', 'air, taking the heat away']] },
    ],
  },
  {
    id: 'rack', title: 'How a rack is wired', blurb: 'What the switch at the top does for the servers below it.', example: 'The shop\'s web server asks its neighbor for the price of some red shoes.', about: ['rack', 'node', 'switch', 'hall:rack', 'hall:leaf', 'hall:server'], read: [READ.tor, READ.racks, READ.fabric],
    scenes: [
      { at: 'rack', title: 'One rack, fourteen computers', active: ['servers', 'server', 'blanks'], flows: ['air'], explode: 1, view: 'server', speed: 0.5,
        now: 'Think of an apartment building with fourteen homes. The shop\'s web server lives in one, and the price list lives in another.', shows: { servers: '14 neighbors' },
        text: 'From the front you see servers, with covers over the empty spaces. One server is pulled out so you can see inside. Each one breathes in cold air here and blows it out at the back, where all the cables are.',
        links: [['rack:servers', 'rack:frame', 'held on rails']] },
      { at: 'rack', title: 'Two servers talk to each other', active: ['copper', 'leaf', 'servers'], flows: ['local'], explode: 0, view: 'whole', speed: 0.4,
        now: '"What do the red shoes cost?" goes up to the switch and down to the neighbor. "$60" comes back the same way.', shows: { leaf: '"What do the shoes cost?"' },
        text: 'A web server needs something from the database server below it. The message goes up one cable to the switch, which reads the address and sends it down the right one. It never leaves the rack, and no other server sees it.',
        closer: 'switch:chip',
        links: [['rack:servers', 'rack:leaf', 'up its own cable'], ['rack:leaf', 'rack:servers', 'down to the right one']] },
      { at: 'rack', title: 'Two of everything that matters', active: ['pdus', 'servers'], flows: ['power'], explode: 0, view: 'whole', speed: 0.5,
        now: 'If one power strip dies while someone is buying the shoes, the servers carry on with the other one.', shows: { pdus: 'one can fail' },
        text: 'Each server has a cord on both power strips, so losing one feed turns nothing off. This rack has only one switch, though. If it fails, all fourteen servers are cut off. That is why important racks have two.',
        links: [['hall:pdu', 'rack:pdus', 'feeds A and B'], ['rack:pdus', 'rack:servers', 'a cord from each']] },
      { at: 'rack', title: 'Out to the rest of the hall', active: ['copper', 'leaf', 'fiber'], flows: ['uplink'], explode: 0, view: 'leaf', speed: 0.6,
        now: 'The photo of the shoes is kept in another rack. That request has to leave the building by the shared front door.', shows: { fiber: '"Send me the photo"' },
        text: 'If the other server is in a different rack, the message goes out on one of the fibers. All fourteen servers share these four. That works because they are rarely all busy at once.',
        links: [['rack:servers', 'rack:leaf', 'one cable each'], ['rack:leaf', 'rack:fiber', 'shared by everyone']] },
      { at: 'hall:spine', title: 'Up to a spine, down to another rack', active: [],
        now: 'It goes up to a switch that knows every rack, and down to the one with the photo.',
        text: 'Each fiber leads to a spine switch, and every rack is connected to all of them. From here it is one more hop down to any other rack in the hall.',
        links: [['hall:leaf', 'hall:spine', 'fiber'], ['hall:spine', 'hall:leaf', 'to the other rack']] },
    ],
  },
  {
    id: 'liquid', title: 'How liquid cooling works', blurb: 'One loop through the servers, another through the building, and the place where they meet.', example: 'A GPU has been answering questions all afternoon and is getting hot.', about: ['cdu', 'server', 'gpu', 'hall:cdu', 'hall:gpu_rack'], read: [READ.cdu, READ.liquid, READ.cduParts],
    scenes: [
      { at: 'gpu', title: 'The coolant picks up heat', active: ['die', 'plate'], flows: ['heat', 'coolant'], explode: 0.45, view: 'whole', speed: 1,
        now: 'Cool liquid runs over the hot chip and takes the heat along, like holding a burnt finger under cold water.', shows: { plate: 'cool in, warm out' },
        text: 'Liquid carries far more heat than air. It runs through a copper plate pressed onto the chip and leaves about ten degrees warmer.',
        links: [['gpu:die', 'gpu:plate', 'heat']] },
      { at: 'cdu', title: 'Warm liquid arrives', active: ['pipes', 'tank'], flows: ['coolant'], hidden: ['controls'], explode: 0.4, view: 'whole', speed: 0.7,
        now: 'The warm liquid from this GPU and all its neighbors arrives at one machine.', shows: { pipes: 'warm from the GPUs' },
        text: 'The hoses from every server join into one pipe that ends here. A small tank gives the liquid room to grow as it warms, so the pressure stays steady.',
        links: [['server:coolant', 'cdu:pipes', 'warm, through the red pipe']] },
      { at: 'cdu', title: 'Heat crosses, liquids do not', active: ['exchanger', 'pipes'], flows: ['coolant', 'facility', 'heat'], hidden: ['controls'], explode: 0.4, view: 'exchanger', speed: 0.7,
        now: 'The heat moves over to the building\'s water. The two never touch, like soup that cools in a bowl standing in cold water.', shows: { exchanger: 'warm | metal | cool' },
        text: 'Warm coolant flows on one side of each thin plate and cooler building water on the other. The heat goes through the metal. Keeping them apart means dirt in the building\'s pipes never reaches the narrow channels on the chips.',
        links: [['cdu:pipes', 'cdu:exchanger', 'warm coolant'], ['chiller:pipes', 'cdu:exchanger', 'cool building water']] },
      { at: 'cdu', title: 'The valve holds the temperature', active: ['valve', 'controls', 'pipes'], flows: ['facility'], explode: 0.6, view: 'whole', speed: 0.7,
        now: 'It is like finding the right spot on a shower knob. Too warm and the GPU suffers, too cold and everything drips.', shows: { valve: 'not too cold' },
        text: 'The controls open or close the water valve to keep the coolant steady. Colder is not better. Below the dew point, water from the air would form on the pipes, the way it does on a cold glass.',
        links: [['cdu:controls', 'cdu:valve', 'a little more, a little less']] },
      { at: 'cdu', title: 'Pumped back, and filtered', active: ['pumps', 'filters', 'pipes'], flows: ['coolant'], hidden: ['controls'], explode: 0.4, view: 'whole', speed: 1,
        now: 'Cool and clean again, the liquid goes back to the GPU, which never had to stop answering.', shows: { pumps: 'cool, back to the GPUs' },
        text: 'One pump pushes the cool liquid through the filter and out to the servers. The other waits. If the flow stopped, the chips would have to slow down or shut off within seconds.',
        links: [['cdu:exchanger', 'cdu:pumps', 'cool liquid'], ['cdu:pumps', 'cdu:filters', 'catches the dirt'], ['cdu:filters', 'server:coolant', 'back to the servers']] },
    ],
  },
  {
    id: 'air', title: 'Keeping hot and cold air apart', blurb: 'What goes wrong in an open hall, and two ways to fix it.', example: 'It is a busy afternoon for the server at the very top of a rack.', about: ['aisle', 'rack', 'crah', 'crac', 'hall:aisle', 'hall:crah', 'hall:crac', 'hall:rack'], read: [READ.contain, READ.hotCold, READ.airflow],
    scenes: [
      { at: 'aisle', title: 'Cold air comes up through the floor', active: ['handler', 'floor', 'racks'], flows: ['supply'], hidden: ['cold', 'hot'], view: 'whole', speed: 0.6,
        now: 'Our server takes a breath of cold air from the aisle in front of it.', shows: { racks: 'breathing in cold air' },
        text: 'The air handler blows cold air under the raised floor. It comes up through tiles with holes, right where the racks breathe in.',
        links: [['aisle:handler', 'aisle:floor', 'cold air'], ['aisle:floor', 'aisle:racks', 'into the fronts']] },
      { at: 'aisle', title: 'In an open hall, it mixes', active: ['racks', 'handler'], flows: ['supply', 'exhaust', 'recirc', 'bypass'], hidden: ['cold', 'hot'], view: 'cold', speed: 0.7,
        now: 'Being at the top, it breathes in hot air that has drifted over from behind. It is like sitting next to an open oven.', shows: { racks: 'too hot at the top' },
        text: 'Hot air drifts over the racks and is breathed in again, so the servers at the top run hottest. Some cold air also floats off without cooling anything. Staff often answer by making the whole hall colder, which costs a lot.',
        links: [['aisle:racks', 'aisle:racks', 'their own hot air, again'], ['aisle:floor', 'aisle:handler', 'cold air that did no work']] },
      { at: 'aisle', title: 'Fix one: close in the cold aisle', active: ['cold', 'racks', 'floor'], flows: ['supply', 'exhaust'], hidden: ['hot'], view: 'cold', speed: 0.5,
        now: 'Now it has a cold room in front of it, like the inside of a fridge. Only cold air reaches it.', shows: { cold: 'like inside a fridge' },
        text: 'Doors and a roof turn the cold aisle into a small room. The only way out is through the servers. It is easy to add to an older hall, but everywhere else gets hot.',
        links: [['aisle:floor', 'aisle:cold', 'fills with cold air'], ['aisle:cold', 'aisle:racks', 'the only way out']] },
      { at: 'aisle', title: 'Fix two: close in the hot aisle', active: ['hot', 'racks', 'ceiling'], flows: ['supply', 'ducted'], hidden: ['cold'], view: 'hot', speed: 0.5,
        now: 'Or the hot side gets the walls and a chimney, like a hood over a stove. Our server breathes cool air again.', shows: { hot: 'like a hood over a stove' },
        text: 'Now the hot aisle is the closed room, with a chimney to the ceiling. The hall stays cool and nice to work in. The air also comes back hotter, which makes the cooling more efficient. New buildings often choose this.',
        links: [['aisle:racks', 'aisle:hot', 'hot air'], ['aisle:hot', 'aisle:ceiling', 'straight up'], ['aisle:ceiling', 'aisle:handler', 'and back']] },
      { at: 'aisle', title: 'Close the small gaps too', active: ['blanks', 'racks'], flows: ['supply'], hidden: ['cold', 'hot', 'ceiling'], view: 'whole', speed: 0.5,
        now: 'A closed door does not help if a window is open. These covers shut the windows inside the rack.', shows: { blanks: 'shut the windows' },
        text: 'Doors and walls do much less if air slips through empty spaces inside the racks. Plain covers fix that for a few dollars each.',
        links: [['aisle:blanks', 'aisle:racks', 'no way through']] },
      { at: 'hall:aisle', title: 'What that looks like for real', active: [],
        now: 'Walk through these doors and it is cool. Our server would be on your left or right, comfortable at last.',
        text: 'Here is a cold aisle with its doors shut. Walk up and they slide open. The next aisle over is a hot one that was left open, so you can see the difference.',
        links: [['hall:crah', 'hall:aisle', 'cold air, under the floor']] },
      { at: 'crah', title: 'Where the savings come from', active: ['fans', 'coil', 'valve', 'controls'], flows: ['air', 'facility'], explode: 0.2, view: 'whole', speed: 0.3,
        now: 'Our server is cool with less effort. The fans can slow down, and the power bill goes down with them.', shows: { fans: 'slower and cheaper' },
        text: 'With no air wasted, the fans can slow down and the water can be warmer. Closing the cold aisle can cut the energy for cooling by up to 30 percent. A study by one maker of these systems found that closing the hot aisle saves even more.',
        links: [['crah:controls', 'crah:fans', 'slower'], ['crah:controls', 'crah:valve', 'less cold water']] },
    ],
  },
  {
    id: 'cold', title: 'How a chiller makes cold', blurb: 'The trick inside every fridge, at the size of a bus.', example: 'The same thing your fridge does at home, for a whole building.', about: ['chiller', 'crac', 'hall:chiller', 'hall:crac'], read: [READ.chiller, READ.crac, READ.warmer],
    scenes: [
      { at: 'chiller', title: 'Warm water comes back', active: ['pipes', 'evaporator'], flows: ['facility'], explode: 0.1, view: 'whole', speed: 0.7,
        now: 'Putting warm food in the fridge brings heat inside. Here the heat arrives in water from the hall.', shows: { pipes: 'the warm food' },
        text: 'Water has been through the air handlers and the coolant units and picked up the hall\'s heat. Now it goes into a long barrel full of tubes.',
        links: [['crah:coil', 'chiller:pipes', 'warm water'], ['chiller:pipes', 'chiller:evaporator', 'into the barrel']] },
      { at: 'chiller', title: 'Boiling something cold', active: ['evaporator'], flows: ['facility', 'refrigerant'], explode: 0.2, view: 'evaporator', speed: 0.7,
        now: 'The cold wall inside your fridge takes heat out of the food. This barrel does it to the water.', shows: { evaporator: 'the cold wall of the fridge' },
        text: 'The tubes hold a refrigerant that boils when it is still very cold. Boiling takes heat, and it takes that heat from the water around it. The water leaves colder and the refrigerant leaves as gas.',
        links: [['chiller:evaporator', 'chiller:pipes', 'cold water, back to the hall']] },
      { at: 'chiller', title: 'Squeeze it until it is hot', active: ['compressors'], flows: ['refrigerant'], explode: 0.2, view: 'compressors', speed: 0.8,
        now: 'This is the part of your fridge that hums.', shows: { compressors: 'the part that hums' },
        text: 'The compressors press the gas together, like a bicycle pump that gets warm. Now it is hotter than the air outside. This is where most of the chiller\'s electricity goes.',
        links: [['chiller:evaporator', 'chiller:compressors', 'cold gas'], ['chiller:compressors', 'chiller:condenser', 'hot gas']] },
      { at: 'chiller', title: 'Let the heat go', active: ['condenser', 'fans'], flows: ['refrigerant', 'outside'], explode: 0.2, view: 'whole', speed: 0.9,
        now: 'Feel behind your fridge and it is warm there. That is the heat from the food, on its way out. Here, fans blow it into the sky.', shows: { condenser: 'the warm back of the fridge' },
        text: 'Fans pull outside air past the hot coils. The heat moves into that air and blows away, and the gas turns back into a liquid. The colder it is outside, the easier this gets.',
        links: [['chiller:fans', 'chiller:condenser', 'outside air']] },
      { at: 'chiller', title: 'And make it cold again', active: ['valve', 'evaporator'], flows: ['refrigerant'], explode: 0.2, view: 'valve', speed: 0.7,
        now: 'A spray can gets cold when you use it, and for much the same reason. Now the fridge is ready for more warm food.', shows: { valve: 'cold, like a spray can' },
        text: 'The liquid is forced through a narrow valve. Its pressure falls, its temperature drops, and it is ready to boil again. Then the circle starts over.',
        links: [['chiller:condenser', 'chiller:valve', 'warm liquid'], ['chiller:valve', 'chiller:evaporator', 'very cold']] },
      { at: 'crac', title: 'The same trick in a smaller box', active: ['coil', 'compressors', 'condenser', 'valve'], flows: ['refrigerant', 'air', 'outside'], explode: 0.2, view: 'whole', speed: 0.7,
        now: 'If the chiller is a fridge for the building, this is one for a single room.', shows: { coil: 'one room\'s fridge' },
        text: 'An air conditioner does all of this by itself. It cools the air directly, with no water in between. That is simpler for a small hall. A big one is cheaper to run with one large chiller and many air handlers.',
        links: [['crac:coil', 'crac:compressors', 'cold gas'], ['crac:compressors', 'crac:condenser', 'hot gas'], ['crac:condenser', 'crac:valve', 'warm liquid'], ['crac:valve', 'crac:coil', 'very cold']] },
    ],
  },
]
export const isIncident = (j: Journey) => INCIDENTS.includes(j)
export const journey = (id: string) => [...JOURNEYS, ...INCIDENTS].find((j) => j.id === id)
export const journeysAbout = (what: string) => JOURNEYS.filter((j) => j.about.includes(what))
export const incidentsAbout = (what: string) => INCIDENTS.filter((j) => j.about.includes(what))
/** Where a scene happens, in words. Out in the hall that is what you stand in front of */
export const whereName = (s: Scene) => s.place ?? (s.at.startsWith('hall:') ? partName(s.at as Place) ?? s.title : MACHINES[s.at as Machine].label)

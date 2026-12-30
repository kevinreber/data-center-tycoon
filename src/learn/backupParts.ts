// What the Learning Hall says about backup power. A generic plant with typical figures, not one product.
import type { PartInfo } from './content'
import { READ } from './reading'

export const BACKUP_PARTS: PartInfo[] = [
  { id: 'utility', name: 'Transformer', fact: 'Power from the grid', text: 'Power arrives from the electricity company at a high voltage. This brings it down to a level the building can use. On a normal day everything runs from here.',
    look: 'The ribs on the sides are filled with oil that carries heat away. The cone shapes on top keep the high-voltage wires apart from the metal case.',
    more: { see: ['hall:pdu', 'backup:transfer'], read: [READ.power] } },
  { id: 'transfer', name: 'Transfer switch', fact: 'Picks the source', text: 'It watches the grid all the time. When the grid fails, it tells the generator to start, waits until its power is steady, and then moves the building over. When the grid is back and stable, it switches back.',
    look: 'Follow the copper arm. It can touch the grid side or the generator side, but never both at once.',
    more: { see: ['backup:generator', 'backup:ups'], read: [READ.backup] } },
  { id: 'generator', name: 'Diesel generator', fact: 'Ready in 10 to 15 seconds', text: 'A large engine that turns a generator. It can carry the building for as long as it gets fuel, but it needs some seconds to start. That gap is why the batteries exist.',
    look: 'The fan and radiator are at one end, the engine is in the middle, and the round part at the other end makes the electricity.',
    more: { see: ['backup:tank', 'backup:batteries'], read: [READ.backup, READ.power] } },
  { id: 'tank', name: 'Fuel tank', fact: 'Many hours of diesel', text: 'It sits right under the engine. Bigger sites have more tanks and a contract for deliveries, because a storm that cuts the power can also close the roads.',
    look: 'The gauge on the side shows how full it is.',
    more: { see: ['backup:generator'], read: [READ.backup] } },
  { id: 'ups', name: 'UPS', fact: 'No gap at all', text: 'Short for uninterruptible power supply. In this type, all power passes through it all the time, so when the grid fails the servers do not notice. It simply starts taking energy from the batteries.',
    look: 'The drawers are power modules. There is one more than needed, so one can be swapped while the rest keep working.',
    more: { see: ['backup:batteries', 'server:psus'], read: [READ.power, READ.outages] } },
  { id: 'batteries', name: 'Batteries', fact: 'Minutes, not hours', text: 'They carry the whole load from the moment the grid fails until the generator is ready. They wear out with age and heat, so they are tested often and replaced before they fail.',
    look: 'Many small batteries joined in a row. One weak one can let the whole row down.',
    more: { see: ['backup:ups', 'backup:generator'], read: [READ.backup] } },
  { id: 'panel', name: 'Output panel', fact: 'On to the hall', text: 'Clean power leaves from here and goes to the PDUs in the hall. Many sites have two complete sets of all this, called A and B, and every rack gets a cable from each.',
    look: 'Each switch protects one cable to the hall.',
    more: { see: ['hall:pdu', 'rack:pdus'], read: [READ.power] } },
]

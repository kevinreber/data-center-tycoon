// What each technician looks like. Anything a staff member doesn't specify is picked from their id.
import type { StaffLook, StaffRole } from '@/stores/types'

const OPTIONS = {
  figure: ['straight', 'feminine'],
  build: ['slim', 'average', 'broad', 'muscular', 'heavy'],
  face: ['soft', 'oval', 'square'],
  hair: ['short', 'quiff', 'buzz', 'bald', 'curly', 'bun', 'ponytail', 'long'],
  beard: ['none', 'none', 'full', 'moustache'],
  headwear: ['none', 'none', 'none', 'cap', 'headset'],
  skin: ['#e3b594', '#c98f68', '#a5704a', '#7a4d32', '#543423'],
  hairColor: ['#1b1512', '#33231a', '#4d3524', '#7a4526', '#a98550', '#6b6660'],
  shirt: ['#2c3846', '#5a6672', '#7d8a94', '#4a4d52', '#5b3f45', '#c4c9cc'],
  trousers: ['#23272d', '#34506e', '#85765a', '#4d5257', '#4b513c'],
  shoes: ['#15171a', '#5a3d28', '#b9bec2'],
} as const

/** Independent per trait, so people hired one after another don't come out alike */
function roll(id: string, trait: string): number {
  let h = 2166136261
  for (const ch of `${trait}:${id}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  h = Math.imul(h ^ (h >>> 15), 2246822507)
  h = Math.imul(h ^ (h >>> 13), 3266489909)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

export function lookFor(id: string, role: StaffRole, given: Partial<StaffLook> = {}): StaffLook {
  const pick = <T,>(trait: string, list: readonly T[]) => list[Math.floor(roll(id, trait) * list.length)]
  const figure = given.figure ?? pick('figure', OPTIONS.figure)
  const feminine = figure === 'feminine'
  const look: StaffLook = {
    figure,
    build: pick('build', OPTIONS.build),
    height: (feminine ? 0.91 : 0.95) + roll(id, 'height') * 0.12,
    face: feminine ? 'soft' : pick('face', OPTIONS.face),
    hair: pick('hair', feminine ? ['long', 'ponytail', 'bun', 'curly', 'short'] as const : OPTIONS.hair.slice(0, 6)),
    beard: feminine ? 'none' : pick('beard', OPTIONS.beard),
    headwear: role === 'electrician' ? 'hardhat' : role === 'security_officer' ? 'cap' : pick('headwear', OPTIONS.headwear),
    glasses: roll(id, 'glasses') < 0.35,
    longSleeves: roll(id, 'sleeves') < 0.5,
    skin: pick('skin', OPTIONS.skin),
    hairColor: pick('hairColor', OPTIONS.hairColor),
    shirt: pick('shirt', OPTIONS.shirt),
    trousers: pick('trousers', OPTIONS.trousers),
    shoes: pick('shoes', OPTIONS.shoes),
  }
  if (role === 'security_officer') Object.assign(look, { shirt: '#20262d', trousers: '#1b1f25', shoes: '#15171a' })
  return { ...look, ...given }
}

/** Whether an address points into the Learning Hall. On its own, so the game can ask without loading the hall */
export const isLearnLink = (hash: string) => hash === '#learn' || hash.startsWith('#learn/')

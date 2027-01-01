import { cards } from './content'
import type { ChildId, GameId, ThemeId } from './shared'

/** Progress of a child. Settings and PIN live in the main process, answers in the journal. */
interface Progress {
  version: 1
  theme: ThemeId | null
  missions: number
  /** Number of missions when the games appeared: they open one by one from here. */
  base: number | null
  /** Opened cards of the hangar. */
  cards: string[]
  /** Games whose example has been shown. */
  seenGames: GameId[]
}

/** The child whose progress is read and written by default. */
let current: ChildId = 'dima'

export function setChild(child: ChildId): void {
  current = child
}

export const currentChild = () => current

// Дима's progress keeps the key it had before there were two children.
const keyOf = (child: ChildId) => (child === 'dima' ? 'trainer-progress' : `trainer-progress-${child}`)

export function loadProgress(child: ChildId = current): Progress {
  const empty: Progress = { version: 1, theme: null, missions: 0, base: null, cards: [], seenGames: [] }
  try {
    const saved = JSON.parse(localStorage.getItem(keyOf(child)) ?? '') as Progress
    if (saved.version !== 1) return empty
    const known = new Set(cards.map((c) => c.id))
    // The hangar was filled with a new set: old card names no longer count.
    return { ...empty, ...saved, cards: (saved.cards ?? []).filter((id) => known.has(id)) }
  } catch {
    return empty
  }
}

export function saveProgress(change: Partial<Progress>): void {
  localStorage.setItem(keyOf(current), JSON.stringify({ ...loadProgress(), ...change }))
}

export function missionsSinceGames(child: ChildId = current): number {
  const { missions, base } = loadProgress(child)
  return base === null ? 0 : missions - base
}

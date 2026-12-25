import type { ThemeId } from './content'

/** Progress of the child. Settings and PIN live in the main process. */
interface Progress {
  version: 1
  theme: ThemeId | null
  missions: number
}

const KEY = 'trainer-progress'

export function loadProgress(): Progress {
  const empty: Progress = { version: 1, theme: null, missions: 0 }
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '') as Progress
    return saved.version === 1 ? { ...empty, ...saved } : empty
  } catch {
    return empty
  }
}

export function saveProgress(change: Partial<Progress>): void {
  localStorage.setItem(KEY, JSON.stringify({ ...loadProgress(), ...change }))
}

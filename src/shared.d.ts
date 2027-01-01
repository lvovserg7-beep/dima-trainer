export type ChildId = 'dima' | 'veronika'

export type ThemeId = 'cars' | 'robots' | 'space' | 'animals' | 'sea' | 'farm'

export type GameId = 'build' | 'truth' | 'pairs' | 'odd' | 'order' | 'story'

export type TaskType = GameId | 'find' | 'name' | 'bridge' | 'word' | 'math'

export interface Settings {
  intervalMinutes: number
  /** Number of tasks; 0 means it grows by itself from 5 to 8. */
  missionLength: number
  /** 0-1 syllables, 2-3 words of two open syllables, 4 closed syllables, 5 long words. */
  readingStep: number
  /** The step follows the child's results. */
  autoLevel: boolean
  mathLevel: number
  autoStart: boolean
  /** "Wait" in the warning window moves the mission by this much. */
  postponeMinutes: number
  /** Added to the next interval if the child starts the mission early. */
  bonusMinutes: number
  /** Number of tasks per mission in which the child can get help; null means unlimited. */
  hintLimit: number | null
  /** Games switched off by the parent. The others open one by one. */
  disabledGames: GameId[]
}

/** One solved task. "Hint" was asked for by the child, "mistake" means a wrong choice; both are possible. */
export interface AnswerEntry {
  kind: 'answer'
  at: string
  mission: string
  type: TaskType
  step: number
  /** Syllable, word, example or statement. */
  item: string
  hint: boolean
  mistake: boolean
  /** How far up the help ladder the task went. */
  help: number
  wrong: string[]
  seconds: number
}

export interface MissionEntry {
  kind: 'mission'
  at: string
  mission: string
  state: 'start' | 'completed' | 'parent'
  theme?: ThemeId
}

export type JournalEntry = AnswerEntry | MissionEntry

export interface TrainerState {
  /** Settings of every child. */
  profiles: Record<ChildId, Settings>
  /** Who played last. */
  lastChild: ChildId
  hasPin: boolean
  enabled: boolean
  authorized: boolean
  version: string
  update?: UpdateStatus
}

export type UpdateState = 'idle' | 'checking' | 'none' | 'available' | 'downloading' | 'ready' | 'error' | 'dev'

export interface UpdateStatus {
  state: UpdateState
  current: string
  latest?: string
  percent?: number
  message?: string
}

export interface TrainerApi {
  getState(): Promise<TrainerState>
  ready(): Promise<void>
  createPin(pin: string): Promise<boolean>
  unlockSettings(pin: string): Promise<boolean>
  saveSettings(child: ChildId, settings: Settings): Promise<void>
  /** The child who is going to play this break. */
  chooseChild(child: ChildId): Promise<void>
  startBreak(): Promise<void>
  /** Opens a mission in an ordinary window: nothing is locked or recorded. */
  startTrial(child: ChildId, game?: GameId): Promise<void>
  setEnabled(enabled: boolean): Promise<void>
  quit(): Promise<void>
  missionNow(): Promise<void>
  missionWait(): Promise<void>
  missionCompleted(): Promise<void>
  finishBreak(): Promise<void>
  parentExit(pin: string): Promise<boolean>
  getJournal(child: ChildId): Promise<JournalEntry[]>
  addJournal(entries: JournalEntry[]): Promise<void>
  clearJournal(child: ChildId): Promise<boolean>
  /** Returns the path of the saved file, or null if the parent cancelled. */
  exportJournal(child: ChildId, csv: string): Promise<string | null>
  reportStep(step: number): Promise<void>
  checkUpdate(): Promise<UpdateStatus>
  installUpdate(): Promise<UpdateStatus>
  onUpdateStatus(listener: (status: UpdateStatus) => void): () => void
}

declare global {
  interface Window {
    trainer?: TrainerApi
  }
}

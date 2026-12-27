export interface Settings {
  intervalMinutes: number
  missionLength: number
  readingLevel: number
  mathLevel: number
  autoStart: boolean
  /** "Wait" in the warning window moves the mission by this much. */
  postponeMinutes: number
  /** Added to the next interval if the child starts the mission early. */
  bonusMinutes: number
  /** Number of tasks per mission in which the child can get help; null means unlimited. */
  hintLimit: number | null
}

export interface TrainerState {
  settings: Settings
  hasPin: boolean
  enabled: boolean
  authorized: boolean
  version: string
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
  saveSettings(settings: Settings): Promise<void>
  startBreak(): Promise<void>
  setEnabled(enabled: boolean): Promise<void>
  quit(): Promise<void>
  missionNow(): Promise<void>
  missionWait(): Promise<void>
  missionCompleted(): Promise<void>
  finishBreak(): Promise<void>
  parentExit(pin: string): Promise<boolean>
  checkUpdate(): Promise<UpdateStatus>
  installUpdate(): Promise<UpdateStatus>
  onUpdateStatus(listener: (status: UpdateStatus) => void): () => void
}

declare global {
  interface Window {
    trainer?: TrainerApi
  }
}

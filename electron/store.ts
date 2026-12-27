import { app } from 'electron'
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Settings } from '../src/shared'
import { newCycle, type Cycle } from './schedule'

const VERSION = 1

export interface Data {
  version: number
  settings: Settings
  pin: { salt: string; hash: string } | null
  timer: { seconds: number; savedAt: number }
  pendingMission: boolean
  /** Switched off by the parent: stays in the tray, but no timer and no breaks. */
  enabled: boolean
  cycle: Cycle
  /** Media apps paused by us; kept so a restart can still resume them. */
  pausedMedia: string[]
}

export const defaultSettings: Settings = {
  intervalMinutes: 20,
  missionLength: 8,
  readingLevel: 1,
  mathLevel: 1,
  autoStart: true,
  postponeMinutes: 3,
  bonusMinutes: 5,
  hintLimit: null,
}

const file = () => join(app.getPath('userData'), 'settings.json')

export function loadData(): Data {
  const empty: Data = {
    version: VERSION,
    settings: { ...defaultSettings },
    pin: null,
    timer: { seconds: 0, savedAt: Date.now() },
    pendingMission: false,
    enabled: true,
    cycle: newCycle(),
    pausedMedia: [],
  }
  try {
    const saved = JSON.parse(readFileSync(file(), 'utf8')) as Partial<Data>
    if (saved.version !== VERSION) return empty
    return { ...empty, ...saved, settings: { ...empty.settings, ...saved.settings } }
  } catch {
    return empty
  }
}

export function saveData(data: Data): void {
  const temp = `${file()}.tmp`
  writeFileSync(temp, JSON.stringify(data, null, 2), 'utf8')
  renameSync(temp, file())
}

export function hashPin(pin: string) {
  const salt = randomBytes(16).toString('hex')
  return { salt, hash: scryptSync(pin, salt, 32).toString('hex') }
}

export function checkPin(pin: string, stored: Data['pin']): boolean {
  if (!stored) return false
  return timingSafeEqual(scryptSync(pin, stored.salt, 32), Buffer.from(stored.hash, 'hex'))
}

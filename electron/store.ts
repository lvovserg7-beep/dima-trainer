import { app } from 'electron'
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ChildId, Settings } from '../src/shared'
import { newCycle, type Cycle } from './schedule'

const VERSION = 1

export interface Data {
  version: number
  /** Settings of Дима. Before there were two children these were the only ones. */
  settings: Settings
  /** Settings of the other children. */
  others: Partial<Record<ChildId, Settings>>
  lastChild: ChildId
  pin: { salt: string; hash: string } | null
  timer: { seconds: number; savedAt: number }
  pendingMission: boolean
  /** Switched off by the parent: stays in the tray, but no timer and no breaks. */
  enabled: boolean
  cycle: Cycle
  /** Media apps paused by us; kept so a restart can still resume them. */
  pausedMedia: string[]
  /** The last automatic installation: a version that failed to install is not tried over and over. */
  updateAttempt?: { version: string; at: number }
}

export const defaultSettings: Settings = {
  intervalMinutes: 20,
  missionLength: 0,
  readingStep: 1,
  autoLevel: true,
  mathLevel: 1,
  autoStart: true,
  postponeMinutes: 3,
  bonusMinutes: 5,
  hintLimit: null,
  disabledGames: [],
}

const file = () => join(app.getPath('userData'), 'settings.json')

export function loadData(): Data {
  const data = readData()
  // Fix the settings of every child now, so that later changes of one do not touch another.
  for (const child of CHILDREN) if (child !== 'dima') data.others = { ...data.others, [child]: settingsOf(data, child) }
  if (!isChild(data.lastChild)) data.lastChild = 'dima'
  return data
}

function readData(): Data {
  const empty: Data = {
    version: VERSION,
    settings: { ...defaultSettings },
    others: {},
    lastChild: 'dima',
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
    const settings = { ...empty.settings, ...saved.settings }
    // Before 0.4 the length was always 8 unless the parent changed it: now it grows by itself.
    if (saved.settings && saved.settings.autoLevel === undefined && settings.missionLength === 8) settings.missionLength = 0
    return { ...empty, ...saved, settings }
  } catch {
    return empty
  }
}

export const CHILDREN: ChildId[] = ['dima', 'veronika']
export const isChild = (id: unknown): id is ChildId => CHILDREN.includes(id as ChildId)

export function settingsOf(data: Data, child: ChildId): Settings {
  if (child === 'dima') return data.settings
  // A new child starts with the same timer and the default difficulty.
  const { intervalMinutes, postponeMinutes, bonusMinutes, autoStart } = data.settings
  return { ...defaultSettings, intervalMinutes, postponeMinutes, bonusMinutes, ...data.others[child], autoStart }
}

export function setSettingsOf(data: Data, child: ChildId, settings: Settings): void {
  if (child === 'dima') data.settings = settings
  else {
    data.others = { ...data.others, [child]: settings }
    // Starting with Windows is a setting of the computer.
    data.settings = { ...data.settings, autoStart: settings.autoStart }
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

import { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, powerMonitor, Tray } from 'electron'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ChildId, GameId, JournalEntry, Settings, TrainerState } from '../src/shared'
import { appendJournal, clearJournal, readJournal } from './journal'
import { createLock, type Lock } from './lock'
import { guardMedia, pauseMedia, resumeMedia } from './media'
import { pagePath, preloadPath } from './paths'
import { canPostpone, newCycle, nextCycle, postpone, secondsLeft, UPDATE_SECONDS, WARNING_SECONDS } from './schedule'
import { CHILDREN, checkPin, hashPin, isChild, loadData, saveData, setSettingsOf, settingsOf, type Data } from './store'
import { checkUpdate, currentUpdate, fetchUpdate, installUpdate, isInstalling, restartWithUpdate, setupUpdater } from './updates'
import { createWarningWindow } from './warning'

/** A break from the computer this long starts the countdown from zero. */
const LONG_AWAY_MS = 30 * 60 * 1000
/** A version that did not install is tried again no sooner than this. */
const UPDATE_RETRY_MS = 6 * 60 * 60 * 1000

let data: Data
let tray: Tray | null = null
let settingsWindow: BrowserWindow | null = null
let warningWindow: BrowserWindow | null = null
let trialWindow: BrowserWindow | null = null
/** The warning is shown once before each scheduled break. */
let warned = false
let lock: Lock | null = null
/** Mission being recorded, until it is completed or closed. */
let currentMission: string | null = null
/** Who is playing this break; null until a child is chosen. */
let player: ChildId | null = null
let stopGuard: (() => Promise<void>) | null = null
let starting = false
/** The video is being resumed after a break. */
let resuming = false
/** A downloaded version waiting for a quiet moment. */
let pendingUpdate: string | null = null
let away = false
let lastTick = Date.now()
let unsavedSeconds = 0
let failedPins = 0
const authorized = new Set<number>()

function persist() {
  data.timer.savedAt = Date.now()
  saveData(data)
}

// The countdown runs before anyone is chosen, so it follows the settings of the child who played last.
const timerSettings = () => settingsOf(data, data.lastChild)
const timeLeft = () => secondsLeft(data.timer.seconds, data.cycle, timerSettings())

function closeWarning() {
  if (warningWindow && !warningWindow.isDestroyed()) warningWindow.destroy()
  warningWindow = null
}

function showWarning() {
  warned = true
  closeWarning()
  warningWindow = createWarningWindow(canPostpone(data.cycle, timerSettings()))
}

function updateTray() {
  if (!tray) return
  const left = timeLeft()
  tray.setImage(trayIcon(data.enabled))
  tray.setToolTip(
    !data.pin
      ? 'Задайте PIN, чтобы запустить таймер'
      : data.enabled
        ? `До перерыва: ${Math.ceil(left / 60)} мин`
        : 'Тренажёр отключён',
  )
}

function lookForUpdate() {
  data.cycle = { ...data.cycle, updateChecked: true }
  persist()
  const skip = (version: string) => data.updateAttempt?.version === version && Date.now() - data.updateAttempt.at < UPDATE_RETRY_MS
  void fetchUpdate(skip).then((version) => {
    if (version) pendingUpdate = version
  })
}

const shortCycle = () => timeLeft() + data.timer.seconds <= WARNING_SECONDS + 60

/** Installs the downloaded update without interrupting anyone. The countdown goes on after the restart. */
function applyUpdate() {
  if (!pendingUpdate || lock || starting || resuming || settingsWindow || trialWindow || warningWindow) return
  // Too close to the break: wait for the next cycle, unless the whole cycle is that short.
  if (data.enabled && !shortCycle() && timeLeft() <= WARNING_SECONDS + 30) return
  data.updateAttempt = { version: pendingUpdate, at: Date.now() }
  pendingUpdate = null
  persist()
  restartWithUpdate(true)
}

function tick() {
  const now = Date.now()
  const delta = (now - lastTick) / 1000
  lastTick = now
  // A large jump means the computer slept, that time does not count.
  if (isInstalling()) return
  applyUpdate()
  if (isInstalling()) return
  if (away || lock || starting || !data.pin || !data.enabled || delta > 5) return

  data.timer.seconds += delta
  unsavedSeconds += delta
  if (timeLeft() <= 0) return void startBreak()
  if (!data.cycle.updateChecked && !pendingUpdate && timeLeft() <= UPDATE_SECONDS) lookForUpdate()
  // A waiting update goes before the warning of a new cycle.
  const updateFirst = pendingUpdate !== null && !settingsWindow && !trialWindow && (resuming || shortCycle())
  if (!warned && !updateFirst && timeLeft() <= WARNING_SECONDS) showWarning()
  if (updateFirst && !resuming) applyUpdate()
  if (unsavedSeconds >= 10) {
    unsavedSeconds = 0
    persist()
    updateTray()
  }
}

function rememberPaused(keys: string[]) {
  data.pausedMedia = [...new Set([...data.pausedMedia, ...keys])]
  persist()
}

async function startBreak() {
  if (lock || starting || isInstalling() || !data.pin || !data.enabled) return
  starting = true
  closeWarning()
  try {
    data.pendingMission = true
    persist()
    // Pause first: the video must not keep playing under the mission.
    rememberPaused(await pauseMedia())
    stopGuard = guardMedia(rememberPaused)
    settingsWindow?.close()
    trialWindow?.close()
    currentMission = null
    player = null
    lock = createLock((reason) => {
      console.error('Блокировка снята:', reason)
      void endBreak()
    })
  } finally {
    starting = false
  }
}

async function endBreak() {
  if (!lock) return
  const current = lock
  lock = null
  current.release()
  data.cycle = nextCycle(data.cycle, !data.pendingMission, timerSettings())
  warned = false
  data.pendingMission = false
  data.timer.seconds = 0
  persist()
  updateTray()
  // The last attempt may still be pausing something: wait for it, otherwise the video stays paused.
  const stop = stopGuard
  stopGuard = null
  resuming = true
  try {
    await stop?.()
    const paused = data.pausedMedia
    data.pausedMedia = []
    persist()
    await resumeMedia(paused)
  } finally {
    resuming = false
  }
}

function openSettings() {
  if (lock) return
  if (settingsWindow) {
    settingsWindow.show()
    settingsWindow.focus()
    return
  }
  settingsWindow = new BrowserWindow({
    width: 900,
    height: 900,
    title: 'Настройки тренажёра',
    autoHideMenuBar: true,
    backgroundColor: '#f7f1e6',
    webPreferences: { preload: preloadPath(), devTools: !app.isPackaged },
  })
  settingsWindow.setMenu(null)
  const id = settingsWindow.webContents.id
  settingsWindow.on('closed', () => {
    authorized.delete(id)
    settingsWindow = null
  })
  void settingsWindow.loadFile(pagePath(), { hash: 'settings' })
}

const GAMES: GameId[] = ['build', 'truth', 'pairs', 'odd', 'order', 'story']

/** An ordinary window: it can be closed at any time and nothing is recorded. */
function openTrial(child: ChildId, game: unknown) {
  if (lock || starting) return
  trialWindow?.close()
  const win = new BrowserWindow({
    width: 1280,
    height: 860,
    title: 'Пробная миссия',
    autoHideMenuBar: true,
    backgroundColor: '#f7f1e6',
    webPreferences: { preload: preloadPath(), autoplayPolicy: 'no-user-gesture-required', devTools: !app.isPackaged },
  })
  trialWindow = win
  win.setMenu(null)
  win.on('closed', () => {
    if (trialWindow === win) trialWindow = null
  })
  void win.loadFile(pagePath(), { hash: `trial-${child}${GAMES.includes(game as GameId) ? `-${game}` : ''}` })
}

/** Blue while working, grey when switched off. */
function trayIcon(active: boolean) {
  const size = 32
  const pixels = Buffer.alloc(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const distance = Math.hypot(x - 15.5, y - 15.5)
      if (distance > 15) continue
      // BGRA
      pixels.set(distance < 6 ? [255, 255, 255, 255] : active ? [199, 135, 79, 255] : [150, 150, 150, 255], (y * size + x) * 4)
    }
  }
  return nativeImage.createFromBitmap(pixels, { width: size, height: size })
}

async function verifyPin(pin: unknown): Promise<boolean> {
  // Slow down guessing after several wrong codes.
  if (failedPins >= 3) await new Promise((r) => setTimeout(r, 3000))
  const ok = typeof pin === 'string' && checkPin(pin, data.pin)
  failedPins = ok ? 0 : failedPins + 1
  return ok
}

function cleanSettings(input: Settings): Settings {
  const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(value) || min))
  return {
    intervalMinutes: clamp(input.intervalMinutes, 1, 180),
    // Zero means that the mission grows by itself.
    missionLength: [5, 8, 10].includes(input.missionLength) ? input.missionLength : 0,
    readingStep: Math.min(5, Math.max(0, Math.round(input.readingStep) || 0)),
    autoLevel: Boolean(input.autoLevel),
    disabledGames: GAMES.filter((id) => Array.isArray(input.disabledGames) && input.disabledGames.includes(id)),
    mathLevel: clamp(input.mathLevel, 1, 3),
    autoStart: Boolean(input.autoStart),
    // Zero switches the feature off.
    postponeMinutes: Math.min(30, Math.max(0, Math.round(input.postponeMinutes) || 0)),
    bonusMinutes: Math.min(60, Math.max(0, Math.round(input.bonusMinutes) || 0)),
    hintLimit:
      typeof input.hintLimit === 'number' && Number.isFinite(input.hintLimit)
        ? Math.min(20, Math.max(0, Math.round(input.hintLimit)))
        : null,
  }
}

function applyAutoStart() {
  if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: data.settings.autoStart })
}

function registerIpc() {
  ipcMain.handle('state', (event): TrainerState => ({
    profiles: Object.fromEntries(CHILDREN.map((id) => [id, settingsOf(data, id)])) as Record<ChildId, Settings>,
    lastChild: data.lastChild,
    hasPin: data.pin !== null,
    enabled: data.enabled,
    authorized: authorized.has(event.sender.id),
    version: app.getVersion(),
    update: currentUpdate(),
  }))
  ipcMain.handle('ready', (event) => {
    if (lock?.owns(event.sender.id)) lock.markReady()
  })
  ipcMain.handle('pin:create', (event, pin: unknown) => {
    if (data.pin || typeof pin !== 'string' || !/^\d{4}$/.test(pin)) return false
    data.pin = hashPin(pin)
    data.timer.seconds = 0
    authorized.add(event.sender.id)
    persist()
    applyAutoStart()
    updateTray()
    return true
  })
  ipcMain.handle('pin:unlock', async (event, pin: unknown) => {
    const ok = await verifyPin(pin)
    if (ok) authorized.add(event.sender.id)
    return ok
  })
  ipcMain.handle('settings:save', (event, child: unknown, settings: Settings) => {
    if (!authorized.has(event.sender.id) || !isChild(child)) return
    setSettingsOf(data, child, cleanSettings(settings))
    // The new interval may move the warning.
    warned = false
    closeWarning()
    persist()
    applyAutoStart()
    updateTray()
  })
  ipcMain.handle('break:start', (event) => {
    if (authorized.has(event.sender.id)) void startBreak()
  })
  ipcMain.handle('trial:start', (event, child: unknown, game: unknown) => {
    if (authorized.has(event.sender.id) && isChild(child)) openTrial(child, game)
  })
  ipcMain.handle('child:choose', (event, child: unknown) => {
    if (!lock?.owns(event.sender.id) || !isChild(child)) return
    // A reloaded page asks again: the unfinished mission stays interrupted.
    currentMission = null
    player = child
    data.lastChild = child
    persist()
  })
  // The mission needs the journal to choose tasks, the settings page to show it.
  ipcMain.handle('journal:get', (event, child: unknown): JournalEntry[] => {
    const id = event.sender.id
    if (!isChild(child)) return []
    return authorized.has(id) || lock?.owns(id) || trialWindow?.webContents.id === id ? readJournal(child) : []
  })
  ipcMain.handle('journal:add', (event, entries: JournalEntry[]) => {
    // A trial is not recorded.
    if (!lock?.owns(event.sender.id) || !player || !Array.isArray(entries)) return
    appendJournal(player, entries)
    for (const entry of entries) {
      if (entry.kind === 'mission') currentMission = entry.state === 'start' ? entry.mission : null
    }
  })
  ipcMain.handle('journal:clear', (event, child: unknown) => authorized.has(event.sender.id) && isChild(child) && clearJournal(child))
  ipcMain.handle('journal:export', async (event, child: unknown, csv: unknown) => {
    if (!authorized.has(event.sender.id) || !settingsWindow || !isChild(child) || typeof csv !== 'string') return null
    const { canceled, filePath } = await dialog.showSaveDialog(settingsWindow, {
      title: 'Сохранить журнал',
      defaultPath: join(app.getPath('documents'), `Журнал тренажёра — ${child === 'dima' ? 'Дима' : 'Вероника'}.csv`),
      filters: [{ name: 'Таблица CSV', extensions: ['csv'] }],
    })
    if (canceled || !filePath) return null
    // Excel recognises Russian letters by the BOM. A file open in Excel cannot be replaced: the page shows the error.
    writeFileSync(filePath, '\ufeff' + csv, 'utf8')
    return filePath
  })
  ipcMain.handle('step:report', (event, step: unknown) => {
    if (!lock?.owns(event.sender.id) || !player || typeof step !== 'number') return
    const own = settingsOf(data, player)
    if (!own.autoLevel) return
    setSettingsOf(data, player, cleanSettings({ ...own, readingStep: step }))
    persist()
  })
  const fromWarning = (id: number) => warningWindow !== null && warningWindow.webContents.id === id
  ipcMain.handle('warning:now', (event) => {
    if (!fromWarning(event.sender.id)) return
    data.cycle.early = true
    void startBreak()
  })
  ipcMain.handle('warning:wait', (event) => {
    if (!fromWarning(event.sender.id)) return
    const before = data.cycle
    data.cycle = postpone(data.cycle, timerSettings())
    // After a real delay the child is warned again.
    if (data.cycle !== before) warned = false
    persist()
    updateTray()
    closeWarning()
  })
  ipcMain.handle('app:enabled', (event, enabled: unknown) => {
    if (!authorized.has(event.sender.id)) return
    data.enabled = enabled === true
    // Switching on or off always starts a fresh countdown.
    data.timer.seconds = 0
    data.cycle = newCycle()
    data.pendingMission = false
    warned = false
    closeWarning()
    persist()
    updateTray()
  })
  ipcMain.handle('app:quit', (event) => {
    if (authorized.has(event.sender.id)) app.quit()
  })
  ipcMain.handle('mission:completed', (event) => {
    if (!lock?.owns(event.sender.id)) return
    data.pendingMission = false
    data.timer.seconds = 0
    persist()
  })
  ipcMain.handle('break:finish', (event) => {
    if (trialWindow?.webContents.id === event.sender.id) return trialWindow.close()
    // Only after a completed mission.
    if (lock?.owns(event.sender.id) && !data.pendingMission) void endBreak()
  })
  ipcMain.handle('break:parent-exit', async (event, pin: unknown) => {
    if (!lock?.owns(event.sender.id) || !(await verifyPin(pin))) return false
    if (currentMission && player) {
      appendJournal(player, [{ kind: 'mission', at: new Date().toISOString(), mission: currentMission, state: 'parent' }])
      currentMission = null
    }
    void endBreak()
    return true
  })
  ipcMain.handle('update:check', (event) => {
    if (!authorized.has(event.sender.id)) return currentUpdate()
    return checkUpdate()
  })
  ipcMain.handle('update:install', (event) => {
    if (!authorized.has(event.sender.id)) return currentUpdate()
    return installUpdate(() => lock !== null || starting)
  })
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', openSettings)
  // Closing the settings window must not stop the timer.
  app.on('window-all-closed', () => {})
  app.on('before-quit', () => {
    lock?.release()
    if (data) persist()
  })

  void app.whenReady().then(() => {
    Menu.setApplicationMenu(null)
    data = loadData()
    if (Date.now() - data.timer.savedAt > LONG_AWAY_MS) data.timer.seconds = 0
    setupUpdater(() => settingsWindow)
    registerIpc()

    tray = new Tray(trayIcon(data.enabled))
    tray.setContextMenu(Menu.buildFromTemplate([{ label: 'Настройки', click: openSettings }]))
    tray.on('click', openSettings)
    updateTray()

    powerMonitor.on('lock-screen', () => (away = true))
    powerMonitor.on('unlock-screen', () => (away = false))
    powerMonitor.on('suspend', () => (away = true))
    powerMonitor.on('resume', () => {
      away = false
      lastTick = Date.now()
    })

    lastTick = Date.now()
    setInterval(tick, 1000)

    if (!data.pin) openSettings()
    // An unfinished mission comes back after a restart.
    else if (data.pendingMission) void startBreak()
  })
}

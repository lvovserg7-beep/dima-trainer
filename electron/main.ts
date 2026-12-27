import { app, BrowserWindow, ipcMain, Menu, nativeImage, powerMonitor, Tray } from 'electron'
import type { Settings, TrainerState } from '../src/shared'
import { createLock, type Lock } from './lock'
import { pauseMedia, resumeMedia } from './media'
import { pagePath, preloadPath } from './paths'
import { canPostpone, newCycle, nextCycle, postpone, secondsLeft, WARNING_SECONDS } from './schedule'
import { checkPin, hashPin, loadData, saveData, type Data } from './store'
import { checkUpdate, currentUpdate, installUpdate, setupUpdater } from './updates'
import { createWarningWindow } from './warning'

/** A break from the computer this long starts the countdown from zero. */
const LONG_AWAY_MS = 30 * 60 * 1000

let data: Data
let tray: Tray | null = null
let settingsWindow: BrowserWindow | null = null
let warningWindow: BrowserWindow | null = null
/** The warning is shown once before each scheduled break. */
let warned = false
let lock: Lock | null = null
let starting = false
let away = false
let lastTick = Date.now()
let unsavedSeconds = 0
let failedPins = 0
const authorized = new Set<number>()

function persist() {
  data.timer.savedAt = Date.now()
  saveData(data)
}

const timeLeft = () => secondsLeft(data.timer.seconds, data.cycle, data.settings)

function closeWarning() {
  if (warningWindow && !warningWindow.isDestroyed()) warningWindow.destroy()
  warningWindow = null
}

function showWarning() {
  warned = true
  closeWarning()
  warningWindow = createWarningWindow(canPostpone(data.cycle, data.settings))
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

function tick() {
  const now = Date.now()
  const delta = (now - lastTick) / 1000
  lastTick = now
  // A large jump means the computer slept, that time does not count.
  if (away || lock || starting || !data.pin || !data.enabled || delta > 5) return

  data.timer.seconds += delta
  unsavedSeconds += delta
  if (timeLeft() <= 0) return void startBreak()
  if (!warned && timeLeft() <= WARNING_SECONDS) showWarning()
  if (unsavedSeconds >= 10) {
    unsavedSeconds = 0
    persist()
    updateTray()
  }
}

async function startBreak() {
  if (lock || starting || !data.pin || !data.enabled) return
  starting = true
  closeWarning()
  try {
    data.pendingMission = true
    persist()
    // Pause first: the video must not keep playing under the mission.
    const paused = await pauseMedia()
    data.pausedMedia = [...new Set([...data.pausedMedia, ...paused])]
    persist()
    settingsWindow?.close()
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
  const paused = data.pausedMedia
  data.pausedMedia = []
  data.cycle = nextCycle(data.cycle, !data.pendingMission, data.settings)
  warned = false
  data.pendingMission = false
  data.timer.seconds = 0
  persist()
  updateTray()
  await resumeMedia(paused)
}

function openSettings() {
  if (lock) return
  if (settingsWindow) {
    settingsWindow.show()
    settingsWindow.focus()
    return
  }
  settingsWindow = new BrowserWindow({
    width: 720,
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
    missionLength: [5, 8, 10].includes(input.missionLength) ? input.missionLength : 8,
    readingLevel: clamp(input.readingLevel, 1, 3),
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
    settings: data.settings,
    hasPin: data.pin !== null,
    enabled: data.enabled,
    authorized: authorized.has(event.sender.id),
    version: app.getVersion(),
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
  ipcMain.handle('settings:save', (event, settings: Settings) => {
    if (!authorized.has(event.sender.id)) return
    data.settings = cleanSettings(settings)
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
  const fromWarning = (id: number) => warningWindow !== null && warningWindow.webContents.id === id
  ipcMain.handle('warning:now', (event) => {
    if (!fromWarning(event.sender.id)) return
    data.cycle.early = true
    void startBreak()
  })
  ipcMain.handle('warning:wait', (event) => {
    if (!fromWarning(event.sender.id)) return
    const before = data.cycle
    data.cycle = postpone(data.cycle, data.settings)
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
    // Only after a completed mission.
    if (lock?.owns(event.sender.id) && !data.pendingMission) void endBreak()
  })
  ipcMain.handle('break:parent-exit', async (event, pin: unknown) => {
    if (!lock?.owns(event.sender.id) || !(await verifyPin(pin))) return false
    void endBreak()
    return true
  })
  ipcMain.handle('update:check', (event) => {
    if (!authorized.has(event.sender.id)) return currentUpdate()
    return checkUpdate(settingsWindow)
  })
  ipcMain.handle('update:install', (event) => {
    if (!authorized.has(event.sender.id)) return currentUpdate()
    return installUpdate(settingsWindow, lock !== null)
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
    setupUpdater()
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

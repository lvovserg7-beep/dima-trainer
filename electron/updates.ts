import { app, type BrowserWindow } from 'electron'
import { autoUpdater } from 'electron-updater'
import type { UpdateStatus } from '../src/shared'

let status: UpdateStatus = { state: 'idle', current: app.getVersion() }
let busy = false
let installing = false
let target: () => BrowserWindow | null = () => null

function publish(next: UpdateStatus) {
  status = next
  const win = target()
  if (win && !win.isDestroyed()) win.webContents.send('update:status', status)
}

export function currentUpdate(): UpdateStatus {
  return { ...status, current: app.getVersion() }
}

/** The installer has been started and the program is about to restart. */
export const isInstalling = () => installing

export function setupUpdater(window: () => BrowserWindow | null) {
  target = window
  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = false
  autoUpdater.allowDowngrade = false
  autoUpdater.on('error', (error) => {
    console.error('Обновление:', error)
    if (installing) {
      installing = false
      publish({ state: 'error', current: app.getVersion(), message: 'Не удалось установить обновление.' })
    }
  })
}

export async function checkUpdate(): Promise<UpdateStatus> {
  if (!app.isPackaged) {
    publish({
      state: 'dev',
      current: app.getVersion(),
      message: 'Обновление работает только в установленной программе.',
    })
    return currentUpdate()
  }
  if (busy || installing || status.state === 'ready') {
    publish(currentUpdate())
    return currentUpdate()
  }
  busy = true
  publish({ state: 'checking', current: app.getVersion() })
  try {
    const result = await autoUpdater.checkForUpdates()
    const latest = result?.updateInfo.version
    if (!result?.isUpdateAvailable || !latest) {
      publish({ state: 'none', current: app.getVersion() })
    } else {
      publish({ state: 'available', current: app.getVersion(), latest })
    }
  } catch (error) {
    publish({
      state: 'error',
      current: app.getVersion(),
      message: readableError(error),
    })
  } finally {
    busy = false
  }
  return currentUpdate()
}

async function download(): Promise<boolean> {
  if (status.state === 'ready') return true
  if (busy || status.state !== 'available') return false
  busy = true
  const latest = status.latest
  publish({ state: 'downloading', current: app.getVersion(), latest, percent: 0 })
  const onProgress = (progress: { percent: number }) => {
    publish({ state: 'downloading', current: app.getVersion(), latest, percent: Math.round(progress.percent) })
  }
  autoUpdater.on('download-progress', onProgress)
  try {
    await autoUpdater.downloadUpdate()
    publish({ state: 'ready', current: app.getVersion(), latest, percent: 100 })
    return true
  } catch (error) {
    publish({ state: 'error', current: app.getVersion(), latest, message: readableError(error) })
    return false
  } finally {
    autoUpdater.removeListener('download-progress', onProgress)
    busy = false
  }
}

/** Restarts the program with the downloaded version. */
export function restartWithUpdate(silent: boolean): void {
  if (installing || status.state !== 'ready') return
  installing = true
  publish({ ...status, message: undefined })
  setImmediate(() => autoUpdater.quitAndInstall(silent, true))
}

export async function installUpdate(locked: () => boolean): Promise<UpdateStatus> {
  const refuse = () => {
    if (status.state === 'ready') publish({ ...status, message: 'Сначала закончите или закройте текущее задание.' })
    else publish({ state: 'error', current: app.getVersion(), message: 'Сначала закончите или закройте текущее задание.' })
    return currentUpdate()
  }
  if (locked()) return refuse()
  if (!(await download())) return currentUpdate()
  // A break may have started while the update was downloading.
  if (locked()) return refuse()
  restartWithUpdate(false)
  return currentUpdate()
}

/** Looks for a new version and downloads it. Resolves to the version waiting to be installed. */
export async function fetchUpdate(skip: (version: string) => boolean): Promise<string | null> {
  if (!app.isPackaged || busy || installing) return null
  const found = await checkUpdate()
  if (!found.latest || (found.state !== 'available' && found.state !== 'ready') || skip(found.latest)) return null
  if (!(await download())) return null
  if (!installing) publish({ ...status, message: 'Обновление скачано и установится само, когда не будет открытых окон.' })
  return found.latest
}

function readableError(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error)
  if (/net::|ENOTFOUND|ECONN|network|offline|getaddrinfo/i.test(text)) {
    return 'Нет интернета или GitHub недоступен.'
  }
  if (/404|No published versions|Unable to find latest version/i.test(text)) {
    return 'На GitHub ещё нет опубликованной версии.'
  }
  return 'Не удалось проверить обновление. Попробуйте ещё раз.'
}

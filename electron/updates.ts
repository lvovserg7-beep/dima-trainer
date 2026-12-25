import { app, type BrowserWindow } from 'electron'
import { autoUpdater } from 'electron-updater'
import type { UpdateStatus } from '../src/shared'

let status: UpdateStatus = { state: 'idle', current: app.getVersion() }
let busy = false

function publish(win: BrowserWindow | null, next: UpdateStatus) {
  status = next
  if (win && !win.isDestroyed()) win.webContents.send('update:status', status)
}

export function currentUpdate(): UpdateStatus {
  return { ...status, current: app.getVersion() }
}

export function setupUpdater() {
  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = false
  autoUpdater.allowDowngrade = false
}

export async function checkUpdate(win: BrowserWindow | null): Promise<UpdateStatus> {
  if (!app.isPackaged) {
    publish(win, {
      state: 'dev',
      current: app.getVersion(),
      message: 'Обновление работает только в установленной программе.',
    })
    return currentUpdate()
  }
  if (busy) return currentUpdate()
  busy = true
  publish(win, { state: 'checking', current: app.getVersion() })
  try {
    const result = await autoUpdater.checkForUpdates()
    const latest = result?.updateInfo.version
    if (!result?.isUpdateAvailable || !latest) {
      publish(win, { state: 'none', current: app.getVersion() })
    } else {
      publish(win, { state: 'available', current: app.getVersion(), latest })
    }
  } catch (error) {
    publish(win, {
      state: 'error',
      current: app.getVersion(),
      message: readableError(error),
    })
  } finally {
    busy = false
  }
  return currentUpdate()
}

export async function installUpdate(win: BrowserWindow | null, locked: boolean): Promise<UpdateStatus> {
  if (locked) {
    publish(win, {
      state: 'error',
      current: app.getVersion(),
      message: 'Сначала закончите или закройте текущее задание.',
    })
    return currentUpdate()
  }
  if (status.state !== 'available' && status.state !== 'ready') return currentUpdate()
  if (busy) return currentUpdate()
  busy = true
  const latest = status.latest
  publish(win, { state: 'downloading', current: app.getVersion(), latest, percent: 0 })
  const onProgress = (progress: { percent: number }) => {
    publish(win, {
      state: 'downloading',
      current: app.getVersion(),
      latest,
      percent: Math.round(progress.percent),
    })
  }
  autoUpdater.on('download-progress', onProgress)
  try {
    await autoUpdater.downloadUpdate()
    publish(win, { state: 'ready', current: app.getVersion(), latest, percent: 100 })
    setImmediate(() => autoUpdater.quitAndInstall(false, true))
  } catch (error) {
    publish(win, {
      state: 'error',
      current: app.getVersion(),
      latest,
      message: readableError(error),
    })
  } finally {
    autoUpdater.removeListener('download-progress', onProgress)
    busy = false
  }
  return currentUpdate()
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

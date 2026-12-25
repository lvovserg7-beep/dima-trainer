import { app, BrowserWindow, screen } from 'electron'
import { spawn, type ChildProcess } from 'node:child_process'
import { pagePath, preloadPath, resourcePath } from './paths'

/** In development the lock releases itself so a bug can never trap the developer. */
const DEV_AUTO_UNLOCK_MS = 2 * 60 * 1000
/** If the mission page does not report back in time, the lock is released. */
const READY_TIMEOUT_MS = 20 * 1000

export interface Lock {
  release: () => void
  markReady: () => void
  owns: (webContentsId: number) => boolean
}

function startKeyBlocker(): () => void {
  let child: ChildProcess | null = null
  let stopped = false
  let restarts = 0

  const launch = () => {
    const args = [String(process.pid)]
    if (!app.isPackaged) args.push(String(DEV_AUTO_UNLOCK_MS / 1000))
    child = spawn(resourcePath('keyblocker.exe'), args, { stdio: ['pipe', 'ignore', 'ignore'], windowsHide: true })
    child.on('error', (error) => console.error('keyblocker:', error.message))
    child.on('exit', () => {
      if (!stopped && app.isPackaged && restarts++ < 5) launch()
    })
  }
  launch()

  return () => {
    stopped = true
    child?.stdin?.end()
    child?.kill()
  }
}

export function createLock(onForcedRelease: (reason: string) => void): Lock {
  let released = false
  const windows: BrowserWindow[] = []
  const primaryId = screen.getPrimaryDisplay().id

  const makeWindow = (display: Electron.Display, page: 'mission' | 'cover') => {
    const win = new BrowserWindow({
      ...display.bounds,
      show: false,
      frame: false,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      closable: false,
      skipTaskbar: true,
      backgroundColor: '#1d2a4a',
      webPreferences: {
        preload: preloadPath(),
        autoplayPolicy: 'no-user-gesture-required',
        devTools: !app.isPackaged,
      },
    })
    win.setMenu(null)
    win.once('ready-to-show', () => {
      if (released) return
      win.show()
      win.setBounds(display.bounds)
      win.setKiosk(true)
      win.setAlwaysOnTop(true, 'screen-saver')
      if (page === 'mission') win.focus()
    })
    win.on('minimize', () => win.restore())
    void win.loadFile(pagePath(), { hash: page })
    windows.push(win)
    return win
  }

  const main = makeWindow(screen.getPrimaryDisplay(), 'mission')
  // Other monitors are covered too: the video may be there.
  screen
    .getAllDisplays()
    .filter((d) => d.id !== primaryId)
    .forEach((d) => makeWindow(d, 'cover'))

  main.webContents.on('render-process-gone', () => {
    if (!released) main.webContents.reload()
  })
  main.webContents.on('did-fail-load', () => onForcedRelease('страница задания не загрузилась'))

  const stopKeyBlocker = startKeyBlocker()

  const keepOnTop = setInterval(() => {
    if (released || main.isDestroyed()) return
    for (const win of windows) if (!win.isDestroyed() && win.isVisible()) win.moveTop()
    if (!main.isFocused()) main.focus()
  }, 700)

  let readyTimer: NodeJS.Timeout | null = setTimeout(
    () => onForcedRelease('страница задания не отвечает'),
    READY_TIMEOUT_MS,
  )
  const devTimer = app.isPackaged ? null : setTimeout(() => onForcedRelease('режим разработки'), DEV_AUTO_UNLOCK_MS)

  return {
    markReady() {
      if (readyTimer) clearTimeout(readyTimer)
      readyTimer = null
    },
    owns: (id) => windows.some((w) => !w.isDestroyed() && w.webContents.id === id),
    release() {
      if (released) return
      released = true
      clearInterval(keepOnTop)
      if (readyTimer) clearTimeout(readyTimer)
      if (devTimer) clearTimeout(devTimer)
      stopKeyBlocker()
      for (const win of windows) if (!win.isDestroyed()) win.destroy()
    },
  }
}

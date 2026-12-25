import { app, BrowserWindow, screen } from 'electron'
import { pagePath, preloadPath } from './paths'

const WIDTH = 720
const HEIGHT = 380

/**
 * The "a mission is coming" window. It stays above a full screen video
 * but does not take the focus away from the browser.
 */
export function createWarningWindow(canWait: boolean): BrowserWindow {
  const { bounds } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
  const win = new BrowserWindow({
    width: WIDTH,
    height: HEIGHT,
    x: Math.round(bounds.x + (bounds.width - WIDTH) / 2),
    y: Math.round(bounds.y + (bounds.height - HEIGHT) / 2),
    show: false,
    frame: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    focusable: false,
    skipTaskbar: true,
    backgroundColor: '#f7f1e6',
    webPreferences: {
      preload: preloadPath(),
      autoplayPolicy: 'no-user-gesture-required',
      devTools: !app.isPackaged,
    },
  })
  win.setAlwaysOnTop(true, 'screen-saver')
  win.once('ready-to-show', () => win.showInactive())
  void win.loadFile(pagePath(), { hash: canWait ? 'warning' : 'warning-last' })
  return win
}

import { app } from 'electron'
import { join } from 'node:path'

/** Files that live outside app.asar: media.ps1 and keyblocker.exe. */
export function resourcePath(name: 'media.ps1' | 'keyblocker.exe'): string {
  if (app.isPackaged) return join(process.resourcesPath, name)
  const folder = name === 'media.ps1' ? 'electron' : 'resources'
  return join(app.getAppPath(), folder, name)
}

export const preloadPath = () => join(__dirname, 'preload.js')
export const pagePath = () => join(app.getAppPath(), 'dist', 'index.html')

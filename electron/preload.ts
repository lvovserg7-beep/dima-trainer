import { contextBridge, ipcRenderer } from 'electron'
import type { TrainerApi, UpdateStatus } from '../src/shared'

const api: TrainerApi = {
  getState: () => ipcRenderer.invoke('state'),
  ready: () => ipcRenderer.invoke('ready'),
  createPin: (pin) => ipcRenderer.invoke('pin:create', pin),
  unlockSettings: (pin) => ipcRenderer.invoke('pin:unlock', pin),
  saveSettings: (settings) => ipcRenderer.invoke('settings:save', settings),
  startBreak: () => ipcRenderer.invoke('break:start'),
  setEnabled: (enabled) => ipcRenderer.invoke('app:enabled', enabled),
  quit: () => ipcRenderer.invoke('app:quit'),
  missionNow: () => ipcRenderer.invoke('warning:now'),
  missionWait: () => ipcRenderer.invoke('warning:wait'),
  missionCompleted: () => ipcRenderer.invoke('mission:completed'),
  finishBreak: () => ipcRenderer.invoke('break:finish'),
  parentExit: (pin) => ipcRenderer.invoke('break:parent-exit', pin),
  checkUpdate: () => ipcRenderer.invoke('update:check'),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  onUpdateStatus: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, status: UpdateStatus) => listener(status)
    ipcRenderer.on('update:status', handler)
    return () => ipcRenderer.removeListener('update:status', handler)
  },
}

contextBridge.exposeInMainWorld('trainer', api)

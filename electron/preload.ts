import { contextBridge, ipcRenderer } from 'electron'
import type { TrainerApi, UpdateStatus } from '../src/shared'

const api: TrainerApi = {
  getState: () => ipcRenderer.invoke('state'),
  ready: () => ipcRenderer.invoke('ready'),
  createPin: (pin) => ipcRenderer.invoke('pin:create', pin),
  unlockSettings: (pin) => ipcRenderer.invoke('pin:unlock', pin),
  saveSettings: (child, settings) => ipcRenderer.invoke('settings:save', child, settings),
  chooseChild: (child) => ipcRenderer.invoke('child:choose', child),
  startBreak: () => ipcRenderer.invoke('break:start'),
  startTrial: (child, game) => ipcRenderer.invoke('trial:start', child, game),
  setEnabled: (enabled) => ipcRenderer.invoke('app:enabled', enabled),
  quit: () => ipcRenderer.invoke('app:quit'),
  missionNow: () => ipcRenderer.invoke('warning:now'),
  missionWait: () => ipcRenderer.invoke('warning:wait'),
  missionCompleted: () => ipcRenderer.invoke('mission:completed'),
  finishBreak: () => ipcRenderer.invoke('break:finish'),
  parentExit: (pin) => ipcRenderer.invoke('break:parent-exit', pin),
  getJournal: (child) => ipcRenderer.invoke('journal:get', child),
  addJournal: (entries) => ipcRenderer.invoke('journal:add', entries),
  clearJournal: (child) => ipcRenderer.invoke('journal:clear', child),
  exportJournal: (child, csv) => ipcRenderer.invoke('journal:export', child, csv),
  reportStep: (step) => ipcRenderer.invoke('step:report', step),
  checkUpdate: () => ipcRenderer.invoke('update:check'),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  onUpdateStatus: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, status: UpdateStatus) => listener(status)
    ipcRenderer.on('update:status', handler)
    return () => ipcRenderer.removeListener('update:status', handler)
  },
}

contextBridge.exposeInMainWorld('trainer', api)

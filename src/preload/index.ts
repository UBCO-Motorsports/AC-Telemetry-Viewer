import { contextBridge, ipcRenderer } from 'electron'
import type { Viewer } from '../telemetry/model'

const viewer: Viewer = {
  discover: () => ipcRenderer.invoke('runs:discover'),
  chooseFolder: () => ipcRenderer.invoke('runs:chooseFolder'),
  read: id => ipcRenderer.invoke('runs:read', id),
  live: () => ipcRenderer.invoke('live:read'),
  onActivate: (listener) => {
    const notify = () => listener()
    ipcRenderer.on('viewer:activate', notify)
    return () => ipcRenderer.removeListener('viewer:activate', notify)
  }
}
contextBridge.exposeInMainWorld('viewer', viewer)

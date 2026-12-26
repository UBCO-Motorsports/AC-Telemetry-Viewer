import { contextBridge, ipcRenderer } from 'electron'
import type { Viewer } from '../telemetry/model'

const viewer: Viewer = {
  discover: () => ipcRenderer.invoke('runs:discover'),
  chooseFolder: () => ipcRenderer.invoke('runs:chooseFolder'),
  read: id => ipcRenderer.invoke('runs:read', id)
}
contextBridge.exposeInMainWorld('viewer', viewer)

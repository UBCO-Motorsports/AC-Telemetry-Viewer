import { app, BrowserWindow, dialog, ipcMain, session } from 'electron'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { validateRequest } from './files'
import { Library } from './library'
import { colours, tokens } from '../renderer/theme'

app.whenReady().then(async () => {
  const page = join(__dirname, 'index.html')
  const library = new Library(process.env.LOCALAPPDATA)
  const window = new BrowserWindow({
    title: 'AC Telemetry Viewer', width: 1450, height: 940, minWidth: 940, minHeight: 690,
    backgroundColor: colours.backgroundPrimary, autoHideMenuBar: true,
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: colours.backgroundPrimary, symbolColor: colours.textPrimary, height: tokens.titleHeight
    },
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true,
      nodeIntegration: false, webSecurity: true, webviewTag: false
    }
  })
  session.defaultSession.setPermissionRequestHandler((_web, _permission, reply) => reply(false))
  session.defaultSession.setPermissionCheckHandler(() => false)
  window.webContents.on('will-navigate', event => event.preventDefault())
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))

  for (const method of ['discover', 'chooseFolder', 'read'] as const) {
    ipcMain.handle('runs:' + method, async (event, ...args: unknown[]) => {
      if (event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame ||
          event.senderFrame.url !== pathToFileURL(page).href) throw Error('Invalid sender')
      validateRequest(args, method === 'read')
      if (method === 'read') return library.read(String(args[0]))
      if (method === 'chooseFolder') {
        const result = await dialog.showOpenDialog(window, { properties: ['openDirectory'] })
        if (result.canceled) return null
        return library.discover(result.filePaths[0])
      }
      return library.discover()
    })
  }
  await window.loadFile(page)
})
app.on('window-all-closed', () => app.quit())

const { app } = require('electron')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'viewer-smoke-'))
app.setPath('userData', temp)
process.env.LOCALAPPDATA = temp
const folder = path.join(temp, 'UBCO Motorsports', 'Michigan Telemetry')
fs.mkdirSync(folder, { recursive: true })
fs.writeFileSync(path.join(folder, 'settings.json'), JSON.stringify({
  schema_version: 1, recordings_dir: path.resolve(__dirname, '../examples')
}))

const finish = code => app.exit(code)
const timeout = setTimeout(() => { console.error('Smoke test timed out'); finish(1) }, 25000)
app.once('browser-window-created', (_, window) => {
  const web = window.webContents
  web.on('console-message', (_, details) => console.log(details.message))
  web.once('did-finish-load', async () => {
    try {
      const evaluate = source => web.executeJavaScript(source)
      async function ready(count) {
        for (let i = 0; i < 100; i++) {
          if (await evaluate('document.querySelectorAll("canvas").length === ' + count)) return
          await new Promise(resolve => setTimeout(resolve, 100))
        }
        throw Error(await evaluate('document.body.innerText'))
      }
      assert.equal(new URL(web.getURL()).protocol, 'file:')
      assert.equal(await evaluate('typeof require'), 'undefined')
      assert.deepEqual(await evaluate('Object.keys(window.viewer).sort()'), ['chooseFolder', 'discover', 'read'])
      await ready(4)
      assert.match(await evaluate('document.body.innerText'), /\+2\.000 s/)
      assert.deepEqual(await evaluate('Array.from(document.querySelectorAll("tbody tr:nth-child(2) td"), cell => cell.innerText)'),
        ['Slowdown', '10.000', '8.000'])
      assert.equal(await evaluate('document.querySelectorAll("svg path").length'), 2)
      await evaluate('document.querySelector("input").focus()')
      web.sendInputEvent({ type: 'keyDown', keyCode: 'End' })
      web.sendInputEvent({ type: 'keyUp', keyCode: 'End' })
      await new Promise(resolve => setTimeout(resolve, 250))
      assert.match(await evaluate('document.querySelector("output").innerText'), /1124\.77 m/)
      await evaluate('const list = document.querySelector("select"); list.selectedIndex = 2; list.dispatchEvent(new Event("change", {bubbles:true}))')
      await ready(3)
      assert.match(await evaluate('document.body.innerText'), /65\.000 s/)
      await evaluate('document.querySelector("button.primary").click()')
      await ready(4)
      console.log('PASS: local page, isolated bridge, comparison, cursor, circuit and refresh')
      clearTimeout(timeout)
      finish(0)
    } catch (error) {
      console.error(error)
      finish(1)
    }
  })
})
require('../dist/main.cjs')

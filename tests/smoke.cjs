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
fs.writeFileSync(
  path.join(folder, 'settings.json'),
  JSON.stringify({
    schema_version: 1,
    recordings_dir: path.resolve(__dirname, '../examples')
  })
)

const finish = (code) => app.exit(code)
const timeout = setTimeout(() => {
  console.error('Smoke test timed out')
  finish(1)
}, 60000)
app.once('browser-window-created', (_, window) => {
  const web = window.webContents
  web.on('console-message', (_, details) => console.log(details.message))
  web.once('did-finish-load', async () => {
    try {
      const evaluate = (source) => web.executeJavaScript(source)
      async function ready(count) {
        for (let i = 0; i < 100; i++) {
          if (await evaluate('document.querySelectorAll("canvas").length === ' + count)) return
          await new Promise((resolve) => setTimeout(resolve, 100))
        }
        throw Error(await evaluate('document.body.innerText'))
      }
      assert.equal(new URL(web.getURL()).protocol, 'file:')
      assert.equal(await evaluate('typeof require'), 'undefined')
      assert.deepEqual(await evaluate('Object.keys(window.viewer).sort()'), ['chooseFolder', 'discover', 'live', 'onActivate', 'read'])
      const pause = (ms = 200) => new Promise((resolve) => setTimeout(resolve, ms))
      const click = (selector) => evaluate('document.querySelector(' + JSON.stringify(selector) + ').click()')
      const view = () => evaluate('document.querySelector(".course").getAttribute("viewBox")')
      const select = (label, index) =>
        evaluate(`{
        const list = document.querySelector('select[aria-label="${label}"]')
        list.selectedIndex = ${index}
        list.dispatchEvent(new Event('change', {bubbles:true}))
      }`)
      async function capture(name) {
        if (!process.env.VIEWER_CAPTURES) return
        const shot = await web.capturePage()
        fs.mkdirSync(process.env.VIEWER_CAPTURES, { recursive: true })
        fs.writeFileSync(path.join(process.env.VIEWER_CAPTURES, name + '.png'), shot.toPNG())
      }
      await ready(5)
      await evaluate('document.fonts.ready.then(() => true)')
      assert.equal(
        await evaluate(`['Inter','Roboto Mono'].every(family =>
        Array.from(document.fonts).some(font => font.family.replaceAll('"','') === family && font.status === 'loaded'))`),
        true
      )
      assert.ok(await evaluate('document.querySelectorAll(".icon path").length >= 5'))
      assert.equal(
        await evaluate('performance.getEntriesByType("resource").every(e => e.name.startsWith("file:"))'),
        true
      )
      await click('button[title="Show derived math channels"]')
      await ready(8)
      assert.equal(
        await evaluate('document.querySelector(".channel[aria-label=\\"Longitudinal accel\\"] .readout strong.selected").innerText'),
        '0.405'
      )
      assert.equal(await evaluate('document.querySelectorAll(".channel").length'), 7)
      await click('button[title="Show derived math channels"]')
      await ready(5)
      assert.match(await evaluate('document.body.innerText'), /\+2\.000 s/)
      assert.deepEqual(
        await evaluate('Array.from(document.querySelectorAll("tbody td:nth-child(3)"), cell => cell.innerText)'),
        ['10.000', '8.000', '+2.000']
      )
      assert.equal(await evaluate('document.querySelectorAll(".course path").length'), 2)
      await click('button[title="Slowdown"]')
      await pause()
      assert.equal(await evaluate('document.querySelector("th.active").innerText'), 'Slowdown')
      const focused = await view()
      await click('[aria-label="Zoom in"]')
      await pause()
      assert.notEqual(await view(), focused)
      await click('[title="Fit complete course"]')
      await pause()
      assert.notEqual(await view(), focused)
      await click('button[title="Slowdown"]')
      for (const [w, h] of [
        [1920, 1080],
        [1600, 900],
        [1366, 768],
        [940, 690],
        [1672, 941]
      ]) {
        window.setContentSize(w, h)
        await pause(400)
        const actual = await evaluate('[innerWidth,innerHeight]')
        assert.ok(actual.every((v, i) => Math.abs(v - [w, h][i]) <= (w === 940 ? 2 : 1)))
        // At 125% scaling Windows rounds the native frame. Also check the exact content size.
        const override = await web.insertCSS(`#root {width:${w}px !important;height:${h}px !important}`)
        await pause()
        const layout = await evaluate(`({
          size:[innerWidth,innerHeight],
          overflow:[...document.querySelectorAll('main,.readout,.dropdown>span,.overviewLabel,.stack')].filter(
            el => el.scrollWidth > el.clientWidth+1 || el.scrollHeight > el.clientHeight+1).map(el => el.className),
          axes:[...document.querySelectorAll('.stack .u-over')].map(el=>el.getBoundingClientRect().left)
        })`)
        console.log(JSON.stringify(layout))
        await capture('focus-' + w)
        assert.deepEqual(
          await evaluate(
            '[document.querySelector("#root").clientWidth,document.querySelector("#root").clientHeight]'
          ),
          [w, h]
        )
        await web.removeInsertedCSS(override)
        assert.deepEqual(layout.overflow, [])
        assert.equal(new Set(layout.axes).size, 1)
      }
      await click('[title="Reset visible range"]')
      await pause()
      const pointer = async (selector, fraction) => {
        const where = await evaluate(`{
          const rect = document.querySelector('${selector}').getBoundingClientRect()
          ;[Math.round(rect.left + rect.width * ${fraction}), Math.round(rect.top + rect.height / 2)]
        }`)
        return { x: where[0], y: where[1] }
      }
      const aim = await pointer('.cursorArea', 0.45)
      web.sendInputEvent({ type: 'mouseMove', ...aim })
      await pause()
      assert.equal(await evaluate('document.querySelector("th.active").innerText'), 'Slowdown')
      assert.match(await evaluate('document.querySelector("output").innerText'), /506\.15 m/)
      assert.equal(await evaluate('new Set([...document.querySelectorAll(".tag")].map(el=>el.innerText)).size'), 1)
      assert.equal(await evaluate('document.querySelectorAll(".course circle").length'), 2)
      await capture('full')
      const drag = async (selector, amount) => {
        const start = await pointer(selector, 0.5)
        const end = { ...start, x: start.x + amount }
        web.sendInputEvent({ type: 'mouseDown', ...start, button: 'left', clickCount: 1 })
        web.sendInputEvent({ type: 'mouseMove', ...end, modifiers: ['leftButtonDown'] })
        web.sendInputEvent({ type: 'mouseUp', ...end, button: 'left', clickCount: 1 })
        await pause()
      }
      const before = await view()
      const map = await pointer('.course', 0.55)
      web.sendInputEvent({ type: 'mouseWheel', ...map, deltaX: 0, deltaY: 120 })
      await pause()
      const zoomed = await view()
      assert.notEqual(before, zoomed)
      await drag('.course', 35)
      assert.notEqual(zoomed, await view())
      await drag('[data-part=left]', 180)
      const left = () => evaluate('parseFloat(document.querySelector(".selection").style.left)')
      const initial = await left()
      assert.ok(initial > 0)
      await drag('[data-part=pan]', -60)
      assert.ok((await left()) < initial)
      await drag('[data-part=right]', -80)
      assert.ok(await evaluate('parseFloat(document.querySelector(".selection").style.width) < 85'))
      await click('[title="Reset visible range"]')
      await click('[aria-label="Recording information and notices"]')
      assert.equal(await evaluate('document.querySelector("dialog").open'), true)
      await click('[aria-label="Close"]')
      await evaluate('document.querySelector("input").focus()')
      web.sendInputEvent({ type: 'keyDown', keyCode: 'End' })
      web.sendInputEvent({ type: 'keyUp', keyCode: 'End' })
      await new Promise((resolve) => setTimeout(resolve, 250))
      assert.match(await evaluate('document.querySelector("output").innerText'), /1124\.77 m/)
      await select('Selected run', 1)
      await ready(4)
      assert.match(await evaluate('document.body.innerText'), /No compatible reference/)
      await select('Selected run', 0)
      await ready(5)
      await select('Reference', 0)
      await ready(4)
      await click('.chartHeader button:nth-child(2)')
      await pause()
      assert.match(await evaluate('document.querySelector("output").innerText'), / m$/)
      await select('Track and version', 1)
      await pause()
      await ready(4)
      assert.match(await evaluate('document.body.innerText'), /65\.000 s/)
      assert.match(await evaluate('document.body.innerText'), /No usable X\/Z/)
      assert.equal(await evaluate('document.querySelector(".chartHeader button:nth-child(2)").disabled'), true)
      await capture('circuit')
      await click('[aria-label="Refresh"]')
      await ready(5)
      const livePath = path.join(folder, 'direct-live.json')
      const writeLive = (state, data, when = Date.now()) =>
        fs.writeFileSync(livePath, JSON.stringify({
          schema_version: 1, state, utc_ns: when * 1e6, session_id: data ? 'live-test' : null,
          sample: data ? { speed: data.speed, gas: data.gas, brake: data.brake, utc_ns: when * 1e6 } : null
        }))
      const until = async (source, pattern) => {
        for (let i = 0; i < 100; i++) {
          const value = await evaluate(source)
          if (pattern.test(value)) return value
          await pause(100)
        }
        throw Error(await evaluate('document.body.innerText'))
      }
      await click('button[title="Live telemetry"]')
      await pause(300)
      assert.match(await evaluate('document.querySelector(".liveState").innerText'), /disconnected/)
      writeLive('recording', { speed: 88.5, gas: 0.42, brake: 0.13 })
      await until('document.querySelector(".liveState").innerText', /^Live · Recording/)
      assert.deepEqual(await evaluate('Array.from(document.querySelectorAll(".liveValue strong"), el => el.innerText)'), ['88.5', '42.0', '13.0'])
      assert.equal(await evaluate('document.querySelectorAll(".liveLine").length'), 3)
      writeLive('recording', { speed: 88.5, gas: 0.42, brake: 0.13 }, Date.now() - 5000)
      await until('document.querySelector(".liveState").innerText', /stale/)
      assert.deepEqual(await evaluate('Array.from(document.querySelectorAll(".liveValue strong"), el => el.innerText)'), ['—', '—', '—'])
      assert.equal(await evaluate('document.querySelectorAll(".liveLine").length'), 0)
      const fresh = new Date()
      writeLive('recording', { speed: 120, gas: 0.5, brake: 0 }, fresh.getTime())
      await until('document.querySelector(".liveValue strong").innerText', /^120\.0$/)
      assert.match(await evaluate('document.querySelector(".liveState").innerText'), /^Live · Recording/)
      assert.equal(JSON.parse(fs.readFileSync(livePath, 'utf8')).sample.speed, 120)
      await click('button[title="Live telemetry"]')
      await ready(5)
      await click('button[title="Lap history"]')
      await pause(400)
      assert.ok(await evaluate('document.querySelectorAll(".stintCard").length >= 1'))
      assert.match(await evaluate('document.body.innerText'), /Sessions and laps/)
      assert.match(await evaluate('document.querySelector(".mainTrend .trendValues").innerText'), /82\.000 s/)
      assert.match(await evaluate('document.querySelector(".mainTrend .trendValues").innerText'), /80\.000 s/)
      assert.equal(await evaluate('document.querySelectorAll(".metricGrid .metricCard").length'), 3)
      assert.match(await evaluate('document.body.innerText'), /Unavailable/)
      await click('.stintCard .lapRow button')
      await ready(5)
      console.log('PASS: local page, isolated bridge, comparison, cursor, circuit, refresh, live view and lap history')
      clearTimeout(timeout)
      finish(0)
    } catch (error) {
      console.error(error)
      finish(1)
    }
  })
})
require('../dist/main.cjs')

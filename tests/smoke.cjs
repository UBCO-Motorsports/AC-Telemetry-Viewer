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
// Git checkouts can give every fixture the same timestamp. Use a private, ordered catalog.
const samples = path.join(temp, 'examples')
fs.cpSync(path.resolve(__dirname, '../examples'), samples, { recursive: true })
for (const [i, file] of ['circuit', 'reference', 'michigan'].entries()) {
  // Exercise automatic selection with a private copy that models unflagged driver runs.
  const meta = path.join(samples, file + '.json')
  fs.writeFileSync(meta, JSON.stringify({ ...JSON.parse(fs.readFileSync(meta)), synthetic: false, course_source: 'fixture' }))
  const date = new Date(2026, 0, 1, 0, i)
  fs.utimesSync(path.join(samples, file + '.json'), date, date)
}
fs.writeFileSync(
  path.join(folder, 'settings.json'),
  JSON.stringify({
    schema_version: 1,
    recordings_dir: samples
  })
)

const finish = (code) => app.exit(code)
const timeout = setTimeout(() => {
  console.error('Smoke test timed out')
  finish(1)
}, 120000)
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
        // Wait for the compositor after React mounts or resizes a plot.
        await pause()
        const shot = await web.capturePage()
        fs.mkdirSync(process.env.VIEWER_CAPTURES, { recursive: true })
        fs.writeFileSync(path.join(process.env.VIEWER_CAPTURES, name + '.png'), shot.toPNG())
      }
      await ready(4)
      assert.ok(await evaluate('Array.from(document.querySelectorAll(".selection button:not([data-part=pan])")).every(b => b.getBoundingClientRect().width >= 24)'))
      assert.deepEqual(await evaluate(`(async () => {
        const logo = document.querySelector('.titleBar img')
        await logo.decode()
        return [logo.naturalWidth, logo.naturalHeight]
      })()`), [731, 189])
      const icon = require('electron').nativeImage.createFromPath(path.resolve(__dirname, '../dist/viewer-icon.png'))
      assert.deepEqual(icon.getSize(), { width: 823, height: 823 })
      const reference = () => evaluate('document.querySelector("select[aria-label=Reference]").value')
      assert.equal(await reference(), '')
      await select('Reference', 1)
      await ready(5)
      assert.ok(await reference())
      await click('button[title^="Rescan the current folder"]')
      await ready(4)
      assert.equal(await reference(), '')
      await select('Reference', 1)
      await ready(5)
      await evaluate('document.fonts.ready.then(() => true)')
      assert.equal(
        await evaluate(`['Noto Sans'].every(family =>
        Array.from(document.fonts).some(font => font.family.replaceAll('"','') === family && font.status === 'loaded'))`),
        true
      )
      assert.ok(await evaluate('document.querySelectorAll(".icon path").length >= 5'))
      assert.equal(
        await evaluate('performance.getEntriesByType("resource").every(e => e.name.startsWith("file:"))'),
        true
      )
      assert.deepEqual(await evaluate(`Array.from(document.querySelectorAll('select[aria-label="View"] option'), o => o.textContent)`),
        ['Run comparison', 'Live', 'Lap history'])
      assert.equal(await evaluate("document.querySelectorAll('.actions select').length"), 1)
      await click('button[title="Show derived math channels"]')
      await ready(8)
      assert.equal(
        await evaluate('document.querySelector(".channel[aria-label=\\"Longitudinal accel\\"] .readout strong.selected").innerText'),
        '0.405'
      )
      assert.equal(await evaluate('document.querySelectorAll(".channel").length'), 7)
      await pause(550)
      const checkActions = async () => {
        const failures = await evaluate(`Array.from(document.querySelectorAll('.channel:not(.collapsed)')).filter(row => {
          const eye = row.querySelector('.toggleChannel')
          const info = row.querySelector('[aria-haspopup="dialog"]')
          const a = eye.getBoundingClientRect(), b = info.getBoundingClientRect()
          const centered = (button, box) => {
            const svg = button.querySelector('svg').getBoundingClientRect()
            return Math.abs(svg.left + svg.right - box.left - box.right) < 1 &&
              Math.abs(svg.top + svg.bottom - box.top - box.bottom) < 1
          }
          return a.width < 25.9 || [a.height, b.width, b.height].some(size => Math.abs(size - a.width) > 0.5) ||
            a.right >= b.left || Math.abs(a.top - b.top) > 0.5 || !centered(eye, a) || !centered(info, b) ||
            b.right > row.querySelector('.chartArea').getBoundingClientRect().left
        }).map(row => row.ariaLabel)`)
        assert.deepEqual(failures, [])
      }
      await checkActions()
      await capture('derived')
      assert.equal(await evaluate('document.querySelectorAll(".rowHandle").length'), 7)
      for (const [name, pattern] of [
        ['Time gap', /selected time . reference time/],
        ['Speed', /speed_kmh/],
        ['Throttle', /throttle_pct/],
        ['Brake', /brake_pct/],
        ['Longitudinal accel', /9\.80665/],
        ['Throttle\u2013brake overlap', /min\(throttle, brake\)/],
        ['Kinetic energy per mass', /0\.5 .* 1000/]
      ]) {
        await click('[aria-label="About ' + name + '"]')
        assert.match(await evaluate('document.querySelector(".channelInfo[open]").innerText'), pattern)
        if (name === 'Longitudinal accel') await capture('calculation')
        await click('.channelInfo[open] [aria-label="Close channel information"]')
      }
      const visibility = require('../src/renderer/assets/icons.json').visibility
      assert.deepEqual(await evaluate('Array.from(document.querySelectorAll(".channel .toggleChannel path"), p => p.getAttribute("d"))'), Array(7).fill(visibility))
      await click('[aria-label="Collapse Longitudinal accel"]')
      await ready(7)
      assert.equal(await evaluate('document.querySelector(".collapsed .stripLabel").textContent'), 'Longitudinal accel')
      assert.equal(await evaluate('document.querySelectorAll(".collapsed canvas, .collapsed strong, .collapsed dialog").length'), 0)
      await click('[aria-label="Expand Longitudinal accel"]')
      await ready(8)
      await select('View', 2)
      await pause()
      assert.equal(await evaluate('document.querySelector(".history").checkVisibility()'), true)
      await select('View', 0)
      await ready(8)
      assert.equal(await evaluate('document.querySelector(".chartHeader button").getAttribute("aria-pressed")'), 'true')
      await click('button[title="Show derived math channels"]')
      await ready(5)
      assert.match(await evaluate('document.body.innerText'), /\+2\.000 s/)
      assert.deepEqual(
        await evaluate('Array.from(document.querySelectorAll(".sectors tbody td:nth-child(3)"), cell => cell.innerText)'),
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
      await pause()
      await click('[aria-label="Zoom in"]')
      await pause()
      await capture('comparison')
      const preserved = await view()
      const selection = await evaluate('document.querySelector(".selection").style.cssText')
      await select('View', 1)
      await pause()
      await select('View', 0)
      await ready(5)
      await pause()
      assert.equal(await view(), preserved)
      assert.equal(await evaluate('document.querySelector(".selection").style.cssText'), selection)
      // Exercise equivalent logical viewports without changing Windows display settings.
      const screens = [[1280, 720], [1366, 768], [1440, 900], [1920, 1080], [1920, 1200], [2560, 1440]]
      const sizes = [1, 1.25, 1.5].flatMap(scale => screens.map(pair => pair.map(n => Math.round(n / scale))))
      for (const [w, h] of [...sizes, [940, 690], [1600, 900]]) {
        window.setContentSize(w, h)
        await pause(400)
        const actual = await evaluate('[innerWidth,innerHeight]')
        assert.ok(actual.every((v, i) => Math.abs(v - [w, h][i]) <= 2, JSON.stringify({ actual, w, h })))
        // At 125% scaling Windows rounds the native frame. Also check the exact content size.
        const override = await web.insertCSS(`#root {width:${w}px !important;height:${h}px !important}`)
        await pause()
        const layout = await evaluate(`({
          size:[innerWidth,innerHeight],
          overflow:[...document.querySelectorAll('.dashboard,.readout,.toolbar,.actions,.runTools,.chartHeader,.dropdown>span,.overviewLabel,.stack,.chartScroll,.sectors')].filter(
            el => el.checkVisibility() && (el.scrollWidth > el.clientWidth+1 || el.scrollHeight > el.clientHeight+1)).map(el => el.className),
          edges:(()=>{
            const rect=selector=>document.querySelector(selector).getBoundingClientRect()
            const a=rect('.lines'), b=rect('.telemetry'), c=rect('.overview')
            const logo=rect('.titleBar svg'), title=rect('h1')
            const centered = (parent) => {
              const box = rect(parent), title = rect(parent + ' h2')
              return (title.left + title.right - box.left - box.right) / 2
            }
            const offset = (a,b) => (a.left+a.right-b.left-b.right)/2
            return [offset(rect('.overviewLabel .button'),rect('.overviewLabel .dropdown')),
              centered('.lines .panelHeader'), centered('.chartHeader'), a.left, a.right-b.left, a.bottom-c.top, b.bottom-c.top, c.left,
              c.right-b.right, c.bottom-rect('#root').bottom, (logo.left+title.right-rect('#root').width)/2]
          })(),
          axes:[...document.querySelectorAll('.stack .u-over')].map(el=>el.getBoundingClientRect().left)
        })`)
        await checkActions()
        console.log(JSON.stringify(layout))
        if (w === 1280 || w === 1600 || w === 853 || w === 2560) await capture('focus-' + w)
        assert.deepEqual(
          await evaluate(
            '[document.querySelector("#root").clientWidth,document.querySelector("#root").clientHeight]'
          ),
          [w, h]
        )
        await web.removeInsertedCSS(override)
        assert.deepEqual(layout.overflow, [])
        assert.ok(layout.edges.every(delta => Math.abs(delta) < 1))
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
      const rowOrder = () => evaluate('Array.from(document.querySelectorAll(".channel"), el => el.ariaLabel)')
      const shiftRow = async (source, destination, offset) => {
        const from = await pointer('[aria-label="Move ' + source + '"]', 0.5)
        const to = await pointer('.channel[aria-label="' + destination + '"]', 0.5)
        to.y += offset
        web.sendInputEvent({ type: 'mouseDown', ...from, button: 'left', clickCount: 1 })
        web.sendInputEvent({ type: 'mouseMove', ...to, modifiers: ['leftButtonDown'] })
        await pause(90)
        web.sendInputEvent({ type: 'mouseUp', ...to, button: 'left', clickCount: 1 })
        await pause()
      }
      const normal = await rowOrder()
      const keyPress = async (keyCode) => {
        web.sendInputEvent({ type: 'keyDown', keyCode })
        web.sendInputEvent({ type: 'keyUp', keyCode })
        await pause(100)
      }
      await evaluate('document.querySelector(\'[aria-label="Move Speed"]\').focus()')
      await keyPress('Up')
      assert.equal((await rowOrder())[0], 'Speed')
      await keyPress('Down')
      assert.deepEqual(await rowOrder(), normal)
      await shiftRow('Speed', 'Brake', 10)
      assert.deepEqual(await rowOrder(), ['Time gap', 'Throttle', 'Brake', 'Speed'])
      await click('[aria-label="Collapse Speed"]')
      await ready(4)
      await shiftRow('Speed', 'Throttle', -10)
      assert.deepEqual(await rowOrder(), normal)
      assert.equal(await evaluate('document.querySelector(".collapsed").ariaLabel'), 'Speed')
      await click('[aria-label="Expand Speed"]')
      await ready(5)
      assert.equal(await evaluate('parseFloat(document.querySelector(".selection").style.width)'), 100)
      const aim = await pointer('.cursorArea', 0.45)
      web.sendInputEvent({ type: 'mouseMove', ...aim })
      await pause()
      assert.equal(await evaluate('document.querySelector("th.active").innerText'), 'Slowdown')
      assert.match(await evaluate('document.querySelector("output").innerText'), /506\.15 m/)
      assert.equal(await evaluate('document.querySelectorAll(".stack .cursor").length'), 1)
      assert.equal(await evaluate('document.querySelectorAll(".course circle").length'), 2)
      await capture('full')
      assert.equal(await evaluate('document.querySelector(".mapControls").parentElement.className'), 'map')
      assert.equal(await evaluate('document.querySelector(".actions").children.length'), 4)
      assert.equal(await evaluate('document.querySelector(".runTools button").innerText'), 'Recording info')
      assert.equal(await evaluate('document.querySelector(".overviewLabel select").value'), 'speed')
      await select('Overview channel', 3)
      await pause()
      assert.equal(await evaluate('document.querySelector(".overview").ariaLabel'), 'Brake overview')
      await click('[aria-label="Collapse Brake"]')
      await ready(4)
      assert.equal(await evaluate('document.querySelector(".overview").ariaLabel'), 'Brake overview')
      await click('[aria-label="Collapse Throttle"]')
      await click('[aria-label="Collapse Time gap"]')
      await ready(2)
      await capture('single-channel')
      assert.ok(await evaluate('document.querySelector(".chartScroll").scrollHeight <= document.querySelector(".chartScroll").clientHeight'))
      await click('[aria-label="Collapse Speed"]')
      await ready(1)
      assert.equal(await evaluate('document.querySelectorAll(".collapsed").length'), 4)
      assert.equal(await evaluate('document.querySelector(".cursorArea")'), null)
      for (const name of ['Speed', 'Throttle', 'Time gap', 'Brake']) await click('[aria-label="Expand ' + name + '"]')
      await ready(5)
      const drag = async (selector, amount) => {
        const start = await pointer(selector, 0.5)
        const end = { ...start, x: start.x + amount }
        web.sendInputEvent({ type: 'mouseDown', ...start, button: 'left', clickCount: 1 })
        web.sendInputEvent({ type: 'mouseMove', ...end, modifiers: ['leftButtonDown'] })
        web.sendInputEvent({ type: 'mouseUp', ...end, button: 'left', clickCount: 1 })
        await pause()
      }
      const fractionShown = () => evaluate('parseFloat(document.querySelector(".selection").style.width)')
      const startAt = await pointer('.cursorArea', 0.45)
      const endAt = await pointer('.cursorArea', 0.45 + 30 / 1124.772)
      const before = await view()
      web.sendInputEvent({ type: 'mouseDown', ...startAt, button: 'left', clickCount: 1 })
      web.sendInputEvent({ type: 'mouseMove', ...endAt, modifiers: ['leftButtonDown'] })
      await pause()
      for (const type of ['keyDown', 'keyUp']) web.sendInputEvent({ type, keyCode: 'Escape' })
      web.sendInputEvent({ type: 'mouseUp', ...endAt, button: 'left', clickCount: 1 })
      await pause()
      assert.equal(await fractionShown(), 100)
      assert.equal(await evaluate('!!document.querySelector(".highlight")'), false)
      web.sendInputEvent({ type: 'mouseDown', ...startAt, button: 'left', clickCount: 1 })
      web.sendInputEvent({ type: 'mouseMove', ...endAt, modifiers: ['leftButtonDown'] })
      await pause()
      assert.ok(await evaluate('!!document.querySelector(".highlight")'))
      assert.equal(await view(), before)
      await capture('highlight')
      web.sendInputEvent({ type: 'mouseUp', ...endAt, button: 'left', clickCount: 1 })
      await pause()
      const selectedWidth = await fractionShown()
      assert.ok(selectedWidth > 2 && selectedWidth < 3.5)
      assert.notEqual(await view(), before)
      assert.equal(await evaluate('!!document.querySelector(".highlight")'), false)
      await capture('zoomed')
      const handlePositions = () => evaluate("Array.from(document.querySelectorAll('.selection button[title]'), el => el.title)")
      const [from, to] = await handlePositions()
      await drag('[data-part=left]', -10)
      const [extended, sameEnd] = await handlePositions()
      assert.ok(parseFloat(extended) < parseFloat(from))
      assert.equal(sameEnd, to)
      await drag('.cursorArea', -160)
      assert.ok((await fractionShown()) < selectedWidth)
      await click('[title="Reset visible range"]')
      await pause()
      await drag('.cursorArea', 1)
      assert.equal(await fractionShown(), 100)
      await select('Overview channel', 6)
      await pause()
      assert.equal(await evaluate('document.querySelector(".overview").ariaLabel'), 'Kinetic energy per mass overview')
      await select('Overview channel', 1)
      await pause()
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
      await capture('details')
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
      await pause()
      await ready(4)
      assert.equal(await reference(), '')
      await select('Reference', 1)
      await ready(5)
      await select('Reference', 0)
      await ready(4)
      await select('Horizontal axis', 1)
      await pause()
      assert.match(await evaluate('document.querySelector("output").innerText'), / m$/)
      await select('Track and version', 1)
      await pause()
      await ready(4)
      assert.match(await evaluate('document.body.innerText'), /65\.000 s/)
      assert.equal(await evaluate('document.querySelector(".dashboard.noMap .lines")'), null)
      assert.ok(await evaluate('document.querySelector(".telemetry").clientWidth >= document.querySelector(".dashboard").clientWidth - 2'))
      assert.equal(await evaluate('document.querySelector(".chartPosition select").disabled'), true)
      await capture('circuit')
      assert.equal(await evaluate('document.querySelector(".overviewLabel select").value'), 'speed')
      assert.equal(await evaluate('document.querySelector(".overviewLabel select [value=gap]")'), null)
      await drag('.cursorArea', -125)
      assert.ok((await fractionShown()) < 30)
      assert.match(await evaluate("document.querySelector('[data-part=right]').title"), / s$/)
      await click('button[title^="Rescan the current folder"]')
      await ready(4)
      assert.equal(await reference(), '')
      await select('Reference', 1)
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
      // First Down opens the native picker. The next moves to Live.
      const viewMenu = 'select[aria-label="View"]'
      await evaluate(`document.querySelector('${viewMenu}').focus()`)
      for (const keyCode of ['Down', 'Down', 'Enter']) {
        web.sendInputEvent({ type: 'keyDown', keyCode })
        web.sendInputEvent({ type: 'keyUp', keyCode })
        await pause(100)
      }
      assert.equal(await evaluate(`document.querySelector('${viewMenu}').value`), 'live')
      await pause(300)
      assert.match(await evaluate('document.querySelector(".liveState").innerText'), /disconnected/)
      await capture('disconnected')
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
      if (process.env.VIEWER_CAPTURES) {
        for (let i = 0; i < 18; i++) {
          writeLive('recording', { speed: 70 + 15 * Math.sin(i / 3), gas: Math.max(0, Math.cos(i / 3)), brake: Math.max(0, -Math.cos(i / 3)) })
          await pause(220)
        }
        await capture('live-fixture')
      }
      await select('View', 0)
      await ready(5)
      await select('View', 2)
      await pause(400)
      assert.ok(await evaluate('document.querySelectorAll(".stintCard").length >= 1'))
      assert.match(await evaluate('document.body.innerText'), /Sessions and laps/)
      assert.match(await evaluate('document.querySelector(".mainTrend .trendValues").innerText'), /82\.000 s/)
      assert.match(await evaluate('document.querySelector(".mainTrend .trendValues").innerText'), /80\.000 s/)
      assert.equal(await evaluate('document.querySelectorAll(".metricGrid .metricCard").length'), 3)
      assert.match(await evaluate('document.body.innerText'), /Unavailable/)
      assert.ok(await evaluate('document.querySelector(".mainTrend .trendPlot").clientWidth >= document.querySelector(".mainTrend").clientWidth * .9'))
      await capture('lap-history')
      await click('.stintCard .lapRow button')
      await ready(4)
      assert.equal(await reference(), '')
      assert.equal(await evaluate(`document.querySelector('${viewMenu}').value`), 'runs')
      await select('View', 1)
      await click('button[title^="Rescan the current folder"]')
      await ready(4)
      assert.equal(await evaluate('document.querySelector(".viewStatus").textContent'), 'Run comparison')
      await select('View', 2)
      web.send('viewer:activate')
      await until('document.querySelector(".viewStatus").textContent', /Run comparison/)
      await ready(4)
      const empty = path.join(temp, 'empty')
      fs.mkdirSync(empty)
      fs.writeFileSync(path.join(empty, 'partial.csv'), 'incomplete')
      fs.writeFileSync(path.join(folder, 'settings.json'), JSON.stringify({schema_version: 1, recordings_dir: empty}))
      await click('button[title^="Rescan the current folder"]')
      await until('document.body.innerText', /No complete recordings available/)
      assert.match(await evaluate('document.body.innerText'), /missing companion/i)
      await capture('empty')
      await select('View', 2)
      await pause()
      assert.match(await evaluate('document.body.innerText'), /Incomplete attempts/)
      await capture('incomplete')
      console.log('PASS: opt-in comparison, channel details, collapse, reorder, layout, cursor, range, isolated bridge, circuit, refresh, live view and lap history')
      clearTimeout(timeout)
      finish(0)
    } catch (error) {
      console.error(error)
      if (process.env.VIEWER_CAPTURES) {
        fs.mkdirSync(process.env.VIEWER_CAPTURES, { recursive: true })
        const failure = await web.capturePage().catch(() => null)
        if (failure) fs.writeFileSync(path.join(process.env.VIEWER_CAPTURES, 'failure.png'), failure.toPNG())
      }
      finish(1)
    }
  })
})
require('../dist/main.cjs')

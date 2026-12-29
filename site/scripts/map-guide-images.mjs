// Takes the sample pictures of the map guide (src/map/MapGuide.tsx) from the running site.
// Run it on the computer itself, not in Docker, after a change in the map or the data:
//   node site/scripts/map-guide-images.mjs
//   node site/scripts/map-guide-images.mjs road    only one part: links, point (with colors and zoom), filter, ask or road
// It needs Node 22 or newer and Google Chrome. CHROME and SITE_URL can be set to other places.
import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const chromePath = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const siteUrl = process.env.SITE_URL ?? 'http://localhost:5174/'
const folder = fileURLToPath(new URL('../src/map/guide/', import.meta.url))
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** A tab of a headless Chrome, with the few commands that are needed here. */
async function openPage(port) {
  const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json()
  const socket = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject })
  const waiting = new Map()
  let lastId = 0
  socket.onmessage = ({ data }) => {
    const { id, result, error } = JSON.parse(data)
    const call = waiting.get(id)
    if (!call) return
    waiting.delete(id)
    if (error) call.reject(new Error(error.message))
    else call.resolve(result)
  }
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    waiting.set(++lastId, { resolve, reject })
    socket.send(JSON.stringify({ id: lastId, method, params }))
  })
  /** Runs a function of the page. Its arguments must be plain values. */
  const run = async (fn, ...args) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', {
      expression: `(${fn})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true,
    })
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
    return result.value
  }
  const mouse = (type, x, y) => send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1 })
  return { send, run, mouse }
}

/** A fresh page in one size and theme, with the helpers that the steps use. */
async function load(page, { phone, theme }) {
  await page.send('Emulation.setDeviceMetricsOverride', { width: phone ? 375 : 1280, height: 2400, deviceScaleFactor: 2, mobile: false })
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
  await page.send('Page.navigate', { url: siteUrl })
  // The count beside the map appears when the accidents are loaded.
  for (let i = 0; !(await page.run(() => /\d/.test(document.querySelector('#map .font-poster.text-ig-line')?.textContent ?? ''))); i++) {
    if (i > 100) throw new Error(`The map didn't load: ${siteUrl}`)
    await wait(200)
  }
  await wait(500)
  await page.run((wanted) => {
    if (document.documentElement.dataset.theme !== wanted) document.querySelector('#theme-toggle').click()
    // What floats over the page doesn't belong in the pictures.
    document.head.insertAdjacentHTML('beforeend', '<style>nav, .fixed { display: none !important }</style>')
    window.button = (text) => {
      const found = [...document.querySelectorAll('#map button')].find((item) => item.textContent.trim().startsWith(text) && item.offsetParent)
      if (!found) throw new Error(`No button: ${text}`)
      return found
    }
    document.getElementById('map').scrollIntoView()
  }, theme)
  await wait(2500)
}

/** The box around the elements that `find` returns. `cut` takes a part of its height. */
async function shoot(page, name, find, cut = [0, 1]) {
  const clip = await page.run(`(cut) => {
    const boxes = (${find})().map((element) => element.getBoundingClientRect())
    const [left, right] = [Math.min(...boxes.map((b) => b.left)), Math.max(...boxes.map((b) => b.right))]
    const [top, bottom] = [Math.min(...boxes.map((b) => b.top)), Math.max(...boxes.map((b) => b.bottom))]
    const height = bottom - top
    return { x: left - 6, y: top + scrollY + height * cut[0] - 6, width: right - left + 12, height: height * (cut[1] - cut[0]) + 12, scale: 1 }
  }`, cut)
  const { data } = await page.send('Page.captureScreenshot', { format: 'webp', quality: 80, clip })
  await writeFile(join(folder, `${name}.webp`), Buffer.from(data, 'base64'))
  console.log(name, `${Math.round(clip.width)}x${Math.round(clip.height)}`, `${Math.round(data.length * 0.75 / 1024)} KB`)
}

/** Moves the mouse over the map until the details beside it are about this place. */
async function pointAt(page, title) {
  const box = await page.run(() => document.querySelector('.maplibregl-canvas').getBoundingClientRect().toJSON())
  for (let y = box.top + 60; y < box.bottom - 10; y += 9) {
    for (let x = box.left + 45; x < box.right - 10; x += 9) {
      await page.mouse('mouseMoved', x, y)
      if (await page.run((wanted) => document.querySelector('#map [aria-live] .truncate')?.textContent === wanted, title)) return [x, y]
    }
  }
  throw new Error(`Not on the map: ${title}`)
}

// Pictures don't include the mouse, so it is drawn: an arrow, or a ring for a finger.
const drawPointer = (x, y, phone) => {
  document.getElementById('drawn-pointer')?.remove()
  document.body.insertAdjacentHTML('beforeend', phone
    ? `<div id="drawn-pointer" style="position:absolute;z-index:99;left:${x - 17}px;top:${y + scrollY - 17}px;width:34px;height:34px;border-radius:50%;border:3px solid #c0443f;background:#c0443f44"></div>`
    : `<svg id="drawn-pointer" style="position:absolute;z-index:99;left:${x}px;top:${y + scrollY}px" width="26" height="30" viewBox="0 0 26 30"><path d="M2 2v22l6-5 4 9 4-2-4-8h8z" fill="#1d1d1d" stroke="#fff" stroke-width="2"/></svg>`)
}

const mapPart = "() => [document.querySelector('.maplibregl-map').closest('.grid'), ...(innerWidth < 1200 ? [] : [button('סינון ותצוגה')])]" // with the tab beside the map
const mapOnly = "() => [document.querySelector('.maplibregl-map').parentElement]" // without the button below it

/** The busiest junction, with the links to Google Maps and Street View open. */
async function takeLinks(page, look, suffix) {
  await load(page, look)
  await page.run(async () => {
    button('Google Maps').click()
    button('צמתים').click()
    await new Promise((resolve) => setTimeout(resolve, 300))
    document.querySelector('#map ol button').click()
  })
  await wait(2500)
  const [x, y] = await page.run(() => {
    const box = document.querySelector('.maplibregl-canvas').getBoundingClientRect()
    return [box.x + box.width / 2, box.y + box.height / 2]
  })
  await page.mouse('mousePressed', x, y)
  await page.mouse('mouseReleased', x, y)
  await wait(500)
  if (!(await page.run(() => document.querySelector('.point-links a')))) throw new Error('The links did not open')
  await page.run(() => document.activeElement.blur())
  await page.run(drawPointer, x, y, look.phone)
  await wait(300)
  await shoot(page, `links-${suffix}`, "() => [document.querySelector('.maplibregl-map'), document.querySelector('.maplibregl-map').parentElement.parentElement.parentElement.nextElementSibling]", look.phone ? [0.22, 1] : [0.28, 1])
}

/** A question and its answer. */
async function takeAsk(page, look, suffix) {
  await load(page, look)
  await page.run(() => document.querySelector('#map section input').click()) // it opens the examples
  await wait(300)
  await page.run((isPhone) => button(isPhone ? 'באיזה כביש' : 'כמה הולכי רגל').click(), look.phone)
  await wait(1500)
  await shoot(page, `ask-${suffix}`, "() => [document.querySelector('#map section form'), document.querySelector('#map section [aria-live]')]")
}

/** The details of a place, the colors of the map, and a closer view. */
async function takePoint(page, look, suffix) {
  const { phone } = look
  await load(page, look)
  const [x, y] = await pointAt(page, phone ? 'אילת' : 'חיפה')
  await page.run(drawPointer, x, y, phone)
  await wait(400)
  await shoot(page, `point-${suffix}`, mapPart, phone ? [0.21, 0.57] : [0, 0.56])
  await page.run(() => document.getElementById('drawn-pointer').remove())
  await page.mouse('mouseMoved', 1, 1)
  await wait(1500) // the heat map is the last thing to be drawn
  await shoot(page, `colors-${suffix}`, mapOnly, phone ? [0, 1] : [0, 0.62])

  for (let i = 0; i < 2; i++) {
    await page.run(() => document.querySelector('.maplibregl-ctrl-zoom-in').click())
    await wait(900)
  }
  await wait(1200)
  await shoot(page, `zoom-${suffix}`, mapOnly)
}

async function takeFilter(page, look, suffix) {
  const { phone } = look
  await load(page, look)
  await page.run(() => button('סינון ותצוגה').click())
  await wait(300)
  await page.run(() => button('חומרה').click())
  await wait(300)
  await page.run(() => button('קטלניות').click())
  await wait(2300) // the panel has opened, and the map has its new size
  await shoot(page, `filter-${suffix}`, phone
    ? "() => [button('סינון ותצוגה'), button('על המפה')]"
    : "() => [document.querySelector('.maplibregl-map').parentElement.parentElement.parentElement]")
}

async function takeRoad(page, look, suffix) {
  const { phone } = look
  await load(page, look)
  await page.run(() => document.querySelector('input[role=combobox]').focus())
  await page.send('Input.insertText', { text: '65' })
  await wait(400)
  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 })
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 })
  await page.run(() => document.activeElement.blur())
  await wait(3000)
  await shoot(page, `road-${suffix}`, phone ? mapOnly : mapPart, phone ? [0, 1] : [0, 0.62])
}

const parts = { links: takeLinks, point: takePoint, filter: takeFilter, ask: takeAsk, road: takeRoad }

async function takeAll(page, look) {
  const only = process.argv[2]
  for (const [name, take] of Object.entries(parts)) {
    if (!only || only === name) await take(page, look, `${look.phone ? 'phone' : 'wide'}-${look.theme}`)
  }
}

/** Each look has its own Chrome, so that all of them can be taken at the same time. */
async function takeLook(look, index) {
  const profile = await mkdtemp(join(tmpdir(), 'map-guide-'))
  const port = 9300 + Math.floor(Math.random() * 100) * 4 + index
  const chrome = spawn(chromePath, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars', '--lang=he', 'about:blank'], { stdio: 'ignore' })
  try {
    for (let i = 0; ; i++) {
      try { await fetch(`http://127.0.0.1:${port}/json/version`); break } catch (error) { if (i > 60) throw error }
      await wait(250)
    }
    await takeAll(await openPage(port), look)
  } finally {
    const closed = new Promise((resolve) => chrome.once('exit', resolve))
    chrome.kill()
    await closed
    await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 })
  }
}

await mkdir(folder, { recursive: true })
// All of them finish before an error is reported, so no Chrome is left running.
const results = await Promise.allSettled([
  { phone: false, theme: 'light' }, { phone: false, theme: 'dark' }, { phone: true, theme: 'light' }, { phone: true, theme: 'dark' },
].map(takeLook))
for (const { reason } of results.filter(({ status }) => status === 'rejected')) {
  console.error(reason)
  process.exitCode = 1
}

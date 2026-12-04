/* 实拍验证：星图厅默认露出 3D 星系，可在「星系漫游 / 类型关系」间切换，无报错无术语 */
const puppeteer = require('puppeteer-core')
const path = require('path')
const fs = require('fs')

const OUT = path.join(__dirname, '..', '.workbuddy', 'screenshots')
fs.mkdirSync(OUT, { recursive: true })
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const snap = () => ({
  modes: [...document.querySelectorAll('.gm__modes button')].map((b) => ({ text: b.textContent.trim(), on: b.classList.contains('is-on') })),
  galaxyGuide: !!document.querySelector('.gm__gg-head'),
  networkPanel: !!document.querySelector('.gm__net-canvas'),
  sigmaCanvas: !!document.querySelector('.gm__net-canvas canvas'),
  threeDim: document.querySelector('.three-canvas-layer')?.classList.contains('is-dim') ?? null,
  threeOpacity: document.querySelector('.three-canvas-layer') ? getComputedStyle(document.querySelector('.three-canvas-layer')).opacity : null,
  threeCanvas: (() => { const c = document.querySelector('.three-canvas-layer canvas'); return c ? { w: c.width, h: c.height } : null })(),
  hasJargon: /口径|样本|lift|提升度|聚合|显著共现/.test(document.body.innerText || ''),
})

;(async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'],
    defaultViewport: { width: 1600, height: 1000, deviceScaleFactor: 1 },
  })
  const page = await browser.newPage()
  const errors = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 240)) })
  page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message.slice(0, 240)))

  await page.goto('http://localhost:8080/screen?room=galaxy', { waitUntil: 'networkidle2', timeout: 90000 })
  await sleep(4500)
  const door = await page.$('.ih__door, [data-room="galaxy"], .room-door')
  if (door) { await door.click(); await sleep(3500) }

  const initial = await page.evaluate(snap)
  await page.screenshot({ path: path.join(OUT, 'galaxy-toggle-default.png') })

  // 切到「类型关系」
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('.gm__modes button')].find((x) => x.textContent.includes('类型关系'))
    if (b) b.click()
  })
  await sleep(3000)
  const network = await page.evaluate(snap)
  await page.screenshot({ path: path.join(OUT, 'galaxy-toggle-network.png') })

  // 切回「星系漫游」
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('.gm__modes button')].find((x) => x.textContent.includes('星系漫游'))
    if (b) b.click()
  })
  await sleep(2500)
  const back = await page.evaluate(snap)

  console.log(JSON.stringify({ initial, network, back, errors: errors.slice(0, 8) }, null, 2))
  await browser.close()
})()

/* 验证星图厅「全球版图」：真实国家光点、类型重合弧线、悬停真实数字、无报错 */
const puppeteer = require('puppeteer-core')
const crypto = require('crypto')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  const browser = await puppeteer.launch({
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
    defaultViewport: { width: 1600, height: 1000 },
  })
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 180)))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 180)) })

  await page.goto('http://localhost:8080/screen', { waitUntil: 'networkidle2', timeout: 90000 })
  await page.evaluate(() => document.querySelector('.ih__box')?.click())
  await sleep(1200)
  await page.goto('http://localhost:8080/screen?room=galaxy', { waitUntil: 'networkidle2', timeout: 90000 })
  await sleep(3800)

  const r = {}
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('.gm__modes button')].find((x) => x.textContent.includes('全球版图'))
    b?.click()
  })
  await sleep(2500)
  r.base = await page.evaluate(() => ({
    canvas: !!document.querySelector('.cg__canvas'),
    layerGlobe: !!document.querySelector('.three-canvas-layer.is-globe'),
    guide: document.querySelector('.gm__globe-guide')?.textContent?.trim() || '',
    jargon: /口径|样本|提升度|lift/.test(document.body.innerText),
  }))

  const canvas = await page.$('.cg__canvas')
  if (!canvas) throw new Error('地球画布未渲染')
  const fp = async () => crypto.createHash('md5').update(await canvas.screenshot()).digest('hex').slice(0, 12)
  r.spinA = await fp()
  await sleep(1400)
  r.spinB = await fp()
  r.autoRotate = r.spinA !== r.spinB

  await page.screenshot({ path: '.workbuddy/screenshots/country-globe.png' })

  const box = await canvas.boundingBox()
  r.tip = null
  outer: for (let gx = 0.34; gx <= 0.68; gx += 0.03) {
    for (let gy = 0.28; gy <= 0.7; gy += 0.03) {
      await page.mouse.move(box.x + box.width * gx, box.y + box.height * gy)
      await sleep(70)
      const t = await page.evaluate(() => {
        const el = document.querySelector('.cg__tip')
        return el && el.offsetParent !== null
          ? { name: el.querySelector('b')?.textContent, stat: el.querySelector('span')?.textContent, genres: el.querySelector('small')?.textContent }
          : null
      })
      if (t) { r.tip = t; break outer }
    }
  }
  if (r.tip) await page.screenshot({ path: '.workbuddy/screenshots/country-globe-hover.png' })
  r.errors = errors
  console.log(JSON.stringify(r, null, 2))
  await browser.close()
})().catch((e) => { console.error('FAIL', e); process.exit(1) })

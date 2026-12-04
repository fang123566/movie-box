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
  await page.waitForSelector('.cg__ctl', { timeout: 20000 })
  await sleep(400)
  r.base = await page.evaluate(() => ({
    canvas: !!document.querySelector('.cg__host canvas'),
    layerGlobe: !!document.querySelector('.three-canvas-layer.is-globe'),
    guide: document.querySelector('.gm__globe-guide')?.textContent?.trim() || '',
    controls: [...document.querySelectorAll('.cg__ctl')].map((b) => b.textContent.trim()),
    regionRows: document.querySelectorAll('.gm__region-row').length,
    stats: [...document.querySelectorAll('.gm__gstat b')].map((b) => b.textContent.trim()),
    legend: document.querySelectorAll('.gm__globe-legend span').length,
    jargon: /口径|样本|提升度|lift/.test(document.body.innerText),
  }))

  const canvas = await page.$('.cg__host canvas')
  if (!canvas) throw new Error('地球画布未渲染')
  const fp = async () => crypto.createHash('md5').update(await canvas.screenshot()).digest('hex').slice(0, 12)
  r.spinA = await fp()
  await sleep(1400)
  r.spinB = await fp()
  r.autoRotate = r.spinA !== r.spinB

  // 控制按钮：自转与弧线开关可切换，重置不报错
  await page.evaluate(() => document.querySelectorAll('.cg__ctl')[0].click())
  await sleep(250)
  r.rotateToggled = await page.evaluate(() => document.querySelector('.cg__ctl')?.textContent?.trim())
  await page.evaluate(() => document.querySelectorAll('.cg__ctl')[0].click())
  await page.evaluate(() => document.querySelectorAll('.cg__ctl')[1].click())
  await sleep(250)
  r.arcToggled = await page.evaluate(() => document.querySelectorAll('.cg__ctl')[1]?.textContent?.trim())
  await page.evaluate(() => document.querySelectorAll('.cg__ctl')[1].click())
  await page.evaluate(() => document.querySelectorAll('.cg__ctl')[2].click())
  await sleep(250)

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
          ? {
              name: el.querySelector('.cg__tip-title b')?.textContent,
              stat: el.querySelector('.cg__tip-row b')?.textContent,
              extra: [...el.querySelectorAll('.cg__tip-row b')].slice(1).map((s) => s.textContent).join(' / '),
            }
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

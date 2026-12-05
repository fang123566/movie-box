/* 验证全库星图的 Three.js 粒子宇宙：四种布局切换、配色切换、真实悬停卡片、无报错 */
const puppeteer = require('puppeteer-core')
const crypto = require('crypto')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const hash = (buf) => crypto.createHash('md5').update(buf).digest('hex').slice(0, 12)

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
  await sleep(4200)

  const r = {}
  r.base = await page.evaluate(() => ({
    canvas: !!document.querySelector('.pu__canvas'),
    guide: !!document.querySelector('.gm__galaxy-guide'),
    layoutBtns: [...document.querySelectorAll('.gm__gg-btns button')].map((b) => b.textContent.trim()),
    colorBtns: [...document.querySelectorAll('.gm__gg-colors button')].map((b) => b.textContent.trim()),
    jargon: /口径|样本|提升度|lift/.test(document.body.innerText),
  }))

  const canvas = await page.$('.pu__canvas')
  if (!canvas) throw new Error('Three.js 画布未渲染')
  const shot = async () => hash(await canvas.screenshot())
  const before = await shot()

  // 依次切四种布局，按钮激活态与画面都应变化
  r.layouts = []
  for (let i = 0; i < 4; i++) {
    const btns = await page.$$('.gm__gg-btns button')
    await btns[i].click()
    await sleep(1300)
    const state = await page.evaluate(() => ({
      on: [...document.querySelectorAll('.gm__gg-btns button')].findIndex((b) => b.classList.contains('is-on')),
      label: [...document.querySelectorAll('.gm__gg-btns button')].map((b) => b.textContent.trim()),
    }))
    const fp = await shot()
    if (i === 0) await page.screenshot({ path: '.workbuddy/screenshots/particle-universe-sphere.png' })
    if (i === 1) await page.screenshot({ path: '.workbuddy/screenshots/particle-universe-galaxy.png' })
    r.layouts.push({ idx: i, on: state.on, changed: fp !== before && fp !== r.layouts[i - 1]?.fp, fp })
  }

  // 配色切换
  const colorBtns = await page.$$('.gm__gg-colors button')
  await colorBtns[1].click()
  await sleep(800)
  r.genreColorOn = await page.evaluate(() =>
    [...document.querySelectorAll('.gm__gg-colors button')].findIndex((b) => b.classList.contains('is-on')))
  r.genreScaleText = await page.$eval('.gm__gg-scale', (e) => e.textContent.trim())

  // 回到星系布局 + 类型色，验证"同色成臂"确实可见
  const backBtns = await page.$$('.gm__gg-btns button')
  await backBtns[1].click()
  await sleep(1300)
  await page.screenshot({ path: '.workbuddy/screenshots/particle-universe-galaxy.png' })

  // 扫一片区域找星星悬停（网格采样，命中即停）
  r.tip = null
  let tipXY = null
  const box = await canvas.boundingBox()
  outer: for (let gx = 0.3; gx <= 0.72; gx += 0.045) {
    for (let gy = 0.28; gy <= 0.68; gy += 0.045) {
      const x = box.x + box.width * gx
      const y = box.y + box.height * gy
      await page.mouse.move(x, y)
      await sleep(90)
      const t = await page.evaluate(() => {
        const el = document.querySelector('.pu__tip')
        return el && el.style.display !== 'none' && el.offsetParent !== null
          ? { title: el.querySelector('b')?.textContent?.trim(), meta: el.querySelector('span')?.textContent?.trim() }
          : null
      })
      if (t) { r.tip = t; tipXY = [x, y]; break outer }
    }
  }
  if (r.tip) await page.screenshot({ path: '.workbuddy/screenshots/particle-universe-hover.png' })
  // 同一颗星点击应进详情（修复"有的没反应"：点击不再依赖上一次悬停结果）
  if (tipXY) {
    await page.mouse.click(tipXY[0], tipXY[1])
    await sleep(1500)
    r.clickedMovie = /\/movie\//.test(page.url())
    await page.goto('http://localhost:8080/screen?room=galaxy', { waitUntil: 'networkidle2', timeout: 90000 })
    await sleep(2500)
  }

  // 切类型关系网再切回，确认粒子画布仍活着（不卸载）
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('.gm__modes button')].find((x) => x.textContent.includes('类型关系'))
    b?.click()
  })
  await sleep(900)
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('.gm__modes button')].find((x) => x.textContent.includes('星系漫游'))
    b?.click()
  })
  await sleep(1200)
  r.afterToggle = await page.evaluate(() => ({
    canvas: !!document.querySelector('.pu__canvas'),
    sigma: !!document.querySelector('.gm__network canvas'),
  }))
  r.errors = errors
  console.log(JSON.stringify(r, null, 2))
  await browser.close()
})().catch((e) => { console.error('FAIL', e); process.exit(1) })

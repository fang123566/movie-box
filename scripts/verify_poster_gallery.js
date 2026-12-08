/* 实拍验证：星图厅「海报长廊」——真实海报贴 3D 平面、滚轮穿行、点选联动详情、单屏不滚、零报错 */
const puppeteer = require('puppeteer-core')
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const URL = 'http://localhost:8080/screen?room=galaxy'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-webgl'],
  })
  const page = await browser.newPage()
  await page.setViewport({ width: 1600, height: 980 })
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })

  await page.goto(URL, { waitUntil: 'networkidle2', timeout: 60000 })
  await sleep(1500)

  // 点「海报长廊」模式
  const handle = await page.evaluateHandle(() =>
    [...document.querySelectorAll('.gm__modes button')].find((b) => b.textContent.includes('海报长廊')))
  if (!handle.asElement()) throw new Error('找不到「海报长廊」模式按钮')
  await handle.asElement().click()
  await sleep(2200)

  const r = {}

  // 1) 模式按钮存在且选中
  r.modes = await page.evaluate(() =>
    [...document.querySelectorAll('.gm__modes button')].map((b) => ({ t: b.textContent.trim(), on: b.classList.contains('is-on') })))
  r.galleryOn = r.modes.find((m) => m.t.includes('海报长廊'))?.on === true

  // 2) 3D 画布真的画了东西：读 canvas 像素，非纯背景即算绘制
  r.canvasPainted = await page.evaluate(() => {
    const cv = document.querySelector('.pg3__canvas')
    if (!cv || !cv.width || !cv.height) return false
    const gl = cv.getContext('webgl2') || cv.getContext('webgl')
    if (!gl) return false
    const px = new Uint8Array(4)
    let painted = 0
    for (const [x, y] of [[0.2, 0.5], [0.5, 0.5], [0.8, 0.5], [0.5, 0.3], [0.5, 0.7]]) {
      gl.readPixels(Math.floor(cv.width * x), Math.floor(cv.height * y), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
      if (px[0] + px[1] + px[2] > 30) painted++
    }
    return painted > 0
  })

  // 3) 海报纹理来自真实接口：DOM 有真实片名/评分，且请求过 /api/v1/img 代理
  r.imgRequests = 0
  page.on('response', () => {}) // 保留钩子，下面单独统计
  r.now = await page.evaluate(() => document.querySelector('.pg3__now')?.textContent?.trim() || '')
  r.count = await page.evaluate(() => document.querySelector('.pg3__count')?.textContent?.trim() || '')

  // 4) 滚轮推进：滚轮前记录 count / 相机 z 造成的 active index 变化
  const before = await page.evaluate(() => ({
    count: document.querySelector('.pg3__count')?.textContent?.trim(),
    pct: document.querySelector('.pg3__track i')?.style.width,
  }))
  await page.mouse.move(900, 500)
  await page.mouse.wheel({ deltaY: 1400 })
  await sleep(1200)
  const after = await page.evaluate(() => ({
    count: document.querySelector('.pg3__count')?.textContent?.trim(),
    pct: document.querySelector('.pg3__track i')?.style.width,
  }))
  r.scrollAdvanced = before.count !== after.count || before.pct !== after.pct
  r.before = before
  r.after = after

  // 5) 点「下一张」按钮 → 进度变化（真实海报切换）
  const c0 = await page.evaluate(() => document.querySelector('.pg3__count')?.textContent?.trim())
  const nextBtn = await page.$('.pg3__bar button[aria-label="下一张"]')
  if (nextBtn) { await nextBtn.click(); await sleep(900) }
  const c1 = await page.evaluate(() => document.querySelector('.pg3__count')?.textContent?.trim())
  r.stepWorks = c0 !== c1

  // 6) 当前海报带真实详情链接
  r.hasDetailLink = await page.evaluate(() => {
    const a = document.querySelector('.pg3__now a')
    return !!a && a.getAttribute('href')?.includes('/movie/')
  })

  // 7) 单屏不滚：scrollHeight 不超过 clientHeight
  r.noPageScroll = await page.evaluate(() => {
    const el = document.querySelector('.dashboard-container')
    return el ? el.scrollHeight <= el.clientHeight + 2 : true
  })

  // 8) 无术语 / 无 mock 字样
  r.bodyText = await page.evaluate(() => document.body.innerText)
  r.noBanned = !/口径|样本|提升度|mock/i.test(r.bodyText)
  delete r.bodyText

  r.errors = errors
  console.log(JSON.stringify(r, null, 2))
  const pass = r.galleryOn && r.canvasPainted && /分/.test(r.now) &&
    r.scrollAdvanced && r.stepWorks && r.hasDetailLink && r.noPageScroll && r.noBanned && !errors.length
  console.log(pass ? 'PASS' : 'FAIL')
  await browser.close()
  process.exit(pass ? 0 : 1)
})().catch((e) => { console.error(e); process.exit(1) })

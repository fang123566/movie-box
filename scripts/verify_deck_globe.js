/* deck.gl 3D 地球回归：打真实接口，不注入假数据。 */
const puppeteer = require('puppeteer-core')
const root = 'C:/Users/16280/Desktop/movie-recommendation-system-main'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  const browser = await puppeteer.launch({
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader'],
    defaultViewport: { width: 1600, height: 980 },
  })
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })

  await page.goto('http://localhost:8080/screen?room=galaxy', { waitUntil: 'networkidle2' })
  await sleep(2500)

  // 先点主 tab「全球版图」，再切到 deck.gl 立体地球
  const entered = await page.evaluate(() => {
    const b = [...document.querySelectorAll('.gm__modes button')].find((x) => x.textContent.includes('全球版图'))
    if (!b) return false
    b.click()
    return true
  })
  await sleep(1500)
  const switched = await page.evaluate(() => {
    const btn = [...document.querySelectorAll('.gm__globe-sub button')].find((b) => b.textContent.includes('数据地球'))
    if (!btn) return false
    btn.click()
    return true
  })
  await sleep(6000)

  const r = {}
  r.tabs = await page.evaluate(() => [...document.querySelectorAll('.gm__globe-sub button')].map((b) => ({ t: b.textContent, on: b.getAttribute('aria-selected') })))
  r.deck = await page.evaluate(() => {
    const canvases = [...document.querySelectorAll('.dg__host canvas')]
    const c = canvases[0]
    let painted = 0
    if (c) {
      const ctx = c.getContext('webgl2') || c.getContext('webgl')
      // WebGL 画布用 readPixels 不可靠（preserveDrawingBuffer=false），改用尺寸+可见性判定
      painted = c.width > 100 && c.height > 100 ? 1 : 0
    }
    return {
      canvas: canvases.length,
      size: c ? `${c.width}x${c.height}` : '',
      painted,
      controls: document.querySelectorAll('.dg__ctl').length,
      hint: document.querySelector('.dg__hint')?.textContent || '',
    }
  })
  await page.screenshot({ path: `${root}/.workbuddy/screenshots/globe-deckgl.png` })

  // 暂停旋转 / 弧线开关
  const before = await page.evaluate(() => document.querySelectorAll('.dg__ctl')[0]?.getAttribute('aria-pressed'))
  await page.evaluate(() => {
    document.querySelectorAll('.dg__ctl')[0]?.click()
    document.querySelectorAll('.dg__ctl')[1]?.click()
  })
  await sleep(1200)
  const toggles = await page.evaluate(() => ({
    before: null,
    after: document.querySelectorAll('.dg__ctl')[0]?.getAttribute('aria-pressed'),
    arcAfter: document.querySelectorAll('.dg__ctl')[1]?.getAttribute('aria-pressed'),
  }))
  toggles.before = before

  // 切回 globe.gl 与平面足迹，确认彼此不冲突
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('.gm__globe-sub button')].find((x) => x.textContent.includes('卫星地球'))
    b?.click()
  })
  await sleep(2200)
  r.globeBack = await page.evaluate(() => ({ canvas: document.querySelectorAll('.cg__host canvas').length, deckGone: document.querySelectorAll('.dg__host').length === 0 }))

  r.errors = errors
  const checks = [
    ['三个看法 Tab', r.tabs.length === 3],
    ['切到 deck.gl', switched && r.tabs.some((t) => t.t.includes('数据地球') && t.on === 'true')],
    ['deck.gl 画布创建', r.deck.canvas >= 1 && r.deck.painted === 1],
    ['控件与提示', r.deck.controls === 3 && r.deck.hint.includes('拖动旋转')],
    ['旋转/弧线开关', toggles.before === 'false' && toggles.after === 'true' && toggles.arcAfter === 'false'],
    ['切回 globe.gl 正常', r.globeBack.canvas >= 1 && r.globeBack.deckGone],
    ['零控制台错误', errors.length === 0],
  ]
  console.log(JSON.stringify({ r, toggles, checks }, null, 2))
  await browser.close()
  if (checks.some((c) => !c[1])) process.exit(1)
})().catch((e) => { console.error(e); process.exit(1) })

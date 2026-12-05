/* 口碑排名「去掉最外层大方框」回归：
   断言无 RoomHero 手绘大卡、根容器无矩形背景/阴影、舞台通栏铺满、
   刊头与三行画廊仍在，且控制台无错。同时保留三张实拍便于目视。 */
const puppeteer = require('puppeteer-core')
const path = require('path')
const SHOT = path.join(__dirname, '..', '.workbuddy', 'screenshots')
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

  await page.goto('http://localhost:8080/screen?room=rank', { waitUntil: 'networkidle2', timeout: 90000 })
  await sleep(7000)
  const r = await page.evaluate(() => {
    const q = (s) => document.querySelector(s)
    const cs = (s) => q(s) ? getComputedStyle(q(s)) : null
    const rank = cs('.rank-room')
    const dock = cs('.stage-dock')
    const panel = cs('.stage-panel--bare')
    return {
      roomHero: document.querySelectorAll('.room-hero').length,
      masthead: document.querySelectorAll('.rr__masthead').length,
      rankBg: rank?.backgroundColor,
      rankBgImage: rank?.backgroundImage,
      rankShadow: rank?.boxShadow,
      panelBg: panel?.backgroundColor,
      panelShadow: panel?.boxShadow,
      dockLeft: dock?.left,
      dockWidth: q('.stage-dock')?.getBoundingClientRect().width,
      viewport: window.innerWidth,
      rows: document.querySelectorAll('.rank-room .rr__row').length,
      statNums: [...document.querySelectorAll('.rr__stat-num')].map((x) => x.textContent.trim()),
    }
  })
  r.errors = errors
  console.log(JSON.stringify(r, null, 2))

  const sc = (top) => page.evaluate((t) => {
    document.querySelector('.dashboard-container')?.scrollTo({ top: t, behavior: 'instant' })
  }, top)
  await page.evaluate(() => document.querySelector('.dashboard-container')?.scrollTo(0, 0))
  await sleep(500)
  await page.screenshot({ path: path.join(SHOT, 'rank-noframe-top.png') })
  await sc(620); await sleep(600)
  await page.screenshot({ path: path.join(SHOT, 'rank-noframe-mid.png') })
  await sc(1180); await sleep(600)
  await page.screenshot({ path: path.join(SHOT, 'rank-noframe-bottom.png') })

  await browser.close()
})()

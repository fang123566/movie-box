/* 口碑排名展厅改版回归：去手绘大框 + 横向布局 + ECharts 官方交互图表 + 联动
   断言：无 float-card / 两行横向 grid / 气泡与桑基真绘制 / 图例点选过滤 /
   桑基节点点击联动海报轨 / 弦图 tab 与旧回归选择器仍在 / 控制台无错。 */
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
  await sleep(8500)
  const r = {}

  // 1) 去框 + 横向布局
  r.floatCards = await page.evaluate(() => document.querySelectorAll('.rank-room .float-card').length)
  r.twinCols = await page.evaluate(() => getComputedStyle(document.querySelector('.rr__panel--duo')).gridTemplateColumns.split(' ').length)
  const voiceTab = (await page.$$('.rr__tab'))[2]
  if (voiceTab) { await voiceTab.click(); await sleep(500) }
  r.trioCols = await page.evaluate(() => {
    const el = document.querySelector('.rr__panel--voice')
    return el ? getComputedStyle(el).gridTemplateColumns.split(' ').length : 0
  })
  const trendTab = (await page.$$('.rr__tab'))[0]
  if (trendTab) { await trendTab.click(); await sleep(500) }
  r.bump = await page.evaluate(() => document.querySelectorAll('.rank-room .bump').length)
  r.onescreen = await page.evaluate(() => {
    const c = document.querySelector('.dashboard-container')
    return (c?.scrollHeight || 0) <= (c?.clientHeight || 0) + 2 && window.scrollY === 0
  })

  // 2) 两张开源交互图都真绘制（canvas 非空）
  const painted = (sel) => page.evaluate((s) => {
    const cv = document.querySelector(s + ' canvas')
    if (!cv) return false
    try {
      const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data
      for (let i = 3; i < d.length; i += 200) if (d[i] > 0) return true
    } catch { /* tainted */ }
    return false
  }, sel)
  r.scatterPainted = await painted('.rsc__chart')
  r.scatterEmpty = await page.evaluate(() => !!document.querySelector('.rsc__empty'))
  r.railCards = await page.evaluate(() => document.querySelectorAll('.prail__card').length)

  // 3) 图例点选：ECharts 图例在 canvas 上，点第一个图例块，canvas 仍绘制（不报错即通过）
  const lg = await page.evaluate(() => {
    const el = document.querySelector('.rsc__chart')
    const b = el.getBoundingClientRect()
    return { x: b.x + 110, y: b.y + 6 }
  })
  await page.mouse.click(lg.x, lg.y)
  await sleep(500)
  r.afterLegendPainted = await painted('.rsc__chart')

  // 4) 切到「创作网络」，桑基节点点击 → 海报轨联动筛选
  const tabs = await page.$$('.rr__tab')
  await tabs[3].click()
  await sleep(1800)
  r.sankeyPainted = await painted('.rsq__chart')
  const before = await page.evaluate(() => document.querySelectorAll('.prail__card').length)
  const rect = await page.evaluate(() => {
    const b = document.querySelector('.rsq__chart').getBoundingClientRect()
    return { x: b.x, y: b.y, w: b.width, h: b.height }
  })
  let after = before
  for (const f of [0.16, 0.3, 0.45, 0.6, 0.75, 0.88]) {
    await page.mouse.click(rect.x + 11, rect.y + 10 + (rect.h - 20) * f)
    await sleep(420)
    after = await page.evaluate(() => document.querySelectorAll('.prail__card').length)
    if (after !== before) break
  }
  r.sankeyLink = { before, after, changed: after !== before }

  // 5) 三个深读 Tab 都在，弦图与谱系环都能真绘制
  r.switchBtns = await page.evaluate(() => [...document.querySelectorAll('.rr__switch-btn')].map((x) => x.textContent.trim()))
  r.ribbons = await page.evaluate(() => document.querySelectorAll('.gch__ribbon').length)
  const deep = await page.$$('.rr__switch-btn')
  if (deep[1]) { await deep[1].click(); await sleep(1200) }
  r.sunburstPainted = await painted('.ks__chart')

  const txt = await page.evaluate(() => document.body.innerText)
  r.jargon = ['口径', '样本', '提升度', 'lift', '归一化', '聚合'].filter((w) => txt.includes(w))
  r.errors = errors
  console.log(JSON.stringify(r, null, 2))
  await page.screenshot({ path: path.join(SHOT, 'rank-interactive.png') })
  await browser.close()
})().catch((e) => { console.error('FAIL', e.message); process.exit(1) })

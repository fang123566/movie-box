/* 验证口碑展厅 D3 弦图：进 /screen→大厅→口碑门→深度章节
   断言弦带/环弧是真实数据、tab 切换、悬停出真数字、无口径术语、零报错 */
const puppeteer = require('puppeteer-core')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'

;(async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
    defaultViewport: { width: 1600, height: 1000 },
  })
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)))

  // 深链直达口碑展厅（开封后深链进房）
  await page.goto('http://localhost:8080/screen', { waitUntil: 'networkidle2', timeout: 90000 })
  await page.evaluate(() => document.querySelector('.ih__box')?.click())
  await sleep(1200)
  await page.goto('http://localhost:8080/screen?room=rank', { waitUntil: 'networkidle2', timeout: 90000 })
  await sleep(3000)

  // 滚到深度章节（弦图在下方）
  await page.evaluate(() => {
    const el = document.querySelector('.rr__deep')
    if (el) el.scrollIntoView({ block: 'center' })
  })
  await sleep(1500)

  const r = {}
  r.roomOk = await page.evaluate(() => !!document.querySelector('.rank-room'))
  r.switchTabs = await page.evaluate(() =>
    [...document.querySelectorAll('.rr__switch-btn')].map((x) => x.textContent.trim()))

  // 默认弦图
  r.ribbons = await page.evaluate(() => document.querySelectorAll('.gch__ribbon').length)
  r.arcs = await page.evaluate(() => document.querySelectorAll('.gch__arc').length)
  r.labels = await page.evaluate(() =>
    [...document.querySelectorAll('.gch__label')].slice(0, 6).map((x) => x.textContent.trim()))
  r.note = await page.evaluate(() => document.querySelector('.rr__deep .ac__note')?.textContent?.trim())

  // 悬停一个弦带，看真实数字
  const rib = await page.$('.gch__ribbon')
  if (rib) {
    const box = await rib.boundingBox()
    if (box) {
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
      await sleep(500)
      r.tip = await page.evaluate(() => document.querySelector('.gch__tip')?.textContent?.trim())
    }
  }
  await page.mouse.move(10, 10)
  await sleep(300)

  // tab 切到雷达再切回，确认不丢
  const tabs = await page.$$('.rr__switch-btn')
  if (tabs[1]) { await tabs[1].click(); await sleep(900) }
  r.radarAfterSwitch = await page.evaluate(() => !!document.querySelector('.gr__chart canvas'))
  if (tabs[0]) { await tabs[0].click(); await sleep(900) }
  r.chordBack = await page.evaluate(() => document.querySelectorAll('.gch__ribbon').length)

  // 口径术语检查（全屏文本）
  const txt = await page.evaluate(() => document.body.innerText)
  r.jargon = ['口径', '样本', '提升度', 'lift', '归一化', '聚合'].filter((w) => txt.includes(w))

  r.errors = errors
  console.log(JSON.stringify(r, null, 2))
  await page.screenshot({ path: '.workbuddy/screenshots/rank-chord.png' })
  await browser.close()
})().catch((e) => { console.error('FAIL', e.message); process.exit(1) })

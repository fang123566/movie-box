/* 口碑页「类型谱系」回归：真数据旭日图 / 点圈筛真片 / 字号放大后单屏不滚 / 零术语 */
const puppeteer = require('puppeteer-core')
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
    defaultViewport: { width: 1600, height: 980 },
  })
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 180)))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 180)) })

  await page.goto('http://localhost:8080/screen?room=rank', { waitUntil: 'networkidle2', timeout: 90000 })
  await sleep(6500)

  const r = {}
  r.onescreen = await page.evaluate(() => {
    const c = document.querySelector('.dashboard-container')
    return (c?.scrollHeight || 0) <= (c?.clientHeight || 0) + 2 && window.scrollY === 0
  })

  const tabs = await page.$$('.rr__tab')
  await tabs[3].click()                       // 创作网络
  await sleep(1200)
  const deep = await page.$$('.rr__switch-btn')
  r.deepTabs = await page.evaluate(() => [...document.querySelectorAll('.rr__switch-btn')].map((x) => x.textContent.trim()))
  await deep[1].click()                       // 类型谱系
  await sleep(2200)

  r.canvas = await page.evaluate(() => {
    const cv = document.querySelector('.ks__chart canvas')
    if (!cv) return { ok: false }
    const d = cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, cv.width, cv.height).data
    let painted = 0
    const colors = new Set()
    for (let i = 0; i < d.length; i += 4 * 37) {
      if (d[i + 3] > 40) { painted++; colors.add(`${d[i] >> 5},${d[i + 1] >> 5},${d[i + 2] >> 5}`) }
    }
    const box = cv.getBoundingClientRect()
    return { ok: painted > 200 && colors.size >= 4, painted, colors: colors.size, box: { x: box.x, y: box.y, w: box.width, h: box.height } }
  })

  // 点外圈任一弧段：海报轨应出现筛选条，且只剩真片
  let picked = false
  const b = r.canvas.box
  for (const radius of [0.32, 0.24, 0.4]) {
    for (const deg of [0, 45, 90, 135, 180, 225, 270, 315]) {
      const a = deg * Math.PI / 180
      await page.mouse.click(b.x + b.w / 2 + Math.cos(a) * b.w * radius,
        b.y + b.h * 0.52 + Math.sin(a) * b.h * radius)
      await sleep(160)
      picked = await page.evaluate(() => !!document.querySelector('.rr__clear'))
      if (picked) break
    }
    if (picked) break
  }
  r.pick = {
    ok: picked,
    label: await page.evaluate(() => document.querySelector('.rr__clear')?.textContent?.trim() || ''),
    cards: await page.evaluate(() => document.querySelectorAll('.prail__card').length),
  }
  r.jargon = await page.evaluate(() => ['口径', '样本', '提升度', 'lift', '归一化', '聚合'].filter((w) => document.body.innerText.includes(w)))
  r.errors = errors
  await page.screenshot({ path: '.workbuddy/screenshots/rank-sunburst.png' })
  console.log(JSON.stringify(r, null, 2))
  await browser.close()
})().catch((e) => { console.error('FAIL', e.message); process.exit(1) })

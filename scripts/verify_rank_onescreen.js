/* 口碑页「单屏固定」回归：
   11 张真数据图全部压在一屏、零纵向滚动、全部真绘制、无外框、控制台无错。 */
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
  await sleep(9500)
  const r = {}

  // 1) 一屏：滚动容器无溢出
  r.scroll = await page.evaluate(() => {
    const el = document.querySelector('.dashboard-container')
    return {
      client: el?.clientHeight,
      scroll: el?.scrollHeight,
      overflow: (el?.scrollHeight || 0) - (el?.clientHeight || 0),
      isScrollClass: el?.classList.contains('is-scroll'),
      isRankClass: el?.classList.contains('is-rank'),
    }
  })

  // 2) canvas 真绘制（抽样 alpha 通道）
  const painted = (sel) => page.evaluate((s) => {
    const cv = document.querySelector(s + ' canvas')
    if (!cv) return false
    try {
      const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data
      let n = 0
      for (let i = 3; i < d.length; i += 200) if (d[i] > 0) n++
      return n > 10
    } catch { return false }
  }, sel)
  r.charts = {}
  for (const [k, sel] of Object.entries({
    bump: '.bump__chart', scatter: '.rsc__chart', cloud: '.rwc__chart', rose: '.rmr__chart',
    flow: '.rgf__chart', radar: '.rsr__chart', sankey: '.rsq__chart', douban: '.dbp__ring',
  })) r.charts[k] = await painted(sel)

  // 3) 非 canvas 组件真渲染
  r.railCards = await page.evaluate(() => document.querySelectorAll('.prail__card').length)
  r.ribbons = await page.evaluate(() => document.querySelectorAll('.gch__ribbon').length)
  r.flowSankey = await painted('.rfs__chart')

  // 4) 11 张图全部落在视口内（顶 64 / 底 104 之间可见）
  r.inView = await page.evaluate(() => {
    const sels = ['.bump__chart', '.rsc__chart', '.rwc__chart', '.rmr__chart',
      '.rgf__chart', '.rsr__chart', '.rsq__chart', '.dbp__ring', '.prail__track',
      '.gch__stage', '.rfs__chart']
    return sels.map((s) => {
      const el = document.querySelector(s)
      if (!el) return { s, ok: false }
      const b = el.getBoundingClientRect()
      return { s, ok: b.top >= 50 && b.bottom <= window.innerHeight - 90 && b.height > 60 }
    })
  })

  // 5) 无框 / 无假数据 / 无术语
  const txt = await page.evaluate(() => document.body.innerText)
  r.noFrame = await page.evaluate(() => {
    const cs = getComputedStyle(document.querySelector('.rank-room'))
    return { shadow: cs.boxShadow, bg: cs.backgroundImage }
  })
  r.mockLeak = ['mockWords', 'mockData', '精彩绝伦', '完美无瑕', '耳目一新', '浪费时间'].filter((w) => txt.includes(w))
  r.jargon = ['口径', '样本', '提升度', '归一化'].filter((w) => txt.includes(w))
  r.realNumber = /49,?873|50,?0\d\d|52,?223/.test(txt)
  r.errors = errors
  console.log(JSON.stringify(r, null, 2))

  await page.screenshot({ path: path.join(SHOT, 'rank-onescreen-full.png') })
  await browser.close()
})().catch((e) => { console.error('FAIL', e.message); process.exit(1) })

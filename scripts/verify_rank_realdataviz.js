/* 口碑页五个真数据可视化回归：
   词云 / 心情玫瑰 / 类型面积流 / 类型雷达 / 三层桑基 全部真绘制，
   数值来自真实接口（非 mock），无柱状条状、无 jargon、控制台无错。 */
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
  await sleep(9000)
  const r = {}

  const painted = (sel) => page.evaluate((s) => {
    const cv = document.querySelector(s + ' canvas')
    if (!cv) return false
    try {
      const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data
      let n = 0
      for (let i = 3; i < d.length; i += 200) if (d[i] > 0) n++
      return n > 20
    } catch { return false }
  }, sel)

  r.wordCloud = await painted('.rwc__chart')
  r.moodRose = await painted('.rmr__chart')
  r.genreFlow = await painted('.rgf__chart')
  r.radar = await painted('.rsr__chart')
  r.sankey = await painted('.rfs__chart')

  // 无 mock 假数据特征（项目红线：数据必须真实）
  const txt = await page.evaluate(() => document.body.innerText)
  // 注意：星际穿越/盗梦空间/阿凡达 是库内真实电影（海报轨），不算 mock
  r.mockLeak = ['mockWords', 'mockData', '精彩绝伦', '完美无瑕', '耳目一新', '浪费时间'].filter((w) => txt.includes(w))
  r.jargon = ['口径', '样本', '提升度', '归一化'].filter((w) => txt.includes(w))
  // 真实数字：影评总数（topics.docs=49873 或 sentiment.total≈50065）
  r.realNumber = /49,?873|50,?0\d\d|52,?223/.test(txt)
  // 五个组件 none empty
  r.empties = await page.evaluate(() => document.querySelectorAll('.rwc__empty,.rmr__empty,.rgf__empty,.rsr__empty,.rfs__empty').length)
  // 雷达切换按钮（真类型名）
  r.radarBtns = await page.evaluate(() => [...document.querySelectorAll('.rsr__btn')].slice(0, 8).map((x) => x.textContent.trim()))
  r.errors = errors
  console.log(JSON.stringify(r, null, 2))

  const scroll = (t) => page.evaluate((top) => {
    document.querySelector('.dashboard-container')?.scrollTo({ top, behavior: 'instant' })
  }, t)
  await scroll(520); await sleep(900)
  await page.screenshot({ path: path.join(SHOT, 'rank-realviz-cloud-mood.png') })
  await scroll(1080); await sleep(900)
  await page.screenshot({ path: path.join(SHOT, 'rank-realviz-flow-radar.png') })
  await scroll(2400); await sleep(900)
  await page.screenshot({ path: path.join(SHOT, 'rank-realviz-sankey.png') })

  await browser.close()
})()

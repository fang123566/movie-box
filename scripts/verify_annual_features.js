/* 年鉴效果拆分回归：8 个年代右页各 1 个特色效果（拆自互动折页）+ 3 张辅图。
   验证：特色效果 canvas 真绘制 / 角色同行卡片 / 无独立互动折页 / 控制台无错。
   辅图已全量换成 Apache ECharts 官方非柱状图表（矩形树图/旭日/玫瑰/漏斗/
   仪表盘/箱线 + 散点/词云/关系网），本脚本仍以 painted 断言渲染正常。 */
const puppeteer = require('puppeteer-core')
const path = require('path')

const SHOT = path.join(__dirname, '..', '.workbuddy', 'screenshots')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const ERAS = ['1930—1999', '2000—2009', '2010—2014', '2015—2019', '2020—2022', '2023—2024', '2025', '2026']
const KINDS = ['network', 'race', 'stream', 'radar', 'network', 'race', 'stream', 'roles']

;(async () => {
  const browser = await puppeteer.launch({
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
    defaultViewport: { width: 1600, height: 1000 },
  })
  const page = await browser.newPage()
  const errors = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 180)) })
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 180)))

  await page.goto('http://localhost:8080/screen?room=annual', { waitUntil: 'networkidle2', timeout: 90000 })
  const cover = await page.$('.book-cover__scene')
  if (cover) { await cover.click(); await sleep(1800) }
  await sleep(6000)

  const out = { pages: 0, dots: [], eras: {}, jargon: false, errors }
  out.pages = await page.evaluate(() => document.querySelectorAll('.flip-page').length)
  out.dots = await page.evaluate(() => [...document.querySelectorAll('.book__dot')].map((b) => b.getAttribute('aria-label')))

  for (let k = 0; k < ERAS.length; k++) {
    await page.evaluate((label) => {
      const dot = [...document.querySelectorAll('.book__dot')].find((b) => b.getAttribute('aria-label') === label)
      if (dot) dot.click()
    }, ERAS[k])
    await sleep(1400)
    const info = await page.evaluate(() => {
      const visible = [...document.querySelectorAll('.flip-page')].filter((e) => e.offsetParent !== null)
      const right = visible.find((e) => e.classList.contains('--right'))
      const feature = right?.querySelector('.erc__feature') || null
      const painted = (root) => {
        if (!root) return false
        const cv = root.querySelector('canvas')
        if (!cv) return false
        try {
          const d = cv.getContext('2d').getImageData(0, 0, Math.min(cv.width, 420), Math.min(cv.height, 320)).data
          for (let i = 3; i < d.length; i += 40) if (d[i] > 0) return true
        } catch { /* tainted */ }
        return false
      }
      const cards = right ? [...right.querySelectorAll('.mini')] : []
      return {
        kind: feature?.querySelector('.ef__kicker')?.textContent.trim() || '',
        featureTitle: feature?.querySelector('.ef__head b')?.textContent.trim() || '',
        featureCanvas: painted(feature),
        roleCards: feature ? feature.querySelectorAll('.ef__role').length : 0,
        charts: cards.length,
        chartPainted: cards.filter((c) => painted(c)).length,
        note: right?.querySelector('.erc__note')?.textContent.trim() || '',
      }
    })
    out.eras[`era${k + 1}`] = { expectKind: KINDS[k], ...info }
    await page.screenshot({ path: path.join(SHOT, `annual-feature-era${k + 1}.png`) })
  }
  const text = await page.evaluate(() => document.body.innerText)
  out.jargon = /口径|样本|提升度|lift/.test(text)
  out.hasLabPage = /互动折页 · DATA PLAYGROUND/.test(text)
  console.log(JSON.stringify(out, null, 2))
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })

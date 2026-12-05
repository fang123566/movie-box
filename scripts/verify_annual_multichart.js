/* 数据年鉴改版回归：八个年代右页各 4 张真数据小图，样本不再个位数。
   复用 Apache ECharts 官方 gallery 的 small multiples 思路（MiniChart 组件）。
   只加载一次页面再点目录跳转，避免连续刷新触发后端 429。 */
const puppeteer = require('puppeteer-core')
const path = require('path')

const SHOT = path.join(__dirname, '..', '.workbuddy', 'screenshots')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const ERAS = ['1930—1999', '2000—2009', '2010—2014', '2015—2019', '2020—2022', '2023—2024', '2025', '2026']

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
  await sleep(6500) // 等 8 个年代接口全部返回，避免中途截图拿到空图

  const out = { eras: {}, jargon: false, errors }
  for (let k = 0; k < ERAS.length; k++) {
    const clicked = await page.evaluate((label) => {
      const dot = [...document.querySelectorAll('.book__dot')].find((b) => b.getAttribute('aria-label') === label)
      if (!dot) return false
      dot.click()
      return true
    }, ERAS[k])
    await sleep(1500)
    const info = await page.evaluate(() => {
      const visible = [...document.querySelectorAll('.flip-page')].filter((e) => e.offsetParent !== null)
      const left = visible.find((e) => e.classList.contains('--left'))
      const right = visible.find((e) => e.classList.contains('--right'))
      const cards = right ? [...right.querySelectorAll('.mini')] : []
      const painted = cards.map((c) => {
        const cv = c.querySelector('canvas')
        if (!cv) return false
        try {
          const d = cv.getContext('2d').getImageData(0, 0, Math.min(cv.width, 420), Math.min(cv.height, 320)).data
          for (let i = 3; i < d.length; i += 40) if (d[i] > 0) return true
        } catch { /* tainted canvas */ }
        return false
      })
      const note = right?.querySelector('.erc__note')?.textContent.trim() || ''
      return {
        years: left?.innerText.match(/\d{4}—\d{4}|\d{4}/)?.[0] || '',
        total: Number(note.match(/(\d+)\s*部/)?.[1] || left?.innerText.match(/(\d+)\s*部真实影片/)?.[1] || 0),
        charts: cards.length,
        titles: cards.map((c) => c.querySelector('.mini__head b')?.textContent.trim() || ''),
        painted: painted.filter(Boolean).length,
        note,
      }
    })
    out.eras[`era${k + 1}`] = { dot: clicked, ...info }
    await page.screenshot({ path: path.join(SHOT, `annual-multichart-era${k + 1}.png`) })
  }
  const text = await page.evaluate(() => document.body.innerText)
  out.jargon = /口径|样本|提升度|lift/.test(text)
  console.log(JSON.stringify(out, null, 2))
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })

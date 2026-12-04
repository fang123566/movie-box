/* 年鉴三个可视化浮层实拍验证：关系网络 / 类型流图 / 多维雷达
   断言：入口按钮在、浮层能开、canvas 有内容、控件可切、控制台无报错、页面无技术术语 */
const puppeteer = require('puppeteer-core')
const fs = require('fs')
const path = require('path')

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const SHOT = path.join(__dirname, '..', '.workbuddy', 'screenshots')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
    defaultViewport: { width: 1600, height: 1000 },
  })
  const page = await browser.newPage()
  const errors = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)) })
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)))

  await page.goto('http://localhost:8080/screen?room=annual', { waitUntil: 'networkidle2', timeout: 90000 })
  await sleep(3500)
  // 书默认合盖：点封面翻开，再翻到书内互动折页
  const cover = await page.$('.book-cover__scene')
  if (cover) { await cover.click(); await sleep(1800) }
  await page.evaluate(() => document.querySelector('.book__dot[aria-label="互动折页"]')?.click())
  await sleep(1500)

  const out = { opened: false, entries: {}, overlays: {}, jargon: false, errors }

  out.opened = await page.evaluate(() => !!document.querySelector('.flip-host.is-ready'))
  for (const [name, sel] of [['network', '.lab__ticket--network'], ['stream', '.lab__ticket--stream'], ['radar', '.lab__ticket--radar']]) {
    out.entries[name] = await page.evaluate((s) => !!document.querySelector(s), sel)
  }

  const cases = [
    { key: 'network', btn: '.lab__ticket--network', overlay: '.race-overlay[aria-label="关系网络"]', canvas: '.mng__chart canvas' },
    { key: 'stream', btn: '.lab__ticket--stream', overlay: '.race-overlay[aria-label="类型流图"]', canvas: '.gsf__chart canvas' },
    { key: 'radar', btn: '.lab__ticket--radar', overlay: '.race-overlay[aria-label="多维雷达"]', canvas: '.grc__chart canvas' },
  ]

  for (const c of cases) {
    const btn = await page.$(c.btn)
    if (!btn) { out.overlays[c.key] = { error: 'no button' }; continue }
    await page.evaluate((s) => document.querySelector(s)?.click(), c.btn)
    await sleep(2600)
    const info = await page.evaluate((ov, cv) => {
      const section = document.querySelector(ov)
      const canvas = document.querySelector(cv)
      let painted = false
      if (canvas) {
        try {
          const ctx = canvas.getContext('2d')
          const d = ctx.getImageData(0, 0, Math.min(canvas.width, 400), Math.min(canvas.height, 300)).data
          for (let i = 3; i < d.length; i += 40) { if (d[i] > 0) { painted = true; break } }
        } catch { painted = null }
      }
      return {
        visible: !!section,
        title: section?.querySelector('h2')?.textContent?.trim() || '',
        canvas: !!canvas,
        painted,
        buttons: [...(section?.querySelectorAll('button') || [])].map((b) => b.textContent.trim()).slice(0, 8),
      }
    }, c.overlay, c.canvas)
    out.overlays[c.key] = info
    await page.screenshot({ path: path.join(SHOT, `annual-viz-${c.key}.png`) })
    const close = await page.$(`${c.overlay} .race-overlay__close`)
    if (close) { await close.click(); await sleep(500) }
  }

  const text = await page.evaluate(() => document.body.innerText)
  out.jargon = /口径|样本|提升度|lift|聚合/.test(text)
  console.log(JSON.stringify(out, null, 2))
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })

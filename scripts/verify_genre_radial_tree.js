/* 星图「类型关系 → 环形谱系」回归：D3 真层级布局 / 点节点读真数 / 缩放旋转 / 零报错 */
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

  await page.goto('http://localhost:8080/screen?room=galaxy', { waitUntil: 'networkidle2', timeout: 90000 })
  await sleep(5500)
  const r = {}
  const modes = await page.$$('.gm__modes button')
  await modes[1].click()                    // 类型关系
  await sleep(1800)
  r.views = await page.evaluate(() => [...document.querySelectorAll('.gm__net-views button')].map((x) => x.textContent.trim()))
  const views = await page.$$('.gm__net-views button')
  await views[1].click()                    // 环形谱系
  await sleep(1800)

  r.tree = await page.evaluate(() => ({
    svg: !!document.querySelector('.grt__svg'),
    nodes: document.querySelectorAll('.grt__node').length,
    links: document.querySelectorAll('.grt__link').length,
    labels: document.querySelectorAll('.grt__label').length,
    detail: document.querySelector('.grt__detail')?.innerText?.replace(/\n/g, ' ') || '',
    ok: document.querySelectorAll('.grt__node').length >= 20 &&
      document.querySelectorAll('.grt__link').length >= 20 &&
      document.querySelectorAll('.grt__label').length >= 8,
  }))
  await page.screenshot({ path: '.workbuddy/screenshots/galaxy-radial-tree.png' })

  // 点一个类型节点，说明文字应换成该类型的真片数
  const before = r.tree.detail
  const genreNode = await page.$('.grt__node.is-genre')
  if (genreNode) { const b = await genreNode.boundingBox(); if (b) await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2) }
  await sleep(400)
  r.pick = await page.evaluate(() => document.querySelector('.grt__detail')?.innerText?.replace(/\n/g, ' ') || '')
  r.pick.ok = !!r.pick && r.pick !== before && /\d/.test(r.pick)

  // 缩放 / 旋转
  const tools = await page.$$('.grt__tools button')
  if (tools[1]) await tools[1].click()
  if (tools[2]) await tools[2].click()
  await sleep(400)
  r.transform = await page.evaluate(() => document.querySelector('.grt__svg > g')?.getAttribute('transform') || '')
  r.transform.ok = /rotate\(45\)/.test(r.transform) && /scale\(1\.12\)/.test(r.transform)

  r.jargon = await page.evaluate(() => ['口径', '样本', '提升度', 'lift', '归一化', '聚合'].filter((w) => document.body.innerText.includes(w)))
  r.errors = errors
  console.log(JSON.stringify(r, null, 2))
  await browser.close()
})().catch((e) => { console.error('FAIL', e.message); process.exit(1) })

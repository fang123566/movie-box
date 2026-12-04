/* 实拍验证新布局：Sigma 关系网 / 无硬框 / 结论可读 / 点击节点出真实卡片 */
const puppeteer = require('puppeteer-core')
const path = require('path')
const fs = require('fs')

const OUT = path.join(__dirname, '..', '.workbuddy', 'screenshots')
fs.mkdirSync(OUT, { recursive: true })
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'],
    defaultViewport: { width: 1600, height: 1000, deviceScaleFactor: 1 },
  })
  const page = await browser.newPage()
  const errors = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 240)) })
  page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message.slice(0, 240)))

  await page.goto('http://localhost:8080/screen?room=galaxy', { waitUntil: 'networkidle2', timeout: 90000 })
  await sleep(5000)

  // 进入星图厅（深链 room 参数可能只定位大厅，点门进入）
  const nav = await page.$('.ih__door, [data-room="galaxy"], .room-door')
  if (nav) { await nav.click(); await sleep(3500) }

  const state = await page.evaluate(() => {
    const text = document.body.innerText || ''
    const canvas = document.querySelector('.gm__net-canvas canvas')
    return {
      hasSigmaCanvas: !!canvas,
      sigmaCanvasSize: canvas ? { w: canvas.clientWidth, h: canvas.clientHeight } : null,
      networkLead: document.querySelector('.gm__net-lead')?.textContent?.slice(0, 120) || null,
      echoLead: document.querySelector('.gm__echo-lead')?.textContent?.slice(0, 120) || null,
      facts: [...document.querySelectorAll('.gm__fact')].map((e) => e.innerText.replace(/\n/g, ' / ')),
      words: [...document.querySelectorAll('.gm__word')].map((e) => e.textContent),
      hasGoldFrames: !!document.querySelector('.galaxy-float .glass'),
      hasJargon: /口径|样本|lift|提升度|聚合|显著共现/.test(text),
    }
  })
  await page.screenshot({ path: path.join(OUT, 'galaxy-sigma.png') })

  // 点击关系网节点：在画布内扫描若干点，命中任一节点即验证真实结论卡
  let clicked = null
  const box = await page.evaluate(() => {
    const c = document.querySelector('.gm__net-canvas canvas')
    if (!c) return null
    const r = c.getBoundingClientRect()
    return { left: r.left, top: r.top, w: r.width, h: r.height }
  })
  if (box) {
    // 节点集中在画布中右部（x 0.42~0.85 / y 0.2~0.8），加密网格扫描
    const pts = []
    for (let fy = 0.2; fy <= 0.8; fy += 0.045) {
      for (let fx = 0.42; fx <= 0.86; fx += 0.04) {
        pts.push({ x: box.left + box.w * fx, y: box.top + box.h * fy })
      }
    }
    for (const p of pts) {
      await page.mouse.click(p.x, p.y)
      await sleep(40)
      clicked = await page.evaluate(() => {
        const card = document.querySelector('.sg__card')
        return card ? card.innerText.replace(/\n/g, ' / ').slice(0, 200) : null
      })
      if (clicked) break
    }
    await page.screenshot({ path: path.join(OUT, 'galaxy-sigma-click.png') })
  }

  console.log(JSON.stringify({ ...state, clicked, errors: errors.slice(0, 8) }, null, 2))
  await browser.close()
})()

/* 口碑页「年代流向」河流图回归：真绘制 / 大地色 / 入场与波光动画 / 轮播 / 色签筛选 / 点河流联动 / 零报错 */
const puppeteer = require('puppeteer-core')

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const URL = 'http://localhost:8080/screen?room=rank'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
    defaultViewport: { width: 1600, height: 980 },
  })
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)) })

  await page.goto(URL, { waitUntil: 'networkidle2', timeout: 90000 })
  await sleep(8500)
  // 只 goto 一次，之后切章（连续 goto 会触发后端 429）
  await page.evaluate(() => document.querySelectorAll('.rr__tab')[1].click())
  await sleep(3200)

  const r = {}
  // 1) 画布真绘制 + 主题河流色带（采样非透明像素与颜色数）
  r.paint = await page.evaluate(() => {
    const host = document.querySelector('.rgf__chart')
    const cv = host?.querySelector('canvas')
    if (!cv) return { ok: false, why: 'no canvas' }
    const rect = host.getBoundingClientRect()
    const ctx = cv.getContext('2d', { willReadFrequently: true })
    const d = ctx.getImageData(0, 0, cv.width, cv.height).data
    let painted = 0
    const buckets = new Set()
    for (let i = 0; i < d.length; i += 4 * 37) {
      if (d[i + 3] > 40) {
        painted++
        buckets.add(`${d[i] >> 5},${d[i + 1] >> 5},${d[i + 2] >> 5}`)
      }
    }
    return {
      ok: rect.width > 200 && rect.height > 80 && painted > 60 && buckets.size >= 4,
      w: Math.round(rect.width), h: Math.round(rect.height),
      painted, colors: buckets.size,
    }
  })

  // 2) 结构：色签 + 波光动画 + 底部提示
  r.structure = await page.evaluate(() => {
    const chips = [...document.querySelectorAll('.rgf__chip')]
    const sheen = document.querySelector('.rgf__sheen')
    const anim = sheen ? getComputedStyle(sheen).animationName : ''
    return {
      chips: chips.length,
      names: chips.map((c) => c.textContent.trim()),
      sheen: anim.includes('rgf-flow'),
      labels: [...document.querySelectorAll('.rgf__elabel')].map((el) => ({
        name: el.textContent, x: Math.round(el.getBoundingClientRect().left), y: Math.round(el.getBoundingClientRect().top),
      })),
      beat: document.querySelector('.rgf__beat')?.textContent || '',
      count: document.querySelector('.rgf__count')?.textContent || '',
      ok: chips.length >= 6 && anim.includes('rgf-flow') && document.querySelectorAll('.rgf__elabel').length >= 6,
    }
  })

  // 3) 自动轮播：底部流水提示会换内容
  const beat1 = await page.evaluate(() => document.querySelector('.rgf__beat')?.textContent)
  await sleep(2300)
  const beat2 = await page.evaluate(() => document.querySelector('.rgf__beat')?.textContent)
  r.flow = { beat1, beat2, ok: !!beat1 && !!beat2 && beat1 !== beat2 }

  // 4) 色签筛选：只看一类 → 画布重绘 → 点「全部」恢复
  await page.evaluate(() => document.querySelector('.rgf__chip')?.click())
  await sleep(1400)
  r.filter = await page.evaluate(() => {
    const cv = document.querySelector('.rgf__chart canvas')
    const ctx = cv?.getContext('2d', { willReadFrequently: true })
    let painted = 0
    if (ctx) {
      const d = ctx.getImageData(0, 0, cv.width, cv.height).data
      for (let i = 3; i < d.length; i += 4 * 7) if (d[i] > 40) painted++
    }
    return {
      on: document.querySelectorAll('.rgf__chip.is-on').length,
      count: document.querySelector('.rgf__count')?.textContent || '',
      painted,
      ok: document.querySelectorAll('.rgf__chip.is-on').length === 1 && painted > 30,
    }
  })
  await page.screenshot({ path: '.workbuddy/screenshots/rank-river-filter.png' })
  await page.evaluate(() => document.querySelector('.rgf__all')?.click())
  await sleep(1200)

  // 5) 点河流 → 海报轨出现筛选标签（按 rect 网格扫描真实色带，写死坐标会漏点）
  let hit = null
  const box = await page.evaluate(() => {
    const b = document.querySelector('.rgf__chart').getBoundingClientRect()
    return { x: b.x, y: b.y, w: b.width, h: b.height }
  })
  for (let iy = 2; iy <= 8 && !hit; iy++) {
    for (let ix = 2; ix <= 10 && !hit; ix++) {
      await page.mouse.click(box.x + box.w * ix / 12, box.y + box.h * iy / 10)
      await sleep(120)
      const cleared = await page.evaluate(() => !!document.querySelector('.rr__clear'))
      if (cleared) hit = { ix, iy }
    }
  }
  r.pick = { hit, ok: !!hit }

  // 6) 零滚动 / 零报错
  r.page = await page.evaluate(() => {
    const sc = document.querySelector('.dashboard-container')
    return {
      overflow: Math.max(0, sc.scrollHeight - sc.clientHeight),
      isScrollClass: sc.classList.contains('is-scroll'),
    }
  })
  r.errors = errors

  await page.evaluate(() => document.querySelectorAll('.rgf__chip')[0]?.blur())
  await page.screenshot({ path: '.workbuddy/screenshots/rank-river.png' })

  const checks = [
    ['河流画布真绘制+多色', r.paint.ok],
    ['7 类色签+波光动画+河名浮层', r.structure.ok],
    ['自动轮播高亮', r.flow.ok],
    ['色签筛选单河重绘', r.filter.ok],
    ['点河流联动海报轨', r.pick.ok],
    ['整页不滚', r.page.overflow === 0 && !r.page.isScrollClass],
    ['零控制台错误', r.errors.length === 0],
  ]
  console.log(JSON.stringify({ r, checks }, null, 2))
  console.log(checks.map(([n, ok]) => `${ok ? 'PASS' : 'FAIL'} ${n}`).join('\n'))
  await browser.close()
  process.exit(checks.every(([, ok]) => ok) ? 0 : 1)
})().catch((e) => { console.error(e); process.exit(1) })

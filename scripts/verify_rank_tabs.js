/* 口碑页分章交互回归：4 Tab 切换 / 每章图表真绘制 / 海报轨常驻联动 / 零滚动 / 零报错 */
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
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 140)))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 140)) })

  await page.goto(URL, { waitUntil: 'networkidle2', timeout: 90000 })
  await sleep(9000)

  const r = {}
  // 0) 基础：零滚动 + Tab 数量 + 海报轨常驻
  r.base = await page.evaluate(() => {
    const sc = document.querySelector('.dashboard-container')
    return {
      overflow: Math.max(0, sc.scrollHeight - sc.clientHeight),
      isScrollClass: sc.classList.contains('is-scroll'),
      tabs: document.querySelectorAll('.rr__tab').length,
      railAlways: !!document.querySelector('.rr__railbar .prail'),
    }
  })

  // 0b) 悬挂海报：绳子 + 木夹 + 海报完整落在场景内（不裁切）
  r.hanging = await page.evaluate(() => {
    const card = document.querySelector('.prail__card')
    const mat = document.querySelector('.prail__mat')
    const scene = document.querySelector('.prail__scene')
    const img = mat?.querySelector('img')
    if (!card || !mat || !scene) return { ok: false }
    const cb = card.getBoundingClientRect()
    const sb = scene.getBoundingClientRect()
    const mb = mat.getBoundingClientRect()
    const rope = !!document.querySelector('.prail__line')
    const pin = !!card.querySelector('.prail__pin')
    const loaded = !!img && img.complete && img.naturalHeight > 0
    const inScene = cb.top >= sb.top - 6 && cb.bottom <= sb.bottom + 6
    const cards = document.querySelectorAll('.prail__card')
    const last = cards[cards.length - 1]?.getBoundingClientRect()
    const rightGap = last ? Math.round(sb.right - last.right) : -1
    return { rope, pin, loaded, inScene, cards: cards.length, rightGap,
      cardH: Math.round(cb.height), matH: Math.round(mb.height),
      ok: rope && pin && loaded && inScene && cards.length >= 12 && rightGap >= 0 && rightGap <= 120 }
  })

  // 1) 逐章切换：断言每章的 canvas / 图元真绘制
  const chapters = [
    { key: 'trend', label: '口碑变迁', sel: ['.bump__chart', '.rsc__chart'] },
    { key: 'genre', label: '类型版图', sel: ['.rgf__chart', '.rsr__chart'] },
    { key: 'voice', label: '观众声音', sel: ['.rwc__chart', '.rmr__chart', '.dbp'] },
    { key: 'people', label: '创作网络', sel: ['.rsq__chart', '.gch'] },
    { key: 'flow', label: '票房流向', sel: ['.rfs__chart'] },
  ]
  r.chapters = []
  for (let i = 0; i < chapters.length; i++) {
    const c = chapters[i]
    await page.evaluate((idx) => document.querySelectorAll('.rr__tab')[idx].click(), i)
    await sleep(2600)
    const state = await page.evaluate((sels) => {
      const painted = sels.map((s) => {
        const el = document.querySelector('.rr__stage ' + s)
        if (!el) return { s, ok: false, why: 'missing' }
        const cv = el.querySelector('canvas')
        const svg = el.querySelector('svg')
        const rect = el.getBoundingClientRect()
        const painted = cv ? (cv.width > 30 && cv.height > 30) : !!svg && svg.getBoundingClientRect().width > 30
        return { s, ok: painted && rect.height > 40, h: Math.round(rect.height), w: Math.round(rect.width) }
      })
      return {
        active: document.querySelector('.rr__tab.is-on .rr__tab-zh')?.textContent,
        painted,
        rail: document.querySelectorAll('.rr__railbar .prail__card').length,
      }
    }, c.sel)
    r.chapters.push({ key: c.key, expect: c.label, ...state })
    await page.screenshot({ path: `.workbuddy/screenshots/rank-tab-${c.key}.png` })
  }

  // 1b) 弦图环外标签不得倒着读：旋转角归一到 [-180,180] 后必须落在 [-90,90]
  await page.evaluate(() => document.querySelectorAll('.rr__tab')[3].click())
  await sleep(1800)
  r.chordLabels = await page.evaluate(() => {
    const ls = [...document.querySelectorAll('.gch__label')].map((t) => {
      const m = /rotate\(([-\d.]+)/.exec(t.getAttribute('transform') || '')
      let deg = m ? Number(m[1]) : 0
      deg = ((deg + 180) % 360 + 360) % 360 - 180
      return { text: t.textContent, deg: Math.round(deg) }
    })
    return { total: ls.length, upsideDown: ls.filter((l) => l.deg > 90 || l.deg < -90), sample: ls.slice(0, 5) }
  })

  // 2) 键盘 ← → 切章
  await page.evaluate(() => document.querySelectorAll('.rr__tab')[0].click())
  await sleep(700)
  await page.keyboard.press('ArrowRight')
  await sleep(900)
  r.keyboard = await page.evaluate(() => document.querySelector('.rr__tab.is-on .rr__tab-zh')?.textContent)

  // 3) 词云点词 → 海报轨联动（canvas 文字无法用 DOM 选择器，按网格扫描真实词位置）
  await page.evaluate(() => document.querySelectorAll('.rr__tab')[2].click())
  await sleep(1800)
  const railBefore = await page.evaluate(() => document.querySelectorAll('.rr__railbar .prail__card').length)
  const countBefore = await page.evaluate(() => Number(document.querySelector('.rr__railbar-title b')?.textContent || 0))
  const box = await page.evaluate(() => {
    const el = document.querySelector('.rr__stage .rwc__chart')
    const b = el.getBoundingClientRect()
    return { x: b.x, y: b.y, w: b.width, h: b.height }
  })
  let railAfter = railBefore
  let clearShown = false
  let hit = null
  const xs = [0.32, 0.5, 0.68, 0.42, 0.58]
  const ys = [0.46, 0.5, 0.54, 0.38, 0.62]
  for (let i = 0; i < xs.length && !clearShown; i++) {
    await page.mouse.click(box.x + box.w * xs[i], box.y + box.h * ys[i])
    await sleep(500)
    clearShown = await page.evaluate(() => !!document.querySelector('.rr__clear'))
    if (clearShown) hit = { x: xs[i], y: ys[i] }
  }
  railAfter = await page.evaluate(() => document.querySelectorAll('.rr__railbar .prail__card').length)
  const countAfter = await page.evaluate(() => Number(document.querySelector('.rr__railbar-title b')?.textContent || 0))
  if (clearShown) await page.screenshot({ path: '.workbuddy/screenshots/rank-tab-voice-filtered.png' })
  // 4) 清除筛选
  if (clearShown) {
    await page.evaluate(() => document.querySelector('.rr__clear').click())
    await sleep(700)
  }
  const countCleared = await page.evaluate(() => Number(document.querySelector('.rr__railbar-title b')?.textContent || 0))
  r.link = { railBefore, railAfter, countBefore, countAfter, countCleared, clearShown, hit,
    changed: countAfter !== countBefore, cleared: countCleared === countBefore }

  r.errors = errors
  console.log(JSON.stringify(r, null, 2))
  await browser.close()
})().catch((e) => { console.error(e); process.exit(1) })

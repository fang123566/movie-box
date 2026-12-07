/* 年代流向展厅整体重做回归：封面真数字 / 河流动画与交互 / 年代剖面联动 / 胶片 / 地区画像 / 零报错 */
const puppeteer = require('puppeteer-core')

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const URL = 'http://localhost:8080/screen?room=flow'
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
  await sleep(9000)

  const r = {}
  r.hero = await page.evaluate(() => ({
    title: document.querySelector('.frv__title')?.textContent,
    stats: [...document.querySelectorAll('.frv__stat-num')].map((e) => e.textContent),
    cells: document.querySelectorAll('.frv__grid > .frv__cell').length,
    ok: (document.querySelector('.frv__title')?.textContent || '').includes('年代流向') &&
      [...document.querySelectorAll('.frv__stat-num')].every((e) => Number(e.textContent.replace(/,/g, '')) > 0) &&
      document.querySelectorAll('.frv__grid > .frv__cell').length === 4,
  }))
  await page.screenshot({ path: '.workbuddy/screenshots/flow-dashboard.png' })

  // 单屏：容器与窗口都不纵向滚动，四块内容同屏可见
  r.onescreen = await page.evaluate(() => {
    const c = document.querySelector('.dashboard-container')
    const rects = ['.frv__cell--river', '.frv__cell--profile', '.frv__cell--morph', '.frv__cell--narrative', '.frv__railbar']
      .map((s) => document.querySelector(s)?.getBoundingClientRect())
    const vh = window.innerHeight
    return {
      scrollHeight: c?.scrollHeight, clientHeight: c?.clientHeight,
      scrollY: window.scrollY,
      inView: rects.every((b) => b && b.top >= 0 && b.bottom <= vh + 2),
      ok: (c?.scrollHeight || 0) <= (c?.clientHeight || 0) + 2 && window.scrollY === 0 &&
        rects.every((b) => b && b.top >= 0 && b.bottom <= vh + 2),
    }
  })

  // 河流主图（单屏无需滚动）
  await sleep(2800)
  r.river = await page.evaluate(() => {
    const cv = document.querySelector('.erv__chart canvas')
    const host = document.querySelector('.erv__chart')
    if (!cv || !host) return { ok: false, why: 'no canvas' }
    const ctx = cv.getContext('2d', { willReadFrequently: true })
    const d = ctx.getImageData(0, 0, cv.width, cv.height).data
    let painted = 0
    const colors = new Set()
    for (let i = 0; i < d.length; i += 4 * 29) {
      if (d[i + 3] > 40) { painted++; colors.add(`${d[i] >> 5},${d[i + 1] >> 5},${d[i + 2] >> 5}`) }
    }
    const rect = host.getBoundingClientRect()
    return {
      painted, colors: colors.size, w: Math.round(rect.width), h: Math.round(rect.height),
      chips: document.querySelectorAll('.erv__chip').length,
      labels: document.querySelectorAll('.erv__elabel').length,
      caption: document.querySelector('.erv__caption')?.textContent || '',
      decades: document.querySelectorAll('.erv__decades button').length,
      sheen: getComputedStyle(document.querySelector('.erv__sheen')).animationName.includes('erv-flow'),
      ok: painted > 200 && colors.size >= 5 && document.querySelectorAll('.erv__chip').length === 7 &&
        document.querySelectorAll('.erv__elabel').length >= 6 &&
        document.querySelectorAll('.erv__decades button').length === 5,
    }
  })
  await page.screenshot({ path: '.workbuddy/screenshots/flow-new-river.png' })

  // 自动巡览：年代游标 / 文案会变
  const cap1 = await page.evaluate(() => document.querySelector('.erv__caption')?.textContent)
  await sleep(2900)
  const cap2 = await page.evaluate(() => document.querySelector('.erv__caption')?.textContent)
  r.tour = { cap1, cap2, ok: !!cap1 && !!cap2 && cap1 !== cap2 }

  // 单一类型筛选
  await page.evaluate(() => document.querySelector('.erv__chip')?.click())
  await sleep(1200)
  r.filter = await page.evaluate(() => ({
    on: document.querySelectorAll('.erv__chip.is-on').length,
    count: document.querySelectorAll('.erv__elabel').length,
    ok: document.querySelectorAll('.erv__chip.is-on').length === 1 &&
      document.querySelectorAll('.erv__elabel').length === 1,
  }))
  await page.evaluate(() => document.querySelector('.erv__reset')?.click())
  await sleep(900)

  // 「看结构」切换重绘
  await page.evaluate(() => document.querySelector('.erv__mode')?.click())
  await sleep(1100)
  r.mode = await page.evaluate(() => ({
    label: document.querySelector('.erv__mode')?.textContent,
    canvas: !!document.querySelector('.erv__chart canvas'),
    ok: document.querySelector('.erv__mode')?.textContent === '看数量' && !!document.querySelector('.erv__chart canvas'),
  }))

  // 点河流 → 年代剖面数字变化（网格扫描真实色带）
  const before = await page.evaluate(() => document.querySelector('.erp__year b')?.textContent)
  const box = await page.evaluate(() => {
    const b = document.querySelector('.erv__chart').getBoundingClientRect()
    return { x: b.x, y: b.y, w: b.width, h: b.height }
  })
  let hit = null
  for (let ix = 2; ix <= 10 && !hit; ix++) {
    for (let iy = 3; iy <= 8 && !hit; iy++) {
      await page.mouse.click(box.x + box.w * ix / 12, box.y + box.h * iy / 11)
      await sleep(110)
      const y = await page.evaluate(() => document.querySelector('.erp__year b')?.textContent)
      if (y && y !== before) hit = { ix, iy, from: before, to: y }
    }
  }
  r.pick = { hit, ok: !!hit }

  // 年代剖面：玫瑰图真绘制 + 真海报
  await sleep(1800)
  r.profile = await page.evaluate(() => {
    const cv = document.querySelector('.erp__chart canvas')
    let painted = 0
    if (cv) {
      const d = cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, cv.width, cv.height).data
      for (let i = 3; i < d.length; i += 4 * 17) if (d[i] > 40) painted++
    }
    const posters = [...document.querySelectorAll('.erp__poster img')]
    return {
      painted,
      posters: posters.length,
      loaded: posters.some((i) => i.complete && i.naturalHeight > 0),
      decade: document.querySelector('.erp__year b')?.textContent,
      ok: painted > 50 && posters.length >= 1 && posters.some((i) => i.complete && i.naturalHeight > 0),
    }
  })
  await page.screenshot({ path: '.workbuddy/screenshots/flow-new-profile.png' })

  // 胶片 + 地区画像（02 栏切 tab）
  await page.evaluate(() => {
    [...document.querySelectorAll('.frv__cell--profile .frv__cell-tab')]
      .find((b) => b.textContent.includes('地区画像'))?.click()
  })
  await sleep(1400)
  r.tail = await page.evaluate(() => ({
    rail: document.querySelectorAll('.erail__frame').length,
    railLoaded: [...document.querySelectorAll('.erail__frame img')].some((i) => i.complete && i.naturalHeight > 0),
    regionCanvas: !!document.querySelector('.frv__cell--profile canvas'),
    ok: document.querySelectorAll('.erail__frame').length >= 6 &&
      !!document.querySelector('.frv__cell--profile canvas'),
  }))

  // 04 栏：D3 山峦图（真矩阵曲线）+ 悬停联动
  await page.evaluate(() => {
    [...document.querySelectorAll('.frv__cell--narrative .frv__cell-tab')]
      .find((b) => b.textContent.includes('类型起伏'))?.click()
  })
  await sleep(1400)
  r.ridgeline = await page.evaluate(() => {
    const paths = [...document.querySelectorAll('.er__svg path')]
    const hit = document.querySelectorAll('.er__svg rect')
    return {
      ridges: paths.length,
      labels: document.querySelectorAll('.er__svg text').length,
      hits: hit.length,
      mode: document.querySelector('.er__mode')?.textContent,
      ok: paths.length >= 5 && hit.length > 20,
    }
  })
  // 看份额切换 + 悬停读数
  await page.evaluate(() => document.querySelector('.er__mode')?.click())
  await sleep(700)
  r.ridgeMode = await page.evaluate(() => ({
    mode: document.querySelector('.er__mode')?.textContent,
    ridges: document.querySelectorAll('.er__svg path').length,
    ok: document.querySelector('.er__mode')?.textContent === '看份额',
  }))
  await page.screenshot({ path: '.workbuddy/screenshots/flow-ridgeline.png' })

  r.errors = errors
  const checks = [
    ['刊头标题与真数字', r.hero.ok],
    ['单屏零滚动四块同屏', r.onescreen.ok],
    ['河流画布多色真绘制', r.river.ok],
    ['自动巡览年代', r.tour.ok],
    ['单一类型筛选', r.filter.ok],
    ['数量/结构切换', r.mode.ok],
    ['点河流联动年代剖面', r.pick.ok],
    ['剖面玫瑰图与真海报', r.profile.ok],
    ['年代胶片与地区画像', r.tail.ok],
    ['D3 山峦图真曲线', r.ridgeline.ok],
    ['看数量/看份额切换', r.ridgeMode.ok],
    ['零控制台错误', r.errors.length === 0],
  ]
  console.log(JSON.stringify({ r, checks }, null, 2))
  console.log(checks.map(([n, ok]) => `${ok ? 'PASS' : 'FAIL'} ${n}`).join('\n'))
  await browser.close()
  process.exit(checks.every(([, ok]) => ok) ? 0 : 1)
})().catch((e) => { console.error(e); process.exit(1) })

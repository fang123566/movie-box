/* 交互回归：雷达切指标重绘 / 网络切预设 / 流图播放年份跳动 */
const puppeteer = require('puppeteer-core')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'

;(async () => {
  const b = await puppeteer.launch({
    executablePath: CHROME, headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
    defaultViewport: { width: 1600, height: 1000 },
  })
  const p = await b.newPage()
  const errs = []
  p.on('pageerror', (e) => errs.push(String(e).slice(0, 150)))

  await p.goto('http://localhost:8080/screen?room=annual', { waitUntil: 'networkidle2', timeout: 90000 })
  await sleep(3000)
  // 统一用 DOM click + waitForSelector，避免 puppeteer 物理点击被书页浮层遮挡导致偶发落空
  const tap = async (sel) => {
    await p.waitForSelector(sel, { timeout: 12000 })
    await p.evaluate((s) => document.querySelector(s)?.click(), sel)
  }
  const cover = await p.$('.book-cover__scene')
  if (cover) { await tap('.book-cover__scene'); await sleep(1800) }
  await tap('.book__dot[aria-label="互动折页"]')
  await sleep(1400)

  const r = {}
  const fingerprint = () => p.evaluate(() => {
    const cv = document.querySelector('.grc__chart canvas')
    if (!cv) return null
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data
    let s = 0
    for (let i = 0; i < d.length; i += 997) s = (s * 31 + d[i]) >>> 0
    return s
  })

  // 雷达：切「口碑」后 canvas 像素指纹应变化
  await tap('.lab__ticket--radar')
  await sleep(2200)
  r.radarBefore = await fingerprint()
  r.radarMetricCount = await p.evaluate(() => document.querySelectorAll('.grc__metric').length)
  if (!r.radarMetricCount) throw new Error('雷达指标按钮未渲染，浮层可能没打开')
  await p.evaluate(() => document.querySelectorAll('.grc__metric')[1]?.click())
  await sleep(1200)
  r.radarAfter = await fingerprint()
  r.radarChanged = r.radarBefore !== r.radarAfter
  await tap('.race-overlay__close')
  await sleep(400)

  // 网络：切「导演圈」后按钮激活态转移
  await tap('.lab__ticket--network')
  await sleep(1500)
  await p.evaluate(() => document.querySelectorAll('.mng__btn')[1]?.click())
  await sleep(1000)
  r.netBtns = await p.evaluate(() => [...document.querySelectorAll('.mng__btn')].map((x) => ({ t: x.textContent.trim(), on: x.classList.contains('is-on') })))
  await tap('.race-overlay__close')
  await sleep(400)

  // 流图：点播放后年份大数字从空跳到真实年代
  await tap('.lab__ticket--stream')
  await sleep(1200)
  await tap('.gsf__play')
  await sleep(1400)
  r.streamYear = await p.evaluate(() => document.querySelector('.gsf__year')?.textContent?.trim())

  r.errors = errs
  console.log(JSON.stringify(r, null, 2))
  await b.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })

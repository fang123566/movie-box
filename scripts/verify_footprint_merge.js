/* 验证旗舰足迹地图已并入影评洞察「全球版图 → 平面足迹」：真点位、弹窗影片、筛选、随机飞、切回 3D、旧 /map 跳转 */
const puppeteer = require('puppeteer-core')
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

  const r = {}
  await page.goto('http://localhost:8080/screen?room=galaxy&mode=footprint', { waitUntil: 'networkidle2', timeout: 90000 })
  await sleep(3000)

  r.base = await page.evaluate(() => ({
    view: !!document.querySelector('.fm__view'),
    tiles: document.querySelectorAll('.leaflet-tile').length,
    markers: document.querySelectorAll('.leaflet-interactive').length,
    subs: [...document.querySelectorAll('.gm__globe-sub button')].map((b) => b.textContent.trim()),
    active: document.querySelector('.gm__globe-sub button.is-on')?.textContent.trim(),
    stats: [...document.querySelectorAll('.gm__gstat b')].map((b) => b.textContent.trim()),
    jargon: /口径|样本|提升度|lift/.test(document.body.innerText),
  }))

  await page.evaluate(() => document.querySelectorAll('.leaflet-interactive')[1]?.dispatchEvent(new MouseEvent('click', { bubbles: true })))
  await sleep(1500)
  r.popup = await page.evaluate(() => ({
    open: !!document.querySelector('.fm__popup'),
    name: document.querySelector('.mappop__name')?.textContent || '',
    movies: document.querySelectorAll('.mappop__movie').length,
    posters: document.querySelectorAll('.mappop__poster').length,
  }))

  await page.select('#fm-kind', 'filming')
  await sleep(800)
  r.filtered = await page.evaluate(() => document.querySelectorAll('.leaflet-interactive').length)

  await page.click('.fm__random')
  await sleep(1800)
  r.random = await page.evaluate(() => ({
    open: !!document.querySelector('.fm__popup'),
    name: document.querySelector('.mappop__name')?.textContent || '',
  }))

  await page.evaluate(() => [...document.querySelectorAll('.gm__globe-sub button')].find((b) => b.textContent.includes('3D 地球'))?.click())
  await sleep(1600)
  r.earth = await page.evaluate(() => ({
    canvas: !!document.querySelector('.cg__host canvas'),
    footprint: !!document.querySelector('.fm__view'),
  }))

  await page.goto('http://localhost:8080/map', { waitUntil: 'networkidle2', timeout: 90000 })
  await sleep(2200)
  r.redirect = await page.evaluate(() => ({ url: location.pathname + location.search, view: !!document.querySelector('.fm__view') }))

  r.errors = errors
  console.log(JSON.stringify(r, null, 2))
  const ok = r.base.view && r.base.tiles > 0 && r.base.markers > 30 &&
    r.base.active === '平面足迹' && !r.base.jargon &&
    r.popup.open && r.popup.movies > 0 && r.popup.posters > 0 &&
    r.filtered > 0 && r.filtered < r.base.markers &&
    r.random.open && r.earth.canvas && !r.earth.footprint &&
    r.redirect.url === '/screen?room=galaxy&mode=footprint' && r.redirect.view && !errors.length
  console.log(ok ? '结果：合并后的足迹地图全部通过' : '结果：存在失败项')
  await browser.close()
  process.exit(ok ? 0 : 1)
})().catch((e) => { console.error('FAIL', e); process.exit(1) })

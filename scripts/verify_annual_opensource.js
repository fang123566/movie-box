/* 实拍验证：数据年鉴的开源效果——RacingBars 类型竞赛 + Swiper 3D 海报画廊 */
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

  await page.goto('http://localhost:8080/screen?room=annual', { waitUntil: 'networkidle2', timeout: 90000 })
  await sleep(4500)
  const door = await page.$('.ih__door, [data-room="annual"], .room-door')
  if (door) { await door.click(); await sleep(3500) }
  // 年鉴默认合盖：点封面翻开后，翻到书内「互动折页」才会看到入口票
  const cover = await page.$('.book-cover__scene')
  if (cover) { await cover.click(); await sleep(2200) }
  await page.evaluate(() => document.querySelector('.book__dot[aria-label="互动折页"]')?.click())
  await sleep(1500)

  const base = await page.evaluate(() => ({
    hasRaceBtn: !!document.querySelector('.lab__ticket--race'),
    hasTalkBtn: !!document.querySelector('.lab__ticket--chat'),
    hasStf: !!document.querySelector('.stf__block'),
    noFloatingBtns: !document.querySelector('.book__race-float, .book__viz-float, .book__talk-float'),
  }))

  // 打开类型竞赛浮层
  const raceBtn = await page.$('.lab__ticket--race')
  let race = null
  if (raceBtn) {
    await page.evaluate(() => document.querySelector('.lab__ticket--race')?.click())
    await sleep(5000)
    race = await page.evaluate(() => {
      const ov = document.querySelector('.race-overlay')
      const host = document.querySelector('.gr__host')
      return {
        overlay: !!ov,
        svg: !!host?.querySelector('svg'),
        bars: host?.querySelectorAll('rect').length || 0,
        controls: !!host?.querySelector('[class*="control"]'),
        loading: !!document.querySelector('.gr__loading'),
        text: (host?.textContent || '').slice(0, 120),
      }
    })
    await page.screenshot({ path: path.join(OUT, 'annual-race.png') })
    // 关闭浮层
    await page.click('.race-overlay__close')
    await sleep(1200)
  }

  // 通过目录跳回扉页，检查开源 Swiper 3D 海报画廊
  await page.evaluate(() => document.querySelector('.book__dot[aria-label="目录"]')?.click())
  await sleep(2000)
  const swiper = await page.evaluate(() => {
    const s = document.querySelector('.front .swiper, .pc__swiper')
    return {
      hasSwiper: !!s,
      slides: document.querySelectorAll('.pc__slide').length,
      coverflow: !!document.querySelector('.pc__swiper.swiper-coverflow'),
      images: document.querySelectorAll('.pc__poster img').length,
    }
  })
  await page.screenshot({ path: path.join(OUT, 'annual-coverflow.png') })

  console.log(JSON.stringify({ base, race, swiper, errors: errors.slice(0, 8) }, null, 2))
  await browser.close()
})()

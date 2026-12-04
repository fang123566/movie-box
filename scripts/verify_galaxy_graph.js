/* 全库星图回归：3D 星系 + Sigma 关系网双画布 / 结论可读 / 无口径 / 无控制台错误 */
const puppeteer = require('puppeteer-core')
const path = require('path')
const fs = require('fs')

const OUT = path.resolve('.workbuddy/screenshots/galaxy-new.png')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  fs.mkdirSync(path.dirname(OUT), { recursive: true })
  const browser = await puppeteer.launch({
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless: 'new',
    args: ['--no-sandbox'],
    defaultViewport: { width: 1600, height: 1000, deviceScaleFactor: 1 },
  })
  const page = await browser.newPage()
  const errors = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 180)) })
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 180)))

  await page.goto('http://localhost:8080/screen?room=galaxy', { waitUntil: 'networkidle2', timeout: 120000 })
  await sleep(6000)

  const info = await page.evaluate(() => {
    const text = document.body.innerText
    const sigmaCanvas = document.querySelector('.gm__net-canvas canvas')
    return {
      has3D: !!document.querySelector('.three-canvas-layer canvas'),
      hasSigma: !!sigmaCanvas,
      sigmaSize: sigmaCanvas ? [sigmaCanvas.clientWidth, sigmaCanvas.clientHeight] : null,
      intro: document.querySelector('.gm__masthead')?.innerText?.slice(0, 180) || null,
      echoLead: document.querySelector('.gm__echo-lead')?.textContent?.slice(0, 100) || null,
      netLead: document.querySelector('.gm__net-lead')?.textContent?.slice(0, 100) || null,
      facts: [...document.querySelectorAll('.gm__fact')].map((e) => e.innerText.replace(/\n/g, ' / ')),
      hasGoldFrames: !!document.querySelector('.galaxy-float .glass'),
      background: getComputedStyle(document.querySelector('.three-canvas-layer')).backgroundImage.slice(0, 120),
      hasJargon: /口径|样本|lift|提升度|聚合|显著共现/.test(text),
      bodyLen: text.length,
    }
  })
  await page.screenshot({ path: OUT })
  console.log(JSON.stringify({ ...info, errors: errors.slice(0, 8) }, null, 2))
  await browser.close()
})()

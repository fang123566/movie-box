/* 角色陪伴回归：数据规模 / 详情页入口 / 真实角色 / 疗愈对话 / 多轮记忆 / 导航角色墙 / 0 错误 */
const puppeteer = require('puppeteer-core')
const path = require('path')
const fs = require('fs')

const CHROME = 'C://Program Files\\Google\\Chrome\\Application\\chrome.exe'
const OUT = path.join(__dirname, '..', '.workbuddy', 'screenshots', 'chat')
const CORPUS = path.join(__dirname, '..', 'data_lake', 'processed', 'movies.jsonl')
fs.mkdirSync(OUT, { recursive: true })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const results = []
function check(name, ok, detail = '') {
  results.push({ name, ok: !!ok })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`)
}

/** 直接从处理层统计真实角色与台词，防止「页面看起来有」但数据被回退。 */
function corpusStats() {
  const out = { movies: 0, roles: 0, quoteRoles: 0, quoteLines: 0 }
  for (const line of fs.readFileSync(CORPUS, 'utf8').split('\n')) {
    if (!line.trim()) continue
    const movie = JSON.parse(line)
    let hasRole = false
    for (const r of movie.cast_roles || []) {
      if (!String(r.character || '').trim() || !String(r.name || '').trim()) continue
      out.roles++
      hasRole = true
    }
    if (hasRole) out.movies++
    for (const q of movie.role_quotes || []) {
      if (!String(q.character || '').trim()) continue
      const lines = q.lines || []
      if (!lines.length) continue
      out.quoteRoles++
      out.quoteLines += lines.length
    }
  }
  return out
}

;(async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
    defaultViewport: { width: 1600, height: 1000 },
  })
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)) })

  // ---------- 数据规模：扩大后的角色库与真实台词必须仍在 ----------
  const corpus = corpusStats()
  check('角色库保持扩充规模', corpus.movies >= 450 && corpus.roles >= 9000,
    `${corpus.movies} 部 / ${corpus.roles} 位真实角色`)
  check('按角色归属的真实台词仍在', corpus.quoteRoles >= 190 && corpus.quoteLines >= 500,
    `${corpus.quoteRoles} 个角色 / ${corpus.quoteLines} 句台词`)

  // ---------- 电影详情页：主入口 ----------
  await page.goto('http://127.0.0.1:8080/movie/tt0373074', { waitUntil: 'networkidle2', timeout: 90000 })
  await page.waitForSelector('.mv__talk', { timeout: 30000 })
  const entry = await page.$eval('.mv__talk', (e) => e.textContent)
  check('详情页有角色入口', entry.includes('和片中角色聊聊'), entry.slice(0, 40))
  await page.screenshot({ path: path.join(OUT, 'companion-entry.png') })

  await page.click('.mv__talk')
  await page.waitForSelector('.cc__panel', { timeout: 15000 })
  await page.waitForFunction(() => document.querySelectorAll('.cc__role').length >= 20,
    { timeout: 30000 }).catch(() => {})
  const roleState = await page.evaluate(() => ({
    count: document.querySelectorAll('.cc__role').length,
    names: [...document.querySelectorAll('.cc__role b')].map((x) => x.textContent).slice(0, 4),
    crumb: document.querySelector('.cc__crumb')?.textContent || '',
  }))
  check('详情页真实角色齐全', roleState.count >= 20, `${roleState.count} 位：${roleState.names.join(' / ')}`)
  check('锁定当前影片', roleState.crumb.includes('功夫'), roleState.crumb.trim())
  check('无技术溯源文案', !(await page.$('.chat__quote')) &&
    !entry.includes('逐句可核对'), '页面只讲陪伴')

  // ---------- 第一轮：疗愈式回复 ----------
  await page.click('.cc__quick button')
  await page.waitForFunction(() => {
    const bs = document.querySelectorAll('.cc__msg--role .cc__bubble')
    return bs.length >= 2 && bs[1].textContent.length > 10
  }, { timeout: 90000 }).catch(() => {})
  await page.waitForFunction(() => !document.querySelector('.cc__caret'),
    { timeout: 90000 }).catch(() => {})
  const r1 = await page.evaluate(() =>
    [...document.querySelectorAll('.cc__msg--role .cc__bubble')].map((x) => x.textContent))
  check('首轮疗愈回复', r1.length >= 2 && r1[1].length > 10, (r1[1] || '').slice(0, 70))

  // ---------- 第二轮：记得前面说过的话 ----------
  await page.type('.cc__form input', '我刚才说的那件事，还是有点堵。')
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => {
    const bs = document.querySelectorAll('.cc__msg--role .cc__bubble')
    return bs.length >= 3 && bs[2].textContent.length > 10 && !document.querySelector('.cc__caret')
  }, { timeout: 90000 }).catch(() => {})
  const r2 = await page.evaluate(() =>
    [...document.querySelectorAll('.cc__msg--role .cc__bubble')].map((x) => x.textContent))
  check('多轮接得住', r2.length >= 3 && r2[2].length > 10, (r2[2] || '').slice(0, 70))
  await page.screenshot({ path: path.join(OUT, 'companion-chat.png') })

  // ---------- 顶部导航：跨片角色墙 ----------
  await page.keyboard.press('Escape')
  await sleep(400)
  await page.click('.btn-chat')
  await page.waitForSelector('.cc__gallery', { timeout: 15000 })
  await page.waitForFunction(() => document.querySelectorAll('.cc__film').length >= 3,
    { timeout: 30000 }).catch(() => {})
  const gallery = await page.evaluate(() => ({
    films: document.querySelectorAll('.cc__film').length,
    chips: document.querySelectorAll('.cc__chips button').length,
  }))
  check('导航可开角色墙', gallery.films >= 3 && gallery.chips >= 10,
    `${gallery.films} 部片 / ${gallery.chips} 个角色入口`)
  const galleryTotal = await page.evaluate(async () => {
    const resp = await fetch('/api/v1/character/gallery')
    return (await resp.json()).total_movies || 0
  })
  check('在线角色墙覆盖全库 450+ 部', galleryTotal >= 450, `${galleryTotal} 部可对话电影`)
  await page.screenshot({ path: path.join(OUT, 'companion-gallery.png') })

  await page.click('.cc__chips button')
  await page.waitForFunction(() => document.querySelectorAll('.cc__role').length >= 1,
    { timeout: 30000 }).catch(() => {})
  const picked = await page.evaluate(() => ({
    roles: document.querySelectorAll('.cc__role').length,
    crumb: document.querySelector('.cc__crumb')?.textContent || '',
    canChat: !document.querySelector('.cc__form input')?.disabled,
  }))
  check('角色墙点角色直达对话', picked.roles >= 1 && picked.canChat, picked.crumb.trim())

  await page.keyboard.press('Escape')
  await sleep(300)

  // ---------- 影评洞察页：页面正常 + 常驻入口可用 ----------
  // 页面形态会变（精装书 ↔ 四展厅），只断言功能不退化，不绑定具体 DOM 骨架
  await page.goto('http://127.0.0.1:8080/screen', { waitUntil: 'networkidle2', timeout: 90000 })
  await sleep(2200)
  const screen = await page.evaluate(() => ({
    text: (document.body.innerText || '').slice(0, 400),
    navChat: !!document.querySelector('.btn-chat'),
    rooms: document.querySelectorAll('[class*=room]').length,
  }))
  check('影评洞察页正常', screen.text.includes('影评洞察馆') && screen.rooms >= 1,
    `rooms=${screen.rooms}`)
  check('洞察页可打开角色抽屉', screen.navChat, screen.navChat ? '顶部常驻入口' : '入口缺失')
  await page.click('.btn-chat')
  await page.waitForSelector('.cc__panel', { timeout: 15000 })
  check('洞察页抽屉可用', !!(await page.$('.cc__gallery')))
  check('0 控制台错误', errors.length === 0, errors.slice(0, 2).join(' | '))

  await browser.close()
  const failed = results.filter((r) => !r.ok)
  console.log(`\n${results.length - failed.length}/${results.length} passed`)
  process.exit(failed.length ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(1) })

/**
 * 验证 /api/v1/pipeline/status 返回真实 ES 统计，而非前端假动画。
 * 对照 ES 原生 count，逐项断言数字一致。
 */
const http = require('http')

function get(path) {
  return new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port: 8000, path, timeout: 10000 }, (res) => {
      let data = ''
      res.on('data', (c) => (data += c))
      res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(data) }) }
        catch (e) { reject(new Error('bad json: ' + data.slice(0, 200))) }
      })
    }).on('error', reject)
  })
}

function esCount(index) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({ query: { match_all: {} } })
    const req = http.request({
      host: '127.0.0.1', port: 9200, path: `/${index}/_count`, method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
    }, (res) => {
      let d = ''
      res.on('data', (c) => (d += c))
      res.on('end', () => { try { resolve(JSON.parse(d).count) } catch (e) { reject(e) } })
    })
    req.on('error', reject)
    req.write(body)
    req.end()
  })
}

;(async () => {
  const checks = []
  const api = await get('/api/v1/pipeline/status')
  checks.push(['接口返回 200', api.status === 200])
  if (api.status !== 200) {
    console.log('FAIL 接口异常:', JSON.stringify(api.body))
    process.exit(1)
  }
  const s = api.body

  // 用别名查询，避免重建索引后版本号变化导致脚本失效
  for (const kind of ['movies', 'reviews']) {
    const real = await esCount(kind)
    checks.push([`${kind} 文档数=ES 实数 (${real})`, s.counts[kind] === real])
  }

  checks.push(['来源分布非空', Array.isArray(s.movies.sources) && s.movies.sources.length > 0])
  checks.push(['来源分布计数为正', s.movies.sources.every((x) => x.count > 0)])
  checks.push(['年份跨度合理', s.movies.year_min >= 1900 && s.movies.year_max <= 2100])
  checks.push(['多源融合数为正', s.movies.multi_source > 0])
  checks.push(['最近入库时间存在', !!s.movies.latest_collected_at])
  checks.push(['四阶段链路完整', s.stages.length === 4])

  let pass = 0
  for (const [name, ok] of checks) {
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`)
    if (ok) pass++
  }
  console.log(`\n${pass}/${checks.length} 通过`)
  process.exit(pass === checks.length ? 0 : 1)
})().catch((e) => { console.error('ERROR', e.message); process.exit(1) })

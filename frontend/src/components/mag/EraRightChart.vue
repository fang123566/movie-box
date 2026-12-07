<template>
  <!--
    年代卷 · 右页：上方一个「特色效果」（原互动折页的五效果拆分进各年代，
    只用本年代真实影片现算），下方三张辅助小图（ECharts small multiples）。
    八页特色效果与各辅图组合都不同；所有数值来自该年代检索结果，无硬编码。
    点击影片进档案，点击类型可筛选；角色同行点海报开全局角色抽屉。
  -->
  <MagPageShell side="right" :page-no="pageNo" :running="`${chapter.zh} · ${chapter.en}`">
    <div class="erc">
      <div class="erc__head">
        <span class="erc__kicker">{{ kicker }}</span>
        <h3>{{ heading }}</h3>
      </div>
      <div class="erc__feature">
        <EraFeature :kind="featureKind" :era="era || { movies: [], genres: [] }" />
      </div>
      <div class="erc__grid">
        <MiniChart
          v-for="c in cards"
          :key="c.key"
          :option="c.option"
          :kicker="c.kicker"
          :title="c.title"
          @pick="onPick"
        />
      </div>
      <p class="erc__note">{{ conclusion }}</p>
    </div>
  </MagPageShell>
</template>

<script setup>
import { computed, inject, onMounted, onBeforeUnmount } from 'vue'
import MagPageShell from './MagPageShell.vue'
import MiniChart from './MiniChart.vue'
import EraFeature from './charts/EraFeature.vue'
import { U } from '../screen/useChart'

const props = defineProps({
  chapter: { type: Object, required: true },
  data: { type: Object, required: true },
  pageNo: { type: Number, default: 0 },
})
const data = inject('mag-data')
const ui = inject('mag-ui')

const VARIANTS = { era1: 1, era2: 2, era3: 3, era4: 4, era5: 5, era6: 6, era7: 7, era8: 8 }
const variant = computed(() => VARIANTS[props.chapter.key] || 1)

/* 五个效果拆进八个年代：关系网络 / 类型竞赛 / 类型流图 / 多维雷达 /（两次轮换）
   角色同行不再单列，改由最后一年「角色同行」页承载 */
const FEATURES = {
  1: 'network', 2: 'race', 3: 'stream', 4: 'radar',
  5: 'network', 6: 'race', 7: 'stream', 8: 'roles',
}
const featureKind = computed(() => FEATURES[variant.value] || 'network')

/* 类型竞赛点选的类型条 → 同步到年代筛选（书页 EventTarget 不冒泡到 window，用 window 派发） */
function onEraGenre(e) {
  if (ui) ui.eraGenre = ui.eraGenre === e.detail ? null : e.detail
}
onMounted(() => window.addEventListener('era-genre', onEraGenre))
onBeforeUnmount(() => window.removeEventListener('era-genre', onEraGenre))

const era = computed(() => data?.eras?.[props.chapter.key] || null)
const movies = computed(() => era.value?.movies || [])
const rated = computed(() => movies.value.filter((m) => Number(m.rating) > 0))
const genres = computed(() => era.value?.genres || [])
const top = computed(() => [...rated.value].sort((a, b) => b.rating - a.rating || (b.votes || 0) - (a.votes || 0)))
const votesTop = computed(() => [...rated.value].sort((a, b) => (b.votes || 0) - (a.votes || 0)))

const HEADINGS = {
  1: ['CONNECTIONS', '老片里的类型与导演'],
  2: ['RANKING SHIFT', '新千年，哪类片越攒越多'],
  3: ['GENRE FLOW', '这几年类型的此消彼长'],
  4: ['GENRE PROFILE', '每种类型都有自己的脾气'],
  5: ['CONNECTIONS', '疫情三年的类型关系'],
  6: ['RANKING SHIFT', '这两年，哪类片攒得最快'],
  7: ['GENRE FLOW', '这一年的类型潮汐'],
  8: ['ROLE COMPANION', '此刻，和谁同行'],
}
const kicker = computed(() => HEADINGS[variant.value][0])
const heading = computed(() => HEADINGS[variant.value][1])

/* ---------- 全部派生数据：只从该年代真实命中现算 ---------- */
const yearCounts = computed(() => {
  const m = new Map()
  for (const mv of rated.value) {
    const y = Number(mv.year || mv.release_year)
    if (y >= 1900 && y <= 2030) m.set(y, (m.get(y) || 0) + 1)
  }
  return [...m.entries()].sort((a, b) => a[0] - b[0])
})
const yearAverages = computed(() => {
  const m = new Map()
  for (const mv of rated.value) {
    const y = Number(mv.year || mv.release_year)
    if (y < 1900 || y > 2030) continue
    const g = m.get(y) || { sum: 0, n: 0 }
    g.sum += Number(mv.rating); g.n += 1; m.set(y, g)
  }
  return [...m.entries()].map(([y, g]) => [y, Number((g.sum / g.n).toFixed(2))])
})
const genreAverages = computed(() => {
  const m = new Map()
  for (const mv of rated.value) {
    for (const g of mv.genres_zh || []) {
      const x = m.get(g) || { sum: 0, n: 0 }
      x.sum += Number(mv.rating); x.n += 1; m.set(g, x)
    }
  }
  return m
})
const coOccurrences = computed(() => {
  const names = genres.value.slice(0, 8).map((g) => g.genre)
  const pairs = new Map()
  for (const mv of movies.value) {
    const gs = (mv.genres_zh || []).filter((g) => names.includes(g))
    for (let i = 0; i < gs.length; i++) for (let j = i + 1; j < gs.length; j++) {
      const key = [gs[i], gs[j]].sort().join('|')
      pairs.set(key, (pairs.get(key) || 0) + 1)
    }
  }
  return [...pairs.entries()].map(([key, value]) => {
    const [source, target] = key.split('|')
    return { source, target, value }
  }).sort((a, b) => b.value - a.value).slice(0, 12)
})
const directorCounts = computed(() => {
  const m = new Map()
  for (const mv of rated.value) {
    const d = String(mv.director || '').trim()
    if (!d || d === '—') continue
    m.set(d, (m.get(d) || 0) + 1)
  }
  return [...m.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 7)
})
/* 类型 → 该类型下真正拍过的导演（旭日图层级，不用榜单条） */
const genreDirectorTree = computed(() => {
  const top = genres.value.slice(0, 6)
  return top.map((g) => {
    const dm = new Map()
    for (const mv of rated.value) {
      if (!(mv.genres_zh || []).includes(g.genre)) continue
      const d = String(mv.director || '').trim()
      if (!d || d === '—') continue
      dm.set(d, (dm.get(d) || 0) + 1)
    }
    const children = [...dm.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4)
      .map(([name, value]) => ({ name, value }))
    return { name: g.genre, value: g.count, children }
  }).filter((x) => x.children.length)
})
/* 每个类型的评分五数概括（箱线图，直接画现算分位数） */
const ratingBox = computed(() => genres.value.slice(0, 7).map((g) => {
  const arr = rated.value.filter((m) => (m.genres_zh || []).includes(g.genre))
    .map((m) => Number(m.rating)).filter((r) => r > 0).sort((a, b) => a - b)
  if (!arr.length) return null
  const q = (p) => arr[Math.min(arr.length - 1, Math.round((arr.length - 1) * p))]
  return { name: g.genre, value: [q(0), q(0.25), q(0.5), q(0.75), q(1)], n: arr.length }
}).filter(Boolean))
/* 递减漏斗：有评分 → 6/7/8/9 分以上，全部真实现算 */
const ratingFunnel = computed(() => {
  const n = rated.value.length
  return [
    { name: '有评分', value: n },
    { name: '6 分以上', value: rated.value.filter((m) => Number(m.rating) >= 6).length },
    { name: '7 分以上', value: rated.value.filter((m) => Number(m.rating) >= 7).length },
    { name: '8 分以上', value: rated.value.filter((m) => Number(m.rating) >= 8).length },
    { name: '9 分以上', value: rated.value.filter((m) => Number(m.rating) >= 9).length },
  ].filter((x) => x.value > 0)
})

function titleOf(m) { return m?.title || m?.title_zh || m?.title_en || '未命名' }
function go(m) { if (m?.movie_id) window.location.hash = `#/movie/${encodeURIComponent(m.movie_id)}` }
const byName = computed(() => {
  const m = new Map()
  for (const mv of rated.value) m.set(titleOf(mv), mv)
  return m
})
function onPick(p) {
  const item = p.data?.item || (p.name && byName.value.get(p.name))
  if (item?.movie_id) return go(item)
  const g = p.data?.genre || (genres.value.some((x) => x.genre === p.name) ? p.name : null)
  if (g && ui) ui.eraGenre = ui.eraGenre === g ? null : g
}

/* ---------- ECharts 官方示例复用：紧凑小图 option 工厂 ---------- */
const TIP = {
  backgroundColor: '#FFFDF6', borderColor: 'rgba(107,78,46,0.4)',
  textStyle: { color: U.text, fontSize: 10 },
}
const PALETTE = ['#A63030', '#C4A460', '#8B7355', '#0F766E', '#4A7FB5', '#B45309', '#6D28D9', '#7D6B52']
const base = { backgroundColor: 'transparent', textStyle: { fontFamily: U.cn } }

/* ---------- 非柱状开源图表：矩形树图 / 旭日 / 南丁格尔玫瑰 / 漏斗 / 仪表盘 / 箱线 ---------- */
/* Apache ECharts 官方 Treemap：类型 × 片数，面积即体量，替掉「类型占比」饼与条 */
function treemapOption() {
  const list = genres.value.slice(0, 10)
  return {
    ...base, color: PALETTE,
    tooltip: { ...TIP, formatter: (p) => `${p.name}<br/>${p.value} 部` },
    series: [{
      type: 'treemap', roam: false, nodeClick: false,
      data: list.map((x, i) => ({ name: x.genre, value: x.count, genre: x.genre,
        itemStyle: { color: PALETTE[i % PALETTE.length] } })),
      label: { show: true, fontSize: 9, color: '#FFFDF6', formatter: (p) => `${p.name}\n${p.value}` },
      upperLabel: { show: false }, breadcrumb: { show: false },
      itemStyle: { borderColor: '#FBF6E9', borderWidth: 1.5, gapWidth: 2 },
      levels: [{ itemStyle: { borderWidth: 1.5, gapWidth: 2, borderColor: '#FBF6E9' } }],
    }],
  }
}
/* Apache ECharts 官方 Sunburst：类型 → 该类型真实导演的层级占比 */
function sunburstOption() {
  const data = genreDirectorTree.value
  return {
    ...base, color: PALETTE,
    tooltip: { ...TIP, formatter: (p) => `${p.name}<br/>${p.value} 部` },
    series: [{
      type: 'sunburst', data, radius: ['16%', '92%'], center: ['50%', '50%'],
      sort: null, nodeClick: false,
      label: { rotate: 'radial', fontSize: 8, color: U.text, formatter: (p) => p.name.length > 6 ? `${p.name.slice(0, 5)}…` : p.name },
      itemStyle: { borderColor: '#FBF6E9', borderWidth: 1 },
      levels: [{}, { r0: '16%', r: '58%', itemStyle: { opacity: 0.9 } },
        { r0: '58%', r: '92%', label: { align: 'right', fontSize: 7 }, itemStyle: { opacity: 0.72 } }],
    }],
  }
}
/* Apache ECharts 官方南丁格尔玫瑰：类型体量差异一眼看清 */
function roseOption() {
  const list = genres.value.slice(0, 8)
  return {
    ...base, color: PALETTE,
    tooltip: { trigger: 'item', ...TIP, formatter: (p) => `${p.name}：${p.value} 部` },
    series: [{
      type: 'pie', roseType: 'area', radius: ['12%', '78%'], center: ['50%', '50%'],
      itemStyle: { borderColor: '#FBF6E9', borderWidth: 1.2 },
      label: { fontSize: 8, color: U.text, formatter: (p) => `${p.name} ${p.value}` },
      labelLine: { length: 3, length2: 3 },
      data: list.map((x) => ({ name: x.genre, value: x.count, genre: x.genre })),
    }],
  }
}
/* Apache ECharts 官方 Funnel：评分门槛递减，谁过 8 分一眼看清 */
function funnelOption() {
  const rows = ratingFunnel.value
  const max = rows[0]?.value || 1
  return {
    ...base,
    tooltip: { trigger: 'item', ...TIP, formatter: (p) => `${p.name}：${p.value} 部` },
    series: [{
      type: 'funnel', top: 6, bottom: 6, left: '10%', width: '80%', min: 0, max,
      minSize: '22%', maxSize: '100%', sort: 'descending', gap: 2,
      label: { show: true, position: 'inside', fontSize: 8, color: '#3A2E20', formatter: (p) => `${p.name} ${p.value}` },
      itemStyle: { borderColor: '#FBF6E9', borderWidth: 1 },
      color: ['#8B7355', '#C4A460', '#A67C2E', '#C2410C', '#A63030'],
      data: rows,
    }],
  }
}
/* Apache ECharts 官方 Gauge：本年代平均分（不是榜单，是集中趋势） */
function gaugeOption() {
  const avg = rated.value.length
    ? rated.value.reduce((s, m) => s + Number(m.rating), 0) / rated.value.length : 0
  return {
    ...base,
    tooltip: { ...TIP, formatter: () => `本年代 ${rated.value.length} 部均分 ${avg.toFixed(1)}` },
    series: [{
      type: 'gauge', min: 0, max: 10, radius: '92%', center: ['50%', '58%'],
      startAngle: 210, endAngle: -30, splitNumber: 5,
      axisLine: { lineStyle: { width: 10, color: [[0.6, '#C4A460'], [0.8, '#A67C2E'], [1, '#A63030']] } },
      axisTick: { show: false }, splitLine: { length: 8, lineStyle: { color: '#FBF6E9', width: 1 } },
      axisLabel: { fontSize: 7, color: U.text2, distance: 8 },
      pointer: { width: 4, length: '62%', itemStyle: { color: '#8B4513' } },
      anchor: { show: true, size: 8, itemStyle: { color: '#8B4513' } },
      title: { show: true, offsetCenter: [0, '68%'], fontSize: 8, color: U.text2 },
      detail: { valueAnimation: true, offsetCenter: [0, '32%'], fontSize: 18, fontFamily: 'Georgia', color: '#8B4513',
        formatter: (v) => v.toFixed(1) },
      data: [{ value: Number(avg.toFixed(1)), name: '真实均分' }],
    }],
  }
}
/* Apache ECharts 官方 Boxplot：各类型评分分布（不是平均数条，是离散程度） */
function boxplotOption() {
  const rows = ratingBox.value
  return {
    ...base,
    tooltip: { trigger: 'item', ...TIP, formatter: (p) => {
      const d = p.data?.value || []
      return `${p.name}<br/>最低 ${d[0]} · 中位 ${d[2]} · 最高 ${d[4]}<br/>${rows.find((r) => r.name === p.name)?.n || 0} 部`
    } },
    grid: { left: 48, right: 12, top: 10, bottom: 22 },
    xAxis: { type: 'category', data: rows.map((r) => r.name), axisLabel: { fontSize: 8, color: U.text2, interval: 0, rotate: 24 }, axisTick: { show: false } },
    yAxis: { type: 'value', min: 0, max: 10, axisLabel: { fontSize: 8, color: U.text2 }, splitLine: { lineStyle: { color: 'rgba(107,78,46,0.08)' } } },
    series: [{ type: 'boxplot', data: rows.map((r) => ({ value: r.value, name: r.name })),
      itemStyle: { color: 'rgba(196,164,96,0.5)', borderColor: '#8B4513', borderWidth: 1.4 } }],
  }
}
function wordOption(topN = 24, sizeRange = [12, 34]) {
  const colors = PALETTE.slice(0, 6)
  return {
    ...base,
    tooltip: { ...TIP, formatter: (p) => {
      const m = byName.value.get(p.name)
      return m ? `<b>《${p.name}》</b><br/>${m.rating} 分 · ${(m.votes || 0).toLocaleString()} 票` : p.name
    } },
    series: [{
      type: 'wordCloud', shape: 'circle', gridSize: 5, sizeRange, rotationRange: [0, 0],
      left: 'center', top: 'center', width: '96%', height: '96%', drawOutOfBound: false,
      textStyle: { fontFamily: U.cn, fontWeight: 'bold', color: () => colors[Math.floor(Math.random() * colors.length)] },
      data: votesTop.value.slice(0, topN).map((m) => ({
        name: titleOf(m), value: Number(Math.max(1, (m.votes || 1) / 1000 * Number(m.rating || 6)).toFixed(1)),
      })),
    }],
  }
}
function yearScatterOption(compact = false) {
  return {
    ...base,
    grid: { left: compact ? 30 : 42, right: 12, top: compact ? 8 : 18, bottom: compact ? 22 : 30 },
    tooltip: { trigger: 'item', ...TIP, formatter: (p) => p.data?.item
      ? `<b>《${titleOf(p.data.item)}》</b><br/>${p.data.item.year || '—'} 年 · ${p.data.item.rating} 分<br/>${(p.data.item.votes || 0).toLocaleString()} 人看过`
      : `${p.data?.[0] || ''} 年均分 ${p.data?.[1] || ''}` },
    xAxis: { type: 'value', name: compact ? '' : '年份', nameTextStyle: { fontSize: 8, color: U.text2 },
      min: (yearCounts.value[0]?.[0] || 1930) - 2, max: (yearCounts.value.at(-1)?.[0] || 2026) + 2,
      axisLabel: { fontSize: 7, color: U.text2 }, splitLine: { show: false }, axisLine: { lineStyle: { color: U.grid } } },
    yAxis: { type: 'value', min: 0, max: 10, name: compact ? '' : '评分', nameTextStyle: { fontSize: 8, color: U.text2 },
      axisLabel: { fontSize: 7, color: U.text2 }, splitLine: { lineStyle: { color: 'rgba(107,78,46,0.09)' } } },
    series: [
      { type: 'line', data: yearAverages.value, smooth: true, symbol: 'none', lineStyle: { color: 'rgba(166,124,46,0.55)', width: 1.4, type: 'dashed' }, silent: true },
      { type: 'scatter', data: rated.value.map((m) => ({
          value: [Number(m.year || m.release_year), Number(m.rating)], item: m,
          symbolSize: Math.max(4, Math.min(12, Math.sqrt(Number(m.votes) || 1) / 4)),
          itemStyle: { color: 'rgba(166,48,48,0.72)', borderColor: '#FFFDF6', borderWidth: 1 },
        })) },
    ],
  }
}
function graphOption() {
  const nodes = genres.value.slice(0, 8).map((x) => ({ name: x.genre, value: x.count,
    symbolSize: 18 + Math.sqrt(x.count) * 3.4, itemStyle: { color: x.genre === ui?.eraGenre ? '#A63030' : '#C4A460' } }))
  return {
    ...base,
    tooltip: { trigger: 'item', ...TIP, formatter: (p) => p.dataType === 'edge'
      ? `${p.data.source} × ${p.data.target}<br/>同片出现 ${p.data.value} 部`
      : `${p.name}：${p.value} 部` },
    series: [{ type: 'graph', layout: 'circular', roam: true, draggable: true, center: ['50%', '48%'], radius: '68%',
      edgeSymbol: ['none', 'none'], label: { show: true, fontSize: 9, color: U.text },
      lineStyle: { color: 'source', opacity: 0.4, curveness: 0.18, width: 1.3 },
      emphasis: { focus: 'adjacency', lineStyle: { width: 3, opacity: 0.9 } },
      data: nodes, links: coOccurrences.value }],
  }
}
/* ---------- 八页 × 三辅图：全部复用 Apache ECharts 官方非柱状图表 ----------
   矩形树图/旭日/玫瑰/漏斗/仪表盘/箱线 + 散点/词云/关系网，八页组合不重样。
   数据一律本年代真片现算，避开只有 1—2 部的「逐年产量」与重复柱条。 */
const cards = computed(() => {
  const v = variant.value
  const map = {
    1: [
      { key: 'tree', kicker: 'GENRE MAP', title: '类型版图', option: treemapOption() },
      { key: 'gauge', kicker: 'AVERAGE', title: '真实均分', option: gaugeOption() },
      { key: 'years', kicker: 'YEAR × SCORE', title: '年份与评分', option: yearScatterOption(true) },
    ],
    2: [
      { key: 'rose', kicker: 'GENRES', title: '类型玫瑰', option: roseOption() },
      { key: 'sun', kicker: 'GENRE × DIRECTOR', title: '哪类片谁在拍', option: sunburstOption() },
      { key: 'words', kicker: 'TITLES', title: '被记住的片名', option: wordOption(16, [9, 22]) },
    ],
    3: [
      { key: 'box', kicker: 'SCORE SPREAD', title: '各类型评分分布', option: boxplotOption() },
      { key: 'gauge', kicker: 'AVERAGE', title: '真实均分', option: gaugeOption() },
      { key: 'tree', kicker: 'GENRE MAP', title: '类型版图', option: treemapOption() },
    ],
    4: [
      { key: 'funnel', kicker: 'SCORE GATE', title: '多少片过了 8 分', option: funnelOption() },
      { key: 'words', kicker: 'TITLES', title: '被记住的片名', option: wordOption(16, [9, 22]) },
      { key: 'rose', kicker: 'GENRES', title: '类型玫瑰', option: roseOption() },
    ],
    5: [
      { key: 'sun', kicker: 'GENRE × DIRECTOR', title: '哪类片谁在拍', option: sunburstOption() },
      { key: 'box', kicker: 'SCORE SPREAD', title: '各类型评分分布', option: boxplotOption() },
      { key: 'pairs', kicker: 'TOGETHER', title: '常一起出现', option: graphOption() },
    ],
    6: [
      { key: 'rose', kicker: 'GENRES', title: '类型玫瑰', option: roseOption() },
      { key: 'funnel', kicker: 'SCORE GATE', title: '多少片过了 8 分', option: funnelOption() },
      { key: 'tree', kicker: 'GENRE MAP', title: '类型版图', option: treemapOption() },
    ],
    7: [
      { key: 'box', kicker: 'SCORE SPREAD', title: '各类型评分分布', option: boxplotOption() },
      { key: 'words', kicker: 'TITLES', title: '被记住的片名', option: wordOption(16, [9, 22]) },
      { key: 'gauge', kicker: 'AVERAGE', title: '真实均分', option: gaugeOption() },
    ],
    8: [
      { key: 'tree', kicker: 'GENRE MAP', title: '类型版图', option: treemapOption() },
      { key: 'words', kicker: 'TITLES', title: '被记住的片名', option: wordOption(16, [9, 22]) },
      { key: 'funnel', kicker: 'SCORE GATE', title: '多少片过了 8 分', option: funnelOption() },
    ],
  }
  return map[v] || map[1]
})

const conclusion = computed(() => {
  const g = genres.value
  if (!rated.value.length) return '这一段的影片还在整理中。'
  switch (variant.value) {
    case 1: {
      const d = directorCounts.value[0]
      return d ? `${era.value.total} 部真实影片 · 最常出现：${d.name}（${d.value} 部）· 上方关系图可拖动` : '点关系图看类型与导演'
    }
    case 2: {
      const b = top.value[0]
      return g.length && b ? `${era.value.total} 部 · ${g[0].genre}最多（${g[0].count} 部）· 上方逐帧累加，看类型怎么攒起来` : '点扇区看类型'
    }
    case 3: {
      const b = top.value[0]
      return b ? `${era.value.total} 部 · 榜首《${titleOf(b)}》${Number(b.rating).toFixed(1)} 分 · 上方色带看类型此消彼长` : '高分影片正在整理'
    }
    case 4: {
      const b = votesTop.value[0]
      return b ? `${era.value.total} 部 · 最具人气：《${titleOf(b)}》${(b.votes || 0).toLocaleString()} 票 · ${Number(b.rating).toFixed(1)} 分` : '点雷达看类型画像'
    }
    case 5: {
      const p = coOccurrences.value[0]
      return p ? `${era.value.total} 部 · 最常一起出现：${p.source} × ${p.target}（${p.value} 部）· 关系图可拖拽` : '类型之间还没有足够线索'
    }
    case 6: {
      const byCount = g[0]
      const byRating = g.slice(0, 8).map((x) => ({ ...x, avg: genreAverages.value.get(x.genre)?.sum / (genreAverages.value.get(x.genre)?.n || 1) || 0 }))
        .sort((a, b) => b.avg - a.avg)[0]
      return byCount && byRating ? `${era.value.total} 部 · 产量最高：${byCount.genre}（${byCount.count} 部）· 上方看两年内类型怎么攒起来` : '类型数据正在整理'
    }
    case 7: {
      const y = yearCounts.value.reduce((a, b) => (b[1] > (a?.[1] || 0) ? b : a), null)
      return y ? `${era.value.total} 部 · ${y[0]} 年收录 ${y[1]} 部 · 上方看这年各类片有多少` : '年份数据正在整理'
    }
    case 8: {
      const b = votesTop.value[0]
      const stars = (movies.value[0]?.cast || []).slice(0, 2).join('、')
      return b ? `${era.value.total} 部 · 被提起最多：《${titleOf(b)}》· 点海报挑个角色聊聊${stars ? `，如${stars}` : ''}` : '角色卡片正在整理'
    }
    default: return ''
  }
})
</script>

<style scoped>
.erc { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.erc__head { flex: 0 0 auto; margin-bottom: 7px; }
.erc__kicker { font-family: 'Orbitron', sans-serif; font-size: 9.5px; letter-spacing: 2.4px; color: #9A8264; }
.erc__head h3 { margin: 3px 0 0; font-family: Georgia, 'Songti SC', serif; font-size: 20px; color: #2A1F14; }
/* 上半：原互动折页拆进来的年代特色效果（占约 62% 高）；下半：三张辅助小图 */
.erc__feature {
  flex: 1.62 1 0; min-height: 0; margin-bottom: 7px; padding: 8px 10px 6px;
  background: rgba(255, 253, 246, 0.82);
  border: 1px solid rgba(139, 115, 85, 0.28);
  border-radius: 3px;
}
/* ECharts 官方 small multiples：三张辅图并排，统一由父容器缩放 */
.erc__grid {
  flex: 1 1 0; min-height: 0;
  display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); grid-template-rows: 1fr;
  gap: 7px;
}
.erc__note { flex: 0 0 auto; margin: 7px 0 0; padding-top: 6px; border-top: 1px solid rgba(107, 78, 46, 0.2); font-size: 10.5px; line-height: 1.5; color: #8A7355; }
</style>

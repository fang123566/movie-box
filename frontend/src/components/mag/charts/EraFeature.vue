<template>
  <!--
    年代卷 · 特色效果：把原来「互动折页」的五个效果拆进各年代页，
    每个效果只用本年代真实影片现算，不再是全库浮层。
      network 关系网络 / race 类型竞赛 / stream 类型流图 /
      radar 类型画像 / roles 角色同行（点卡片开全局角色抽屉）
    效果形态借鉴开源 Demo（ECharts graph / bar race / stacked area / radar），
    数值全部来自年代检索结果，没有硬编码、没有随机波形。
  -->
  <section class="ef">
    <header class="ef__head">
      <span class="ef__kicker">{{ meta.kicker }}</span>
      <b>{{ meta.title }}</b>
      <span class="ef__hint">{{ meta.hint }}</span>
    </header>
    <!-- 关系网络复用 Sigma.js + graphology + ForceAtlas2（展厅同款成熟开源方案） -->
    <EraNetwork v-if="kind === 'network'" :era="props.era" class="ef__chart" />
    <div v-else-if="kind === 'roles'" class="ef__roles">
      <button
        v-for="c in roleCards"
        :key="c.id"
        type="button"
        class="ef__role"
        :title="`和《${c.title}》里的角色聊聊`"
        @click="openRole(c)"
      >
        <span class="ef__poster" :style="c.style" />
        <span class="ef__rolemeta"><b>{{ c.title }}</b><em>{{ c.actors }}</em></span>
      </button>
    </div>
    <div v-else ref="el" class="ef__chart" />
  </section>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useChart, U } from '../../screen/useChart'
import EraNetwork from './EraNetwork.vue'
import { characterChat } from '../../../composables/useCharacterChat'

const props = defineProps({
  kind: { type: String, required: true },
  era: { type: Object, required: true },
})

const META = {
  network: { kicker: 'CONNECTIONS', title: '类型与导演，怎么连在一起', hint: '拖动节点、悬停看关联' },
  race: { kicker: 'RANKING SHIFT', title: '越往后，哪类片攒得越多', hint: '每过一年，把新片加进来' },
  stream: { kicker: 'GENRE FLOW', title: '类型片数随年份此消彼长', hint: '色带越宽，那一年这类片越多' },
  radar: { kicker: 'GENRE PROFILE', title: '一个类型的性格，不止看评分', hint: '五个维度，同一批类型' },
  roles: { kicker: 'ROLE COMPANION', title: '这段时间，和谁同行', hint: '点一张海报，挑个角色聊聊' },
}
const meta = computed(() => {
  const m = META[props.kind] || META.network
  // 单一年份没有"此消彼长"可画，类型流图退化为该年类型排行
  if (props.kind === 'stream' && years.value.length < 2) {
    return { ...m, title: '这一年，类型各占多少', hint: '条越长，那类片越多' }
  }
  return m
})

const PALETTE = ['#A63030', '#C4A460', '#8B7355', '#0F766E', '#4A7FB5', '#B45309', '#6D28D9', '#7D6B52']
const movies = computed(() => props.era?.movies || [])
const rated = computed(() => movies.value.filter((m) => Number(m.rating) > 0))
const genres = computed(() => props.era?.genres || [])
const years = computed(() => [...new Set(rated.value
  .map((m) => Number(m.year || m.release_year))
  .filter((y) => y >= 1900 && y <= 2030))].sort((a, b) => a - b))

const TIP = {
  backgroundColor: '#FFFDF6', borderColor: 'rgba(107,78,46,0.45)', borderWidth: 1,
  textStyle: { color: U.text, fontSize: 10 },
}
const base = { backgroundColor: 'transparent', textStyle: { fontFamily: U.cn } }

/* 关系网络已交给 EraNetwork.vue（Sigma.js + graphology + ForceAtlas2），
   不再用 ECharts graph force —— 少量 1 部片导演会把节点挤成一条线、标签重叠。 */

/* ---------- 2. 类型竞赛：截至该年的累计片数排名（ECharts bar race） ----------
   单一年份每类常常只有 1 部，读不出差异；改为从年代起点逐帧累加，
   每帧展示「到这一年为止」的本年代真实影片累计，条长随年份增长。 */
function rankData(year) {
  const m = new Map()
  for (const mv of rated.value) {
    const y = Number(mv.year || mv.release_year)
    if (!y || y > year) continue
    for (const g of (mv.genres_zh || []).slice(0, 3)) m.set(g, (m.get(g) || 0) + 1)
  }
  return [...m.entries()]
    .map(([name, value]) => ({
      name, value, itemStyle: { color: PALETTE[genres.value.findIndex((g) => g.genre === name) % PALETTE.length] },
    }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 8)          // 只留前 8 类，避免十几根短条挤在书页上
    .sort((a, b) => a.value - b.value)
}
function raceMax(rows) { return Math.max(4, Math.ceil(((rows.at(-1)?.value || 0) + 1) * 1.15)) }
function raceOption() {
  const ys = years.value
  const first = ys.length ? rankData(ys[0]) : []
  return {
    ...base,
    grid: { left: 84, right: 46, top: 12, bottom: 22 },
    tooltip: { trigger: 'item', ...TIP, formatter: (p) => `到 ${raceYear.value || years.value[0]} 年<br/><b>${p.name}</b>：${p.value} 部` },
    xAxis: { type: 'value', max: raceMax(first), axisLabel: { show: false }, splitLine: { lineStyle: { color: 'rgba(107,78,46,0.08)' } } },
    yAxis: { type: 'category', axisLabel: { fontSize: 9, color: U.text2 }, axisTick: { show: false }, axisLine: { show: false } },
    graphic: [{ type: 'text', right: 16, top: 8, style: { text: '', font: '700 34px Georgia', fill: 'rgba(166,48,48,0.22)' } }],
    animationDuration: 300, animationDurationUpdate: 600, animationEasingUpdate: 'linear',
    series: [{ type: 'bar', data: first, barWidth: '58%',
      label: { show: true, position: 'right', fontSize: 9, color: U.text2 } }],
  }
}

/* ---------- 3. 类型流图：本年代按年份的类型堆叠面积 ---------- */
function streamOption() {
  const ys = years.value
  const top = genres.value.slice(0, 6).map((g) => g.genre)
  // 仅一年时面积图没有跨度、会画成空白；改用同一批真实影片的类型排行
  if (ys.length < 2) {
    const rows = top.slice(0, 8).map((g, i) => ({
      name: g,
      value: rated.value.filter((m) => (m.genres_zh || []).includes(g)).length,
      itemStyle: { color: PALETTE[i % PALETTE.length] },
    })).sort((a, b) => a.value - b.value)
    return {
      ...base,
      grid: { left: 8, right: 30, top: 16, bottom: 12, containLabel: true },
      tooltip: { trigger: 'item', ...TIP, formatter: (p) => `${ys[0] || ''} 年<br/><b>${p.name}</b>：${p.value} 部` },
      xAxis: { type: 'value', minInterval: 1, axisLabel: { fontSize: 8, color: U.text2 },
        splitLine: { lineStyle: { color: 'rgba(107,78,46,0.09)' } } },
      yAxis: { type: 'category', data: rows.map((r) => r.name), axisTick: { show: false },
        axisLine: { show: false }, axisLabel: { fontSize: 9, color: U.text2 } },
      series: [{ type: 'bar', data: rows, barWidth: '55%',
        label: { show: true, position: 'right', fontSize: 9, color: U.text2 } }],
    }
  }
  const series = top.map((g, i) => ({
    name: g, type: 'line', stack: 'total', smooth: 0.32, symbol: 'none',
    lineStyle: { width: 0 }, areaStyle: { color: PALETTE[i % PALETTE.length], opacity: 0.85 },
    emphasis: { focus: 'series' },
    data: ys.map((y) => rated.value.filter((m) =>
      Number(m.year || m.release_year) === y && (m.genres_zh || []).includes(g)).length),
  }))
  return {
    ...base, color: PALETTE,
    tooltip: { trigger: 'axis', ...TIP, order: 'valueDesc',
      formatter: (ps) => !ps?.length ? '' : `<b>${ps[0].axisValue} 年</b><br/>` +
        ps.filter((p) => p.value > 0).map((p) => `${p.seriesName} ${p.value} 部`).join('<br/>') },
    legend: { data: top, bottom: 0, textStyle: { fontSize: 8, color: U.text2 }, itemWidth: 9, itemHeight: 7 },
    grid: { left: 8, right: 12, top: 16, bottom: 34, containLabel: true },
    xAxis: { type: 'category', boundaryGap: false, data: ys.map(String), axisTick: { show: false },
      axisLine: { lineStyle: { color: '#8B7355' } }, axisLabel: { fontSize: 8, color: U.text2 } },
    yAxis: { type: 'value', minInterval: 1, axisLabel: { fontSize: 8, color: U.text2 },
      splitLine: { lineStyle: { color: 'rgba(107,78,46,0.09)' } } },
    series,
  }
}

/* ---------- 4. 多维雷达：本年代各类型在五个真实维度上的画像 ---------- */
function radarOption() {
  const top = genres.value.slice(0, 6)
  const DIM = ['movies', 'avg_rating', 'votes', 'hit_rate', 'runtime']
  const LABEL = { movies: '产量', avg_rating: '均分', votes: '人气', hit_rate: '高分率', runtime: '片长' }
  const prof = top.map((g) => {
    const ms = rated.value.filter((m) => (m.genres_zh || []).includes(g.genre))
    const votes = ms.map((m) => Number(m.votes) || 0)
    const runtimes = ms.map((m) => Number(m.runtime)).filter((x) => x > 30)
    return {
      name: g.genre,
      raw: {
        movies: ms.length,
        avg_rating: ms.length ? ms.reduce((s, m) => s + Number(m.rating), 0) / ms.length : 0,
        votes: votes.reduce((a, b) => a + b, 0),
        hit_rate: ms.length ? ms.filter((m) => Number(m.rating) >= 8).length / ms.length : 0,
        runtime: runtimes.length ? runtimes.reduce((a, b) => a + b, 0) / runtimes.length : 0,
      },
    }
  })
  const max = {}
  for (const k of DIM) max[k] = Math.max(0.0001, ...prof.map((p) => Math.abs(p.raw[k] || 0)))
  return {
    ...base,
    tooltip: { trigger: 'item', ...TIP, formatter: (p) => {
      const q = prof.find((x) => x.name === p.name)
      if (!q) return ''
      return `<b>${q.name}</b><br/>${DIM.map((k) => `${LABEL[k]} ${k === 'hit_rate' ? (q.raw[k] * 100).toFixed(0) + '%' : k === 'votes' ? Math.round(q.raw[k]).toLocaleString() : Number(q.raw[k]).toFixed(k === 'avg_rating' ? 1 : 0)}`).join('<br/>')}`
    } },
    legend: { data: prof.map((p) => p.name), bottom: 0, textStyle: { fontSize: 8, color: U.text2 }, itemWidth: 9, itemHeight: 7 },
    radar: {
      indicator: DIM.map((k) => ({ name: LABEL[k], max: 100 })),
      radius: '58%', center: ['50%', '45%'], shape: 'polygon', splitNumber: 4,
      axisName: { fontSize: 9, color: U.text2 },
      splitLine: { lineStyle: { color: 'rgba(154,96,40,.2)' } },
      splitArea: { areaStyle: { color: ['rgba(255,255,255,.4)', 'rgba(166,124,46,.05)'] } },
      axisLine: { lineStyle: { color: 'rgba(154,96,40,.3)' } },
    },
    series: [{ type: 'radar', data: prof.map((p, i) => ({
      name: p.name, value: DIM.map((k) => Math.round(Math.abs(p.raw[k] || 0) / max[k] * 100)),
      lineStyle: { width: 1.8, color: PALETTE[i % PALETTE.length] },
      itemStyle: { color: PALETTE[i % PALETTE.length] },
      areaStyle: { color: PALETTE[i % PALETTE.length], opacity: 0.06 },
    })) }],
  }
}

const option = computed(() => {
  if (props.kind === 'network') return null // 由 EraNetwork 组件独立渲染 Sigma
  if (props.kind === 'race') return raceOption()
  if (props.kind === 'stream') return streamOption()
  if (props.kind === 'radar') return radarOption()
  return null
})

/* 点击类型竞赛里的类型条 → 交给年代页的筛选状态 */
const uiEraGenre = ref(null)
watch(uiEraGenre, (g) => { if (g) window.dispatchEvent(new CustomEvent('era-genre', { detail: g })) })

const { el, set, chart } = useChart(() => option.value || { backgroundColor: 'transparent' }, {
  onUpdate(c) {
    // 类型竞赛的点击：把这一年排到榜首的类型交给上层筛选
    c.off('click')
    c.on('click', (p) => {
      if (props.kind === 'race' && p.name) uiEraGenre.value = p.name
    })
  },
})
watch(() => props.kind, () => { stopRace(); if (option.value) set(option.value) })
watch(option, (o) => { if (o) set(o); if (props.kind === 'race') startRace() })

/* ---------- 角色同行：本年代真实影片的演员，点卡片开抽屉 ---------- */
function titleOf(m) { return m?.title_zh || m?.title || m?.title_en || '未命名' }
const roleCards = computed(() => [...rated.value]
  .sort((a, b) => (b.votes || 0) - (a.votes || 0)).slice(0, 8)
  .map((m) => ({
    id: m.movie_id, title: titleOf(m),
    actors: (m.cast || []).slice(0, 3).join(' · ') || '演员信息整理中',
    style: m.poster_url ? { backgroundImage: `url(${m.poster_url})` } : {},
  })))
function openRole(c) { characterChat.open(c.id) }

/* 类型竞赛的定时器：书页里只在本年代可见时跑，卸载即清理 */
let raceTimer = null
let raceIdx = 0
const raceYear = ref(null)
function startRace() {
  stopRace()
  const ys = years.value
  if (props.kind !== 'race' || ys.length < 2) return
  raceIdx = 0
  raceYear.value = ys[0]
  raceTimer = setInterval(() => {
    raceIdx = (raceIdx + 1) % ys.length
    const c = chart()
    if (!c) return
    const y = ys[raceIdx]
    const rows = rankData(y)
    raceYear.value = y
    c.setOption({
      xAxis: { max: raceMax(rows) },
      yAxis: { data: rows.map((r) => r.name) },
      series: [{ data: rows }],
      graphic: [{ style: { text: String(y) } }],
    })
  }, 1700)
}
function stopRace() { if (raceTimer) { clearInterval(raceTimer); raceTimer = null } }
onMounted(() => { if (props.kind === 'race') startRace() })
onBeforeUnmount(stopRace)
</script>

<style scoped>
.ef { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.ef__head { flex: 0 0 auto; display: flex; align-items: baseline; gap: 8px; margin-bottom: 4px; }
.ef__kicker { font-family: 'Orbitron', sans-serif; font-size: 8.5px; letter-spacing: 1.6px; color: #A69072; }
.ef__head b { font-family: Georgia, 'Songti SC', serif; font-size: 14.5px; font-weight: 600; color: #5C4A36; }
.ef__hint { margin-left: auto; font-size: 9.5px; color: #A69072; }
.ef__chart { flex: 1 1 auto; min-height: 0; width: 100%; }
.ef__roles { flex: 1 1 auto; min-height: 0; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
.ef__role {
  display: flex; flex-direction: column; min-width: 0; padding: 0;
  border: 1px solid rgba(139,115,85,0.28); border-radius: 3px; background: rgba(255,253,246,0.7);
  cursor: pointer; text-align: left; overflow: hidden; transition: border-color 0.18s ease, transform 0.18s ease;
}
.ef__role:hover { border-color: #A63030; transform: translateY(-2px); }
.ef__poster { display: block; width: 100%; height: 66px; background-color: #E4D7BC; background-size: cover; background-position: center; }
.ef__rolemeta { display: flex; flex-direction: column; gap: 2px; padding: 5px 6px; min-width: 0; }
.ef__rolemeta b { font-size: 10.5px; color: #3E3020; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ef__rolemeta em { font-style: normal; font-size: 9.5px; color: #9A8264; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>

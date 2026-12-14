<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import * as echarts from 'echarts'
import { api } from '../api'

const sources = [
  { name: 'TMDB', detail: '影片资料', mark: 'T' },
  { name: 'IMDb', detail: '评分数据', mark: 'I' },
  { name: 'Wikidata', detail: '知识图谱', mark: 'W' },
  { name: 'Wikipedia', detail: '影片百科', mark: '百科' },
  { name: 'Kaggle', detail: '公开影评集', mark: 'K' },
]

const chartTheme = {
  text: '#3b342c',
  muted: '#7a7060',
  grid: 'rgba(107, 79, 58, .14)',
  brown: '#8b4513',
  orange: '#d2691e',
}

const screenRoot = ref(null)
const genreChartEl = ref(null)
const decadeChartEl = ref(null)
const sentimentChartEl = ref(null)
const ratingChartEl = ref(null)
const matrixChartEl = ref(null)
const data = ref(null)
const loading = ref(true)
const error = ref('')
const fullscreenError = ref('')
const isFullscreen = ref(false)
const clock = ref('')
const lastUpdated = ref('')

let genreChart
let decadeChart
let sentimentChart
let ratingChart
let matrixChart
let clockTimer

const movieTotal = computed(() => data.value?.movies?.meta?.total ?? 0)
const reviewTotal = computed(() => data.value?.reviews?.meta?.total ?? 0)
const totalDocuments = computed(() => movieTotal.value + reviewTotal.value)
const sentimentTotal = computed(() => data.value?.sentiment?.total ?? 0)
const genres = computed(() => {
  const facets = data.value?.movies?.facets || []
  return facets.find((facet) => facet.field === 'genres')?.buckets || []
})
const decades = computed(() => data.value?.trends?.buckets || [])
const sentimentBuckets = computed(() => data.value?.sentiment?.buckets || [])
const genreRatings = computed(() => data.value?.sentiment?.by_genre || [])
const ratings = computed(() => {
  const facets = data.value?.movies?.facets || []
  return facets.find((facet) => facet.field === 'rating')?.buckets || []
})
const matrixRows = computed(() => data.value?.matrix?.rows || [])
const leadingGenre = computed(() => genres.value[0] || null)
const highestRatedGenre = computed(() =>
  [...genreRatings.value]
    .filter((item) => item.avg_rating !== null && item.avg_rating !== undefined)
    .sort((a, b) => b.avg_rating - a.avg_rating)[0] || null,
)
const leadingDecade = computed(() =>
  [...decades.value]
    .filter((item) => item.movies > 0)
    .sort((a, b) => b.movies - a.movies)[0] || null,
)
const leadingRating = computed(() =>
  [...ratings.value].sort((a, b) => b.count - a.count)[0] || null,
)
const leadingMatrixCell = computed(() => {
  let peak = null
  for (const row of matrixRows.value) {
    for (const cell of row.cells || []) {
      if (!peak || cell.movies > peak.movies) peak = { ...cell, genre: row.genre }
    }
  }
  return peak
})
const leadingDecadeShare = computed(() =>
  leadingDecade.value && movieTotal.value
    ? `${((leadingDecade.value.movies / movieTotal.value) * 100).toFixed(1)}%`
    : '—',
)
const periodLabel = computed(() => {
  const years = decades.value.filter((item) => item.movies > 0).map((item) => item.decade)
  return years.length ? `${Math.min(...years)}—${Math.max(...years)} 年代` : '—'
})
const positiveRatio = computed(() => {
  const positive = sentimentBuckets.value.find((item) => item.key === 'positive')?.count || 0
  return sentimentTotal.value ? `${((positive / sentimentTotal.value) * 100).toFixed(1)}%` : '—'
})
const formatCount = (value) => Number(value || 0).toLocaleString('zh-CN')

function tickClock() {
  clock.value = new Date().toLocaleString('zh-CN', { hour12: false })
}

function ensureCharts() {
  if (!genreChart && genreChartEl.value) genreChart = echarts.init(genreChartEl.value)
  if (!decadeChart && decadeChartEl.value) decadeChart = echarts.init(decadeChartEl.value)
  if (!sentimentChart && sentimentChartEl.value) sentimentChart = echarts.init(sentimentChartEl.value)
  if (!ratingChart && ratingChartEl.value) ratingChart = echarts.init(ratingChartEl.value)
  if (!matrixChart && matrixChartEl.value) matrixChart = echarts.init(matrixChartEl.value)
}

function renderCharts() {
  if (!data.value) return
  ensureCharts()

  const topGenres = genres.value.slice(0, 8)
  genreChart?.setOption({
    animationDuration: 700,
    grid: { top: 8, right: 22, bottom: 8, left: 8, containLabel: true },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    xAxis: {
      type: 'value',
      axisLabel: { color: chartTheme.muted, fontSize: 10 },
      splitLine: { lineStyle: { color: chartTheme.grid } },
      axisLine: { show: false },
    },
    yAxis: {
      type: 'category',
      inverse: true,
      data: topGenres.map((item) => item.key),
      axisLabel: { color: chartTheme.text, fontSize: 11 },
      axisLine: { show: false },
      axisTick: { show: false },
    },
    series: [{
      type: 'bar',
      data: topGenres.map((item) => item.count),
      barMaxWidth: 13,
      itemStyle: {
        borderRadius: [0, 5, 5, 0],
        color: new echarts.graphic.LinearGradient(0, 0, 1, 0, [
          { offset: 0, color: chartTheme.brown },
          { offset: 1, color: chartTheme.orange },
        ]),
      },
      label: { show: true, position: 'right', color: chartTheme.muted, fontSize: 10 },
    }],
  }, true)

  decadeChart?.setOption({
    animationDuration: 700,
    grid: { top: 20, right: 14, bottom: 24, left: 30 },
    tooltip: {
      trigger: 'axis',
      formatter: (items) => `${items[0].axisValue}<br/>收录影片：${formatCount(items[0].value)} 部`,
    },
    xAxis: {
      type: 'category',
      data: decades.value.map((item) => `${item.decade}s`),
      axisLabel: { color: chartTheme.muted, fontSize: 9 },
      axisLine: { lineStyle: { color: chartTheme.grid } },
      axisTick: { show: false },
    },
    yAxis: {
      type: 'value',
      axisLabel: { color: chartTheme.muted, fontSize: 9 },
      splitLine: { lineStyle: { color: chartTheme.grid } },
    },
    series: [{
      type: 'line',
      data: decades.value.map((item) => item.movies),
      smooth: true,
      symbol: 'circle',
      symbolSize: 6,
      lineStyle: { width: 3, color: chartTheme.orange },
      itemStyle: { color: chartTheme.brown, borderColor: '#fff', borderWidth: 2 },
      areaStyle: {
        color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
          { offset: 0, color: 'rgba(210, 105, 30, .3)' },
          { offset: 1, color: 'rgba(210, 105, 30, .01)' },
        ]),
      },
    }],
  }, true)

  ratingChart?.setOption({
    animationDuration: 700,
    grid: { top: 17, right: 12, bottom: 28, left: 28 },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    xAxis: {
      type: 'category',
      data: ratings.value.map((item) => item.key),
      axisLabel: { color: chartTheme.muted, fontSize: 9, interval: 0 },
      axisLine: { lineStyle: { color: chartTheme.grid } },
      axisTick: { show: false },
    },
    yAxis: {
      type: 'value',
      axisLabel: { color: chartTheme.muted, fontSize: 9 },
      splitLine: { lineStyle: { color: chartTheme.grid } },
    },
    series: [{
      type: 'bar',
      data: ratings.value.map((item) => item.count),
      barMaxWidth: 24,
      itemStyle: {
        borderRadius: [4, 4, 0, 0],
        color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
          { offset: 0, color: chartTheme.orange },
          { offset: 1, color: chartTheme.brown },
        ]),
      },
      label: { show: true, position: 'top', color: chartTheme.text, fontSize: 9 },
    }],
  }, true)

  const matrixDecades = data.value.matrix?.decades || []
  const matrixGenres = matrixRows.value.slice(0, 7).reverse()
  const matrixCells = matrixGenres.flatMap((row, y) => (row.cells || []).flatMap((cell) => {
    const x = matrixDecades.indexOf(cell.decade)
    return x < 0 ? [] : [[x, y, cell.movies]]
  }))
  const heatMax = Math.max(1, ...matrixCells.map((cell) => cell[2]))
  matrixChart?.setOption({
    animationDuration: 650,
    grid: { top: 8, right: 8, bottom: 22, left: 55 },
    tooltip: {
      position: 'top',
      formatter: (item) => {
        const [x, y, count] = item.data
        return `${matrixGenres[y]?.genre || '影片'} · ${matrixDecades[x]} 年代<br/>收录 ${formatCount(count)} 部`
      },
    },
    xAxis: {
      type: 'category',
      data: matrixDecades.map((year) => `${year}s`),
      splitArea: { show: true, areaStyle: { color: ['rgba(107, 79, 58, .035)', 'rgba(107, 79, 58, .015)'] } },
      axisLabel: { color: chartTheme.muted, fontSize: 9 },
      axisLine: { lineStyle: { color: chartTheme.grid } },
      axisTick: { show: false },
    },
    yAxis: {
      type: 'category',
      data: matrixGenres.map((row) => row.genre),
      splitArea: { show: true, areaStyle: { color: ['rgba(107, 79, 58, .025)', 'rgba(107, 79, 58, .01)'] } },
      axisLabel: { color: chartTheme.muted, fontSize: 9 },
      axisLine: { show: false },
      axisTick: { show: false },
    },
    visualMap: {
      show: false,
      min: 0,
      max: heatMax,
      inRange: { color: ['#f5eee4', '#e6d3b8', '#d69c64', '#b56a36', '#6b4f3a'] },
    },
    series: [{
      type: 'heatmap',
      data: matrixCells,
      itemStyle: { borderColor: '#fff', borderWidth: 2, borderRadius: 2 },
      emphasis: { itemStyle: { shadowBlur: 9, shadowColor: 'rgba(139, 69, 19, .25)' } },
    }],
  }, true)

  const sentimentNames = { positive: '好评', neutral: '中评', negative: '差评' }
  const sentimentColors = { positive: '#b5502f', neutral: '#9a9186', negative: '#5f7a61' }
  sentimentChart?.setOption({
    animationDuration: 700,
    tooltip: {
      trigger: 'item',
      formatter: (item) => `${sentimentNames[item.name] || item.name}<br/>${formatCount(item.value)} 条 · ${item.percent}%`,
    },
    series: [{
      type: 'pie',
      radius: ['55%', '78%'],
      center: ['50%', '48%'],
      avoidLabelOverlap: true,
      label: { show: false },
      itemStyle: { borderColor: '#fff', borderWidth: 3 },
      data: sentimentBuckets.value.map((item) => ({
        name: item.key,
        value: item.count,
        itemStyle: { color: sentimentColors[item.key] || chartTheme.muted },
      })),
    }],
  }, true)
}

async function loadData() {
  loading.value = true
  error.value = ''
  try {
    const [movies, reviews, trends, sentiment, matrix] = await Promise.all([
      api.searchMovies({ size: 1, with_facets: true }),
      api.searchReviews({ size: 1, with_facets: false }),
      api.trends(),
      api.sentimentStats(),
      api.matrix(),
    ])
    data.value = { movies, reviews, trends, sentiment, matrix }
    lastUpdated.value = new Date().toLocaleString('zh-CN', { hour12: false })
    await nextTick()
    renderCharts()
  } catch (e) {
    error.value = e?.message || '无法读取 Elasticsearch 数据'
  } finally {
    loading.value = false
  }
}

async function toggleFullscreen() {
  fullscreenError.value = ''
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen()
    } else {
      await screenRoot.value?.requestFullscreen()
    }
  } catch (e) {
    fullscreenError.value = e?.message || '当前浏览器无法切换全屏'
  }
}

function syncFullscreen() {
  isFullscreen.value = Boolean(document.fullscreenElement)
}

function resizeCharts() {
  genreChart?.resize()
  decadeChart?.resize()
  sentimentChart?.resize()
  ratingChart?.resize()
  matrixChart?.resize()
}

function disposeCharts() {
  genreChart?.dispose()
  decadeChart?.dispose()
  sentimentChart?.dispose()
  ratingChart?.dispose()
  matrixChart?.dispose()
}

onMounted(() => {
  tickClock()
  clockTimer = window.setInterval(tickClock, 30_000)
  window.addEventListener('resize', resizeCharts)
  document.addEventListener('fullscreenchange', syncFullscreen)
  loadData()
})

onBeforeUnmount(() => {
  window.clearInterval(clockTimer)
  window.removeEventListener('resize', resizeCharts)
  document.removeEventListener('fullscreenchange', syncFullscreen)
  disposeCharts()
})
</script>

<template>
  <main ref="screenRoot" class="bigdata-screen">
    <header class="bigdata-header">
      <div class="bigdata-title">
        <p>MOVIE BOX · DATA VISUALIZATION</p>
        <h1>电影大数据采集可视化</h1>
      </div>
      <div class="header-tools">
        <span class="live-state"><i />实时索引</span>
        <time>{{ clock }}</time>
        <button type="button" class="screen-btn" @click="loadData" :disabled="loading">
          {{ loading ? '读取中…' : '刷新数据' }}
        </button>
        <button type="button" class="screen-btn screen-btn--bright" @click="toggleFullscreen">
          {{ isFullscreen ? '退出全屏' : '全屏展示' }}
        </button>
      </div>
    </header>

    <div v-if="error" class="screen-error" role="alert">
      <span>数据读取失败：{{ error }}</span>
      <button type="button" @click="loadData">重试</button>
    </div>
    <p v-if="fullscreenError" class="screen-error" role="status">{{ fullscreenError }}</p>

    <section class="metric-row" aria-label="实时数据总量">
      <router-link class="metric-card metric-card--total metric-card--link" :to="{ name: 'bigdata-detail', params: { section: 'overview' } }">
        <span class="metric-label">影片与影评 · 当前索引总量</span>
        <strong>{{ data ? formatCount(totalDocuments) : '—' }}</strong>
        <small>条真实文档</small>
      </router-link>
      <router-link class="metric-card metric-card--link" :to="{ name: 'bigdata-detail', params: { section: 'decade' } }">
        <span class="metric-label">电影文档</span>
        <strong>{{ data ? formatCount(movieTotal) : '—' }}</strong>
        <small>部影片</small>
      </router-link>
      <router-link class="metric-card metric-card--link" :to="{ name: 'bigdata-detail', params: { section: 'sentiment' } }">
        <span class="metric-label">影评文档</span>
        <strong>{{ data ? formatCount(reviewTotal) : '—' }}</strong>
        <small>条真实影评</small>
      </router-link>
      <router-link class="metric-card metric-card--link" :to="{ name: 'bigdata-detail', params: { section: 'sources' } }">
        <span class="metric-label">开放数据来源</span>
        <strong>{{ sources.length }}</strong>
        <small>TMDB · IMDb · Wikidata 等</small>
      </router-link>
    </section>

    <p v-if="data && leadingDecade && leadingGenre" class="insight-strip">
      <strong>当前数据特征</strong>
      <span>
        {{ leadingDecade?.decade }} 年代影片占 {{ leadingDecadeShare }}，
        {{ leadingGenre?.key }}类影片数量最多，好评占比 {{ positiveRatio }}。
        这些特征可能与数据源和收录范围有关，仅描述当前索引样本。
      </span>
    </p>

    <section class="dashboard-grid">
      <div class="dashboard-column">
        <article class="data-panel">
          <header class="panel-heading">
            <div><i class="panel-mark" />影片类型分布</div>
            <router-link class="panel-open" :to="{ name: 'bigdata-detail', params: { section: 'genre' } }">查看详情 →</router-link>
          </header>
          <div ref="genreChartEl" class="panel-chart panel-chart--insight" role="img" aria-label="影片类型分布图表" />
          <p v-if="leadingGenre" class="panel-insight">
            <strong>数据特征</strong>
            {{ leadingGenre.key }}类影片最多，共 {{ formatCount(leadingGenre.count) }} 部。
            <span v-if="highestRatedGenre">
              {{ highestRatedGenre.genre }}类平均评分最高，为 {{ highestRatedGenre.avg_rating.toFixed(2) }}。
            </span>
            类型标签可重叠，数量不等于独立影片数。
          </p>
          <p v-if="!data && loading" class="chart-state">正在读取类型统计…</p>
        </article>
        <article class="data-panel">
          <header class="panel-heading">
            <div><i class="panel-mark" />影片年代分布</div>
            <router-link class="panel-open" :to="{ name: 'bigdata-detail', params: { section: 'decade' } }">查看详情 →</router-link>
          </header>
          <div ref="decadeChartEl" class="panel-chart panel-chart--short panel-chart--insight" role="img" aria-label="影片年代分布图表" />
          <p v-if="leadingDecade" class="panel-insight">
            <strong>数据特征</strong>
            {{ leadingDecade.decade }} 年代占 {{ leadingDecadeShare }}。
            近年影片可能收录更完整；年代数量不能直接代表历史产量或热度。
          </p>
        </article>
      </div>

      <div class="dashboard-column dashboard-column--center">
        <article class="data-panel flow-panel">
        <header class="panel-heading">
          <div><i class="panel-mark" />多源数据汇聚链路</div>
          <router-link class="panel-open" :to="{ name: 'bigdata-detail', params: { section: 'sources' } }">模拟采集演示 →</router-link>
        </header>

        <div class="source-grid" aria-label="公开数据来源">
          <div v-for="source in sources" :key="source.name" class="source-node">
            <b>{{ source.mark }}</b>
            <span>{{ source.name }}</span>
            <small>{{ source.detail }}</small>
          </div>
        </div>

        <div class="flow-beam" aria-hidden="true"><i /><i /><i /><i /><i /></div>

        <div class="index-core">
          <div class="core-orbit core-orbit--outer" />
          <div class="core-orbit core-orbit--inner" />
          <div class="core-content">
            <span class="core-kicker">ELASTICSEARCH · LIVE INDEX</span>
            <strong>{{ data ? formatCount(totalDocuments) : '—' }}</strong>
            <span class="core-caption">电影与影评索引文档</span>
            <div class="core-split">
              <span>影片 <b>{{ data ? formatCount(movieTotal) : '—' }}</b></span>
              <i />
              <span>影评 <b>{{ data ? formatCount(reviewTotal) : '—' }}</b></span>
            </div>
          </div>
        </div>

        <div class="flow-beam flow-beam--reverse" aria-hidden="true"><i /><i /><i /></div>

        <div class="output-row" aria-label="数据应用">
          <span><b>01</b> 混合检索</span>
          <span><b>02</b> 口碑分析</span>
          <span><b>03</b> 可视化发现</span>
        </div>
        <p class="flow-note">数据量取自当前运行中的 Elasticsearch 检索结果；不使用模拟计数</p>
        </article>

        <article class="data-panel matrix-panel">
          <header class="panel-heading">
            <div><i class="panel-mark" />类型 × 年代影片数量</div>
            <router-link class="panel-open" :to="{ name: 'bigdata-detail', params: { section: 'matrix' } }">查看详情 →</router-link>
          </header>
          <div ref="matrixChartEl" class="panel-chart panel-chart--matrix panel-chart--insight" role="img" aria-label="类型与年代影片数量热力图" />
          <p v-if="leadingMatrixCell" class="panel-insight">
            <strong>数据特征</strong>
            {{ leadingMatrixCell.genre }} × {{ leadingMatrixCell.decade }} 年代收录最多
           （{{ formatCount(leadingMatrixCell.movies) }} 部）；颜色表示数量，不是评分高低。
          </p>
        </article>
      </div>

      <div class="dashboard-column">
        <article class="data-panel sentiment-panel">
          <header class="panel-heading">
            <div><i class="panel-mark" />影评情感分析</div>
            <router-link class="panel-open" :to="{ name: 'bigdata-detail', params: { section: 'sentiment' } }">查看详情 →</router-link>
          </header>
          <div class="sentiment-chart-wrap">
            <div ref="sentimentChartEl" class="panel-chart panel-chart--donut" role="img" aria-label="影评情感分布图表" />
            <div class="sentiment-center">
              <strong>{{ positiveRatio }}</strong>
              <span>好评占比</span>
            </div>
          </div>
          <div class="sentiment-legend">
            <span v-for="item in sentimentBuckets" :key="item.key" :class="`tone-${item.key}`">
              <i />{{ item.key === 'positive' ? '好评' : item.key === 'neutral' ? '中评' : '差评' }}
              <b>{{ formatCount(item.count) }}</b>
            </span>
          </div>
          <p v-if="sentimentTotal" class="panel-insight">
            <strong>数据特征</strong>
            好评占 {{ positiveRatio }}；评论来源、收录范围和词典分类都可能影响比例，
            仅代表已索引影评。
          </p>
        </article>

        <article class="data-panel rating-panel">
          <header class="panel-heading">
            <div><i class="panel-mark" />影片评分区间</div>
            <router-link class="panel-open" :to="{ name: 'bigdata-detail', params: { section: 'rating' } }">查看详情 →</router-link>
          </header>
          <div ref="ratingChartEl" class="panel-chart panel-chart--rating panel-chart--insight" role="img" aria-label="电影评分区间统计图表" />
          <div class="rating-foot">
            <span>年代覆盖 <b>{{ data ? periodLabel : '—' }}</b></span>
            <span>类型 <b>{{ data ? `${genres.length} 类` : '—' }}</b></span>
          </div>
          <p v-if="leadingRating" class="panel-insight">
            <strong>数据特征</strong>
            {{ leadingRating.key }} 分区间影片最多（{{ formatCount(leadingRating.count) }} 部）。
          </p>
        </article>
      </div>
    </section>

    <footer class="bigdata-footer">
      <span><i class="live-dot" /> 多源采集 · 清洗融合 · 实时索引</span>
      <span>覆盖 TMDB、IMDb、Wikidata、Wikipedia 与 Kaggle 公开数据</span>
      <span>数据同步 {{ lastUpdated || '—' }}</span>
    </footer>
  </main>
</template>

<style scoped>
.bigdata-screen {
  --screen-bg: #0a1c5d;
  --panel-bg: rgba(17, 39, 111, 0.9);
  --cyan: #38dafa;
  --blue: #287fff;
  position: relative;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-height: 100vh;
  padding: 13px 18px 15px;
  overflow: hidden;
  color: #d7eaff;
  background:
    radial-gradient(ellipse at 50% 44%, rgba(42, 91, 220, 0.25), transparent 43%),
    radial-gradient(ellipse at 7% 90%, rgba(25, 115, 218, 0.17), transparent 28%),
    linear-gradient(145deg, #0b1c5c 0%, #101f68 54%, #08184f 100%);
  font-family: "Microsoft YaHei", "Segoe UI", sans-serif;
}
.bigdata-screen::before {
  position: absolute;
  inset: 0;
  z-index: 0;
  background-image:
    linear-gradient(rgba(103, 154, 255, .055) 1px, transparent 1px),
    linear-gradient(90deg, rgba(103, 154, 255, .055) 1px, transparent 1px);
  background-size: 34px 34px;
  content: "";
  pointer-events: none;
}
.bigdata-screen > * { position: relative; z-index: 1; }
.bigdata-header {
  position: relative;
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  min-height: 62px;
  padding: 0 8px 10px;
  border-bottom: 1px solid rgba(74, 163, 238, .28);
}
.bigdata-header::after {
  position: absolute;
  bottom: -1px;
  left: 35%;
  width: 30%;
  height: 2px;
  background: linear-gradient(90deg, transparent, var(--cyan), transparent);
  box-shadow: 0 0 15px rgba(59, 217, 244, .75);
  content: "";
}
.back-home {
  justify-self: start;
  color: #8ab7e7;
  font-size: 14px;
  text-decoration: none;
}
.back-home:hover { color: #fff; }
.bigdata-title { text-align: center; }
.bigdata-title p {
  margin: 0 0 3px;
  color: #53cbea;
  font: 10px/1.3 "Orbitron", sans-serif;
  letter-spacing: .22em;
}
.bigdata-title h1 {
  margin: 0;
  color: #eff8ff;
  font-size: clamp(20px, 2vw, 29px);
  font-weight: 800;
  letter-spacing: .12em;
  text-shadow: 0 0 18px rgba(71, 185, 255, .4);
}
.header-tools {
  display: flex;
  justify-self: end;
  align-items: center;
  gap: 10px;
  color: #8ba7c7;
  font-size: 11px;
}
.live-state { display: flex; align-items: center; gap: 6px; color: #69e5ca; white-space: nowrap; }
.live-state i, .live-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #38e2b6;
  box-shadow: 0 0 10px rgba(56, 226, 182, .8);
}
.screen-btn {
  min-height: 30px;
  padding: 0 10px;
  border: 1px solid rgba(83, 171, 238, .35);
  border-radius: 5px;
  background: rgba(13, 52, 97, .68);
  color: #b9d6f5;
  font-size: 11px;
  cursor: pointer;
}
.screen-btn:hover:not(:disabled) { border-color: var(--cyan); color: #fff; }
.screen-btn:disabled { opacity: .6; cursor: wait; }
.screen-btn--bright { border-color: rgba(59, 217, 244, .62); color: #6deaff; }
.screen-error {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  margin: 0;
  padding: 8px 12px;
  border: 1px solid rgba(255, 155, 89, .35);
  border-radius: 5px;
  background: rgba(106, 49, 38, .35);
  color: #ffc09b;
  font-size: 12px;
}
.screen-error button {
  border: 0;
  background: transparent;
  color: #ffe1ca;
  text-decoration: underline;
  cursor: pointer;
}
.metric-row {
  display: grid;
  grid-template-columns: 1.4fr 1fr 1fr 1.1fr;
  gap: 12px;
}
.metric-card {
  position: relative;
  display: flex;
  min-height: 91px;
  flex-direction: column;
  justify-content: center;
  padding: 11px 18px;
  overflow: hidden;
  border: 1px solid rgba(70, 145, 221, .33);
  border-radius: 5px;
  background: linear-gradient(115deg, rgba(21, 48, 132, .94), rgba(11, 31, 94, .9));
  box-shadow: inset 0 0 24px rgba(36, 111, 193, .08), 0 7px 22px rgba(0, 0, 0, .13);
}
.metric-card::before, .metric-card::after {
  position: absolute;
  width: 18px;
  height: 2px;
  background: var(--cyan);
  content: "";
  box-shadow: 0 0 9px rgba(59, 217, 244, .6);
}
.metric-card::before { top: 0; left: 0; }
.metric-card::after { right: 0; bottom: 0; }
.metric-label { color: #8eaed2; font-size: 11px; }
.metric-card strong {
  margin-top: 1px;
  color: #f2fbff;
  font: 800 clamp(25px, 3vw, 38px)/1.15 "Orbitron", "Segoe UI", sans-serif;
  font-variant-numeric: tabular-nums;
  text-shadow: 0 0 13px rgba(55, 207, 255, .38);
}
.metric-card--total strong { color: #f6df83; font-size: clamp(31px, 3.8vw, 48px); }
.metric-card small { color: #63c8ed; font-size: 10px; }
.dashboard-grid {
  display: grid;
  flex: 1;
  grid-template-columns: minmax(230px, .92fr) minmax(390px, 1.48fr) minmax(230px, .92fr);
  gap: 12px;
  min-height: 0;
}
.dashboard-column { display: grid; grid-template-rows: 1.08fr .92fr; gap: 12px; min-height: 0; }
.dashboard-column--center { grid-template-rows: minmax(0, 1.25fr) minmax(0, .75fr); }
.data-panel {
  position: relative;
  min-width: 0;
  min-height: 0;
  padding: 12px 13px 10px;
  overflow: hidden;
  border: 1px solid rgba(69, 139, 213, .32);
  border-radius: 5px;
  background:
    linear-gradient(135deg, rgba(24, 50, 127, .9), rgba(10, 28, 83, .92)),
    var(--panel-bg);
  box-shadow: inset 0 0 24px rgba(38, 117, 204, .07);
}
.data-panel::before, .data-panel::after {
  position: absolute;
  width: 13px;
  height: 13px;
  border-color: rgba(54, 213, 242, .75);
  border-style: solid;
  content: "";
  pointer-events: none;
}
.data-panel::before { top: 0; left: 0; border-width: 1px 0 0 1px; }
.data-panel::after { right: 0; bottom: 0; border-width: 0 1px 1px 0; }
.panel-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 24px;
  color: #dcecff;
  font-size: 13px;
  font-weight: 700;
}
.panel-heading > div { display: flex; align-items: center; gap: 8px; }
.panel-heading > span { color: #6198ca; font: 9px "Orbitron", sans-serif; letter-spacing: .08em; }
.panel-mark { width: 3px; height: 14px; background: var(--cyan); box-shadow: 0 0 8px var(--cyan); }
.panel-chart { width: 100%; height: calc(100% - 27px); min-height: 155px; }
.panel-chart--short { min-height: 135px; }
.flow-panel { display: flex; flex-direction: column; padding: 15px 17px; }
.flow-panel .panel-heading { flex: none; }
.source-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 7px;
  margin: 15px 0 0;
}
.source-node {
  display: flex;
  min-width: 0;
  min-height: 58px;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  border: 1px solid rgba(72, 153, 217, .34);
  border-radius: 5px;
  background: rgba(10, 45, 84, .64);
  text-align: center;
}
.source-node b {
  display: grid;
  width: 25px;
  height: 25px;
  place-items: center;
  border: 1px solid rgba(54, 215, 242, .52);
  border-radius: 50%;
  color: #69e8fa;
  font-size: 10px;
}
.source-node span { overflow: hidden; max-width: 100%; color: #cde2f7; font-size: 10px; text-overflow: ellipsis; white-space: nowrap; }
.source-node small { color: #6f91b8; font-size: 9px; }
.flow-beam {
  position: relative;
  display: flex;
  height: 24px;
  flex: none;
  align-items: center;
  justify-content: center;
  gap: 10%;
}
.flow-beam::before {
  position: absolute;
  top: 50%;
  right: 9%;
  left: 9%;
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(44, 178, 242, .7), var(--cyan), rgba(44, 178, 242, .7), transparent);
  content: "";
}
.flow-beam i {
  position: relative;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #8cf6ff;
  box-shadow: 0 0 10px 3px rgba(63, 219, 255, .55);
  animation: data-pulse 1.8s ease-in-out infinite;
}
.flow-beam i:nth-child(even) { animation-delay: .6s; }
.flow-beam--reverse { height: 18px; }
.flow-beam--reverse::before { background: linear-gradient(90deg, transparent, rgba(54, 225, 188, .8), transparent); }
.flow-beam--reverse i { background: #73f5d2; box-shadow: 0 0 9px 3px rgba(61, 232, 191, .45); }
.index-core {
  position: relative;
  display: grid;
  width: min(250px, 75%);
  min-height: 150px;
  flex: 1;
  align-self: center;
  place-items: center;
}
.core-orbit {
  position: absolute;
  width: 174px;
  height: 174px;
  border: 1px solid rgba(54, 202, 242, .24);
  border-radius: 50%;
  box-shadow: 0 0 20px rgba(27, 154, 236, .11), inset 0 0 24px rgba(27, 154, 236, .08);
}
.core-orbit--outer { width: 196px; height: 196px; border-style: dashed; animation: orbit-spin 24s linear infinite; }
.core-orbit--inner { width: 150px; height: 150px; border-color: rgba(72, 227, 247, .4); }
.core-content {
  z-index: 1;
  display: flex;
  width: 158px;
  min-height: 140px;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  border: 1px solid rgba(71, 209, 246, .42);
  border-radius: 50%;
  background: radial-gradient(circle, rgba(31, 86, 172, .96), rgba(10, 31, 93, .99) 72%);
  box-shadow: 0 0 34px rgba(30, 152, 238, .22), inset 0 0 27px rgba(48, 177, 235, .2);
}
.core-kicker { color: #68d8f3; font: 8px "Orbitron", sans-serif; letter-spacing: .12em; }
.core-content > strong { margin: 6px 0 2px; color: #f6df83; font: 700 31px/1 "Orbitron", sans-serif; text-shadow: 0 0 14px rgba(246, 223, 131, .38); }
.core-caption { color: #9dc1e7; font-size: 10px; }
.core-split { display: flex; align-items: center; gap: 11px; margin-top: 8px; color: #82a6cd; font-size: 9px; }
.core-split b { color: #d5eeff; font-weight: 700; }
.core-split i { width: 1px; height: 11px; background: rgba(98, 167, 224, .45); }
.output-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 7px; }
.output-row span {
  padding: 9px 5px;
  border: 1px solid rgba(61, 194, 214, .22);
  border-radius: 4px;
  background: rgba(9, 45, 73, .45);
  color: #a4c5df;
  font-size: 10px;
  text-align: center;
}
.output-row b { margin-right: 4px; color: #4bd8e8; font: 9px "Orbitron", sans-serif; }
.flow-note { margin: 10px 0 0; color: #6684a9; font-size: 9px; text-align: center; }
.sentiment-chart-wrap { position: relative; height: calc(100% - 76px); min-height: 145px; }
.panel-chart--donut { height: 100%; min-height: 0; }
.sentiment-center {
  position: absolute;
  top: 48%;
  left: 50%;
  display: flex;
  flex-direction: column;
  align-items: center;
  transform: translate(-50%, -50%);
  pointer-events: none;
}
.sentiment-center strong { color: #e8fbff; font: 700 23px "Orbitron", sans-serif; }
.sentiment-center span { margin-top: 4px; color: #7898bc; font-size: 9px; }
.sentiment-legend { display: flex; justify-content: space-between; gap: 5px; }
.sentiment-legend span { display: flex; align-items: center; gap: 4px; color: #95adca; font-size: 9px; }
.sentiment-legend i { width: 6px; height: 6px; border-radius: 50%; background: #29d6c1; }
.sentiment-legend .tone-neutral i { background: #36a9ff; }
.sentiment-legend .tone-negative i { background: #ff9b59; }
.sentiment-legend b { color: #cde2f7; font-weight: 600; }
.panel-chart--rating { height: calc(100% - 62px); min-height: 125px; }
.panel-chart--matrix { height: calc(100% - 26px); min-height: 160px; }
.rating-foot { display: flex; justify-content: space-between; gap: 10px; padding-top: 5px; color: #7e9fc7; font-size: 9px; }
.rating-foot b { margin-left: 4px; color: #b7d7f0; font-weight: 600; }
.bigdata-footer {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 5px 0;
  border-top: 1px solid rgba(74, 138, 197, .2);
  color: #6684a7;
  font-size: 9px;
}
.bigdata-footer > span:first-child { display: flex; align-items: center; gap: 7px; color: #79b4d2; }
.bigdata-footer .live-dot { width: 5px; height: 5px; }
.chart-state { position: absolute; top: 50%; left: 50%; color: #6c8fb5; font-size: 11px; transform: translate(-50%, -50%); }
@keyframes data-pulse { 50% { opacity: .35; transform: scale(.65); } }
@keyframes orbit-spin { to { transform: rotate(360deg); } }

@media (min-width: 1500px) {
  .bigdata-screen { padding-right: 28px; padding-left: 28px; }
  .metric-card { min-height: 104px; }
  .source-node { min-height: 82px; }
}
@media (max-width: 980px) {
  .bigdata-screen { overflow: visible; }
  .dashboard-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .dashboard-column--center {
    grid-column: 1 / -1;
    grid-row: 1;
    grid-template-rows: minmax(460px, 1.3fr) minmax(230px, .7fr);
  }
  .dashboard-column--center .flow-panel { grid-column: auto; grid-row: auto; min-height: 460px; }
  .matrix-panel { min-height: 230px; }
  .dashboard-column { min-height: 430px; }
  .bigdata-footer { flex-wrap: wrap; }
}
@media (max-width: 720px) {
  .bigdata-screen { min-height: 100vh; gap: 10px; padding: 10px; }
  .bigdata-header { grid-template-columns: auto 1fr; gap: 8px; }
  .bigdata-title { grid-column: 1 / -1; grid-row: 1; }
  .back-home { grid-column: 1; grid-row: 2; }
  .header-tools { grid-column: 2; grid-row: 2; flex-wrap: wrap; gap: 6px; }
  .header-tools time { display: none; }
  .screen-btn { min-height: 28px; padding: 0 7px; font-size: 10px; }
  .metric-row { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .metric-card { min-height: 78px; padding: 9px 12px; }
  .metric-card--total strong { font-size: 30px; }
  .dashboard-grid { grid-template-columns: minmax(0, 1fr); }
  .dashboard-column--center { grid-column: auto; grid-row: auto; min-height: 760px; }
  .dashboard-column--center .flow-panel { min-height: 490px; }
  .matrix-panel { min-height: 250px; }
  .dashboard-column { min-height: 510px; }
  .bigdata-footer { flex-direction: column; gap: 6px; }
}

.bigdata-screen {
  --screen-bg: var(--page-bg);
  --panel-bg: var(--surface);
  --cyan: var(--brand-2);
  --blue: var(--primary-brown);
  min-height: calc(100vh - var(--header-h));
  padding: 18px clamp(14px, 2.4vw, 36px) 20px;
  overflow: visible;
  color: var(--text-main);
  background:
    radial-gradient(ellipse at 50% 35%, rgba(210, 105, 30, .055), transparent 48%),
    linear-gradient(145deg, #f8f5ef 0%, var(--page-bg) 58%, #f1eade 100%);
  font-family: inherit;
}
.bigdata-screen::before {
  background-image:
    linear-gradient(rgba(107, 79, 58, .035) 1px, transparent 1px),
    linear-gradient(90deg, rgba(107, 79, 58, .035) 1px, transparent 1px);
}
.bigdata-header {
  grid-template-columns: minmax(0, 1fr) auto;
  min-height: 70px;
  border-bottom-color: var(--border-strong);
}
.bigdata-header::after {
  right: auto;
  left: 0;
  width: min(230px, 30%);
  background: linear-gradient(90deg, var(--brand), rgba(160, 82, 45, 0));
  box-shadow: none;
}
.bigdata-title { text-align: left; }
.bigdata-title p { color: var(--primary-brown); }
.bigdata-title h1 {
  color: var(--dark-brown);
  text-shadow: none;
}
.header-tools { color: var(--text-2); }
.live-state { color: #5f7a61; }
.live-state i, .live-dot {
  background: #5f7a61;
  box-shadow: 0 0 8px rgba(95, 122, 97, .35);
}
.screen-btn {
  border-color: var(--border-strong);
  background: var(--surface);
  color: var(--accent-strong);
}
.screen-btn:hover:not(:disabled) {
  border-color: var(--brand);
  color: var(--brand);
}
.screen-btn--bright {
  border-color: var(--brand);
  background: linear-gradient(135deg, var(--brand), var(--brand-2));
  color: #fff;
}
.screen-btn--bright:hover:not(:disabled) { color: #fff; filter: brightness(1.06); }
.screen-error {
  border-color: rgba(181, 80, 47, .28);
  background: #fbefeb;
  color: #8f3d21;
}
.screen-error button { color: #8f3d21; }
.metric-card {
  border-color: var(--border);
  border-radius: var(--radius);
  background: linear-gradient(120deg, #fff 0%, var(--surface-2) 100%);
  box-shadow: var(--shadow-sm);
}
.metric-card::before, .metric-card::after {
  background: var(--brand-2);
  box-shadow: none;
}
.metric-label { color: var(--text-2); }
.metric-card strong {
  color: var(--dark-brown);
  text-shadow: none;
}
.metric-card--total strong { color: var(--brand); }
.metric-card small { color: var(--primary-brown); }
.metric-card--link { color: inherit; text-decoration: none; transition: transform .18s ease, box-shadow .18s ease, border-color .18s ease; }
.metric-card--link:hover {
  border-color: var(--brand-2);
  box-shadow: var(--shadow-md);
  transform: translateY(-2px);
}
.panel-open {
  flex: none;
  color: var(--primary-brown);
  font-size: 9px;
  font-weight: 600;
  text-decoration: none;
  white-space: nowrap;
}
.panel-open:hover { color: var(--brand-2); text-decoration: underline; }
.data-panel {
  border-color: var(--border);
  border-radius: var(--radius);
  background: linear-gradient(135deg, #fff, var(--surface-2));
  box-shadow: var(--shadow-sm);
}
.data-panel::before, .data-panel::after { border-color: var(--light-brown); }
.panel-heading { color: var(--dark-brown); }
.panel-heading > span { color: var(--text-3); }
.panel-mark {
  background: var(--brand);
  box-shadow: none;
}
.source-node {
  border-color: var(--border);
  border-radius: var(--radius-sm);
  background: #f8f4ec;
}
.source-node b {
  border-color: rgba(139, 69, 19, .25);
  color: var(--brand);
}
.source-node span { color: var(--text-main); }
.source-node small { color: var(--text-2); }
.flow-beam::before {
  background: linear-gradient(90deg, transparent, rgba(160, 82, 45, .32), var(--brand-2), rgba(160, 82, 45, .32), transparent);
}
.flow-beam i {
  background: var(--brand-2);
  box-shadow: 0 0 8px 2px rgba(160, 82, 45, .2);
}
.flow-beam--reverse::before {
  background: linear-gradient(90deg, transparent, rgba(95, 122, 97, .4), transparent);
}
.flow-beam--reverse i {
  background: #5f7a61;
  box-shadow: 0 0 8px 2px rgba(95, 122, 97, .2);
}
.core-orbit {
  border-color: rgba(139, 115, 85, .2);
  box-shadow: 0 0 20px rgba(107, 79, 58, .04), inset 0 0 24px rgba(107, 79, 58, .035);
}
.core-orbit--inner { border-color: rgba(139, 115, 85, .35); }
.core-content {
  border-color: var(--border-strong);
  background: radial-gradient(circle, #fff, #f6f0e6 78%);
  box-shadow: var(--shadow-md), inset 0 0 24px rgba(139, 115, 85, .05);
}
.core-kicker { color: var(--primary-brown); }
.core-content > strong {
  color: var(--brand);
  text-shadow: none;
}
.core-caption, .core-split { color: var(--text-2); }
.core-split b { color: var(--dark-brown); }
.core-split i { background: var(--border-strong); }
.output-row span {
  border-color: var(--border);
  background: #f8f4ec;
  color: var(--text-2);
}
.output-row b { color: var(--brand); }
.flow-note { color: var(--text-2); }
.sentiment-center strong { color: var(--dark-brown); }
.sentiment-center span, .sentiment-legend span { color: var(--text-2); }
.sentiment-legend i { background: #b5502f; }
.sentiment-legend .tone-neutral i { background: #9a9186; }
.sentiment-legend .tone-negative i { background: #5f7a61; }
.sentiment-legend b, .rating-foot b { color: var(--dark-brown); }
.rating-foot { color: var(--text-2); }
.bigdata-footer {
  border-top-color: var(--border);
  color: var(--text-2);
}
.bigdata-footer > span:first-child { color: var(--primary-brown); }
.chart-state { color: var(--text-2); }
.insight-strip {
  display: flex;
  align-items: baseline;
  gap: 10px;
  margin: -2px 2px 0;
  padding: 4px 0 3px 11px;
  border-left: 3px solid var(--brand-2);
  color: var(--text-2);
  font-size: 10px;
  line-height: 1.55;
}
.insight-strip strong, .panel-insight strong { flex: none; color: var(--brand); }
.panel-insight {
  margin: 3px 0 0;
  padding-top: 6px;
  border-top: 1px solid var(--border);
  color: var(--text-2);
  font-size: 9px;
  line-height: 1.5;
}
.panel-insight strong { margin-right: 4px; }
.panel-chart--insight { height: calc(100% - 58px); min-height: 105px; }
.panel-chart--matrix.panel-chart--insight { height: calc(100% - 54px); min-height: 145px; }
.panel-chart--rating.panel-chart--insight { height: calc(100% - 88px); min-height: 105px; }
.sentiment-panel { display: flex; flex-direction: column; }
.sentiment-panel .sentiment-chart-wrap { height: auto; min-height: 135px; flex: 1; }
.sentiment-panel .panel-insight { flex: none; }
.bigdata-screen:fullscreen { min-height: 100vh; }

@media (max-width: 720px) {
  .bigdata-screen { min-height: calc(100vh - var(--header-h)); padding: 12px; }
  .bigdata-header { grid-template-columns: minmax(0, 1fr); gap: 8px; }
  .bigdata-title { grid-column: 1; grid-row: 1; text-align: left; }
  .header-tools { grid-column: 1; grid-row: 2; justify-self: start; }
  .insight-strip { align-items: flex-start; flex-direction: column; gap: 3px; }
}
</style>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { api } from '../api'

const props = defineProps({ section: { type: String, required: true } })

const detailConfig = {
  overview: { title: '索引数据总览', subtitle: '查看当前电影与影评索引的规模及数据口径。' },
  genre: { title: '影片类型详情', subtitle: '比较不同类型的收录规模与平均评分。' },
  decade: { title: '影片年代详情', subtitle: '按上映年代查看影片覆盖数量和评分均值。' },
  sources: { title: '数据采集演示与溯源', subtitle: '模拟查看数据采集、清洗、去重与入库的完整过程。' },
  matrix: { title: '类型 × 年代详情', subtitle: '逐类型查看各年代的影片收录量。' },
  sentiment: { title: '影评情感详情', subtitle: '查看已索引影评的好评、中评和差评构成。' },
  rating: { title: '影片评分详情', subtitle: '查看影片评分区间与样本数量分布。' },
}

const sources = [
  { name: 'TMDB', detail: '海报、关键词、主演与热度', basis: '官方 API' },
  { name: 'IMDb', detail: '影片评分与投票数', basis: '公开数据集' },
  { name: 'Wikidata', detail: '中文片名、导演、国家与地点', basis: 'CC0 公共领域' },
  { name: 'Wikipedia', detail: '影片剧情摘要', basis: '官方 API' },
  { name: 'Kaggle', detail: '公开影评文本与标签', basis: '公开数据集' },
]

const data = ref(null)
const loading = ref(false)
const error = ref('')
const movieSamples = ref([])
const movieSampleMeta = ref({ total: 0, page: 1, pages: 1 })
const movieSampleQuery = ref('')
const movieSampleAppliedQuery = ref('')
const movieSamplesLoading = ref(false)
const movieSamplesError = ref('')
const moviePosterFailures = ref(new Set())
const crawl = ref({
  status: 'idle',
  progress: 0,
  requests: 0,
  rawRecords: 0,
  cleanRecords: 0,
  indexedRecords: 0,
})
const crawlLogs = ref([])

const crawlStages = [
  { title: '连接数据源', detail: '检查 TMDB、IMDb 等公开数据源' },
  { title: '抓取与解析', detail: '接收样例记录并解析字段' },
  { title: '字段清洗', detail: '统一片名、年份、类型与评分' },
  { title: '去重校验', detail: '按影片标识合并重复数据' },
  { title: '写入索引', detail: '模拟批量写入 Elasticsearch' },
]
const crawlSources = [
  { name: 'TMDB', detail: '影片资料与海报', records: 110, start: 8 },
  { name: 'IMDb', detail: '评分与投票数', records: 72, start: 15 },
  { name: 'Wikidata', detail: '导演、国家与实体关系', records: 40, start: 22 },
  { name: 'Wikipedia', detail: '影片剧情摘要', records: 34, start: 29 },
  { name: 'Kaggle', detail: '公开影评与情绪标签', records: 70, start: 36 },
]

const detail = computed(() => detailConfig[props.section] || null)
const movies = computed(() => data.value?.movies)
const reviews = computed(() => data.value?.reviews)
const sentiment = computed(() => data.value?.sentiment)
const trends = computed(() => data.value?.trends)
const matrix = computed(() => data.value?.matrix)
const genreBuckets = computed(() =>
  movies.value?.facets?.find((facet) => facet.field === 'genres')?.buckets || [],
)
const genreRatings = computed(() => sentiment.value?.by_genre || [])
const genreRows = computed(() =>
  [...genreBuckets.value]
    .sort((a, b) => b.count - a.count)
    .map((item) => ({
      ...item,
      average: genreRatings.value.find((genre) => genre.genre === item.key)?.avg_rating ?? null,
    })),
)
const decadeRows = computed(() => trends.value?.buckets || [])
const sentimentRows = computed(() => {
  const names = { positive: '好评', neutral: '中评', negative: '差评' }
  const total = sentiment.value?.total || 0
  return (sentiment.value?.buckets || []).map((item) => ({
    ...item,
    label: names[item.key] || '其他',
    ratio: total ? item.count / total : 0,
  }))
})
const ratingBuckets = computed(() =>
  movies.value?.facets?.find((facet) => facet.field === 'rating')?.buckets || [],
)
const ratingTotal = computed(() => ratingBuckets.value.reduce((sum, item) => sum + item.count, 0))
const decadeYears = computed(() => matrix.value?.decades || [])
const matrixRows = computed(() => matrix.value?.rows || [])
const matrixMax = computed(() =>
  Math.max(1, ...matrixRows.value.flatMap((row) => (row.cells || []).map((cell) => cell.movies))),
)
const maxGenre = computed(() => Math.max(1, ...genreRows.value.map((item) => item.count)))
const maxDecade = computed(() => Math.max(1, ...decadeRows.value.map((item) => item.movies)))
const maxRating = computed(() => Math.max(1, ...ratingBuckets.value.map((item) => item.count)))
const hasMoreMovieSamples = computed(() =>
  movieSampleQuery.value.trim() === movieSampleAppliedQuery.value
  && movieSampleMeta.value.page < movieSampleMeta.value.pages,
)
const crawlStageIndex = computed(() => {
  const progress = crawl.value.progress
  if (progress < 15) return 0
  if (progress < 48) return 1
  if (progress < 68) return 2
  if (progress < 84) return 3
  return 4
})
const crawlStatusLabel = computed(() => ({
  idle: '等待启动',
  running: '模拟运行中',
  paused: '已暂停',
  done: '本轮完成',
}[crawl.value.status]))
const crawlSourceRows = computed(() => crawlSources.map((source) => {
  const progress = Math.max(0, Math.min(100, ((crawl.value.progress - source.start) / 12) * 100))
  return {
    ...source,
    totalRecords: source.records,
    progress,
    records: Math.round(source.records * progress / 100),
    status: progress === 0 ? '等待中' : progress === 100 ? '本轮完成' : '处理中',
  }
}))

function formatCount(value) {
  return Number(value || 0).toLocaleString('zh-CN')
}

function percent(value) {
  return `${(value * 100).toFixed(1)}%`
}

function matrixCount(row, decade) {
  return row.cells?.find((cell) => cell.decade === decade)?.movies || 0
}

function heatStyle(count) {
  const strength = count ? 0.08 + (count / matrixMax.value) * 0.46 : 0
  return { backgroundColor: count ? `rgba(139, 69, 19, ${strength})` : 'rgba(107, 79, 58, .035)' }
}

function formatMovieTitle(movie) {
  return movie.title_zh || movie.title || movie.movie_id
}

function markPosterFailed(movieId) {
  moviePosterFailures.value = new Set(moviePosterFailures.value).add(movieId)
}

async function loadData() {
  loading.value = true
  error.value = ''
  try {
    const [movieResult, reviewResult, sentimentResult, trendsResult, matrixResult] = await Promise.all([
      api.searchMovies({ size: 1, with_facets: true }),
      api.searchReviews({ size: 1, with_facets: false }),
      api.sentimentStats(),
      api.trends(),
      api.matrix(),
    ])
    data.value = {
      movies: movieResult,
      reviews: reviewResult,
      sentiment: sentimentResult,
      trends: trendsResult,
      matrix: matrixResult,
    }
  } catch (e) {
    error.value = e?.message || '暂时无法读取详情数据'
  } finally {
    loading.value = false
  }
}

let movieSampleRequestId = 0
async function loadMovieSamples(page = 1, append = false) {
  const requestId = ++movieSampleRequestId
  const query = movieSampleQuery.value.trim()
  movieSamplesLoading.value = true
  movieSamplesError.value = ''
  try {
    const result = await api.searchMovies({
      q: query || null,
      sort: 'popularity',
      order: 'desc',
      page,
      size: 6,
      with_facets: false,
    })
    if (requestId !== movieSampleRequestId) return
    movieSamples.value = append
      ? [...movieSamples.value, ...(result.hits || [])]
      : (result.hits || [])
    movieSampleMeta.value = {
      total: result.meta?.total || 0,
      page: result.meta?.page || page,
      pages: result.meta?.pages || 1,
    }
    movieSampleAppliedQuery.value = query
    moviePosterFailures.value = new Set()
  } catch (e) {
    if (requestId === movieSampleRequestId) {
      movieSamplesError.value = e?.message || '暂时无法读取影片样例'
    }
  } finally {
    if (requestId === movieSampleRequestId) movieSamplesLoading.value = false
  }
}

function addCrawlLog(message, type = 'info') {
  crawlLogs.value.unshift({
    id: `${Date.now()}-${crawlLogs.value.length}`,
    time: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
    message,
    type,
  })
  crawlLogs.value = crawlLogs.value.slice(0, 8)
}

function updateCrawlCounters() {
  const progress = crawl.value.progress
  const clamp = (value) => Math.max(0, Math.min(1, value))
  crawl.value.requests = Math.round(24 * progress / 100)
  crawl.value.rawRecords = Math.round(326 * progress / 100)
  crawl.value.cleanRecords = Math.round(302 * clamp((progress - 40) / 42))
  crawl.value.indexedRecords = Math.round(286 * clamp((progress - 80) / 20))
}

let crawlTimer
function clearCrawlTimer() {
  if (crawlTimer) {
    window.clearInterval(crawlTimer)
    crawlTimer = null
  }
}

function resetCrawl() {
  clearCrawlTimer()
  crawl.value = {
    status: 'idle',
    progress: 0,
    requests: 0,
    rawRecords: 0,
    cleanRecords: 0,
    indexedRecords: 0,
  }
  crawlLogs.value = []
}

function startCrawl() {
  if (crawl.value.status === 'running') return
  if (crawl.value.status === 'done') resetCrawl()
  if (crawl.value.status === 'paused') {
    addCrawlLog('继续本轮模拟采集。')
  } else {
    addCrawlLog('模拟任务已启动；不会发起真实网络请求或写入索引。')
    addCrawlLog(crawlStages[0].detail)
  }
  crawl.value.status = 'running'
  crawlTimer = window.setInterval(() => {
    const previousStage = crawlStageIndex.value
    crawl.value.progress = Math.min(100, crawl.value.progress + 2)
    updateCrawlCounters()
    const nextStage = crawlStageIndex.value
    if (nextStage !== previousStage) addCrawlLog(crawlStages[nextStage].detail)
    if (crawl.value.progress >= 100) {
      clearCrawlTimer()
      crawl.value.status = 'done'
      addCrawlLog('本轮模拟完成：326 条样例记录经清洗后，演示写入 286 条。', 'success')
    }
  }, 180)
}

function pauseCrawl() {
  if (crawl.value.status !== 'running') return
  clearCrawlTimer()
  crawl.value.status = 'paused'
  addCrawlLog('模拟任务已暂停，可继续或重置。', 'warning')
}

async function refreshPageData() {
  await Promise.all([loadData(), loadMovieSamples()])
}

onMounted(() => {
  void refreshPageData()
})
onBeforeUnmount(clearCrawlTimer)
watch(() => props.section, resetCrawl)
</script>

<template>
  <main class="bigdata-detail">
    <div class="detail-shell">
      <nav class="detail-breadcrumb" aria-label="面包屑">
        <router-link to="/bigdata">电影大数据大屏</router-link>
        <span>/</span>
        <span>{{ detail?.title || '数据详情' }}</span>
      </nav>

      <header class="detail-header">
        <div>
          <p class="detail-eyebrow">MOVIE BOX · DATA DETAIL</p>
          <h1>{{ detail?.title || '数据详情' }}</h1>
          <p>{{ detail?.subtitle || '该数据模块暂无对应的详情页面。' }}</p>
        </div>
        <button type="button" class="detail-refresh" :disabled="loading || movieSamplesLoading" @click="refreshPageData">
          {{ loading || movieSamplesLoading ? '读取中…' : '刷新数据' }}
        </button>
      </header>

      <div v-if="error" class="detail-error" role="alert">
        <span>数据读取失败：{{ error }}</span>
        <button type="button" @click="loadData">重试</button>
      </div>
      <p v-else-if="loading && !data" class="detail-state">正在读取当前索引数据…</p>

      <template v-if="data && detail">
        <div class="detail-metrics">
          <div><span>影片索引</span><strong>{{ formatCount(movies?.meta?.total) }}</strong><small>部</small></div>
          <div><span>影评索引</span><strong>{{ formatCount(reviews?.meta?.total) }}</strong><small>条</small></div>
          <div><span>统计方式</span><strong class="metric-text">实时接口</strong><small>Elasticsearch</small></div>
        </div>

        <section v-if="section === 'overview'" class="detail-section">
          <h2>当前索引规模</h2>
          <p class="section-explainer">总量来自当前 Elasticsearch 检索结果，不使用模拟计数。</p>
          <div class="detail-table">
            <div class="table-head overview-grid"><span>文档类型</span><span>数量</span><span>统计说明</span></div>
            <div class="table-row overview-grid"><strong>电影</strong><strong>{{ formatCount(movies?.meta?.total) }}</strong><span>影片记录</span></div>
            <div class="table-row overview-grid"><strong>影评</strong><strong>{{ formatCount(reviews?.meta?.total) }}</strong><span>影评记录</span></div>
            <div class="table-row overview-grid"><strong>合计</strong><strong>{{ formatCount((movies?.meta?.total || 0) + (reviews?.meta?.total || 0)) }}</strong><span>电影与影评文档</span></div>
          </div>
          <p class="detail-note">首页数字反映已建立索引的数据量，不等于原始开放数据集的全部行数；不同来源的覆盖范围也不完全相同。</p>
        </section>

        <section v-if="section === 'genre'" class="detail-section">
          <h2>各类型收录量与平均评分</h2>
          <p class="section-explainer">按影片数量排序。类型标签可以重叠，同一部影片可能计入多个类型。</p>
          <div class="detail-table">
            <div class="table-head genre-grid"><span>类型</span><span>收录影片</span><span>占片库比例</span><span>平均评分</span></div>
            <div v-for="item in genreRows" :key="item.key" class="table-row genre-grid">
              <strong>{{ item.key }}</strong>
              <div class="bar-value">
                <i class="detail-bar"><b :style="{ width: `${(item.count / maxGenre) * 100}%` }" /></i>
                <span>{{ formatCount(item.count) }}</span>
              </div>
              <span>{{ movies?.meta?.total ? percent(item.count / movies.meta.total) : '—' }}</span>
              <span>{{ item.average == null ? '—' : item.average.toFixed(2) }}</span>
            </div>
          </div>
          <p class="detail-note">占比以影片总量为参照；由于类型可重叠，各类型占比相加可能超过 100%。</p>
        </section>

        <section v-else-if="section === 'decade'" class="detail-section">
          <h2>各年代影片覆盖</h2>
          <p class="section-explainer">展示每十年收录数量和平均评分。没有影片记录的年代也保留为 0，便于看出覆盖空档。</p>
          <div class="detail-table">
            <div class="table-head decade-grid"><span>年代</span><span>影片数量</span><span>占片库比例</span><span>平均评分</span></div>
            <div v-for="item in decadeRows" :key="item.decade" class="table-row decade-grid">
              <strong>{{ item.decade }} 年代</strong>
              <div class="bar-value">
                <i class="detail-bar"><b :style="{ width: `${(item.movies / maxDecade) * 100}%` }" /></i>
                <span>{{ formatCount(item.movies) }}</span>
              </div>
              <span>{{ movies?.meta?.total ? percent(item.movies / movies.meta.total) : '—' }}</span>
              <span>{{ item.avg_rating == null ? '—' : item.avg_rating.toFixed(2) }}</span>
            </div>
          </div>
          <p class="detail-note">当前近年影片占比较高，可能与收录时间和数据源覆盖范围有关；不能据此推断历史产量或热度。</p>
        </section>

        <section v-else-if="section === 'sources'" class="detail-section">
          <div class="section-title-row">
            <div>
              <h2>交互式模拟采集</h2>
              <p class="section-explainer">演示从公开数据源到检索索引的采集过程，进度、请求量和记录数均为模拟数据。</p>
            </div>
            <span class="simulation-badge">SIMULATION ONLY</span>
          </div>

          <div class="crawl-console">
            <div class="crawl-console-head">
              <div>
                <span class="crawl-status" :class="`status-${crawl.status}`">
                  <i />{{ crawlStatusLabel }}
                </span>
                <strong>{{ crawlStages[crawlStageIndex].title }}</strong>
                <small>{{ crawlStages[crawlStageIndex].detail }}</small>
              </div>
              <div class="crawl-controls">
                <button type="button" class="crawl-button crawl-button--primary" :disabled="crawl.status === 'running'" @click="startCrawl">
                  {{ crawl.status === 'paused' ? '继续演示' : crawl.status === 'done' ? '重新演示' : '开始模拟采集' }}
                </button>
                <button type="button" class="crawl-button" :disabled="crawl.status !== 'running'" @click="pauseCrawl">暂停</button>
                <button type="button" class="crawl-button" @click="resetCrawl">重置</button>
              </div>
            </div>

            <div class="crawl-progress-label">
              <span>本轮流程进度</span><strong>{{ Math.round(crawl.progress) }}%</strong>
            </div>
            <div class="crawl-progress" role="progressbar" :aria-valuenow="Math.round(crawl.progress)" aria-valuemin="0" aria-valuemax="100">
              <i :style="{ width: `${crawl.progress}%` }" />
            </div>
            <div class="crawl-stages">
              <div
                v-for="(stage, index) in crawlStages"
                :key="stage.title"
                class="crawl-stage"
                :class="{
                  'is-done': crawl.status === 'done' || index < crawlStageIndex,
                  'is-active': (crawl.status === 'running' || crawl.status === 'paused') && index === crawlStageIndex,
                }"
              >
                <i>{{ index + 1 }}</i><span>{{ stage.title }}</span>
              </div>
            </div>
          </div>

          <div class="crawl-metrics">
            <div><span>模拟请求</span><strong>{{ formatCount(crawl.requests) }}</strong><small>次</small></div>
            <div><span>原始记录</span><strong>{{ formatCount(crawl.rawRecords) }}</strong><small>条</small></div>
            <div><span>清洗后</span><strong>{{ formatCount(crawl.cleanRecords) }}</strong><small>条</small></div>
            <div><span>模拟入库</span><strong>{{ formatCount(crawl.indexedRecords) }}</strong><small>条</small></div>
          </div>

          <div class="crawl-columns">
            <section class="crawl-subpanel">
              <header><h3>数据源采集进度</h3><span>本轮模拟</span></header>
              <div v-for="item in crawlSourceRows" :key="item.name" class="crawl-source">
                <div class="crawl-source-meta">
                  <strong>{{ item.name }}</strong><span>{{ item.detail }}</span><small>{{ item.status }}</small>
                </div>
                <div class="crawl-source-track"><i :style="{ width: `${item.progress}%` }" /></div>
                <div class="crawl-source-count"><span>{{ formatCount(item.records) }} / {{ formatCount(item.totalRecords) }} 条</span><span>{{ Math.round(item.progress) }}%</span></div>
              </div>
            </section>

            <section class="crawl-subpanel crawl-log-panel">
              <header><h3>过程事件流</h3><span>演示日志 · 非真实请求</span></header>
              <div v-if="!crawlLogs.length" class="crawl-log-empty">点击“开始模拟采集”查看过程事件。</div>
              <div v-for="item in crawlLogs" :key="item.id" class="crawl-log-entry" :class="`log-${item.type}`">
                <time>{{ item.time }}</time><span>{{ item.message }}</span>
              </div>
            </section>
          </div>

          <p class="detail-note simulation-note">安全说明：此页面只在浏览器中运行演示动画，不会访问外部站点、触发真实爬虫或修改 Elasticsearch。下方影片档案样例来自当前索引，与模拟计数分开显示。</p>

          <h2 class="source-heading">数据来源与处理链路</h2>
          <p class="section-explainer">下方为平台的数据处理架构说明；链路为架构示意，不代表正在运行的真实采集任务。</p>
          <div class="lineage-flow" aria-label="数据处理路径">
            <div class="lineage-step"><small>01 · SOURCE</small><strong>公开数据源</strong><span>影片资料、评分、影评与知识信息</span></div>
            <i aria-hidden="true">→</i>
            <div class="lineage-step"><small>02 · RAW</small><strong>原始数据</strong><span>保留来源数据，便于追溯与复查</span></div>
            <i aria-hidden="true">→</i>
            <div class="lineage-step"><small>03 · TRANSFORM</small><strong>清洗与融合</strong><span>统一字段，按影片标识去重对齐</span></div>
            <i aria-hidden="true">→</i>
            <div class="lineage-step"><small>04 · INDEX</small><strong>Elasticsearch</strong><span>当前索引 {{ formatCount(movies?.meta?.total + reviews?.meta?.total) }} 条文档</span></div>
          </div>
          <div class="source-table">
            <div class="source-head"><span>来源</span><span>主要数据内容</span><span>说明</span></div>
            <div v-for="item in sources" :key="item.name" class="source-row">
              <strong>{{ item.name }}</strong><span>{{ item.detail }}</span><small>{{ item.basis }}</small>
            </div>
          </div>
          <p class="detail-note">当前索引没有可核验的逐来源文档数，因此这里不拆分来源计数，避免把来源清单误当成实时采集量。</p>
        </section>

        <section v-else-if="section === 'matrix'" class="detail-section">
          <h2>影片类型 × 上映年代</h2>
          <p class="section-explainer">单元格颜色越深，代表该类型在对应年代收录的影片越多。</p>
          <div class="matrix-scroll">
            <table class="matrix-table">
              <thead><tr><th>类型</th><th v-for="year in decadeYears" :key="year">{{ year }}s</th><th>合计</th></tr></thead>
              <tbody>
                <tr v-for="row in matrixRows" :key="row.genre">
                  <th>{{ row.genre }}</th>
                  <td v-for="year in decadeYears" :key="year" :style="heatStyle(matrixCount(row, year))">
                    {{ matrixCount(row, year) || '—' }}
                  </td>
                  <td class="matrix-total">{{ formatCount(row.total) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p class="detail-note">各类型存在重叠；矩阵统计的是影片条目数，不是评论数或评分。</p>
        </section>

        <section v-else-if="section === 'sentiment'" class="detail-section">
          <h2>影评情绪构成</h2>
          <p class="section-explainer">情绪标签来自已索引影评的分析结果。</p>
          <div class="sentiment-detail">
            <div v-for="item in sentimentRows" :key="item.key" class="sentiment-row">
              <strong>{{ item.label }}</strong>
              <i class="detail-bar"><b :class="`tone-${item.key}`" :style="{ width: percent(item.ratio) }" /></i>
              <span>{{ percent(item.ratio) }}</span>
              <small>{{ formatCount(item.count) }} 条</small>
            </div>
          </div>
          <p class="detail-note">
            好评占比为 {{ percent(sentiment?.positive_ratio || 0) }}。评论来源、收录范围和词典分类都可能影响比例；
            这些数字描述当前样本，不等同于全体观众意见。
          </p>
        </section>

        <section v-else-if="section === 'rating'" class="detail-section">
          <h2>影片评分区间分布</h2>
          <p class="section-explainer">评分区间的影片数量来自当前索引聚合。</p>
          <div class="detail-table">
            <div class="table-head rating-grid"><span>评分区间</span><span>影片数量</span><span>占评分样本比例</span></div>
            <div v-for="item in ratingBuckets" :key="item.key" class="table-row rating-grid">
              <strong>{{ item.key }}</strong>
              <div class="bar-value">
                <i class="detail-bar"><b :style="{ width: `${(item.count / maxRating) * 100}%` }" /></i>
                <span>{{ formatCount(item.count) }}</span>
              </div>
              <span>{{ ratingTotal ? percent(item.count / ratingTotal) : '—' }}</span>
            </div>
          </div>
          <p class="detail-note">评分区间只覆盖存在评分值的影片；评分分布受片库来源和收录策略影响。</p>
        </section>

        <section class="detail-section movie-samples-section">
          <div class="samples-heading">
            <div>
              <h2>影片档案样例</h2>
              <p class="section-explainer">从当前 Elasticsearch 片库读取真实影片记录；点击卡片可打开影片完整档案。</p>
            </div>
            <span class="sample-index-badge">LIVE INDEX · {{ formatCount(movieSampleMeta.total) }} 部</span>
          </div>
          <form class="movie-sample-search" @submit.prevent="loadMovieSamples()">
            <input v-model.trim="movieSampleQuery" type="search" placeholder="搜索片名、导演或演员" aria-label="搜索影片档案" />
            <button type="submit" :disabled="movieSamplesLoading">{{ movieSamplesLoading ? '检索中…' : '检索片库' }}</button>
          </form>

          <p v-if="movieSamplesError" class="movie-sample-error" role="alert">影片档案读取失败：{{ movieSamplesError }}</p>
          <p v-else-if="movieSamplesLoading && !movieSamples.length" class="detail-state">正在读取影片档案…</p>
          <div v-else-if="movieSamples.length" class="movie-sample-grid">
            <router-link
              v-for="movie in movieSamples"
              :key="movie.movie_id"
              class="movie-sample-card"
              :to="{ name: 'movie', params: { id: movie.movie_id } }"
            >
              <div class="movie-sample-poster">
                <img
                  v-if="movie.poster_url && !moviePosterFailures.has(movie.movie_id)"
                  :src="movie.poster_url"
                  :alt="formatMovieTitle(movie)"
                  loading="lazy"
                  @error="markPosterFailed(movie.movie_id)"
                />
                <span v-else>FILM<br />ARCHIVE</span>
                <strong v-if="movie.rating" class="movie-sample-rating">★ {{ Number(movie.rating).toFixed(1) }}</strong>
              </div>
              <div class="movie-sample-info">
                <h3>{{ formatMovieTitle(movie) }}</h3>
                <p v-if="movie.title_en && movie.title_en !== movie.title" class="movie-sample-original">{{ movie.title_en }}</p>
                <div class="movie-sample-facts">
                  <span v-if="movie.year">{{ movie.year }} 年</span>
                  <span v-if="movie.runtime">{{ movie.runtime }} 分钟</span>
                  <span v-if="movie.votes">{{ formatCount(movie.votes) }} 人评</span>
                </div>
                <div v-if="movie.genres_zh?.length" class="movie-sample-tags">
                  <span v-for="genre in movie.genres_zh.slice(0, 3)" :key="genre">{{ genre }}</span>
                </div>
                <p v-if="movie.director" class="movie-sample-director">导演 · {{ movie.director }}</p>
                <p v-if="movie.overview" class="movie-sample-overview">{{ movie.overview }}</p>
                <span v-if="movie.countries?.length" class="movie-sample-country">{{ movie.countries.slice(0, 2).join(' / ') }}</span>
              </div>
            </router-link>
          </div>
          <div v-else-if="!movieSamplesLoading" class="movie-sample-empty">当前片库中没有匹配的影片，请尝试其他关键词。</div>

          <button
            v-if="hasMoreMovieSamples && !movieSamplesError"
            type="button"
            class="movie-sample-more"
            :disabled="movieSamplesLoading"
            @click="loadMovieSamples(movieSampleMeta.page + 1, true)"
          >{{ movieSamplesLoading ? '读取中…' : '加载更多影片' }}</button>
        </section>
      </template>

      <router-link class="detail-back" to="/bigdata">← 返回数据大屏</router-link>
    </div>
  </main>
</template>

<style scoped>
.bigdata-detail { min-height: calc(100vh - var(--header-h)); background: var(--page-bg); color: var(--text-main); }
.detail-shell { width: min(1120px, 100%); margin: 0 auto; padding: 28px 28px 56px; }
.detail-breadcrumb { display: flex; gap: 9px; color: var(--text-3); font-size: 12px; }
.detail-breadcrumb a { color: var(--primary-brown); }
.detail-header { display: flex; align-items: flex-end; justify-content: space-between; gap: 20px; margin: 20px 0 0; padding-bottom: 20px; border-bottom: 1px solid var(--border-strong); }
.detail-eyebrow { margin: 0 0 5px; color: var(--primary-brown); font: 10px "Orbitron", sans-serif; letter-spacing: .14em; }
.detail-header h1 { color: var(--dark-brown); font-size: clamp(26px, 4vw, 36px); text-shadow: none; }
.detail-header p:last-child { margin: 7px 0 0; color: var(--text-2); font-size: 14px; }
.detail-refresh { flex: none; padding: 8px 16px; border: 1px solid var(--brand); border-radius: 999px; background: transparent; color: var(--brand); cursor: pointer; }
.detail-refresh:hover:not(:disabled) { background: var(--brand); color: #fff; }
.detail-refresh:disabled { opacity: .6; cursor: wait; }
.detail-metrics { display: grid; grid-template-columns: repeat(3, 1fr); margin: 18px 0 28px; padding: 15px 0; border-top: 1px solid var(--border); border-bottom: 1px solid var(--border); }
.detail-metrics > div { display: grid; grid-template-columns: auto 1fr; align-items: baseline; gap: 8px; }
.detail-metrics > div + div { padding-left: 22px; border-left: 1px solid var(--border); }
.detail-metrics span { grid-column: 1 / -1; color: var(--text-2); font-size: 12px; }
.detail-metrics strong { color: var(--brand); font: 700 25px "Orbitron", sans-serif; }
.detail-metrics .metric-text { font-size: 16px; }
.detail-metrics small { color: var(--text-3); font-size: 11px; }
.detail-section { padding: 8px 0 25px; }
.detail-section h2 { color: var(--dark-brown); font-size: 21px; text-shadow: none; }
.section-explainer { margin: 6px 0 18px; color: var(--text-2); font-size: 13px; }
.detail-table { width: 100%; }
.table-head, .table-row { display: grid; align-items: center; gap: 14px; }
.overview-grid { grid-template-columns: 150px 140px minmax(0, 1fr); }
.genre-grid, .decade-grid { grid-template-columns: 120px minmax(150px, 1fr) 150px 100px; }
.rating-grid { grid-template-columns: 160px minmax(150px, 1fr) 180px; }
.table-head { padding: 9px 0; border-bottom: 1px solid var(--border); color: var(--text-3); font-size: 11px; }
.table-head span:last-child, .table-row > span:last-child { text-align: right; }
.table-row { min-height: 41px; border-bottom: 1px solid rgba(216, 205, 184, .65); font-size: 13px; }
.table-row > strong { color: var(--dark-brown); }
.table-row > span { color: var(--text-2); font-variant-numeric: tabular-nums; }
.bar-value { display: flex; align-items: center; gap: 11px; }
.bar-value > span { width: 36px; color: var(--text-2); font-size: 11px; font-variant-numeric: tabular-nums; text-align: right; }
.detail-bar { display: block; height: 8px; flex: 1; overflow: hidden; border-radius: 99px; background: #e8dfd1; }
.detail-bar b { display: block; height: 100%; border-radius: inherit; background: linear-gradient(90deg, var(--brand), #d08b52); }
.detail-note { margin: 15px 0 0; color: var(--text-2); font-size: 12px; line-height: 1.8; }
.lineage-flow { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 23px 0; border-top: 1px solid var(--border); border-bottom: 1px solid var(--border); }
.lineage-step { display: flex; min-width: 0; flex-direction: column; gap: 6px; }
.lineage-step small { color: var(--primary-brown); font: 9px "Orbitron", sans-serif; }
.lineage-step strong { color: var(--dark-brown); font-size: 14px; }
.lineage-step span { color: var(--text-2); font-size: 11px; }
.lineage-flow > i { flex: none; color: var(--brand-2); font-style: normal; font-size: 19px; }
.source-table { margin-top: 24px; }
.source-head, .source-row { display: grid; grid-template-columns: 140px minmax(0, 1fr) 160px; align-items: center; gap: 15px; }
.source-head { padding: 8px 0; border-bottom: 1px solid var(--border); color: var(--text-3); font-size: 11px; }
.source-row { min-height: 42px; border-bottom: 1px solid rgba(216, 205, 184, .65); font-size: 13px; }
.source-row strong { color: var(--dark-brown); }
.source-row span { color: var(--text-2); }
.source-row small { color: var(--text-3); }
.matrix-scroll { overflow-x: auto; }
.matrix-table { width: 100%; border-collapse: separate; border-spacing: 3px; font-size: 11px; }
.matrix-table th, .matrix-table td { min-width: 55px; padding: 9px 7px; text-align: center; }
.matrix-table thead th { color: var(--text-2); font-weight: 600; }
.matrix-table tbody th { color: var(--dark-brown); font-weight: 600; text-align: left; }
.matrix-table td { color: var(--text-main); border-radius: 3px; }
.matrix-table .matrix-total { color: var(--brand); font-weight: 700; }
.sentiment-detail { display: grid; gap: 18px; max-width: 800px; padding: 8px 0; }
.sentiment-row { display: grid; grid-template-columns: 65px minmax(100px, 1fr) 70px 80px; align-items: center; gap: 14px; }
.sentiment-row > strong { color: var(--dark-brown); font-size: 13px; }
.sentiment-row > span { color: var(--brand); font-weight: 700; text-align: right; }
.sentiment-row > small { color: var(--text-3); text-align: right; }
.sentiment-row .tone-positive { background: var(--positive); }
.sentiment-row .tone-neutral { background: var(--neutral); }
.sentiment-row .tone-negative { background: var(--negative); }
.section-title-row, .samples-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: 18px; }
.section-title-row h2, .samples-heading h2 { margin-bottom: 0; }
.simulation-badge, .sample-index-badge {
  flex: none;
  padding: 6px 9px;
  border: 1px solid rgba(139, 69, 19, .22);
  border-radius: 999px;
  background: rgba(210, 105, 30, .07);
  color: var(--primary-brown);
  font: 9px "Orbitron", sans-serif;
  letter-spacing: .06em;
}
.sample-index-badge { font-family: inherit; font-size: 10px; }
.crawl-console { margin-top: 16px; padding: 18px; border: 1px solid var(--border-strong); border-radius: 12px; background: linear-gradient(135deg, #fffdf9, #f8f2e9); }
.crawl-console-head { display: flex; align-items: center; justify-content: space-between; gap: 18px; }
.crawl-console-head > div:first-child { display: grid; justify-items: start; gap: 7px; }
.crawl-console-head > div:first-child > strong { color: var(--dark-brown); font-size: 17px; }
.crawl-console-head > div:first-child > small { color: var(--text-2); font-size: 12px; }
.crawl-status { display: inline-flex; align-items: center; gap: 7px; color: var(--text-2); font-size: 11px; }
.crawl-status i { width: 7px; height: 7px; border-radius: 50%; background: #aaa; }
.status-running i { background: #38895b; box-shadow: 0 0 0 4px rgba(56, 137, 91, .12); animation: crawl-pulse 1.2s ease-in-out infinite; }
.status-paused i { background: #d08b52; }
.status-done i { background: #38895b; }
@keyframes crawl-pulse { 50% { box-shadow: 0 0 0 7px rgba(56, 137, 91, 0); } }
.crawl-controls { display: flex; flex-wrap: wrap; gap: 7px; }
.crawl-button { padding: 8px 11px; border: 1px solid var(--border-strong); border-radius: 7px; background: #fff; color: var(--dark-brown); font-size: 11px; cursor: pointer; }
.crawl-button:hover:not(:disabled) { border-color: var(--brand); color: var(--brand); }
.crawl-button:disabled { opacity: .48; cursor: not-allowed; }
.crawl-button--primary { border-color: var(--brand); background: var(--brand); color: #fff; }
.crawl-button--primary:hover:not(:disabled) { background: var(--brand-2); color: #fff; }
.crawl-progress-label { display: flex; justify-content: space-between; margin: 20px 0 7px; color: var(--text-2); font-size: 11px; }
.crawl-progress-label strong { color: var(--brand); font-variant-numeric: tabular-nums; }
.crawl-progress, .crawl-source-track { height: 7px; overflow: hidden; border-radius: 99px; background: #e9dfd1; }
.crawl-progress > i, .crawl-source-track > i { display: block; height: 100%; border-radius: inherit; background: linear-gradient(90deg, var(--brand), #d08b52); transition: width .2s linear; }
.crawl-stages { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px; margin-top: 16px; }
.crawl-stage { display: flex; align-items: center; gap: 7px; min-width: 0; color: var(--text-3); font-size: 10px; }
.crawl-stage i { display: grid; width: 21px; height: 21px; flex: none; place-items: center; border: 1px solid var(--border-strong); border-radius: 50%; font-style: normal; font-size: 9px; }
.crawl-stage.is-active { color: var(--brand); font-weight: 700; }
.crawl-stage.is-active i, .crawl-stage.is-done i { border-color: var(--brand); background: var(--brand); color: #fff; }
.crawl-metrics { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin: 14px 0; }
.crawl-metrics > div { display: grid; grid-template-columns: auto 1fr auto; align-items: baseline; gap: 5px; padding: 12px; border: 1px solid var(--border); border-radius: 9px; background: #fff; }
.crawl-metrics span { grid-column: 1 / -1; color: var(--text-2); font-size: 10px; }
.crawl-metrics strong { color: var(--brand); font: 700 20px "Orbitron", sans-serif; font-variant-numeric: tabular-nums; }
.crawl-metrics small { color: var(--text-3); font-size: 10px; }
.crawl-columns { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 14px; }
.crawl-subpanel { min-width: 0; padding: 14px; border: 1px solid var(--border); border-radius: 10px; background: #fff; }
.crawl-subpanel > header { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; margin-bottom: 12px; }
.crawl-subpanel h3 { margin: 0; color: var(--dark-brown); font-size: 13px; }
.crawl-subpanel > header > span { color: var(--text-3); font-size: 9px; }
.crawl-source + .crawl-source { margin-top: 12px; }
.crawl-source-meta { display: grid; grid-template-columns: 76px minmax(0, 1fr) auto; align-items: baseline; gap: 7px; margin-bottom: 5px; }
.crawl-source-meta strong { color: var(--dark-brown); font-size: 11px; }
.crawl-source-meta span, .crawl-source-meta small { color: var(--text-3); font-size: 9px; }
.crawl-source-meta small { text-align: right; }
.crawl-source-track { height: 5px; }
.crawl-source-count { display: flex; justify-content: space-between; margin-top: 4px; color: var(--text-3); font-size: 9px; font-variant-numeric: tabular-nums; }
.crawl-log-panel { max-height: 290px; overflow: auto; }
.crawl-log-entry { display: grid; grid-template-columns: 62px minmax(0, 1fr); gap: 8px; padding: 8px 0; border-top: 1px solid rgba(216, 205, 184, .55); color: var(--text-2); font-size: 10px; line-height: 1.5; }
.crawl-log-entry time { color: var(--text-3); font: 9px "Orbitron", sans-serif; }
.crawl-log-entry.log-success span { color: #38895b; }
.crawl-log-entry.log-warning span { color: #a76b32; }
.crawl-log-empty { padding: 25px 0; color: var(--text-3); font-size: 11px; text-align: center; }
.simulation-note { padding: 10px 12px; border-left: 3px solid var(--brand-2); background: rgba(210, 105, 30, .06); }
.source-heading { margin-top: 28px; }
.movie-samples-section { margin-top: 12px; padding-top: 24px; border-top: 1px solid var(--border-strong); }
.samples-heading { align-items: center; }
.movie-sample-search { display: flex; gap: 8px; margin: 14px 0; }
.movie-sample-search input { min-width: 0; flex: 1; padding: 10px 12px; border: 1px solid var(--border-strong); border-radius: 7px; background: #fff; color: var(--text-main); font: inherit; font-size: 12px; }
.movie-sample-search input:focus { outline: 2px solid rgba(139, 69, 19, .18); border-color: var(--brand); }
.movie-sample-search button, .movie-sample-more { padding: 9px 14px; border: 1px solid var(--brand); border-radius: 7px; background: var(--brand); color: #fff; font-size: 11px; cursor: pointer; }
.movie-sample-search button:disabled, .movie-sample-more:disabled { opacity: .55; cursor: wait; }
.movie-sample-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.movie-sample-card { display: grid; min-width: 0; grid-template-columns: 92px minmax(0, 1fr); gap: 12px; overflow: hidden; padding: 9px; border: 1px solid var(--border); border-radius: 9px; background: #fff; color: inherit; text-decoration: none; transition: border-color .16s ease, transform .16s ease, box-shadow .16s ease; }
.movie-sample-card:hover { transform: translateY(-2px); border-color: var(--brand-2); box-shadow: 0 8px 22px rgba(70, 50, 30, .1); }
.movie-sample-poster { position: relative; display: grid; min-height: 136px; place-items: center; overflow: hidden; border-radius: 5px; background: linear-gradient(145deg, #e8dfd1, #f7f2e9); color: var(--primary-brown); font: 9px "Orbitron", sans-serif; line-height: 1.6; text-align: center; }
.movie-sample-poster img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.movie-sample-rating { position: absolute; right: 4px; bottom: 4px; padding: 3px 5px; border-radius: 4px; background: rgba(30, 25, 20, .78); color: #fff; font-size: 9px; }
.movie-sample-info { min-width: 0; padding: 3px 1px; }
.movie-sample-info h3 { overflow: hidden; margin: 0; color: var(--dark-brown); font-size: 13px; text-overflow: ellipsis; white-space: nowrap; }
.movie-sample-original { overflow: hidden; margin: 3px 0; color: var(--text-3); font-size: 10px; text-overflow: ellipsis; white-space: nowrap; }
.movie-sample-facts { display: flex; flex-wrap: wrap; gap: 4px 8px; margin-top: 6px; color: var(--text-2); font-size: 9px; }
.movie-sample-tags { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 7px; }
.movie-sample-tags span { padding: 2px 6px; border-radius: 999px; background: rgba(139, 69, 19, .08); color: var(--primary-brown); font-size: 9px; }
.movie-sample-director, .movie-sample-country { display: block; overflow: hidden; margin: 6px 0 0; color: var(--text-2); font-size: 9px; text-overflow: ellipsis; white-space: nowrap; }
.movie-sample-overview { display: -webkit-box; overflow: hidden; margin: 6px 0 0; color: var(--text-3); font-size: 9px; line-height: 1.55; -webkit-box-orient: vertical; -webkit-line-clamp: 3; }
.movie-sample-more { display: block; margin: 16px auto 0; background: transparent; color: var(--brand); }
.movie-sample-more:hover:not(:disabled) { background: var(--brand); color: #fff; }
.movie-sample-empty, .movie-sample-error { padding: 16px 0; color: var(--text-2); font-size: 12px; }
.movie-sample-error { color: #8f3d21; }
.detail-error { display: flex; justify-content: space-between; gap: 15px; margin: 20px 0; padding: 12px 0; border-bottom: 1px solid rgba(181, 80, 47, .3); color: #8f3d21; }
.detail-error button { border: 0; background: transparent; color: inherit; text-decoration: underline; cursor: pointer; }
.detail-state { padding: 22px 0; color: var(--text-2); }
.detail-back { display: inline-block; margin-top: 20px; color: var(--brand); font-size: 13px; }
.detail-back:hover { color: var(--brand-2); }

@media (max-width: 680px) {
  .detail-shell { padding: 22px 16px 42px; }
  .detail-header { align-items: flex-start; }
  .detail-refresh { padding: 7px 11px; font-size: 12px; }
  .detail-metrics strong { font-size: 18px; }
  .detail-metrics > div + div { padding-left: 10px; }
  .genre-grid, .decade-grid { grid-template-columns: 76px minmax(80px, 1fr) 82px 50px; gap: 7px; }
  .overview-grid { grid-template-columns: 70px 82px minmax(0, 1fr); }
  .rating-grid { grid-template-columns: 80px minmax(80px, 1fr) 90px; gap: 7px; }
  .table-head, .table-row { font-size: 10px; }
  .bar-value { gap: 5px; }
  .bar-value > span { width: 25px; font-size: 10px; }
  .lineage-flow { align-items: stretch; flex-direction: column; }
  .lineage-flow > i { transform: rotate(90deg); align-self: center; }
  .source-head, .source-row { grid-template-columns: 84px minmax(0, 1fr) 80px; gap: 8px; }
  .source-row { font-size: 11px; }
  .source-row small { font-size: 10px; }
  .sentiment-row { grid-template-columns: 45px minmax(70px, 1fr) 50px 55px; gap: 7px; }
  .crawl-console { padding: 13px; }
  .crawl-console-head { align-items: flex-start; flex-direction: column; }
  .crawl-stages { grid-template-columns: repeat(5, minmax(86px, 1fr)); overflow-x: auto; padding-bottom: 5px; }
  .crawl-metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .crawl-columns { grid-template-columns: 1fr; }
  .crawl-source-meta { grid-template-columns: 67px minmax(0, 1fr) auto; }
  .section-title-row, .samples-heading { align-items: flex-start; flex-direction: column; gap: 8px; }
  .movie-sample-grid { grid-template-columns: 1fr; }
  .movie-sample-card { grid-template-columns: 84px minmax(0, 1fr); }
  .movie-sample-poster { min-height: 122px; }
}
</style>

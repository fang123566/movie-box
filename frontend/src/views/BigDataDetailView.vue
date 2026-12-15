<script setup>
import { computed, onMounted, ref } from 'vue'
import { api } from '../api'

const props = defineProps({ section: { type: String, required: true } })

const detailConfig = {
  overview: { title: '索引数据总览', subtitle: '查看当前电影与影评索引的规模及数据口径。' },
  genre: { title: '影片类型详情', subtitle: '比较不同类型的收录规模与平均评分。' },
  decade: { title: '影片年代详情', subtitle: '按上映年代查看影片覆盖数量和评分均值。' },
  sources: { title: '数据来源与溯源', subtitle: '查看数据从公开来源到检索索引的处理路径。' },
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

async function refreshPageData() {
  await Promise.all([loadData(), loadMovieSamples()])
}

onMounted(() => {
  void refreshPageData()
})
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
          <h2>数据来源与溯源示意</h2>
          <p class="section-explainer">以下为平台的数据处理架构说明，不代表正在运行的实时采集任务。</p>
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
.samples-heading { display: flex; align-items: center; justify-content: space-between; gap: 18px; }
.samples-heading h2 { margin-bottom: 0; }
.sample-index-badge {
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
.movie-samples-section { margin-top: 12px; padding-top: 24px; border-top: 1px solid var(--border-strong); }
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
  .samples-heading { align-items: flex-start; flex-direction: column; gap: 8px; }
  .movie-sample-grid { grid-template-columns: 1fr; }
  .movie-sample-card { grid-template-columns: 84px minmax(0, 1fr); }
  .movie-sample-poster { min-height: 122px; }
}
</style>

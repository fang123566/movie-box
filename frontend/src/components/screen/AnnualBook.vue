<template>
  <!--
    ============================================================
    影评洞察 · 一本可以翻的「数据年鉴」
    ------------------------------------------------------------
    翻页壳改用开源库 StPageFlip（MIT, npm: page-flip）实现：软页
    折角、动态内外阴影、拖拽/滑动翻页都由库负责，不再手写
    rotateY sheet；业务内容与交互仍全部保留在本页内。

    结构：20 个单页交给 PageFlip 排成跨页 ——
      页 0 卷首 / 页 1 扉页目录 / 页 2..17 八个年代左右页 /
      页 18 版权页 / 页 19 空白衬页。
      第 k 次翻页后的跨页 = (页 2k, 页 2k+1)，按年代从早到晚递增。

    翻页交互：库自带书角拖拽/滑动；悬浮箭头、键盘 ←/→、目录跳转
    仍调用同一套 PageFlip 状态，深链 ?article=eraN 直达对应年代。
    年代页内联动（选类型 / 选片）走 provide 的 ui。
    每页数字来自该年代的真实影片搜索结果，不硬编码。
    ============================================================
  -->
  <div ref="root" class="book">
    <!-- ============ 精装书封面（合盖 → 点击翻开） ============ -->
    <Transition name="book-cover">
      <section v-if="!bookOpened" key="cover" class="book-cover" aria-label="打开影评洞察">
        <div class="book-cover__scene" @click="openBook">
          <div class="book-cover__object" :class="{ 'is-opening': bookOpening }">
            <div class="book-cover__face book-cover__face--front">
              <span class="book-cover__kicker">MOVIE BOX · DATA REVIEW</span>
              <h1 class="book-cover__title">电影盒子<br /><em>数据年鉴</em></h1>
              <p class="book-cover__sub">1930 — 2026 · 按年代翻阅</p>
              <span class="book-cover__hint">点击翻开</span>
            </div>
            <div class="book-cover__face book-cover__face--spine" />
            <div class="book-cover__face book-cover__face--back" />
          </div>
        </div>
      </section>
    </Transition>

    <!-- ============ 书台 ============ -->
    <!-- 报头 / 影评流交给展厅的顶栏与底栏，书房里只保留书本身 -->
    <main class="book__stage">
      <div class="book__scaler" :style="{ transform: `scale(${scale})` }">
        <!-- PageFlip 会接管这个容器，把 20 个单页排成可读的跨页 -->
        <div ref="flipHost" class="flip-host" :class="{ 'is-ready': bookOpened }">
          <div
            v-for="(spec, i) in bookPages"
            :key="'page-' + i"
            :ref="(el) => setPageEl(el, i)"
            class="flip-page"
          >
            <component
              :is="specComp(spec)"
              v-if="specComp(spec)"
              :chapter="spec.chapter"
              :data="data"
              :page-no="spec.pageNo || 0"
              @jump="jumpTo"
            />
          </div>
          <!-- 书脊分界：只做视觉层，pointer-events:none 不挡书角拖拽与图表点击 -->
          <span class="book__spine" aria-hidden="true" />
        </div>
      </div>

      <!-- 书页里的角色对话入口（复用全站单例抽屉） -->
      <button v-if="bookOpened" type="button" class="book__talk-float" aria-label="找角色聊聊" @click="characterChat.open(ui.voicePick)">
        <span class="book__talk-dot" aria-hidden="true" />
        找角色聊聊
      </button>

      <!-- 类型竞赛入口：开源 RacingBars 的年代排名动画（浮层，不占书页） -->
      <button v-if="bookOpened" type="button" class="book__race-float" aria-label="类型竞赛" @click="raceOpen = true">
        <span class="book__race-dot" aria-hidden="true" />
        类型竞赛
      </button>

      <!-- 三个可视化浮层入口：借鉴开源效果，数据全部来自真实接口 -->
      <button v-if="bookOpened" type="button" class="book__viz-float book__viz-float--net" aria-label="关系网络" @click="openViz('network')">
        <span class="book__viz-dot" aria-hidden="true" />关系网络
      </button>
      <button v-if="bookOpened" type="button" class="book__viz-float book__viz-float--flow" aria-label="类型流图" @click="openViz('stream')">
        <span class="book__viz-dot" aria-hidden="true" />类型流图
      </button>
      <button v-if="bookOpened" type="button" class="book__viz-float book__viz-float--radar" aria-label="多维雷达" @click="openViz('radar')">
        <span class="book__viz-dot" aria-hidden="true" />多维雷达
      </button>

      <!-- 悬浮翻页按钮 -->
      <button type="button" class="book__nav book__nav--prev" :disabled="!bookOpened || flips === 0" aria-label="上一页" @click="flipBack">‹</button>
      <button type="button" class="book__nav book__nav--next" :disabled="!bookOpened || flips === SPREAD_COUNT" aria-label="下一页" @click="flipNext">›</button>

      <!-- 进度点 -->
      <nav v-if="bookOpened" class="book__dots" aria-label="篇章进度">
        <button
          v-for="(c, idx) in dotItems"
          :key="c.key"
          type="button"
          class="book__dot"
          :class="{ 'is-on': idx === activeDot }"
          :aria-label="c.zh"
          @click="jumpTo(c.flips)"
        >
          <i>{{ c.no }}</i><span>{{ c.zh }}</span>
        </button>
      </nav>
    </main>

    <!-- ===== 类型竞赛浮层（开源 RacingBars，按年代播放真实类型排名） ===== -->
    <Transition name="race-fade">
      <section v-if="raceOpen" class="race-overlay" role="dialog" aria-label="类型竞赛">
        <header class="race-overlay__head">
          <div>
            <p class="race-overlay__kicker">MOVIE BOX · DATA REVIEW</p>
            <h2>类型竞赛 <em>哪类片，在哪个年代最风光</em></h2>
          </div>
          <button type="button" class="race-overlay__close" aria-label="关闭" @click="raceOpen = false">×</button>
        </header>
        <div class="race-overlay__body">
          <GenreRace />
        </div>
        <p class="race-overlay__foot">播放 / 暂停 / 单步控件来自开源 RacingBars · 数据为检索库真实聚合</p>
      </section>
    </Transition>

    <!-- ===== 三个可视化浮层：效果借鉴开源 Demo，数据全部真实现算 ===== -->
    <Transition name="race-fade">
      <section v-if="viz === 'network'" class="race-overlay" role="dialog" aria-label="关系网络">
        <header class="race-overlay__head">
          <div>
            <p class="race-overlay__kicker">MOVIE BOX · DATA REVIEW</p>
            <h2>关系网络 <em>类型、导演与演员怎么连在一起</em></h2>
          </div>
          <button type="button" class="race-overlay__close" aria-label="关闭" @click="closeViz">×</button>
        </header>
        <div class="race-overlay__body"><MovieNetworkGraph /></div>
        <p class="race-overlay__foot">关联来自检索库共现 · 切「导演圈 / 演员圈」只看某类关系</p>
      </section>
    </Transition>

    <Transition name="race-fade">
      <section v-if="viz === 'stream'" class="race-overlay" role="dialog" aria-label="类型流图">
        <header class="race-overlay__head">
          <div>
            <p class="race-overlay__kicker">MOVIE BOX · DATA REVIEW</p>
            <h2>类型流图 <em>哪类片，在哪十年此消彼长</em></h2>
          </div>
          <button type="button" class="race-overlay__close" aria-label="关闭" @click="closeViz">×</button>
        </header>
        <div class="race-overlay__body"><GenreStreamFlow /></div>
        <p class="race-overlay__foot">带越宽 = 该年代这类片越多 · 点播放逐年扫过</p>
      </section>
    </Transition>

    <Transition name="race-fade">
      <section v-if="viz === 'radar'" class="race-overlay" role="dialog" aria-label="多维雷达">
        <header class="race-overlay__head">
          <div>
            <p class="race-overlay__kicker">MOVIE BOX · DATA REVIEW</p>
            <h2>类型多维画像 <em>评分之外，类型还差在哪</em></h2>
          </div>
          <button type="button" class="race-overlay__close" aria-label="关闭" @click="closeViz">×</button>
        </header>
        <div class="race-overlay__body"><GenreRadarCompare /></div>
        <p class="race-overlay__foot">切换综合 / 口碑 / 市场 / 体量，看同一批类型的不同侧面</p>
      </section>
    </Transition>

  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, provide, reactive, ref, watch } from 'vue'
import { PageFlip } from 'page-flip'
import { api } from '../../api'
import FrontPage from '../mag/pages/FrontPage.vue'
import GenreRace from '../mag/charts/GenreRace.vue'
import MovieNetworkGraph from '../mag/charts/MovieNetworkGraph.vue'
import GenreStreamFlow from '../mag/charts/GenreStreamFlow.vue'
import GenreRadarCompare from '../mag/charts/GenreRadarCompare.vue'
import FrontMatter from '../mag/pages/FrontMatter.vue'
import ColophonPage from '../mag/pages/ColophonPage.vue'
import MagChapterLeft from '../mag/MagChapterLeft.vue'
import MagChapterRight from '../mag/MagChapterRight.vue'
import { characterChat } from '../../composables/useCharacterChat'

/* ---------- 年代目录（第 k 跨页 = 页 2k 左 / 页 2k+1 右，逐年递增） ----------
   分段按真实影片密度切，不按十年硬切：早期影片少合并成一段，
   近年影片多拆细，保证每一跨页都有可读内容、不会空页。 */
const ERAS = [
  { key: 'era1', no: '01', zh: '1930—1989', en: 'The Early Years', icon: '◆', from: 1930, to: 1989,
    lead: '最早的一批收藏，像书架尽头的旧胶片。数量不多，却已经能看出类型与口碑的最初形状。' },
  { key: 'era2', no: '02', zh: '1990—1999', en: 'The Nineties', icon: '◆', from: 1990, to: 1999,
    lead: '九十年代：类型开始变得丰富，喜剧、奇幻与动画一起挤进这片小小的银幕。' },
  { key: 'era3', no: '03', zh: '2000—2004', en: 'New Century', icon: '◆', from: 2000, to: 2004,
    lead: '新千年的头几年，奇幻与冒险领跑，大片时代的轮廓慢慢清楚起来。' },
  { key: 'era4', no: '04', zh: '2005—2009', en: 'The Mid 2000s', icon: '◆', from: 2005, to: 2009,
    lead: '收藏量明显变多：剧情、喜剧、动作三分天下，类型之间的界限开始松动。' },
  { key: 'era5', no: '05', zh: '2010—2014', en: 'The Early 2010s', icon: '◆', from: 2010, to: 2014,
    lead: '第二个十年开场，IP、系列片与高概念类型同时抬头，榜单变得更拥挤。' },
  { key: 'era6', no: '06', zh: '2015—2019', en: 'The Late 2010s', icon: '◆', from: 2015, to: 2019,
    lead: '口碑与热度的分岔更明显：有人冲上高分，也有人留在争议里。' },
  { key: 'era7', no: '07', zh: '2020—2022', en: 'The Pandemic Years', icon: '◆', from: 2020, to: 2022,
    lead: '特殊三年，产量没有停，类型分布却悄悄换了一副面孔。' },
  { key: 'era8', no: '08', zh: '2023—2026', en: 'Right Now', icon: '◆', from: 2023, to: 2026,
    lead: '最新的一段收藏还在增长：这是电影盒子此刻正在记录的银幕。' },
]
const CHAPTERS = ERAS

/* 页码 → 页面规格：1 扉页 / 18 版权页 / 偶数 2k = 第 k 章左页 / 奇数 2k+1 = 第 k 章右页 */
function pageSpec(pageNo) {
  if (pageNo === 1) return { kind: 'front' }
  if (pageNo === 18) return { kind: 'colophon' }
  if (pageNo >= 2 && pageNo <= 17) {
    if (pageNo % 2 === 0) {
      const ch = CHAPTERS[pageNo / 2 - 1]
      return ch ? { kind: 'chapter-left', chapter: ch } : null
    }
    const ch = CHAPTERS[(pageNo - 1) / 2 - 1]
    return ch ? { kind: 'chapter-right', chapter: ch } : null
  }
  return null
}

const SPREAD_COUNT = 9          // 跨页数：卷首跨页 + 8 章 + 版权页
const PAGE_COUNT = SPREAD_COUNT * 2 + 2 // 首尾各一张衬页，共 20 个单页

/* ---------- 书开合 ---------- */
const bookOpened = ref(false)
const bookOpening = ref(false)
/* 类型竞赛浮层（开源 RacingBars） */
const raceOpen = ref(false)
/* 三个可视化浮层：network 关系网 / stream 类型流图 / radar 多维雷达 */
const viz = ref('')
function openViz(kind) { raceOpen.value = false; viz.value = kind }
function closeViz() { viz.value = '' }
function anyOverlayOpen() { return raceOpen.value || !!viz.value }
function openBook() {
  if (bookOpening.value) return
  bookOpening.value = true
  setTimeout(() => { bookOpened.value = true; bookOpening.value = false }, 850)
}

/* ---------- PageFlip 翻页状态 ---------- */
const flipHost = ref(null)
const pageEls = []
let pageFlip = null
const flips = ref(0) // 已翻过的跨页数 0..9，左页下标 = flips * 2

function setPageEl(el, i) {
  if (el) pageEls[i] = el
}

/* 20 个单页：0 卷首 / 1 扉页 / 2..17 八章 / 18 版权页 / 19 空白衬页 */
const bookPages = [
  { kind: 'matter', pageNo: 0 },
  { kind: 'front', pageNo: 1 },
  ...Array.from({ length: 16 }, (_, i) => {
    const spec = pageSpec(i + 2)
    return spec ? { ...spec, pageNo: i + 2 } : { kind: 'blank', pageNo: 0 }
  }),
  { kind: 'colophon', pageNo: 18 },
  { kind: 'blank', pageNo: 0 },
]

function initPageFlip(startPage = 0) {
  if (!flipHost.value || pageFlip) return
  const items = pageEls.filter(Boolean)
  if (items.length !== PAGE_COUNT) return

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  pageFlip = new PageFlip(flipHost.value, {
    width: 710,
    height: 900,
    size: 'fixed',
    autoSize: false,
    usePortrait: false,
    showCover: false,
    startPage,
    drawShadow: true,
    flippingTime: reduceMotion ? 1 : 820,
    maxShadowOpacity: 0.72,
    mobileScrollSupport: true,
    clickEventForward: true,
    useMouseEvents: true,
    disableFlipByClick: true,
    showPageCorners: true,
    swipeDistance: 36,
  })
  pageFlip.on('flip', (e) => {
    const idx = typeof e?.data === 'number' ? e.data : pageFlip.getCurrentPageIndex()
    flips.value = Math.max(0, Math.min(SPREAD_COUNT, Math.floor(idx / 2)))
  })
  pageFlip.loadFromHTML(items)
  flips.value = Math.floor(startPage / 2)
}

/* 库把「点整页翻页」关掉了以保护图表点击；程序化翻页时临时放行 */
function animateFlip(action) {
  if (!pageFlip) return
  const setting = pageFlip.getSettings()
  const old = setting.disableFlipByClick
  setting.disableFlipByClick = false
  action()
  setting.disableFlipByClick = old
}
function flipNext() { animateFlip(() => pageFlip.flipNext()) }
function flipBack() { animateFlip(() => pageFlip.flipPrev()) }
function jumpTo(target) {
  const t = Math.max(0, Math.min(SPREAD_COUNT, Number(target) || 0))
  if (!pageFlip) { flips.value = t; return }
  pageFlip.turnToPage(t * 2) // 目录直达不做连续动画，避免长距离翻阅卡顿
  flips.value = t
}

/* 单页组件映射 */
function specComp(spec) {
  if (!spec) return null
  if (spec.kind === 'matter') return FrontMatter
  if (spec.kind === 'front') return FrontPage
  if (spec.kind === 'colophon') return ColophonPage
  if (spec.kind === 'blank') return null
  return spec.kind === 'chapter-left' ? MagChapterLeft : MagChapterRight
}

/* 进度点：扉页(0) + 8 章 + 版权页(9) */
const dotItems = computed(() => [
  { key: 'front', no: '封', zh: '目录', flips: 0 },
  ...CHAPTERS.map((c, i) => ({ key: c.key, no: c.no, zh: c.zh, flips: i + 1 })),
  { key: 'colophon', no: '尾', zh: '版权页', flips: SPREAD_COUNT },
])
const activeDot = computed(() => flips.value)

/* ---------- 缩放：基准 1440×920，按书房实际舞台尺寸等比缩放 ---------- */
const scale = ref(1)
function fitScale() {
  const stage = root.value?.querySelector('.book__stage')
  if (!stage) return
  // 舞台由展厅顶栏 / 底栏 / 导览条夹出，直接用实测尺寸，
  // 不再自己猜「导航 60 + 报头 46 + 影评流 34」（书房没有后两者）。
  const w = (stage.clientWidth - 56) / 1440
  const h = (stage.clientHeight - 44) / 920
  scale.value = Math.max(0.3, Math.min(1.12, w, h))
}
/** 切换跨页 / 抽屉开合后舞台尺寸可能变化，重算一次 */
watch(() => [bookOpened.value, characterChat.visible.value], () => nextTick(fitScale))

/* ---------- 键盘 ---------- */
function onKey(e) {
  // 全局角色抽屉打开时把键盘让给它（Esc 由抽屉自己处理），避免打字触发翻页
  if (characterChat.visible.value) return
  // 任一浮层打开时：Esc 关闭，其余键让给图表/库，不翻书页
  if (anyOverlayOpen()) {
    if (e.key === 'Escape') { raceOpen.value = false; viz.value = '' }
    return
  }
  if (!bookOpened.value) return
  if (e.key === 'ArrowRight') flipNext()
  else if (e.key === 'ArrowLeft') flipBack()
}

/* ---------- 真实数据（全部后端现算） ---------- */
const data = reactive({
  movies: [], sentiment: null, trends: null, matrix: null, boxOffice: null,
  douban: null, polarizing: null, regions: null, correlations: null, flows: null,
  knowledge: null, // 类型/导演/演员共现图，供关系网络浮层
  eras: {}, // 八个年代段各自的真实影片与类型分布
})
/* 篇章页间联动状态（选中项跨页共享） */
const ui = reactive({
  boxYear: null, boxPick: null, genre: null, decade: null, eraGenre: null,
  gapPick: null, director: null, region: null, voicePick: null,
})
provide('mag-ui', ui)
provide('mag-data', data)

/* 书壳根节点：缩放按舞台实测尺寸计算（影评流由展厅底栏统一承担） */
const root = ref(null)

/* 书房挂载时舞台还处于 v-show 隐藏态（大厅先出场），实测尺寸为 0；
   用 ResizeObserver 等展厅真正显示后再按真实舞台缩放，避免书缩成一枚邮票。 */
let stageRO = null
onMounted(async () => {
  fitScale()
  const stageEl = root.value?.querySelector('.book__stage')
  if (stageEl && window.ResizeObserver) {
    stageRO = new ResizeObserver(() => fitScale())
    stageRO.observe(stageEl)
  }
  window.addEventListener('resize', fitScale)
  window.addEventListener('keydown', onKey)

  const q = new URLSearchParams(location.search).get('article')
  const idx = CHAPTERS.findIndex((c) => c.key === q)
  // 默认直接翻开第一个年代跨页；目录仍保留在进度条第 0 位可随时回看
  const startPage = idx >= 0 ? (idx + 1) * 2 : 2
  if (q) bookOpened.value = true
  await nextTick()
  initPageFlip(startPage)

  const pages = await Promise.all(
    [1, 2].map((page) => api.searchMovies({ size: 50, sort: 'popularity', with_facets: false, page }).catch(() => null)),
  )
  const seen = new Set()
  const all = []
  for (const r of pages) for (const m of r?.hits || []) {
    if (seen.has(m.movie_id)) continue
    seen.add(m.movie_id)
    all.push(m)
  }
  data.movies = all

  // 八个年代段：每段真实影片 + 类型分布（搜索接口 year_from/year_to 现算）
  const eraBatches = await Promise.all(ERAS.map(async (era) => {
    const first = await api.searchMovies({
      size: 50, sort: 'rating', with_facets: false, page: 1,
      year_from: era.from, year_to: era.to,
    }).catch(() => null)
    if (!first) return [era.key, { total: 0, movies: [], genres: [] }]
    const total = first.meta?.total || 0
    const rest = total > 50
      ? await Promise.all(Array.from({ length: Math.min(4, Math.ceil(total / 50) - 1) }, (_, i) =>
          api.searchMovies({ size: 50, sort: 'rating', with_facets: false, page: i + 2, year_from: era.from, year_to: era.to }).catch(() => null)))
      : []
    const movies = []
    const ids = new Set()
    for (const r of [first, ...rest]) for (const m of r?.hits || []) {
      if (ids.has(m.movie_id)) continue
      ids.add(m.movie_id)
      movies.push(m)
    }
    const counts = new Map()
    for (const m of movies) for (const g of m.genres_zh || []) counts.set(g, (counts.get(g) || 0) + 1)
    const genres = [...counts.entries()]
      .map(([genre, count]) => ({ genre, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10)
    return [era.key, { total, movies, genres }]
  }))
  for (const [key, value] of eraBatches) data.eras[key] = value

  api.sentimentStats().then((d) => { data.sentiment = d }).catch(() => {})
  api.trends().then((d) => { data.trends = d }).catch(() => {})
  api.matrix().then((d) => { data.matrix = d }).catch(() => {})
  api.boxOffice(24).then((d) => { data.boxOffice = d }).catch(() => {})
  api.doubanInsights().then((d) => { data.douban = d }).catch(() => {})
  api.polarizing().then((d) => { data.polarizing = d }).catch(() => {})
  api.regions().then((d) => { data.regions = d }).catch(() => {})
  api.correlations().then((d) => { data.correlations = d }).catch(() => {})
  api.flows().then((d) => { data.flows = d }).catch(() => {})
  api.knowledgeGraph().then((d) => { data.knowledge = d }).catch(() => {})
  // 数据到达后页面高度可能变化，重算一次缩放（舞台高度由外层展厅决定）
  nextTick(fitScale)
})

onBeforeUnmount(() => {
  stageRO?.disconnect()
  window.removeEventListener('resize', fitScale)
  window.removeEventListener('keydown', onKey)
  if (pageFlip) {
    try { pageFlip.ui?.removeHandlers?.() } catch { /* 库内部实现变化时忽略 */ }
    try { pageFlip.destroy() } catch { /* 组件卸载时 DOM 可能已移除 */ }
    pageFlip = null
  }
})
</script>

<style scoped>
/* ============ 书壳 ============ */
.book {
  position: relative;
  /* 导航栏常驻，.app-main 已经是扣除 60px 导航后的一屏；不能再用 100vh 叠加 */
  height: 100%;
  display: flex;
  flex-direction: column;
  background:
    radial-gradient(ellipse at 50% 0%, rgba(139, 115, 85, 0.14), transparent 55%),
    linear-gradient(180deg, #E9DFC9, #D8CBB0);
  color: #33291C;
  overflow: hidden;
}
/* 书页里的角色对话入口：暖白纸上做实底棕金胶囊，和展厅返回按钮同一套语言 */
.book__talk-float {
  position: absolute; z-index: 32; top: 8px; right: 10px;
  display: inline-flex; align-items: center; gap: 7px;
  padding: 7px 15px;
  border: 2px solid #5C4326;
  border-radius: 255px 16px 225px 16px / 16px 225px 16px 255px;
  background: linear-gradient(160deg, #A0522D, #8B4513);
  color: #FFF6E9; font-size: 12px; font-weight: 700; letter-spacing: 0.06em;
  box-shadow: 3px 3px 0 rgba(74, 40, 20, 0.28);
  cursor: pointer;
  transition: transform 0.16s ease, box-shadow 0.16s ease;
}
.book__talk-float:hover { transform: translate(1px, 1px); box-shadow: 1px 1px 0 rgba(74, 40, 20, 0.3); }
.book__talk-dot {
  width: 6px; height: 6px; border-radius: 50%;
  background: currentColor;
  box-shadow: 0 0 0 3px rgba(255, 246, 233, 0.24);
}
/* 类型竞赛入口：与角色按钮同一套语言，靠左下、错开避免重叠 */
.book__race-float {
  position: absolute; z-index: 32; top: 8px; right: 152px;
  display: inline-flex; align-items: center; gap: 7px;
  padding: 7px 15px;
  border: 2px solid #5C4326;
  border-radius: 255px 16px 225px 16px / 16px 225px 16px 255px;
  background: linear-gradient(160deg, #B45309, #92400E);
  color: #FFF6E9; font-size: 12px; font-weight: 700; letter-spacing: 0.06em;
  box-shadow: 3px 3px 0 rgba(74, 40, 20, 0.28);
  cursor: pointer;
  transition: transform 0.16s ease, box-shadow 0.16s ease;
}
.book__race-float:hover { transform: translate(1px, 1px); box-shadow: 1px 1px 0 rgba(74, 40, 20, 0.3); }
.book__race-dot {
  width: 6px; height: 6px; border-radius: 50%;
  background: currentColor;
  box-shadow: 0 0 0 3px rgba(255, 246, 233, 0.24);
}
/* 三个可视化入口：与竞赛按钮同一套棕金胶囊语言，排在竞赛按钮右侧一行 */
.book__viz-float {
  position: absolute; z-index: 32; top: 8px;
  display: inline-flex; align-items: center; gap: 7px;
  padding: 7px 13px;
  border: 2px solid #5C4326;
  border-radius: 255px 16px 225px 16px / 16px 225px 16px 255px;
  color: #FFF6E9; font-size: 11px; font-weight: 700; letter-spacing: 0.05em;
  box-shadow: 3px 3px 0 rgba(74, 40, 20, 0.28);
  cursor: pointer;
  transition: transform 0.16s ease, box-shadow 0.16s ease;
}
.book__viz-float:hover { transform: translate(1px, 1px); box-shadow: 1px 1px 0 rgba(74, 40, 20, 0.3); }
.book__viz-float--net { right: 294px; background: linear-gradient(160deg, #A0522D, #7C3F14); }
.book__viz-float--flow { right: 424px; background: linear-gradient(160deg, #0F766E, #0B5852); }
.book__viz-float--radar { right: 554px; background: linear-gradient(160deg, #4A7FB5, #35618C); }
.book__viz-dot {
  width: 6px; height: 6px; border-radius: 50%;
  background: currentColor;
  box-shadow: 0 0 0 3px rgba(255, 246, 233, 0.24);
}

/* ============ 类型竞赛浮层 ============ */
.race-overlay {
  position: absolute; inset: 0; z-index: 80;
  display: flex; flex-direction: column;
  padding: 22px 28px 14px;
  background:
    radial-gradient(ellipse at 50% 0%, rgba(139, 115, 85, 0.14), transparent 60%),
    linear-gradient(180deg, #F2E9D5, #E4D7BC);
}
.race-overlay__head {
  flex: 0 0 auto;
  display: flex; align-items: flex-start; justify-content: space-between;
  padding-bottom: 12px;
  border-bottom: 2px solid #2A1F14;
}
.race-overlay__kicker {
  margin: 0 0 5px;
  font-family: 'Orbitron', sans-serif; font-size: 9px; letter-spacing: 3px; color: #A63030;
}
.race-overlay__head h2 {
  margin: 0; font-family: Georgia, 'Songti SC', serif; font-size: 26px; color: #2A1F14;
}
.race-overlay__head h2 em {
  display: inline; margin-left: 12px; font-style: italic; font-size: 14px; color: #9A8264;
}
.race-overlay__close {
  border: none; background: transparent; cursor: pointer;
  font-size: 30px; line-height: 1; color: #8B4513;
}
.race-overlay__close:hover { color: #A63030; }
.race-overlay__body {
  flex: 1 1 auto; min-height: 0;
  margin-top: 12px;
  padding: 10px 14px;
  background: #FFFDF6;
  border: 1px solid rgba(107, 78, 46, 0.3);
  box-shadow: 0 10px 30px rgba(58, 42, 26, 0.16);
}
.race-overlay__foot {
  flex: 0 0 auto; margin: 8px 0 0; text-align: right;
  font-size: 9.5px; letter-spacing: 0.5px; color: #9A8264;
}
.race-fade-enter-active, .race-fade-leave-active { transition: opacity 0.22s ease; }
.race-fade-enter-from, .race-fade-leave-to { opacity: 0; }

/* ============ 书台 ============ */
.book__stage {
  flex: 1 1 auto;
  min-height: 0;
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
}
.book__scaler {
  width: 1440px;
  height: 920px;
  flex: 0 0 auto;
  transform-origin: center center;
}
/* ============ StPageFlip 容器与单页 ============ */
.flip-host {
  position: relative;
  width: 1440px;
  height: 920px;
  opacity: 0;
  transition: opacity 0.5s ease 0.15s;
}
.flip-host.is-ready { opacity: 1; }

/* PageFlip 会把单页移进自己的 .stf__block；这里只管纸面质感 */
.flip-page {
  box-sizing: border-box;
  background:
    repeating-linear-gradient(0deg, transparent 0 31px, rgba(139, 107, 71, 0.028) 31px 32px),
    #FBF6E9;
  overflow: hidden;
}
.flip-page.--left {
  border-radius: 4px 0 0 4px;
  box-shadow: inset -14px 0 22px -16px rgba(60, 40, 22, 0.32);
}
.flip-page.--right {
  border-radius: 0 4px 4px 0;
  box-shadow: inset 14px 0 22px -16px rgba(60, 40, 22, 0.32);
}

/* 中心书脊：跨越静态页与翻页动画，始终给出明确的左右分界 */
.book__spine {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 50%;
  width: 26px;
  transform: translateX(-50%);
  z-index: 40;
  pointer-events: none;
  background:
    linear-gradient(90deg,
      rgba(63, 43, 25, 0) 0%,
      rgba(63, 43, 25, 0.12) 28%,
      rgba(63, 43, 25, 0.2) 50%,
      rgba(63, 43, 25, 0.12) 72%,
      rgba(63, 43, 25, 0) 100%);
}
.book__spine::after {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  left: 50%;
  width: 1px;
  background: rgba(63, 43, 25, 0.28);
}

/* 悬浮翻页按钮 */
.book__nav {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  z-index: 30;
  width: 46px;
  height: 46px;
  border-radius: 50%;
  border: 1px solid rgba(107, 78, 46, 0.4);
  background: rgba(251, 246, 233, 0.92);
  color: #8B4513;
  font-size: 26px;
  line-height: 1;
  cursor: pointer;
  box-shadow: 0 6px 18px rgba(58, 42, 26, 0.25);
  transition: background 0.2s ease, color 0.2s ease, opacity 0.2s ease;
}
.book__nav:hover:not(:disabled) { background: #A63030; color: #FFF6E6; }
.book__nav:disabled { opacity: 0.3; cursor: default; }
.book__nav--prev { left: 14px; }
.book__nav--next { right: 14px; }

/* 进度点 */
.book__dots {
  position: absolute;
  bottom: 8px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 30;
  display: flex;
  gap: 3px;
  padding: 5px 10px;
  border-radius: 20px;
  background: rgba(46, 36, 25, 0.85);
  backdrop-filter: blur(4px);
  max-width: 96vw;
  overflow-x: auto;
  scrollbar-width: none;
}
.book__dots::-webkit-scrollbar { display: none; }
.book__dot {
  display: flex;
  align-items: center;
  gap: 5px;
  border: none;
  background: transparent;
  cursor: pointer;
  padding: 3px 7px;
  border-radius: 12px;
  white-space: nowrap;
  transition: background 0.2s ease;
}
.book__dot i { font-style: normal; font-family: 'Orbitron', sans-serif; font-size: 8px; color: #B89B6C; }
.book__dot span { font-size: 10.5px; color: #D9CBB2; letter-spacing: 1px; }
.book__dot:hover { background: rgba(245, 234, 212, 0.12); }
.book__dot.is-on { background: #A63030; }
.book__dot.is-on i, .book__dot.is-on span { color: #FFF6E6; }

/* ============ 精装书封面（只在书房舞台内展开，不盖住展厅顶栏） ============ */
.book-cover {
  position: absolute;
  inset: 0;
  z-index: 60;
  display: flex;
  align-items: center;
  justify-content: center;
  background:
    radial-gradient(ellipse at 50% 30%, rgba(139, 115, 85, 0.18), transparent 60%),
    linear-gradient(180deg, #E7DECB, #CFC3A8);
}
.book-cover__scene { perspective: 1600px; }
.book-cover__object {
  position: relative;
  width: 340px;
  height: 470px;
  transform-style: preserve-3d;
  transform: rotateY(0deg);
  transition: transform 0.8s cubic-bezier(0.5, 0, 0.2, 1);
  cursor: pointer;
}
.book-cover__object.is-opening { transform: rotateY(-160deg); }
.book-cover__face { position: absolute; inset: 0; backface-visibility: hidden; }
.book-cover__face--front {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 14px;
  padding: 36px 28px;
  background:
    linear-gradient(120deg, rgba(255, 244, 214, 0.06), transparent 40%),
    linear-gradient(160deg, #4A3826, #33261A 70%);
  border: 1px solid rgba(166, 124, 46, 0.5);
  box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.3), inset 0 0 60px rgba(0, 0, 0, 0.4), 0 24px 70px rgba(40, 28, 16, 0.5);
  color: #E8D5A8;
  text-align: center;
  border-radius: 3px 10px 10px 3px;
}
.book-cover__face--front::before {
  content: '';
  position: absolute;
  inset: 12px;
  border: 1px solid rgba(166, 124, 46, 0.55);
  border-radius: 2px;
  pointer-events: none;
}
.book-cover__kicker { font-family: 'Orbitron', sans-serif; font-size: 9px; letter-spacing: 0.34em; color: rgba(196, 164, 96, 0.85); }
.book-cover__title {
  font-family: Georgia, 'Noto Serif SC', serif;
  font-size: 44px;
  line-height: 1.15;
  font-weight: 700;
  color: #E8D5A8;
  text-shadow: 0 1px 0 rgba(0, 0, 0, 0.4);
}
.book-cover__title em { font-style: normal; color: #C4A460; }
.book-cover__sub {
  font-family: 'Noto Serif SC', 'Songti SC', 'Microsoft YaHei', serif;
  font-size: 13px;
  letter-spacing: 0.22em;
  color: rgba(232, 213, 168, 0.72);
}
.book-cover__hint {
  margin-top: 22px;
  font-size: 11px;
  letter-spacing: 0.18em;
  color: rgba(232, 213, 168, 0.55);
  animation: book-hint-pulse 2.2s ease-in-out infinite;
}
@keyframes book-hint-pulse { 0%, 100% { opacity: 0.45; } 50% { opacity: 0.95; } }
.book-cover__face--spine {
  width: 34px;
  left: -17px;
  transform: rotateY(90deg);
  background: linear-gradient(180deg, #3A2C1E, #2A1F14);
  border: 1px solid rgba(166, 124, 46, 0.35);
}
.book-cover__face--back {
  transform: rotateY(180deg);
  background: linear-gradient(160deg, #3A2C1E, #2A1F14);
  border: 1px solid rgba(166, 124, 46, 0.35);
  border-radius: 10px 3px 3px 10px;
}
.book-cover-leave-active { transition: opacity 0.4s ease 0.35s; }
.book-cover-leave-to { opacity: 0; }

@media (prefers-reduced-motion: reduce) {
  .flip-host { transition: none; }
  .book-cover__hint { animation: none; }
}
</style>

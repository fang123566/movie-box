<template>
  <!--
    ============================================================
    口碑排名展厅 · 单屏小多图排版（2026-12-05 重排）
    ------------------------------------------------------------
    用户诉求：「都固定在一个页面里面，不要纵向太长」。
      · 撤掉 RoomSection 章节大标题——每个图表组件自带小标题，不再重复占位
      · 11 张真实数据图压成三行网格，一屏铺满、零纵向滚动
      · 刊头压缩成一条横带：左边标题、右边三个真实数字
      · 仍是通栏无框纸面，只用细线分区，无卡片外框
    交互全部来自成熟开源：ECharts scatter/sankey/wordCloud/rose/line、
    D3 chord。所有数字来自真实接口，不硬编码。
    ============================================================
  -->
  <div ref="root" class="rank-room">
    <!-- ============ 刊头：一条横带 ============ -->
    <header class="rr__masthead">
      <div class="rr__masthead-l">
        <p class="rr__kicker">
          <span class="rr__kicker-icon">📈</span>
          <span>Word of Mouth</span>
          <i class="rr__kicker-rule" />
          <span class="rr__kicker-meta">电影盒子 · 数据展厅 / 01</span>
        </p>
        <h1 class="rr__title">口碑排名<small>Who climbed, who slipped</small></h1>
      </div>
      <div class="rr__masthead-side">
        <div v-for="(s, i) in heroStats" :key="s.label" class="rr__stat">
          <span class="rr__stat-label">{{ s.label }}</span>
          <strong class="rr__stat-num"><RollingNumber :value="s.value" :duration="1400 + i * 160" /></strong>
        </div>
      </div>
    </header>

    <!-- ============ 三行网格：一屏铺满 ============ -->
    <div class="rr__board">
      <!-- 行 1：位次折线 / 评分气泡 / 观众热词 / 情感玫瑰 -->
      <div class="rr__row rr__row--twin">
        <section class="rr__col"><BumpChart :matrix="matrix" /></section>
        <section class="rr__col"><RankScatter :movies="movies" @pick="goMovie" /></section>
        <section class="rr__col"><RankWordCloud :words="topics?.keywords || []" @pick="onWordPick" /></section>
        <section class="rr__col"><RankMoodRose :sentiment="sentiment" /></section>
      </div>

      <!-- 行 2：类型面积流 / 类型性格雷达 / 谁拍什么桑基 / 豆瓣口碑 -->
      <div class="rr__row rr__row--trio">
        <section class="rr__col"><RankGenreFlow :matrix="matrix" @pick="onFlowPick" /></section>
        <section class="rr__col"><RankSentimentRadar :profiles="correlations?.profiles || []" /></section>
        <section class="rr__col"><RankSankey :movies="movies" @pick="onSankeyPick" /></section>
        <section class="rr__col rr__col--douban"><DoubanPanel :douban="douban" /></section>
      </div>

      <!-- 行 3：海报轨 / 合作网络(弦图·雷达切换) / 三层流向桑基 -->
      <div class="rr__row rr__row--bottom">
        <section class="rr__col rr__col--rail"><PosterRail :movies="displayRail" /></section>
        <section class="rr__col rr__col--deep">
          <div class="rr__switch">
            <button
              v-for="t in deepTabs"
              :key="t.key"
              type="button"
              class="rr__switch-btn"
              :class="{ 'is-on': deepTab === t.key }"
              @click="deepTab = t.key"
            >{{ t.label }}</button>
          </div>
          <div class="rr__deep-body">
            <GenreChord v-if="deepTab === 'chord'" :knowledge="knowledge" />
            <GenreRadarPanel v-else :correlations="correlations" />
          </div>
        </section>
        <section class="rr__col"><RankFlowSankey :flows="flows" @pick="onSankeyFlowPick" /></section>
      </div>
    </div>
  </div>
</template>

<script setup>
// ============================================================
// 口碑排名：单屏小多图（11 张真数据图压进三行网格，零纵向滚动）
// 数字全部来自真实接口；交互来自 ECharts / D3 官方示例。
// ============================================================
import { computed, ref } from 'vue'
import BumpChart from './BumpChart.vue'
import RankScatter from './RankScatter.vue'
import RankSankey from './RankSankey.vue'
import DoubanPanel from './DoubanPanel.vue'
import PosterRail from './PosterRail.vue'
import GenreRadarPanel from './GenreRadarPanel.vue'
import GenreChord from './GenreChord.vue'
import RollingNumber from './RollingNumber.vue'
import RankWordCloud from './RankWordCloud.vue'
import RankMoodRose from './RankMoodRose.vue'
import RankGenreFlow from './RankGenreFlow.vue'
import RankSentimentRadar from './RankSentimentRadar.vue'
import RankFlowSankey from './RankFlowSankey.vue'
import { useReveal } from '../../composables/useReveal.js'

const root = ref(null)
useReveal(root)

const deepTab = ref('chord')
const deepTabs = [
  { key: 'chord', label: '合作弦图' },
  { key: 'radar', label: '类型雷达' },
]

const props = defineProps({
  matrix: { type: Object, default: null },
  douban: { type: Object, default: null },
  sentiment: { type: Object, default: null },
  movies: { type: Array, default: () => [] },
  correlations: { type: Object, default: null },
  knowledge: { type: Object, default: null },
  topics: { type: Object, default: null },   // /insights/topics 真实主题词（词云）
  flows: { type: Object, default: null },    // /insights/flows 真实三层流向（桑基）
  movieTotal: { type: Number, default: 0 },
  reviewTotal: { type: Number, default: 0 },
})

const heroStats = computed(() => [
  { value: props.movieTotal || 0, label: '收录影片' },
  { value: props.reviewTotal || 0, label: '影评总数' },
  { value: props.sentiment?.by_genre?.length || 0, label: '口碑类型维度' },
])

function goMovie(m) {
  if (m?.movie_id) window.location.hash = `#/movie/${encodeURIComponent(m.movie_id)}`
}

const picked = ref(null)
function onSankeyPick(p) {
  picked.value = picked.value?.name === p.name ? null : p
}
const railMovies = computed(() => {
  const all = props.movies || []
  if (!picked.value) return all
  const { kind, name } = picked.value
  return kind === 'director'
    ? all.filter((m) => String(m.director || '').trim() === name)
    : all.filter((m) => (m.genres_zh || []).includes(name))
})

/* 点词云里的词 → 海报轨筛出标题/类型含该词的真片（英文词对类型，中文词对标题） */
const wordPicked = ref(null)
function onWordPick(w) {
  wordPicked.value = wordPicked.value === w.word ? null : w.word
  picked.value = null
}
const wordRail = computed(() => {
  if (!wordPicked.value) return null
  const q = wordPicked.value.toLowerCase()
  return (props.movies || []).filter((m) =>
    String(m.title || '').toLowerCase().includes(q) ||
    (m.genres || []).some((g) => String(g).toLowerCase().includes(q)) ||
    (m.genres_zh || []).some((g) => String(g).includes(q)),
  )
})
/* 面积流点年份/类型 → 只筛该类型真片（海报轨联动） */
function onFlowPick(p) {
  if (!p?.genre) return
  picked.value = picked.value?.name === p.genre ? null : { kind: 'genre', name: p.genre }
  wordPicked.value = null
}
/* 桑基点节点 → 名字形如 G·剧情 / D·2010s / T·8 分以上，剥前缀按类型筛 */
function onSankeyFlowPick(p) {
  if (!p?.name) return
  const name = String(p.name).replace(/^[GDT]·/, '')
  if (!/^\d{4}s$/.test(name) && !name.includes('分')) {
    picked.value = picked.value?.name === name ? null : { kind: 'genre', name }
    wordPicked.value = null
  }
}
/* 海报轨：词云筛选优先，其次桑基/导演筛选 */
const displayRail = computed(() => wordRail.value || railMovies.value)
</script>

<style scoped>
/* ============================================================
   单屏小多图：整页锁在一屏内，没有外框、没有硬阴影。
   刊头一条横带 + 三行网格铺满，只靠细线分区。
   ============================================================ */
.rank-room {
  height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 0;
}

/* ---------- 刊头：一条横带，左标题右数字 ---------- */
.rr__masthead {
  flex: none;
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 24px;
  padding: 2px 0 10px;
  border-bottom: 1px solid rgba(107, 78, 46, 0.26);
}
.rr__kicker {
  display: flex; align-items: center; gap: 9px; margin: 0;
  font-family: var(--u-font-tech, 'Orbitron'), sans-serif;
  font-size: 9px; letter-spacing: 2px; text-transform: uppercase;
  color: #9A3412; font-weight: 700;
}
.rr__kicker-icon { font-size: 13px; letter-spacing: 0; }
.rr__kicker-rule { flex: none; width: 26px; height: 1px; background: rgba(154, 52, 18, 0.5); }
.rr__kicker-meta { color: rgba(107, 78, 46, 0.72); letter-spacing: 1px; font-size: 8.5px; white-space: nowrap; }
.rr__title {
  margin: 4px 0 0;
  font-family: var(--u-font-cn, 'Source Han Sans SC'), serif;
  font-size: clamp(30px, 3vw, 46px); font-weight: 900;
  line-height: 1; letter-spacing: 2px; color: #7C2D12;
}
.rr__title small {
  display: inline-block; margin-left: 14px; vertical-align: middle;
  font-family: var(--u-font-tech, 'Orbitron'), sans-serif;
  font-size: 9px; font-weight: 500; letter-spacing: 3px; text-transform: uppercase;
  color: rgba(122, 92, 48, 0.75);
}
.rr__masthead-side { display: flex; align-items: flex-end; gap: 26px; }
.rr__stat {
  display: flex; flex-direction: column; align-items: flex-end; gap: 2px;
  min-width: 86px; padding-right: 14px;
  border-right: 1px solid rgba(139, 107, 71, 0.2);
}
.rr__stat:last-child { border-right: 0; padding-right: 0; }
.rr__stat-label { font-size: 10px; letter-spacing: 1px; color: #6B5238; white-space: nowrap; }
.rr__stat-num {
  font-family: Georgia, 'Times New Roman', serif;
  font-size: clamp(22px, 2.2vw, 32px); font-weight: 700; line-height: 1;
  color: #7C2D12; font-variant-numeric: tabular-nums;
}

/* ---------- 三行网格：等分可用高度，零滚动 ---------- */
.rr__board {
  flex: 1 1 auto;
  min-height: 0;
  display: grid;
  grid-template-rows: repeat(3, minmax(0, 1fr));
}
.rr__row {
  min-height: 0;
  display: grid;
  gap: 0;
  border-bottom: 1px solid rgba(107, 78, 46, 0.16);
}
.rr__row:last-child { border-bottom: 0; }
/* 四列：位次折线 / 评分气泡 / 热词 / 玫瑰 */
.rr__row--twin {
  grid-template-columns: minmax(0, 1.12fr) minmax(0, 1.08fr) minmax(0, 1fr) minmax(0, 0.8fr);
}
/* 四列：面积流 / 类型雷达 / 谁拍什么桑基 / 豆瓣口碑 */
.rr__row--trio {
  grid-template-columns: minmax(0, 1.14fr) minmax(0, 0.92fr) minmax(0, 1.06fr) minmax(0, 0.88fr);
}
/* 三列：海报轨 / 合作网络 / 三层流向 */
.rr__row--bottom {
  grid-template-columns: minmax(0, 1.06fr) minmax(0, 1.06fr) minmax(0, 1.42fr);
}
.rr__col {
  position: relative;
  min-width: 0; min-height: 0;
  padding: 5px 14px 3px;
  border-left: 1px solid rgba(107, 78, 46, 0.2);
}
.rr__col:first-child { border-left: 0; padding-left: 2px; }
.rr__col--douban { display: flex; flex-direction: column; overflow: hidden; }
.rr__col--douban :deep(.dbp) { flex: 1 1 auto; min-height: 0; }
/* 豆瓣环形在此页压小，给榜单留位 */
.rr__col--douban :deep(.dbp__ring) { height: clamp(74px, 10vh, 100px); }
.rr__col--rail { display: flex; flex-direction: column; overflow: hidden; }
.rr__col--rail :deep(.prail) { flex: 1 1 auto; min-height: 0; }

/* 合作网络格：切换按钮浮在右上角，不占图高 */
.rr__col--deep { display: flex; flex-direction: column; min-height: 0; }
.rr__switch { position: absolute; top: 4px; right: 14px; z-index: 3; display: flex; gap: 5px; }
.rr__switch-btn {
  border: 1.3px solid rgba(139, 94, 28, .5); border-radius: 16px;
  padding: 3px 9px; cursor: pointer; font-family: inherit;
  font-size: 9.5px; font-weight: 700; color: #6B4A22; background: rgba(255, 252, 244, .94);
}
.rr__switch-btn.is-on { color: #FFF6E9; background: linear-gradient(160deg, #A0522D, #8B4513); border-color: #8B4513; }
.rr__deep-body { flex: 1 1 0; min-height: 0; }
/* 深度图在此页隐去 AnalysisCard 手绘外壳，展开时恢复纸面承托 */
.rr__deep-body :deep(.ac) {
  padding: 0; background: transparent; border: 0;
  border-radius: 0; box-shadow: none; overflow: visible;
}
.rr__deep-body :deep(.ac.is-expanded) {
  padding: 14px 18px 18px; background: #FBF8F1;
  box-shadow: 0 18px 50px rgba(74, 44, 20, .3);
}
</style>

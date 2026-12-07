<template>
  <!--
    ============================================================
    口碑排名展厅 · 分章交互排版（2026-12-05 二次重排）
    ------------------------------------------------------------
    用户诉求：「现在的布局太密集了，加入一些交互，页面设计找开源参考」。
      · 参考开源 dashboard 的「分类切换 / 分屏」思路，把 11 张真数据图
        拆成 4 个章节 Tab，每次只显示 2–4 张大图，一屏依旧不滚
      · 底部海报轨常驻：任何图表里的点选，立刻在底部看到筛选结果
      · 键盘 ← → 切章、筛选状态提示与一键清除、淡入过渡
      · 仍是通栏无框纸面，细线分区；所有数字来自真实接口，不硬编码
    图表全部来自成熟开源：ECharts scatter/sankey/wordCloud/rose/line/radar、
    D3 chord。交互全部真实联动，非装饰。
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

    <!-- ============ 章节 Tab：分屏切换 ============ -->
    <nav class="rr__tabs" aria-label="口碑数据章节">
      <button
        v-for="(t, i) in tabs"
        :key="t.key"
        type="button"
        class="rr__tab"
        :class="{ 'is-on': activeTab === t.key }"
        :aria-pressed="activeTab === t.key"
        @click="setTab(t.key)"
      >
        <span class="rr__tab-no">0{{ i + 1 }}</span>
        <span class="rr__tab-zh">{{ t.label }}</span>
        <span class="rr__tab-en">{{ t.en }}</span>
      </button>
      <span class="rr__tab-hint">← → 切换章节</span>
    </nav>

    <!-- ============ 图表舞台：每次只显示一章 ============ -->
    <div class="rr__stage">
      <Transition name="rr-fade" mode="out-in">
        <!-- 01 口碑变迁：位次折线 / 评分气泡 -->
        <section v-if="activeTab === 'trend'" key="trend" class="rr__panel rr__panel--duo">
          <div class="rr__cell"><BumpChart :matrix="matrix" /></div>
          <div class="rr__cell"><RankScatter :movies="movies" @pick="goMovie" /></div>
        </section>

        <!-- 02 类型版图：类型面积流 / 类型性格雷达 -->
        <section v-else-if="activeTab === 'genre'" key="genre" class="rr__panel rr__panel--duo">
          <div class="rr__cell"><RankGenreFlow :matrix="matrix" @pick="onFlowPick" /></div>
          <div class="rr__cell"><RankSentimentRadar :profiles="correlations?.profiles || []" /></div>
        </section>

        <!-- 03 观众声音：热词 / 情感玫瑰 / 豆瓣口碑 -->
        <section v-else-if="activeTab === 'voice'" key="voice" class="rr__panel rr__panel--voice">
          <div class="rr__cell rr__cell--wide"><RankWordCloud :words="topics?.keywords || []" @pick="onWordPick" /></div>
          <div class="rr__cell"><RankMoodRose :sentiment="sentiment" /></div>
          <div class="rr__cell rr__cell--douban"><DoubanPanel :douban="douban" /></div>
        </section>

        <!-- 04 创作网络：谁拍什么桑基 / 合作网络（弦图·雷达切换） -->
        <section v-else-if="activeTab === 'people'" key="people" class="rr__panel rr__panel--duo">
          <div class="rr__cell"><RankSankey :movies="movies" @pick="onSankeyPick" /></div>
          <div class="rr__cell rr__cell--deep">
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
              <KnowledgeSunburst v-else-if="deepTab === 'sunburst'" :knowledge="knowledge" @pick="onSankeyPick" />
              <GenreRadarPanel v-else :correlations="correlations" />
            </div>
          </div>
        </section>

        <!-- 05 票房流向：三层流向桑基独占整屏，看得清清楚楚 -->
        <section v-else key="flow" class="rr__panel rr__panel--solo">
          <div class="rr__cell rr__cell--solo"><RankFlowSankey :flows="flows" @pick="onSankeyFlowPick" /></div>
        </section>
      </Transition>
    </div>

    <!-- ============ 底部海报轨：常驻，承接所有筛选联动 ============ -->
    <footer class="rr__railbar">
      <div class="rr__railbar-head">
        <span class="rr__railbar-title">高分影片 <b>{{ displayRail.length }}</b> 部 · 横向浏览</span>
        <button v-if="hasFilter" type="button" class="rr__clear" @click="clearFilter">
          正在看「{{ filterLabel }}」· {{ filterNote }} <i>×</i> 清除
        </button>
        <span v-else class="rr__railbar-hint">点上面任意图表里的词 / 节点 / 气泡，这里只看相关真片</span>
      </div>
      <div class="rr__railbar-body"><PosterRail :movies="displayRail" /></div>
    </footer>
  </div>
</template>

<script setup>
// ============================================================
// 口碑排名：分章交互（4 Tab × 2–4 大图 + 常驻海报轨，零纵向滚动）
// 数字全部来自真实接口；交互来自 ECharts / D3 官方示例。
// ============================================================
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import BumpChart from './BumpChart.vue'
import RankScatter from './RankScatter.vue'
import RankSankey from './RankSankey.vue'
import DoubanPanel from './DoubanPanel.vue'
import PosterRail from './PosterRail.vue'
import GenreRadarPanel from './GenreRadarPanel.vue'
import GenreChord from './GenreChord.vue'
import KnowledgeSunburst from './KnowledgeSunburst.vue'
import RollingNumber from './RollingNumber.vue'
import RankWordCloud from './RankWordCloud.vue'
import RankMoodRose from './RankMoodRose.vue'
import RankGenreFlow from './RankGenreFlow.vue'
import RankSentimentRadar from './RankSentimentRadar.vue'
import RankFlowSankey from './RankFlowSankey.vue'
import { useReveal } from '../../composables/useReveal.js'

const root = ref(null)
useReveal(root)

/* ---------- 章节切换 ---------- */
const tabs = [
  { key: 'trend', label: '口碑变迁', en: 'TREND' },
  { key: 'genre', label: '类型版图', en: 'GENRE' },
  { key: 'voice', label: '观众声音', en: 'VOICE' },
  { key: 'people', label: '创作网络', en: 'PEOPLE' },
  { key: 'flow', label: '票房流向', en: 'FLOW' },
]
const activeTab = ref('trend')
function setTab(key) {
  activeTab.value = key
}
function onKey(e) {
  const tag = String(e.target?.tagName || '').toLowerCase()
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
  const i = tabs.findIndex((t) => t.key === activeTab.value)
  const next = e.key === 'ArrowRight' ? (i + 1) % tabs.length : (i - 1 + tabs.length) % tabs.length
  setTab(tabs[next].key)
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))

const deepTab = ref('chord')
const deepTabs = [
  { key: 'chord', label: '合作弦图' },
  { key: 'sunburst', label: '类型谱系' },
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

/* ---------- 筛选状态：所有图表的点选都汇入底部海报轨 ---------- */
const picked = ref(null)       // 导演 / 类型（桑基、面积流、流向桑基）
const wordPicked = ref(null)   // 词云词条

function onSankeyPick(p) {
  picked.value = picked.value?.name === p.name ? null : p
  wordPicked.value = null
}
const railMovies = computed(() => {
  const all = props.movies || []
  if (!picked.value) return all
  const { kind, name } = picked.value
  if (kind === 'director') return all.filter((m) => String(m.director || '').trim() === name)
  if (kind === 'actor') return all.filter((m) => (m.cast || []).some((a) => String(a).trim() === name))
  return all.filter((m) => (m.genres_zh || []).includes(name))
})

/* 点词云里的词 → 海报轨筛出标题/类型含该词的真片；
   英文情感词（waste/excellent…）常无片名匹配，按 side 兜底筛高分片/争议片，绝不空手 */
function onWordPick(w) {
  wordPicked.value = wordPicked.value?.word === w.word ? null : w
  picked.value = null
}
function matchWord(w, m) {
  const q = String(w.word || '').toLowerCase()
  return String(m.title || '').toLowerCase().includes(q) ||
    (m.genres || []).some((g) => String(g).toLowerCase().includes(q)) ||
    (m.genres_zh || []).some((g) => String(g).includes(q))
}
const wordRail = computed(() => {
  if (!wordPicked.value) return null
  const all = props.movies || []
  const matched = all.filter((m) => matchWord(wordPicked.value, m))
  if (matched.length) return matched
  const side = wordPicked.value.side
  if (side === 'positive') return all.filter((m) => Number(m.rating) >= 8.5)
  if (side === 'negative') return all.filter((m) => Number(m.rating) >= 8 && Number(m.rating) < 8.6 && Number(m.votes || 0) >= 200)
  return all
})

/* 面积流点年份/类型 → 只筛该类型真片 */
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
const hasFilter = computed(() => Boolean(wordPicked.value || picked.value))
const filterLabel = computed(() => wordPicked.value?.word || picked.value?.name || '')
const filterNote = computed(() => {
  if (!wordPicked.value) return ''
  const direct = (props.movies || []).some((m) => matchWord(wordPicked.value, m))
  if (direct) return '相关真片'
  return wordPicked.value.side === 'positive' ? '无直接片名匹配 · 按好评倾向筛高分片' : '无直接片名匹配 · 按差评倾向筛争议片'
})
function clearFilter() {
  picked.value = null
  wordPicked.value = null
}
</script>

<style scoped>
/* ============================================================
   分章交互：整页锁一屏，刊头 + Tab + 图表舞台 + 常驻海报轨。
   没有外框、没有硬阴影，只靠细线与留白分区。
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
  padding: 2px 0 8px;
  border-bottom: 1px solid rgba(107, 78, 46, 0.26);
}
.rr__kicker {
  display: flex; align-items: center; gap: 9px; margin: 0;
  font-family: var(--u-font-tech, 'Orbitron'), sans-serif;
  font-size: 13px; letter-spacing: 2px; text-transform: uppercase;
  color: #9A3412; font-weight: 700;
}
.rr__kicker-icon { font-size: 17px; letter-spacing: 0; }
.rr__kicker-rule { flex: none; width: 26px; height: 1px; background: rgba(154, 52, 18, 0.5); }
.rr__kicker-meta { color: rgba(107, 78, 46, 0.72); letter-spacing: 1px; font-size: 12px; white-space: nowrap; }
.rr__title {
  margin: 3px 0 0;
  font-family: var(--u-font-cn, 'Source Han Sans SC'), serif;
  font-size: clamp(34px, 3.1vw, 48px); font-weight: 900;
  line-height: 1; letter-spacing: 2px; color: #7C2D12;
}
.rr__title small {
  display: inline-block; margin-left: 14px; vertical-align: middle;
  font-family: var(--u-font-tech, 'Orbitron'), sans-serif;
  font-size: 13px; font-weight: 500; letter-spacing: 3px; text-transform: uppercase;
  color: rgba(122, 92, 48, 0.75);
}
.rr__masthead-side { display: flex; align-items: flex-end; gap: 24px; }
.rr__stat {
  display: flex; flex-direction: column; align-items: flex-end; gap: 2px;
  min-width: 82px; padding-right: 14px;
  border-right: 1px solid rgba(139, 107, 71, 0.2);
}
.rr__stat:last-child { border-right: 0; padding-right: 0; }
.rr__stat-label { font-size: 14.5px; letter-spacing: 1px; color: #6B5238; white-space: nowrap; }
.rr__stat-num {
  font-family: Georgia, 'Times New Roman', serif;
  font-size: clamp(26px, 2.4vw, 34px); font-weight: 700; line-height: 1;
  color: #7C2D12; font-variant-numeric: tabular-nums;
}

/* ---------- 章节 Tab：编辑式胶囊，点击切换 ---------- */
.rr__tabs {
  flex: none;
  display: flex; align-items: center; gap: 8px;
  padding: 9px 0 8px;
  border-bottom: 1px solid rgba(107, 78, 46, 0.16);
}
.rr__tab {
  display: flex; align-items: baseline; gap: 7px;
  padding: 6px 15px; cursor: pointer;
  border: 1.2px solid rgba(139, 94, 28, 0.38); border-radius: 25px;
  background: rgba(255, 252, 244, 0.8);
  font-family: inherit; line-height: 1;
  transition: background .2s, color .2s, border-color .2s, transform .2s;
}
.rr__tab:hover { transform: translateY(-1px); border-color: #A0522D; }
.rr__tab.is-on {
  color: #FFF6E9; border-color: #8B4513;
  background: linear-gradient(160deg, #A0522D, #8B4513);
}
.rr__tab-no {
  font-family: Georgia, 'Times New Roman', serif;
  font-size: 15px; font-weight: 700; opacity: .72;
}
.rr__tab-zh { font-size: 16.5px; font-weight: 800; letter-spacing: 1px; color: #6B4A22; }
.rr__tab.is-on .rr__tab-zh { color: #FFF6E9; }
.rr__tab-en {
  font-family: var(--u-font-tech, 'Orbitron'), sans-serif;
  font-size: 11.5px; letter-spacing: 1.4px; opacity: .62;
}
.rr__tab-hint {
  margin-left: auto; font-size: 13.5px; letter-spacing: 1px;
  color: rgba(107, 78, 46, 0.58); white-space: nowrap;
}

/* ---------- 图表舞台：一章一屏，淡入切换 ---------- */
.rr__stage { flex: 1 1 auto; min-height: 0; position: relative; }
.rr__panel {
  height: 100%; min-height: 0;
  display: grid; gap: 0;
}
.rr__panel--voice {
  grid-template-columns: minmax(0, 1.42fr) minmax(0, 0.86fr) minmax(0, 0.92fr);
}
.rr__panel--duo { grid-template-columns: minmax(0, 1.12fr) minmax(0, 1fr); }
.rr__panel--solo { grid-template-columns: minmax(0, 1fr); }
.rr__cell {
  position: relative; min-width: 0; min-height: 0;
  padding: 8px 18px 6px;
  border-left: 1px solid rgba(107, 78, 46, 0.2);
  border-bottom: 1px solid rgba(107, 78, 46, 0.16);
}
.rr__cell:first-child { border-left: 0; padding-left: 4px; }
.rr__panel--voice .rr__cell,
.rr__panel--duo .rr__cell,
.rr__panel--solo .rr__cell { border-bottom: 0; }
.rr__cell--solo { padding: 10px 8px 4px; }
.rr__cell--douban { display: flex; flex-direction: column; overflow: hidden; }
.rr__cell--douban :deep(.dbp) { flex: 1 1 auto; min-height: 0; }
.rr__cell--deep { display: flex; flex-direction: column; min-height: 0; }

/* 切换动画 */
.rr-fade-enter-active, .rr-fade-leave-active { transition: opacity .18s ease; }
.rr-fade-enter-from, .rr-fade-leave-to { opacity: 0; }

/* 合作网络格：切换按钮浮在右上角，不占图高 */
.rr__switch { position: absolute; top: 6px; right: 18px; z-index: 3; display: flex; gap: 5px; }
.rr__switch-btn {
  border: 1.3px solid rgba(139, 94, 28, .5); border-radius: 16px;
  padding: 4px 11px; cursor: pointer; font-family: inherit;
  font-size: 14.5px; font-weight: 700; color: #6B4A22; background: rgba(255, 252, 244, .94);
}
.rr__switch-btn.is-on { color: #FFF6E9; background: linear-gradient(160deg, #A0522D, #8B4513); border-color: #8B4513; }
.rr__deep-body { flex: 1 1 0; min-height: 0; }
.rr__deep-body :deep(.ac) {
  padding: 0; background: transparent; border: 0;
  border-radius: 0; box-shadow: none; overflow: visible;
}
.rr__deep-body :deep(.ac.is-expanded) {
  padding: 14px 18px 18px; background: #FBF8F1;
  box-shadow: 0 18px 50px rgba(74, 44, 20, .3);
}

/* ---------- 底部海报轨：常驻结果栏 ---------- */
.rr__railbar {
  flex: none;
  /* 绳子 + 木夹 + 2:3 完整海报 + 片名，需要比原来更多高度 */
  height: clamp(208px, 26vh, 238px);
  display: flex; flex-direction: column;
  border-top: 1px solid rgba(107, 78, 46, 0.26);
  padding: 5px 0 0;
  background: rgba(255, 253, 246, 0.55);
}
.rr__railbar-head {
  flex: none; display: flex; align-items: center; gap: 14px;
  padding: 0 4px 4px;
}
.rr__railbar-title { font-size: 15.5px; font-weight: 700; letter-spacing: .8px; color: #6B4A22; }
.rr__railbar-title b { font-family: Georgia, serif; font-size: 19px; color: #9A3412; }
.rr__railbar-hint { font-size: 13.5px; color: rgba(107, 78, 46, 0.58); }
.rr__clear {
  margin-left: auto; padding: 3px 10px; cursor: pointer;
  border: 1px solid rgba(154, 52, 18, .42); border-radius: 16px;
  background: rgba(255, 252, 244, .9); color: #9A3412;
  font-family: inherit; font-size: 14px; font-weight: 700;
}
.rr__clear i { font-style: normal; margin: 0 3px; }
.rr__railbar-body { flex: 1 1 auto; min-height: 0; }
.rr__railbar-body :deep(.prail) { height: 100%; min-height: 0; }

@media (max-width: 1100px) {
  .rr__panel--voice { grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 1fr); }
  .rr__tab-en { display: none; }
  .rr__tab-hint { display: none; }
}
</style>

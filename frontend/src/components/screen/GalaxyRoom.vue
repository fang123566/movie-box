<template>
  <!--
    全库星图 · 两种看法（都是真实爬虫数据，不写口径）：
      星系漫游 = 3D 星系（每颗星一部真片，开源 3d-force-graph）铺满，HUD 悬浮；
      类型关系 = Sigma.js 关系网（开源）看类型与影人怎么连。
    背景：NASA 公共领域星系影像。3D 星系始终在底层渲染，只切换遮罩。
  -->
  <div class="galaxy-float">
    <!-- ===== 左侧：报名 + 数字 + 结论 + 看法开关 ===== -->
    <div class="gm__left" :class="{ 'is-globe': mode === 'globe' }">
      <!-- 两种看法切换：常驻，随时把星系叫回来 -->
      <div class="gm__modes" role="tablist" aria-label="星图看法">
        <button type="button" role="tab" :aria-selected="mode === 'galaxy'" :class="{ 'is-on': mode === 'galaxy' }" @click="$emit('update:mode', 'galaxy')">星系漫游</button>
        <button type="button" role="tab" :aria-selected="mode === 'network'" :class="{ 'is-on': mode === 'network' }" @click="$emit('update:mode', 'network')">类型关系</button>
        <button type="button" role="tab" :aria-selected="mode === 'globe'" :class="{ 'is-on': mode === 'globe' }" @click="$emit('update:mode', 'globe')">全球版图</button>
        <button type="button" role="tab" :aria-selected="mode === 'gallery'" :class="{ 'is-on': mode === 'gallery' }" @click="$emit('update:mode', 'gallery')">海报长廊</button>
      </div>

      <!-- 全球版图的三种看法：globe.gl 地球 / deck.gl 3D 地球 / 平面足迹（原独立 /map 页收进这里） -->
      <div v-if="mode === 'globe'" class="gm__globe-sub" role="tablist" aria-label="全球版图看法">
        <button type="button" role="tab" :aria-selected="globeView === 'earth'" :class="{ 'is-on': globeView === 'earth' }" @click="$emit('update:globeView', 'earth')">卫星地球</button>
        <button type="button" role="tab" :aria-selected="globeView === 'deck'" :class="{ 'is-on': globeView === 'deck' }" @click="$emit('update:globeView', 'deck')">数据地球</button>
        <button type="button" role="tab" :aria-selected="globeView === 'footprint'" :class="{ 'is-on': globeView === 'footprint' }" @click="$emit('update:globeView', 'footprint')">平面足迹</button>
      </div>

      <template v-if="mode !== 'globe'">
      <header class="gm__masthead">
        <template v-if="mode === 'gallery'">
          <div class="gm__kicker">影评洞察 · 第一章</div>
          <h2 class="gm__title">走过，<br />这一排片海</h2>
          <p class="gm__lead">滚动鼠标沿长廊往前走。两侧挂的都是真实海报，点一张就能看它的故事。</p>
        </template>
        <template v-else>
          <div class="gm__kicker">影评洞察 · 第一章</div>
          <h2 class="gm__title">一颗星，<br />一部电影</h2>
          <p class="gm__lead">在片海里转一转。星星越暖，大家越喜欢；越大，讨论越热闹。</p>
          <div class="gm__legend">
            <span><i class="lg-dot lg-dot--warm" />暖色 = 高分</span>
            <span><i class="lg-dot lg-dot--big" />大颗 = 热议</span>
            <span><i class="lg-dot lg-dot--hub" />旋臂 = 类型</span>
          </div>
        </template>
      </header>

      <div class="gm__figures" v-if="stats">
        <div class="gm__figure"><b>{{ stats.count }}</b><span>部真实影片</span></div>
        <div class="gm__figure"><b>{{ stats.avg.toFixed(1) }}</b><span>平均评分</span></div>
        <div class="gm__figure"><b>{{ stats.topGenre }}</b><span>最多的类型</span></div>
      </div>

      <!-- 影评情绪：无框排版，一句结论 + 真实分布 -->
      <section class="gm__echo" v-if="sentiment">
        <div class="gm__sec-head">五万条短评的温度</div>
        <p class="gm__echo-lead">{{ echoLead }}</p>
        <div class="gm__echo-bars">
          <div v-for="s in echoSegs" :key="s.key" class="gm__echo-row">
            <span class="gm__echo-name">{{ s.name }}</span>
            <span class="gm__echo-track"><i :class="`is-${s.key}`" :style="{ width: s.pct + '%' }" /></span>
            <span class="gm__echo-pct">{{ s.pct.toFixed(0) }}%</span>
          </div>
        </div>
        <div class="gm__words" v-if="words.length">
          <span class="gm__words-title">最常说的词</span>
          <span v-for="w in words" :key="w.zh" class="gm__word" :class="w.k === 'pos' ? 'is-pos' : 'is-neg'">{{ w.zh }}</span>
        </div>
      </section>
      </template>

      <!-- ===== 平面足迹专属左栏：原 /map 页的真实点位画像 ===== -->
      <template v-else-if="globeView === 'footprint'">
        <header class="gm__masthead gm__masthead--globe">
          <div class="gm__kicker">CHAPTER III · FOOTPRINTS</div>
          <h2 class="gm__title">电影<br />走过的地方</h2>
          <p class="gm__lead">一颗点是一处真实的取景地或故事发生地。点开地图上的点，看在这里拍过的片子。</p>
        </header>
        <div class="gm__globe-stats">
          <div class="gm__gstat"><b>{{ fpTotal }}</b><span>真实地点</span></div>
          <div class="gm__gstat"><b>{{ fpFilming }}</b><span>拍摄地</span></div>
          <div class="gm__gstat"><b>{{ fpNarrative }}</b><span>故事发生地</span></div>
          <div class="gm__gstat"><b>{{ fpCountry }}</b><span>制作国家</span></div>
        </div>
        <section class="gm__region-list">
          <div class="gm__sec-head">最常出现的地方</div>
          <div v-for="(r, i) in fpTop" :key="r.name + r.kind" class="gm__region-row">
            <i>{{ i + 1 }}</i>
            <span class="gm__region-flag" aria-hidden="true">{{ fpIcon(r.kind) }}</span>
            <span class="gm__region-body">
              <b>{{ r.name }}</b>
              <small>{{ r.movies }} 部 · {{ fpKind(r.kind) }}</small>
              <span class="gm__region-track"><em :style="{ width: (r.movies / (fpTop[0]?.movies || 1) * 100) + '%' }" /></span>
            </span>
          </div>
        </section>
      </template>

      <!-- ===== 3D 地球专属左栏：拍摄地画像（真实接口现算） ===== -->
      <template v-else>
        <header class="gm__masthead gm__masthead--globe">
          <div class="gm__kicker">CHAPTER III · GLOBAL CINEMA</div>
          <h2 class="gm__title">电影<br />全球版图</h2>
          <p class="gm__lead">一颗光点是一处真实拍摄地，高亮的国土是影片的合拍出品地。柱子越高，那里拍过的片越多。</p>
        </header>
        <div class="gm__globe-stats">
          <div class="gm__gstat"><b>{{ globeCountryCount }}</b><span>合拍国家</span></div>
          <div class="gm__gstat"><b>{{ globePlaceCount }}</b><span>拍摄地点</span></div>
          <div class="gm__gstat"><b>{{ globeArcs }}</b><span>合拍关系</span></div>
          <div class="gm__gstat"><b>{{ globeAvg }}</b><span>平均评分</span></div>
        </div>
        <div class="gm__globe-foot">
          <span>合拍最多</span>
          <b v-for="(r, i) in globeCountries.slice(0, 3)" :key="r.name">
            {{ globeFlag(r.name) }} {{ r.name }} <em>{{ r.movies }}</em><i v-if="i < 2">·</i>
          </b>
        </div>
        <section class="gm__region-list">
          <div class="gm__sec-head">取景最多的地方</div>
          <div v-for="(r, i) in globePlaces.slice(0, 3)" :key="r.name" class="gm__region-row">
            <i>{{ i + 1 }}</i>
            <span class="gm__region-flag" aria-hidden="true">📍</span>
            <span class="gm__region-body">
              <b>{{ r.name }}</b>
              <small>{{ r.movies }} 部影片</small>
              <span class="gm__region-track"><em :style="{ width: (r.movies / (globePlaces[0]?.movies || 1) * 100) + '%' }" /></span>
            </span>
          </div>
        </section>
      </template>
    </div>

    <!-- ===== 星系漫游：3D 星系在底层透出，这里只放读图指南 ===== -->
    <div v-if="mode === 'galaxy'" class="gm__galaxy-guide">
      <div class="gm__gg-head">把鼠标移到彩色星点上，看看是哪部电影</div>
      <div class="gm__gg-note">彩色星点 = 200 部热门真片；淡蓝星尘只是背景</div>
      <!-- 四种布局：参考 Three.js 粒子星空，切换时星点平滑变形 -->
      <div class="gm__gg-btns" role="group" aria-label="星系布局">
        <button
          v-for="l in layouts"
          :key="l.id"
          type="button"
          :class="{ 'is-on': layout === l.id }"
          :aria-pressed="layout === l.id"
          @click="$emit('update:layout', l.id)"
        >{{ l.zh }}</button>
      </div>
      <div class="gm__gg-colors" role="group" aria-label="星星配色">
        <button type="button" :class="{ 'is-on': colorMode === 'rating' }" @click="$emit('update:colorMode', 'rating')">评分色</button>
        <button type="button" :class="{ 'is-on': colorMode === 'genre' }" @click="$emit('update:colorMode', 'genre')">类型色</button>
      </div>
      <div v-if="colorMode === 'rating'" class="gm__gg-scale"><span>冷色 · 分低</span><i /><span>暖金 · 高分</span></div>
      <div v-else class="gm__gg-scale"><span>主类型配色 · 同色成臂</span></div>
      <div class="gm__gg-tip">拖动旋转 · 滚轮拉近 · 点星星看详情</div>
    </div>

    <!-- ===== 类型关系：大幅 Sigma 关系网（深蓝衬底遮住底层星点，避免两套星点叠一起） ===== -->
    <!-- ===== 全球版图：3D 地球 / 平面足迹的读图说明 ===== -->
    <div v-else-if="mode === 'globe'" class="gm__globe-guide">
      <div class="gm__gg-head">{{ globeView === 'footprint' ? fpLead : globeLead }}</div>
      <div v-if="globeView === 'footprint'" class="gm__globe-legend">
        <span><i class="gl gl--film" />拍摄地</span>
        <span><i class="gl gl--story" />故事发生地</span>
        <span><i class="gl gl--country" />制作国家</span>
      </div>
      <div v-else class="gm__globe-legend">
        <span><i class="gl gl--high" />高产拍摄地</span>
        <span><i class="gl gl--mid" />中产拍摄地</span>
        <span><i class="gl gl--low" />新拍摄地</span>
        <span><i class="gl gl--arc" />合拍关系连线</span>
      </div>
      <div class="gm__gg-tip">{{ globeView === 'footprint' ? '拖动平移 · 滚轮缩放 · 点标记看影片' : '拖动旋转 · 滚轮缩放 · 悬停看真实数字' }}</div>
    </div>

    <section v-else-if="mode === 'network'" class="gm__network" :class="{ 'is-tree': networkView === 'tree' }">
      <div class="gm__net-head">
        <div class="gm__net-kicker-row">
          <div class="gm__kicker">关系网 · 点击任一节点看它的故事</div>
          <div class="gm__net-views" role="tablist" aria-label="类型关系看法">
            <button type="button" :class="{ 'is-on': networkView === 'graph' }" :aria-pressed="networkView === 'graph'" @click="networkView = 'graph'">节点网</button>
            <button type="button" :class="{ 'is-on': networkView === 'tree' }" :aria-pressed="networkView === 'tree'" @click="networkView = 'tree'">环形谱系</button>
          </div>
        </div>
        <h3>{{ networkView === 'graph' ? '谁和谁，常被一起提起' : '一种类型下，站着哪些人' }}</h3>
        <p class="gm__net-lead">{{ graphLead }}</p>
      </div>
      <div class="gm__net-canvas" :class="{ 'is-tree': networkView === 'tree' }">
        <SigmaGraph v-if="networkView === 'graph'" :knowledge="knowledge" />
        <GenreRadialTree v-else :knowledge="knowledge" dark />
      </div>
      <div class="gm__net-foot">
        <span v-for="ins in graphInsights" :key="ins.label" class="gm__fact">
          <em>{{ ins.label }}</em><b>{{ ins.value }}</b><small>{{ ins.desc }}</small>
        </span>
      </div>
    </section>

    <!-- ===== 海报长廊：滚动穿行的 3D 画廊，真实海报贴平面 ===== -->
    <section v-else-if="mode === 'gallery'" class="gm__gallery">
      <PosterGallery3D :movies="movies" @select="galleryPick = $event" />
    </section>

    <!-- 此刻指向：无框横条，真实影片（星系模式=悬停的星；关系网模式=热门片入口） -->
    <div class="gm__focus" v-if="focusMovie && mode !== 'globe' && mode !== 'gallery'">
      <span class="gm__focus-label">{{ hovered ? '此刻指向' : '从这部开始' }}</span>
      <router-link :to="{ name: 'movie', params: { id: focusMovie.movie_id } }" class="gm__focus-link">
        <b>{{ focusMovie.title_zh || focusMovie.title }}</b>
        <span>{{ (Number(focusMovie.rating) || 0).toFixed(1) }} 分 · {{ fmtVotes(focusMovie.votes) }} 人看过</span>
        <i>看详情 →</i>
      </router-link>
    </div>

    <div class="gm__folio">01 / 05</div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { geoOf } from './countryGeo'
import SigmaGraph from './SigmaGraph.vue'
import GenreRadialTree from './GenreRadialTree.vue'
import PosterGallery3D from './PosterGallery3D.vue'
import { toZh } from '../../utils/wordZhMap'

const props = defineProps({
  mode: { type: String, default: 'galaxy' },
  sentiment: { type: Object, default: null },
  lexicon: { type: Object, default: null },
  stats: { type: Object, default: null },
  movies: { type: Array, default: () => [] },
  knowledge: { type: Object, default: null },
  hovered: { type: Object, default: null },
  layout: { type: String, default: 'sphere' },
  colorMode: { type: String, default: 'rating' },
  globe: { type: Object, default: null },
  globeView: { type: String, default: 'earth' },
  footprint: { type: Object, default: null },
})
defineEmits(['update:mode', 'update:layout', 'update:colorMode', 'update:globeView'])

/* 类型关系两种看法：节点网（Sigma.js）/ 环形谱系树（D3 Radial Tidy Tree） */
const networkView = ref('graph')
/* 海报长廊：当前点选的真实影片（3D 组件把电影 emit 上来，底部焦点条可复用） */
const galleryPick = ref(null)

const layouts = [
  { id: 'sphere', zh: '球面' },
  { id: 'galaxy', zh: '星系' },
  { id: 'helix', zh: '螺旋' },
  { id: 'scatter', zh: '评分散布' },
]

const fmtVotes = (v) => {
  const n = Number(v) || 0
  return n >= 10000 ? `${(n / 10000).toFixed(1)} 万` : n.toLocaleString('zh-CN')
}
/* 未悬停时给一部真实热门片当入口 */
const focusMovie = computed(() => props.hovered || galleryPick.value || [...props.movies].sort((a, b) => (b.votes || 0) - (a.votes || 0))[0] || null)

/* ---------- 影评情绪：结论 + 真实分布 ---------- */
const NAME = { positive: '好评', negative: '差评', unknown: '中性', neutral: '中性' }
const echoSegs = computed(() => {
  const buckets = props.sentiment?.buckets || []
  const total = buckets.reduce((a, b) => a + (b.count || 0), 0) || 1
  return buckets
    .filter((b) => b.key !== 'neutral')
    .map((b) => ({ key: b.key, name: NAME[b.key] || b.key, pct: (b.count || 0) / total * 100 }))
    .sort((a, b) => b.pct - a.pct)
})
const echoLead = computed(() => {
  const s = props.sentiment
  if (!s?.total) return '短评正在整理中'
  const pos = s.buckets?.find((b) => b.key === 'positive')?.count || 0
  const neg = s.buckets?.find((b) => b.key === 'negative')?.count || 0
  const pp = Math.round(pos / s.total * 100)
  const np = Math.round(neg / s.total * 100)
  return `${s.total.toLocaleString('zh-CN')} 条短评里，${pp}% 是好评、${np}% 是差评——褒贬几乎各占一半。`
})
/* 正负热词各取若干，中文译名去重 */
const words = computed(() => {
  const pos = (props.lexicon?.top_positive || []).slice(0, 4)
  const neg = (props.lexicon?.top_negative || []).slice(0, 4)
  const out = []
  const seen = new Set()
  for (const [list, k] of [[pos, 'pos'], [neg, 'neg']]) {
    for (const w of list) {
      const zh = toZh(w.word) || w.word
      if (seen.has(zh)) continue
      seen.add(zh)
      out.push({ k, zh })
    }
  }
  return out.slice(0, 6)
})

/* ---------- 全球版图：全部数字来自 /insights/globe（合拍国/拍摄地/共现） ---------- */
const globeCountries = computed(() => [...(props.globe?.countries || [])]
  .filter((i) => (i.movies || 0) > 0)
  .sort((a, b) => (b.movies || 0) - (a.movies || 0)))
const globePlaces = computed(() => [...(props.globe?.locations || [])]
  .filter((i) => (i.movies || 0) > 0)
  .sort((a, b) => (b.movies || 0) - (a.movies || 0)))
const globeCountryCount = computed(() => globeCountries.value.length)
const globePlaceCount = computed(() => globePlaces.value.length)
const globeArcs = computed(() => props.globe?.arcs?.length || 0)
const globeFlag = (name) => geoOf(name)?.flag || '🎬'
const globeAvg = computed(() => {
  const items = globeCountries.value
  const total = items.reduce((s, i) => s + (i.movies || 0), 0)
  if (!total) return '—'
  return (items.reduce((s, i) => s + Number(i.avg_rating || 0) * (i.movies || 0), 0) / total).toFixed(1)
})
const globeLead = computed(() => {
  if (!globePlaces.value.length) return '全球版图正在整理中'
  return `${globeCountryCount.value} 个合拍国家、${globePlaceCount.value} 处真实拍摄地，${globeArcs.value} 组两地共同出品的影片连线。`
})

/* 平面足迹：点位与影片数都来自 /fun/map，左栏只做归纳，不另造数据 */
const fpPoints = computed(() => props.footprint?.points || [])
const fpFilming = computed(() => fpPoints.value.filter((p) => p.kind === 'filming').length)
const fpNarrative = computed(() => fpPoints.value.filter((p) => p.kind === 'narrative').length)
const fpCountry = computed(() => fpPoints.value.filter((p) => p.kind === 'country').length)
const fpTotal = computed(() => fpPoints.value.length)
const fpTop = computed(() => [...fpPoints.value].sort((a, b) => (b.movies || 0) - (a.movies || 0)).slice(0, 4))
const fpKind = (k) => ({ filming: '拍摄地', narrative: '故事发生地', country: '制作国家' }[k] || '地点')
const fpIcon = (k) => ({ filming: '🎬', narrative: '📖', country: '🏳️' }[k] || '📍')
const fpLead = computed(() => fpTotal.value
  ? `${fpTotal.value} 处真实地点已上图，点标记就能看到在那里拍过的影片。`
  : '足迹点位正在整理中')

/* ---------- 关系网：三句真实结论（现算，不硬编码） ---------- */
const graphInsights = computed(() => {
  const k = props.knowledge
  if (!k?.links?.length) return []
  const nameOf = (id) => (k.nodes || []).find((n) => n.id === id)?.name || id
  const gg = k.links.filter((l) => l.kind === 'genre-genre')
  const person = k.links.filter((l) => l.kind !== 'genre-genre')
  const out = []
  const pair = [...gg].sort((a, b) => (b.weight || 0) - (a.weight || 0))[0]
  if (pair) out.push({ label: '最常搭档', value: `${nameOf(pair.source)} × ${nameOf(pair.target)}`, desc: `一起出现 ${pair.weight} 部`, weight: pair.weight })
  const bind = [...person].sort((a, b) => (b.lift || 0) - (a.lift || 0))[0]
  if (bind) out.push({ label: '最深绑定', value: `${nameOf(bind.target).slice(0, 8)} × ${nameOf(bind.source)}`, desc: '类型与影人' })
  return out.slice(0, 2)
})
const graphLead = computed(() => {
  const facts = graphInsights.value
  if (!facts.length) return '影人与类型之间的关系，正在整理中。'
  const pair = facts.find((f) => f.label === '最常搭档')
  return pair
    ? `${pair.value} 是最常见的组合（一起出现 ${pair.weight} 部）。点开任一节点，看它最常和谁一起出现。`
    : '点开任一节点，看它最常和谁一起出现。'
})
</script>

<style scoped>
.galaxy-float {
  position: relative;
  flex: 1;
  min-height: 0;
  --gold: #E8B65A;
  --cream: #F6EFE3;
  --muted: #C7BBA6;
  pointer-events: none;
}
.galaxy-float a, .galaxy-float button, .gm__network, .gm__focus { pointer-events: auto; }

/* ---------- 看法切换：星系漫游 / 类型关系 ---------- */
.gm__modes { display: flex; gap: 6px; padding-left: 16px; flex: none; }
.gm__modes button {
  padding: 6px 14px 6px;
  font-size: 13px;
  letter-spacing: 1px;
  color: rgba(246, 239, 227, 0.78);
  background: rgba(7, 12, 25, 0.5);
  border: 1px solid rgba(232, 182, 90, 0.35);
  border-radius: 20px;
  cursor: pointer;
  transition: color .22s ease, background .22s ease, border-color .22s ease, box-shadow .22s ease;
}
.gm__modes button:hover { color: #FFE7B4; border-color: rgba(232, 182, 90, 0.75); }
.gm__modes button.is-on {
  color: #2A1E0C;
  background: linear-gradient(120deg, #F2C66B, #E8B65A 70%, #D99A3A);
  border-color: transparent;
  box-shadow: 0 0 18px rgba(232, 182, 90, 0.32);
}
/* 全球版图子看法：3D 地球 / 平面足迹（原 /map 页并入） */
.gm__globe-sub { display: flex; gap: 5px; padding: 0 0 0 16px; flex: none; pointer-events: auto; }
.gm__globe-sub button {
  padding: 4px 11px; font-size: 11.5px; letter-spacing: .08em; cursor: pointer;
  color: rgba(246, 239, 227, .78); background: rgba(7, 12, 25, .56);
  border: 1px solid rgba(148, 226, 213, .34); border-radius: 255px 14px 225px 14px / 14px 225px 14px 255px;
}
.gm__globe-sub button:hover { color: #FFF3D5; border-color: #94E2D5; }
.gm__globe-sub button.is-on {
  color: #11202A; background: linear-gradient(120deg, #CFF3E8, #94E2D5 70%, #6DC7BC);
  border-color: transparent;
}

/* ---------- 左侧编辑式栏目（无框） ---------- */
.gm__left {
  position: absolute;
  left: 22px;
  top: 58px;
  bottom: 74px;
  width: 330px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  overflow: hidden;
}
.gm__masthead {
  padding: 4px 0 16px 16px;
  background: linear-gradient(100deg, rgba(7, 12, 25, 0.8) 0%, rgba(7, 12, 25, 0.4) 62%, transparent 100%);
  border-left: 2px solid var(--gold);
  text-shadow: 0 2px 12px rgba(0, 0, 0, 0.7);
}
.gm__kicker { font-family: var(--u-font-tech); font-size: 11.5px; letter-spacing: 2.6px; color: var(--gold); }
.gm__title { margin: 6px 0 8px; font-family: Georgia, 'Songti SC', serif; font-size: 36px; line-height: 1.08; font-weight: 400; letter-spacing: 2px; color: var(--cream); }
.gm__lead { margin: 0; max-width: 268px; font-size: 13.5px; line-height: 1.7; color: var(--muted); }
.gm__legend { display: flex; flex-wrap: wrap; gap: 5px 12px; margin-top: 10px; padding-top: 9px; border-top: 1px solid rgba(232, 182, 90, 0.22); }
.gm__legend span { display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; color: var(--cream); }
.lg-dot { display: inline-block; flex: none; border-radius: 50%; }
.lg-dot--warm { width: 9px; height: 9px; background: linear-gradient(90deg, #4C02A1, #CC4778 52%, #F0F921); }
.lg-dot--big { width: 12px; height: 12px; background: #E8B65A; box-shadow: 0 0 0 3px rgba(232, 182, 90, 0.2); }
.lg-dot--hub { width: 11px; height: 11px; background: #F2C66B; box-shadow: 0 0 8px rgba(242, 198, 107, 0.6); }

/* 数字速览：细线分隔，不做卡片 */
.gm__figures { display: flex; align-items: flex-end; gap: 16px; padding: 0 0 0 16px; }
.gm__figure { display: flex; flex-direction: column; gap: 3px; }
.gm__figure b { font-family: var(--u-font-tech); font-size: 22px; font-weight: 500; color: var(--gold); line-height: 1; }
.gm__figure span { font-size: 11.5px; color: var(--muted); white-space: nowrap; }

/* 影评情绪：渐变衬底，无边框 */
.gm__echo {
  margin-top: auto;
  padding: 14px 16px 16px;
  background: linear-gradient(180deg, rgba(7, 12, 25, 0) 0%, rgba(7, 12, 25, 0.6) 18%, rgba(7, 12, 25, 0.78) 100%);
  border-top: 1px solid rgba(232, 182, 90, 0.28);
}
.gm__sec-head { font-family: Georgia, 'Songti SC', serif; font-size: 18px; color: var(--cream); letter-spacing: 1px; }
.gm__echo-lead { margin: 6px 0 12px; font-size: 13px; line-height: 1.65; color: var(--muted); }
.gm__echo-bars { display: flex; flex-direction: column; gap: 7px; }
.gm__echo-row { display: flex; align-items: center; gap: 8px; font-size: 12.5px; color: var(--cream); }
.gm__echo-name { width: 30px; flex: none; }
.gm__echo-track { flex: 1; height: 5px; background: rgba(255, 255, 255, 0.08); border-radius: 3px; overflow: hidden; }
.gm__echo-track i { display: block; height: 100%; border-radius: 3px; transition: width 1s cubic-bezier(0.16, 0.84, 0.44, 1); }
.gm__echo-track i.is-positive { background: linear-gradient(90deg, rgba(232, 182, 90, 0.25), #E8B65A); }
.gm__echo-track i.is-negative { background: linear-gradient(90deg, rgba(95, 194, 181, 0.25), #5FC2B5); }
.gm__echo-track i.is-unknown { background: rgba(199, 187, 166, 0.4); }
.gm__echo-pct { width: 32px; text-align: right; font-family: var(--u-font-tech); color: var(--gold); }
.gm__words { display: flex; flex-wrap: wrap; align-items: center; gap: 5px 6px; margin-top: 12px; padding-top: 10px; border-top: 1px solid rgba(232, 182, 90, 0.16); }
.gm__words-title { width: 100%; font-size: 11px; letter-spacing: 1.5px; color: rgba(199, 187, 166, 0.8); }
.gm__word { font-size: 12.5px; padding: 2px 7px; border-radius: 11px; }
.gm__word.is-pos { color: #F0C878; background: rgba(232, 182, 90, 0.13); }
.gm__word.is-neg { color: #8FD6CB; background: rgba(95, 194, 181, 0.12); }

/* ---------- 星系漫游：读图指南（不挡底层 3D 画布） ---------- */
.gm__galaxy-guide {
  position: absolute;
  right: 26px;
  bottom: 26px;
  padding: 12px 18px 13px;
  text-align: right;
  background: linear-gradient(240deg, rgba(7, 12, 25, 0.72), rgba(7, 12, 25, 0.08));
  border-right: 2px solid var(--gold);
  text-shadow: 0 2px 10px rgba(0, 0, 0, 0.8);
  pointer-events: none;
}
.gm__gg-head { font-family: Georgia, 'Songti SC', serif; font-size: 17px; letter-spacing: 1px; color: var(--cream); }
.gm__gg-note { margin-top: 4px; font-size: 12px; letter-spacing: .4px; color: rgba(246, 239, 227, .58); }
/* 布局/配色小胶囊：只有按钮接鼠标，卡片其余部分仍穿透给 3D 画布 */
.gm__gg-btns, .gm__gg-colors { display: flex; justify-content: flex-end; gap: 5px; margin-top: 9px; }
.gm__gg-btns button, .gm__gg-colors button {
  pointer-events: auto;
  padding: 4px 10px;
  font-size: 12px;
  letter-spacing: .5px;
  color: rgba(246, 239, 227, .82);
  background: rgba(9, 15, 30, .62);
  border: 1px solid rgba(232, 182, 90, .38);
  border-radius: 14px;
  cursor: pointer;
  transition: color .2s ease, background .2s ease, border-color .2s ease;
}
.gm__gg-btns button:hover, .gm__gg-colors button:hover { color: #FFE7B4; border-color: rgba(232, 182, 90, .8); }
.gm__gg-btns button.is-on, .gm__gg-colors button.is-on {
  color: #2A1E0C;
  background: linear-gradient(120deg, #F2C66B, #E8B65A 70%, #D99A3A);
  border-color: transparent;
}
.gm__gg-colors { margin-top: 5px; }
.gm__gg-colors button { padding: 3px 9px; font-size: 11.5px; }
.gm__gg-scale { display: flex; align-items: center; justify-content: flex-end; gap: 9px; margin-top: 8px; font-size: 11.5px; color: var(--muted); }
.gm__gg-scale i { width: 96px; height: 6px; border-radius: 3px; background: linear-gradient(90deg, #0D0887, #7E03A8 26%, #CC4778 52%, #F89540 78%, #F0F921); }
.gm__gg-tip { margin-top: 8px; font-size: 11.5px; letter-spacing: 1px; color: rgba(232, 182, 90, 0.85); }
/* 全球版图读图卡：同款编辑式排布，位置在右下 */
.gm__globe-guide {
  position: absolute;
  right: 26px;
  bottom: 26px;
  max-width: 360px;
  padding: 12px 18px 13px;
  text-align: right;
  background: linear-gradient(240deg, rgba(7, 12, 25, 0.86), rgba(7, 12, 25, 0.12));
  border-right: 2px solid var(--gold);
  text-shadow: 0 2px 10px rgba(0, 0, 0, 0.9);
  pointer-events: none;
}

/* ---------- 全球版图左栏：拍摄地画像 ---------- */
.gm__masthead--globe { border-left-color: #94E2D5; }
.gm__globe-stats { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 12px; padding-left: 16px; }
.gm__gstat { display: flex; flex-direction: column; gap: 2px; }
.gm__gstat b { font-family: var(--u-font-tech); font-size: 22px; color: var(--gold); line-height: 1; }
.gm__gstat span { font-size: 11.5px; color: var(--muted); }
.gm__region-list { margin-top: auto; padding: 14px 16px 16px; background: linear-gradient(180deg, rgba(7,12,25,0), rgba(7,12,25,.7) 20%, rgba(7,12,25,.86)); border-top: 1px solid rgba(232,182,90,.28); }
/* 全球版图左栏：两组真实榜单完整可滚动，滚动条隐藏保持纸面干净 */
.gm__left.is-globe { overflow-y: auto; scrollbar-width: none; }
.gm__left.is-globe::-webkit-scrollbar { display: none; }
.gm__left.is-globe .gm__region-list { margin-top: 8px; padding: 8px 16px 10px; }
.gm__left.is-globe .gm__region-row { margin-top: 6px; }
.gm__left.is-globe .gm__region-row small { font-size: 11px; }
.gm__globe-foot { margin-top: 8px; padding: 9px 16px 12px; border-top: 1px solid rgba(232,182,90,.24); background: rgba(7,12,25,.72); }
.gm__globe-foot > span { display: block; margin-bottom: 5px; font-size: 11px; letter-spacing: 2px; color: var(--gold); }
.gm__globe-foot b { font-weight: 400; font-size: 12px; color: var(--cream); }
.gm__globe-foot em { font-family: Georgia, serif; font-style: normal; color: var(--gold); }
.gm__globe-foot i { margin: 0 5px; font-style: normal; color: #6b5a42; }
.gm__region-row { display: flex; align-items: center; gap: 9px; margin-top: 10px; }
.gm__region-row > i { width: 14px; font-family: Georgia, serif; font-style: normal; font-size: 15px; color: var(--gold); }
.gm__region-flag { font-size: 20px; line-height: 1; }
.gm__region-body { flex: 1; display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.gm__region-body b { font-size: 13px; color: var(--cream); }
.gm__region-body small { font-size: 11px; color: var(--muted); }
.gm__region-track { display: block; height: 3px; margin-top: 3px; background: rgba(255,255,255,.1); border-radius: 2px; overflow: hidden; }
.gm__region-track em { display: block; height: 100%; background: linear-gradient(90deg, #94E2D5, #E8B65A); border-radius: 2px; }
.gm__globe-legend { display: grid; grid-template-columns: 1fr 1fr; gap: 5px 12px; margin-top: 10px; font-size: 11.5px; color: var(--muted); text-align: left; }
.gm__globe-legend span { display: inline-flex; align-items: center; gap: 6px; }
.gl { display: inline-block; flex: none; border-radius: 50%; }
.gl--high { width: 8px; height: 8px; background: #F9E2AF; box-shadow: 0 0 8px #F9E2AF; }
.gl--mid { width: 8px; height: 8px; background: #94E2D5; box-shadow: 0 0 8px #94E2D5; }
.gl--low { width: 8px; height: 8px; background: #89DCEB; box-shadow: 0 0 8px #89DCEB; }
.gl--arc { width: 16px; height: 2px; border-radius: 1px; background: linear-gradient(90deg, #94E2D5, #CBA6F7); }
.gl--film { width: 8px; height: 8px; background: #F2A55A; box-shadow: 0 0 8px #F2A55A; }
.gl--story { width: 8px; height: 8px; background: #7FC8F8; box-shadow: 0 0 8px #7FC8F8; }
.gl--country { width: 8px; height: 8px; background: #C9BBA0; box-shadow: 0 0 8px #C9BBA0; }

/* ---------- 右侧大幅关系网 ---------- */
.gm__network {
  position: absolute;
  right: 22px;
  top: 58px;
  bottom: 74px;
  left: 386px;
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.gm__net-head { flex: none; padding-left: 4px; text-shadow: 0 2px 12px rgba(0, 0, 0, 0.8); }
.gm__net-kicker-row { display: flex; align-items: center; gap: 16px; }
.gm__net-views { display: inline-flex; gap: 4px; padding: 2px; border: 1px solid rgba(232, 182, 90, .36); border-radius: 18px; background: rgba(14, 22, 40, .6); }
.gm__net-views button {
  padding: 4px 12px; cursor: pointer; border: 0; border-radius: 14px;
  background: transparent; color: #D9CBB2; font-family: inherit; font-size: 13px; font-weight: 700;
}
.gm__net-views button.is-on { color: #241B12; background: linear-gradient(160deg, #F0C98A, #D7A957); }
.gm__net-head h3 { margin: 4px 0 4px; font-family: Georgia, 'Songti SC', serif; font-size: 26px; font-weight: 400; letter-spacing: 1.5px; color: var(--cream); }
.gm__net-lead { margin: 0; max-width: 640px; font-size: 13px; line-height: 1.6; color: var(--muted); }
.gm__net-canvas {
  flex: 1;
  min-height: 0;
  margin: 6px 0 8px;
  border-radius: 2px;
  /* 近乎实心的深蓝衬底：遮住底层 3D 星图的粒子，避免两套星点叠在一起显乱；
     边缘留一点渐隐，仍与 NASA 星系背景融合 */
  background: radial-gradient(ellipse at 50% 50%, rgba(8, 14, 28, 0.93) 0%, rgba(8, 14, 28, 0.88) 72%, rgba(8, 14, 28, 0.6) 100%);
}
/* 环形谱系树要读细枝，压掉底层星点，不要两套星点叠在一起 */
.gm__net-canvas.is-tree { background: rgba(8, 14, 28, 0.97); }
/* 树是圆形，短边（高度）决定它能画多大。tree 模式把标题导语与底部数字条收紧，
   把省下的高度全给 canvas —— 否则 canvas 仅 ~290px 高，圆树只能缩成一小团。 */
.gm__network.is-tree .gm__net-head h3 { margin: 2px 0 2px; font-size: 22px; }
.gm__network.is-tree .gm__net-lead { display: none; }
.gm__network.is-tree .gm__net-foot { padding-top: 6px; gap: 16px; }
.gm__network.is-tree .gm__net-foot .gm__fact small { display: none; }
.gm__network.is-tree .gm__net-canvas { margin: 4px 0 4px; }
.gm__net-foot { flex: none; display: flex; gap: 26px; padding: 10px 4px 0; border-top: 1px solid rgba(232, 182, 90, 0.24); }
.gm__fact { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.gm__fact em { font-style: normal; font-size: 11px; letter-spacing: 1.6px; color: var(--gold); }
.gm__fact b { font-family: Georgia, 'Songti SC', serif; font-size: 15px; font-weight: 400; color: var(--cream); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.gm__fact small { font-size: 11.5px; color: var(--muted); }

/* 海报长廊：铺满右侧主区，实心深底压住底层星点，pointer-events 交给 3D 画布 */
.gm__gallery {
  position: absolute;
  right: 22px;
  top: 58px;
  bottom: 74px;
  left: 386px;
  min-width: 0;
  border-radius: 2px;
  box-shadow: 0 0 0 1px rgba(232, 182, 90, 0.18);
}

/* 此刻指向：底部无框横条 */
.gm__focus {
  position: absolute;
  left: 22px;
  bottom: 22px;
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 8px 0 8px 14px;
  border-left: 2px solid var(--gold);
  background: linear-gradient(90deg, rgba(7, 12, 25, 0.78), transparent 96%);
  text-shadow: 0 2px 10px rgba(0, 0, 0, 0.7);
}
.gm__focus-label { font-size: 11px; letter-spacing: 2px; color: var(--gold); white-space: nowrap; }
.gm__focus-link { display: flex; align-items: baseline; gap: 10px; text-decoration: none; color: var(--cream); }
.gm__focus-link b { font-family: Georgia, 'Songti SC', serif; font-size: 16px; font-weight: 400; }
.gm__focus-link span { font-size: 12px; color: var(--muted); }
.gm__focus-link i { font-style: normal; font-size: 12px; color: var(--gold); }
.gm__folio { position: absolute; right: 22px; bottom: 24px; font-family: var(--u-font-tech); font-size: 12px; letter-spacing: 2px; color: rgba(232, 182, 90, 0.62); }

@media (max-width: 1180px) {
  .gm__left { width: 270px; }
  .gm__title { font-size: 30px; }
  .gm__network { left: 310px; }
  .gm__net-foot { gap: 14px; }
}
@media (max-width: 900px) {
  .gm__left { width: calc(100% - 44px); bottom: 120px; }
  .gm__network { display: none; }
  .gm__focus { right: 22px; }
}
</style>

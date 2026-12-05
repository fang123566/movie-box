<template>
  <!--
    ============================================================
    年代流向展厅 · 单屏数据大屏（2026-12-05 三版）
    ------------------------------------------------------------
    用户诉求：「太丑了，不要这种页面纵向分布，要像一个数据大屏一样」。
    新版：刊头 + 三栏主舞台（河流 / 年代剖面 / 地区画像）+ 底部胶片轨，
    四块内容同屏可见，窗口内零纵向滚动。河流动画与点选联动全部保留。
    数据全部来自真实接口；暖白纸面、发丝分隔、无手绘大框。
    ============================================================
  -->
  <div ref="root" class="frv">
    <!-- ============ 刊头：一条横带 ============ -->
    <header class="frv__masthead">
      <div class="frv__masthead-l">
        <p class="frv__kicker">
          <span class="frv__kicker-icon">🌊</span>
          <span>CURRENTS OF TIME</span>
          <i class="frv__kicker-rule" />
          <span class="frv__kicker-meta">电影盒子 · 数据展厅 / 02</span>
        </p>
        <h1 class="frv__title">年代流向<small>Where genres drifted</small></h1>
      </div>
      <div class="frv__masthead-side">
        <div v-for="(s, i) in heroStats" :key="s.label" class="frv__stat">
          <span class="frv__stat-label">{{ s.label }}</span>
          <strong class="frv__stat-num"><RollingNumber :value="s.value" :duration="1400 + i * 160" /></strong>
        </div>
      </div>
    </header>

    <!-- ============ 主舞台：三栏同屏 ============ -->
    <div class="frv__grid">
      <!-- 01 河流主图：占最宽一栏 -->
      <section class="frv__cell frv__cell--river">
        <div class="frv__cell-head">
          <span class="frv__cell-no">01</span>
          <span class="frv__cell-zh">类型如何改道</span>
          <span class="frv__cell-en">GENRE CURRENTS</span>
        </div>
        <div class="frv__cell-body"><EraRiver :matrix="matrix" @pick="onPick" /></div>
      </section>

      <!-- 02 年代剖面：跟随河流点选 -->
      <section class="frv__cell frv__cell--profile">
        <div class="frv__cell-head">
          <span class="frv__cell-no">02</span>
          <span class="frv__cell-zh">年代剖面</span>
          <span class="frv__cell-en">DECADE PROFILE</span>
        </div>
        <div class="frv__cell-body"><EraProfile :matrix="matrix" :movies="movies" :pick="picked" /></div>
      </section>

      <!-- 03 地区画像 -->
      <section class="frv__cell frv__cell--region">
        <div class="frv__cell-head">
          <span class="frv__cell-no">03</span>
          <span class="frv__cell-zh">谁在拍电影</span>
          <span class="frv__cell-en">WHERE FILMS COME FROM</span>
        </div>
        <div class="frv__cell-body"><RegionsPanel :regions="regions" /></div>
      </section>
    </div>

    <!-- ============ 底部胶片轨：常驻 ============ -->
    <footer class="frv__railbar">
      <div class="frv__railbar-head">
        <span class="frv__cell-no">04</span>
        <span class="frv__railbar-title">年代胶片 <b>ERA REELS</b></span>
        <span class="frv__railbar-hint">点河流或年代，胶片跟着换 · 滚轮 / 拖动横向浏览</span>
      </div>
      <div class="frv__railbar-body"><EraRail :movies="railMovies" /></div>
    </footer>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import EraRiver from './EraRiver.vue'
import EraProfile from './EraProfile.vue'
import EraRail from './EraRail.vue'
import RegionsPanel from './RegionsPanel.vue'
import RollingNumber from './RollingNumber.vue'
import { useReveal } from '../../composables/useReveal.js'

const root = ref(null)
useReveal(root)

const props = defineProps({
  matrix: { type: Object, default: null },
  trends: { type: Object, default: null },
  regions: { type: Object, default: null },
  douban: { type: Object, default: null },
  movies: { type: Array, default: () => [] },
  flows: { type: Object, default: null },
  movieTotal: { type: Number, default: 0 },
  reviewTotal: { type: Number, default: 0 },
})

const heroStats = computed(() => [
  { value: props.movieTotal || props.trends?.total_movies || 0, label: '收录影片' },
  { value: props.reviewTotal || 0, label: '影评总数' },
  { value: props.flows?.genres?.length || 0, label: '类型维度' },
])

const picked = ref(null)
function onPick(p) {
  picked.value = p ? { ...p } : null
}

/* 胶片跟随河流点选：选中年代在前，其余年代仍在后面可横滑 */
const railMovies = computed(() => {
  const d = picked.value?.decade
  if (!d) return props.movies
  const g = picked.value?.genre
  const rank = (m) => {
    const y = Number(m.year)
    const sameDecade = y && Math.floor(y / 10) * 10 === d
    const sameGenre = g && ((m.genres_zh || []).includes(g) || (m.genres || []).includes(g))
    return (sameDecade ? 2 : 0) + (sameGenre ? 1 : 0)
  }
  return [...props.movies].sort((a, b) => rank(b) - rank(a))
})
</script>

<style scoped>
.frv {
  position: relative;
  z-index: 2;
  height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
  background: #FBF8F1;
}

/* ---------- 刊头 ---------- */
.frv__masthead {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  height: 88px;
  padding: 0 8px 10px;
  border-bottom: 1px solid rgba(107, 78, 46, .22);
}
.frv__masthead-l { min-width: 0; }
.frv__kicker {
  margin: 0; display: flex; align-items: center; gap: 9px;
  font-family: var(--u-font-tech, 'Orbitron'), sans-serif;
  font-size: 10.5px; letter-spacing: 2px; font-weight: 700; color: #9A3412;
}
.frv__kicker-icon { font-size: 13px; }
.frv__kicker-rule { width: 28px; height: 1px; background: rgba(154, 52, 18, .45); }
.frv__kicker-meta { color: #A69072; letter-spacing: 1.2px; }
.frv__title {
  margin: 6px 0 0; font-size: clamp(30px, 3.1vw, 44px); line-height: 1;
  font-weight: 900; letter-spacing: 3px; color: #7C2D12;
}
.frv__title small {
  margin-left: 14px; font-family: Georgia, serif; font-style: italic;
  font-size: clamp(12px, 1.2vw, 17px); font-weight: 400;
  letter-spacing: .4px; color: #A69072;
}
.frv__masthead-side { flex: none; display: flex; align-items: stretch; gap: 26px; }
.frv__stat {
  display: flex; flex-direction: column; align-items: flex-end; justify-content: center;
  min-width: 90px; padding-left: 20px; border-left: 1px solid rgba(107, 78, 46, .2);
}
.frv__stat-label { font-size: 11.5px; letter-spacing: 1.4px; color: #6B5238; }
.frv__stat-num {
  margin-top: 3px; font-family: Georgia, serif; font-size: clamp(27px, 3vw, 40px);
  line-height: 1; color: #8B4513; font-variant-numeric: tabular-nums;
}

/* ---------- 三栏主舞台 ---------- */
.frv__grid {
  flex: 1 1 auto;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1.8fr) minmax(260px, .86fr) minmax(260px, .92fr);
}
.frv__cell {
  min-width: 0; min-height: 0;
  display: flex; flex-direction: column;
  padding: 10px 18px 8px;
  border-right: 1px solid rgba(107, 78, 46, .18);
}
.frv__cell:last-child { border-right: 0; }
.frv__cell-head { flex: none; display: flex; align-items: baseline; gap: 9px; padding-bottom: 8px; }
.frv__cell-no {
  font-family: Georgia, serif; font-size: 19px; font-weight: 700;
  line-height: 1; color: #C8B79D;
}
.frv__cell-zh { font-size: 15px; font-weight: 800; letter-spacing: .8px; color: #6B4E2E; white-space: nowrap; }
.frv__cell-en {
  font-family: var(--u-font-tech, 'Orbitron'), sans-serif; font-size: 9px;
  letter-spacing: 1.2px; color: #A69072; white-space: nowrap;
}
.frv__cell-body { flex: 1 1 auto; min-height: 0; }
/* 子组件的抬头与三栏编号重复：只留控件与图例 */
.frv__cell--river :deep(.erv__title em) { display: none; }
.frv__cell--region :deep(.rg__head) { display: none; }

/* ---------- 底部胶片轨 ---------- */
.frv__railbar {
  flex: none;
  height: clamp(150px, 19vh, 184px);
  display: flex; flex-direction: column;
  padding: 7px 0 0;
  border-top: 1px solid rgba(107, 78, 46, .22);
}
.frv__railbar-head { flex: none; display: flex; align-items: baseline; gap: 10px; padding: 0 6px 4px; }
.frv__railbar-title { font-size: 14px; font-weight: 800; letter-spacing: .8px; color: #6B4E2E; }
.frv__railbar-title b {
  margin-left: 6px; font-family: var(--u-font-tech, 'Orbitron'), sans-serif;
  font-size: 9.5px; font-weight: 400; letter-spacing: 1.6px; color: #A69072;
}
.frv__railbar-hint { font-size: 11.5px; color: rgba(107, 78, 46, .62); }
.frv__railbar-body { flex: 1 1 auto; min-height: 0; }
.frv__railbar-body :deep(.erail) { height: 100%; min-height: 0; }
.frv__railbar-body :deep(.erail__zh),
.frv__railbar-body :deep(.erail__en),
.frv__railbar-body :deep(.erail__hint) { display: none; }
.frv__railbar-body :deep(.erail__nav) { margin-left: auto; }
.frv__railbar-body :deep(.erail__strip) { padding: 6px 2px 0; }
/* 2:3 完整海报，不裁切 */
.frv__railbar-body :deep(.erail__frame) {
  width: auto; height: 100%; aspect-ratio: 2 / 3; max-width: 60px;
}

@media (max-width: 1200px) {
  .frv__grid { grid-template-columns: minmax(0, 1.5fr) minmax(230px, .9fr) minmax(230px, .95fr); }
  .frv__cell { padding: 8px 12px 6px; }
  .frv__cell-en { display: none; }
  .frv__masthead-side { gap: 14px; }
}
@media (prefers-reduced-motion: reduce) {
  .frv__hero-river path { animation: none; }
}
</style>

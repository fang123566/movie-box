<!--
  口碑排名展厅 · 底部常驻「高分片单」
  ============================================================
  参考 itomdev.com/gallery 的相框绳效果（本项目历史 BoxOfficeGallery 同款）：
    · 一条下垂的晾衣绳，海报用木夹挂在绳上，像纸片一样轻微摇晃
    · 手绘"抖边"相框 + 4px 硬阴影 —— 纸感来自不完美的边，不是渐变
    · 海报完整显示（2:3 不裁切），滚轮/拖动横向浏览，点相框看详情

  交互（沿用 a24 光盘轨道）：
    · 滚轮在轨道上 → 海报横向漂移，滚到尽头自动把滚动交还页面
    · 按住拖动 → 直接拖动画布（位移 > 6px 会吞掉这次点击，避免误跳详情）
  数据：/search/movies 热门影片，按评分倒序、票数过滤水片。
-->
<template>
  <div class="prail">
    <header class="prail__head">
      <span class="prail__zh">高分片单</span>
      <em class="prail__en">TOP RATED</em>
      <span class="prail__hint">滚轮 / 拖动 沿绳浏览 · 点相框看详情</span>
      <div class="prail__nav">
        <button type="button" aria-label="向左" @click="scrollBy(-1)">‹</button>
        <button type="button" aria-label="向右" @click="scrollBy(1)">›</button>
      </div>
    </header>

    <div ref="scene" class="prail__scene">
      <!-- 晾衣绳：双层（棕绳 + 米色虚线高光），下垂弧线 -->
      <svg class="prail__line" viewBox="0 0 1000 40" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 6 Q 500 28 1000 6" fill="none" stroke="#8B6B47" stroke-width="2.2"
          stroke-linecap="round" opacity="0.78" />
        <path d="M0 6 Q 500 28 1000 6" fill="none" stroke="#FFFDF7" stroke-width="0.9"
          stroke-linecap="round" opacity="0.5" stroke-dasharray="5 7" />
      </svg>

      <div ref="rail" class="prail__track">
        <RouterLink
          v-for="(m, i) in rows"
          :key="m.movie_id"
          class="prail__card"
          :to="`/movie/${m.movie_id}`"
          :style="{ '--sd': `${(i % 5) * 0.62}s`, '--tilt': `${((i % 3) - 1) * 0.9}deg` }"
        >
          <i class="prail__pin" aria-hidden="true" />
          <span class="prail__mat">
            <img v-if="m.poster_url" :src="m.poster_url" :alt="m.title" loading="lazy" draggable="false" />
            <i v-else class="prail__noimg">{{ m.title.slice(0, 4) }}</i>
            <b class="prail__score">{{ Number(m.rating).toFixed(1) }}</b>
          </span>
          <span class="prail__title">{{ m.title }}</span>
          <span class="prail__meta">{{ m.year || '—' }} · {{ genreOf(m) }}</span>
        </RouterLink>
      </div>
    </div>

    <p v-if="!rows.length" class="prail__empty">影片数据加载中…</p>
  </div>
</template>

<script setup>
// ============================================================
// 高分片单：绳子悬挂相框（木夹 + 抖边 + 轻摇）+ 滚轮/拖动漂移
// ============================================================
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRailDrift } from '../../composables/useRailDrift'

const props = defineProps({
  movies: { type: Array, default: () => [] },
})

const scene = ref(null)
const rail = ref(null)
const drift = useRailDrift(rail, { ratio: 1.2 })

/* 宽屏自适应张数：卡片 82px + 间距 22px = 每张占 104px，左右内边距共 52px。
   窄屏至少 12 张（横向滚动），宽屏最多 28 张，让绳子始终挂满一行、右边不留空。 */
const visibleCount = ref(12)
let sizeObserver = null
function fitCount() {
  const w = rail.value?.clientWidth || 0
  if (!w) return
  visibleCount.value = Math.min(28, Math.max(12, Math.floor((w - 52) / 104)))
}
onMounted(() => {
  drift.bind()
  fitCount()
  sizeObserver = new ResizeObserver(fitCount)
  if (rail.value) sizeObserver.observe(rail.value)
})
onBeforeUnmount(() => {
  drift.unbind()
  sizeObserver?.disconnect()
})

function scrollBy(dir) {
  const el = rail.value
  if (el) el.scrollBy({ left: dir * Math.max(210, el.clientWidth * 0.7), behavior: 'smooth' })
}

/* 评分优先、票数做次级排序；票数 < 200 的不上绳（避免 1 人打 10 分） */
const rows = computed(() => (props.movies || [])
  .filter((m) => Number(m.rating) > 0 && Number(m.votes || 0) >= 200 && m.poster_url)
  .sort((a, b) => Number(b.rating) - Number(a.rating) || Number(b.votes) - Number(a.votes))
  .slice(0, visibleCount.value))

const genreOf = (m) => (m.genres_zh || [])[0] || '电影'
</script>

<style scoped>
.prail { display: flex; flex-direction: column; height: 100%; min-height: 0; }

/* 极小号标签 + 一条发丝线，和 A24 的栏目头一致 */
.prail__head {
  display: flex; align-items: baseline; gap: 9px; flex: none;
  padding-bottom: 5px; border-bottom: 1px solid rgba(58, 46, 32, 0.32);
}
.prail__zh { font-size: 14px; font-weight: 700; color: var(--u-text, #3A2E20); letter-spacing: 0.14em; }
.prail__en {
  font-family: var(--u-font-tech, "Orbitron"), sans-serif;
  font-size: 10px; letter-spacing: 0.18em; color: rgba(125, 107, 82, 0.75);
}
.prail__hint { margin-left: auto; font-size: 11.5px; color: rgba(125, 107, 82, 0.8); }
.prail__nav { display: flex; gap: 3px; margin-left: 6px; }
.prail__nav button {
  width: 18px; height: 18px; display: grid; place-items: center;
  font-size: 12px; line-height: 1; cursor: pointer; color: #6B4E2E;
  background: transparent; border: 1px solid rgba(107, 78, 46, 0.32); border-radius: 50%;
  transition: background 0.18s ease, color 0.18s ease;
}
.prail__nav button:hover { background: #8B4513; color: #FFF6E9; border-color: #8B4513; }

/* ---------- 晾衣绳场景 ---------- */
.prail__scene { position: relative; flex: 1 1 auto; min-height: 0; overflow: hidden; }
.prail__line {
  position: absolute; left: -2%; top: 0; width: 104%; height: 38px;
  z-index: 3; pointer-events: none;
}
/* 轨道：纸面本身，不加底色；拖动时 cursor: grabbing */
.prail__track {
  position: absolute; inset: 0;
  display: flex; align-items: flex-start; gap: 22px;
  padding: 17px 26px 6px;
  overflow-x: auto; overflow-y: hidden;
  scrollbar-width: none;
  cursor: grab;
  scroll-behavior: auto;
}
.prail__track::-webkit-scrollbar { display: none; }
.prail__track.is-dragging { cursor: grabbing; }

/* ---------- 木夹挂着的相框纸片 ---------- */
.prail__card {
  position: relative; flex: none; width: 82px;
  padding: 6px 7px 8px;
  display: flex; flex-direction: column; align-items: center; gap: 3px;
  text-decoration: none;
  background: #FFFDF7;
  border: 2px solid #6B4E2E;
  /* 手绘抖边：每帧都"不一样圆"，像手画的 */
  border-radius: 3px 13px 5px 15px / 15px 4px 14px 5px;
  box-shadow: 4px 5px 0 rgba(107, 78, 46, 0.18);
  transform-origin: 50% -10px;      /* 摇点在木夹上 */
  animation: prail-sway 5.4s ease-in-out infinite;
  animation-delay: var(--sd, 0s);
  transition: transform 0.26s ease, box-shadow 0.26s ease, border-color 0.26s ease;
  -webkit-user-select: none; user-select: none;
}
.prail__card:nth-child(even) { border-radius: 14px 4px 16px 5px / 5px 15px 4px 14px; }
@keyframes prail-sway {
  0%, 100% { transform: rotate(calc(var(--tilt, 0deg) - 0.65deg)); }
  50%      { transform: rotate(calc(var(--tilt, 0deg) + 0.65deg)); }
}
/* 悬停：像被指尖抬起，离开绳子的影子 */
.prail__card:hover {
  animation-play-state: paused;
  transform: translateY(-4px) rotate(var(--tilt, 0deg)) scale(1.035);
  border-color: #A0522D;
  box-shadow: 6px 9px 0 rgba(107, 78, 46, 0.24);
  z-index: 5;
}

/* 木夹：相框顶端的小夹子，夹在绳上 */
.prail__pin {
  position: absolute; top: -11px; left: 50%;
  transform: translateX(-50%) rotate(-4deg);
  width: 15px; height: 21px;
  background: linear-gradient(180deg, #B08954, #8B6B47);
  border: 1.5px solid #5C4326;
  border-radius: 3px 3px 6px 6px;
  box-shadow: 0 2px 3px rgba(74, 40, 20, 0.25);
  z-index: 2;
}
.prail__pin::after {  /* 夹子上的小铆钉 */
  content: ''; position: absolute; left: 50%; top: 5px;
  transform: translateX(-50%); width: 4px; height: 4px;
  border-radius: 50%; background: #5C4326;
}

/* 相框纸边 + 海报：aspect-ratio 2/3 完整显示，object-fit cover 不裁（源图同比例） */
.prail__mat {
  position: relative; display: block; width: 100%; aspect-ratio: 2 / 3;
  overflow: hidden; background: #F1E8D8;
  border: 1.2px solid rgba(107, 78, 46, 0.45);
  border-radius: 2px 8px 3px 9px / 9px 3px 8px 2px;
}
.prail__mat img { width: 100%; height: 100%; object-fit: cover; display: block; pointer-events: none; }
.prail__noimg {
  position: absolute; inset: 0; display: grid; place-items: center;
  font-family: "Kaiti SC", KaiTi, serif; font-style: normal; font-size: 13px; color: #6B4E2E;
}
/* 评分：小字压在右下角，不用彩色胶囊 */
.prail__score {
  position: absolute; right: 4px; bottom: 3px;
  font-family: var(--u-font-tech, "Orbitron"), sans-serif;
  font-size: 11.5px; font-weight: 800; color: #FFF6E9;
  text-shadow: 0 1px 6px rgba(0, 0, 0, 0.8);
}
.prail__title {
  max-width: 100%; font-size: 12px; line-height: 1.3; color: #4A3423; font-weight: 700;
  text-align: center;
  display: -webkit-box; -webkit-line-clamp: 1; -webkit-box-orient: vertical; overflow: hidden;
}
.prail__meta { font-size: 10.5px; color: rgba(125, 107, 82, 0.85); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.prail__empty { font-size: 13px; color: var(--u-text-2, #7D6B52); padding: 12px 4px; }

@media (prefers-reduced-motion: reduce) {
  .prail__card { animation: none; }
  .prail__card:hover { transform: none; }
}
</style>

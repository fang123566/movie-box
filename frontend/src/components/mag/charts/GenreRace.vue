<template>
  <!--
    类型竞赛 · 开源 RacingBars（MIT, GitHub, 基于 D3 的 bar chart race）。
    用 /insights/matrix 的真实「类型 × 年代」片数，看类型排名随年代怎么洗牌。
    播放 / 暂停 / 单步 / 拖动进度全部由库自带控件提供，无需手写动画。
    ★ 书页 DOM 克隆场景：只在浮层里渲染，关闭即 destroy，避免 PageFlip 克隆 SVG。
  -->
  <div class="gr">
    <div ref="host" class="gr__host" />
    <div v-if="!ready" class="gr__loading">正在整理年代与类型…</div>
    <p class="gr__note">每一帧是一个十年，条长 = 该年代收录影片数，排名随年代变化。</p>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { race } from 'racing-bars'
import { inject } from 'vue'

const data = inject('mag-data')
const host = ref(null)
const ready = ref(false)
let racer = null

/* matrix.rows[].cells[] → RacingBars 长表 {date, name, value}
   年份作 date（字符串按时间解析），只取真实有片数的格，避免 0 值噪声。 */
const rows = computed(() => {
  const matrix = data?.matrix
  if (!matrix?.rows?.length || !matrix?.decades?.length) return []
  const decades = new Set(matrix.decades.map((d) => String(d)))
  const out = []
  for (const row of matrix.rows) {
    for (const cell of row.cells || []) {
      const yr = String(cell.decade)
      if (!decades.has(yr) || !cell.movies) continue
      out.push({ date: `${yr}-01-01`, name: row.genre, value: cell.movies })
    }
  }
  return out
})

/* 沿用上一轮 Catppuccin Mocha 的柔和色，暖纸底上换深一档保证可读 */
const PALETTE = ['#8B4513', '#A63030', '#B45309', '#7C3AED', '#0F766E', '#C2410C', '#6D28D9', '#A16207', '#9A8264', '#475569']

async function mount() {
  if (!host.value || !rows.value.length || racer) return
  try {
    racer = await race(rows.value, host.value, {
      title: '类型如何随年代洗牌',
      subTitle: 'GENRE RANKING THROUGH THE DECADES',
      caption: '', // 说明放浮层底部，避免与年代大数字重叠
      dateCounter: (date) => String(date).slice(0, 4),
      topN: 9,
      labelsPosition: 'outside', // 标签放条外，避免短条时名称与数值叠在一起
      labelsWidth: 110,
      marginRight: 130, // 给条外标签留白，不被容器裁掉
      tickDuration: 1400,
      autorun: true,
      loop: true,
      controlButtons: 'all',
      overlays: 'none',
      mouseControls: true,
      keyboardControls: false, // 键盘留给书的左右翻页
      // 各年代自适应刻度：早期年代片数少，也能铺满条形，读得清排名
      fixedScale: false,
      height: host.value.clientHeight || 360,
      colorMap: PALETTE,
      theme: 'light',
      injectStyles: true,
    })
    ready.value = true
  } catch (e) {
    console.warn('[GenreRace] 初始化失败', e)
  }
}

onMounted(mount)
watch(rows, () => { if (racer) racer.destroy(); racer = null; ready.value = false; mount() })
onBeforeUnmount(() => { racer?.destroy(); racer = null })
</script>

<style scoped>
.gr { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.gr__host { flex: 1 1 auto; min-height: 0; width: 100%; }
.gr__loading {
  position: absolute; inset: 0; display: grid; place-items: center;
  font-size: 11px; letter-spacing: 1px; color: #9A8264;
}
.gr__note { margin: 2px 0 0; font-size: 10px; color: #9A8264; text-align: center; }
/* RacingBars 注入的 SVG 字号在书页缩放下偏大，统一压一档 */
.gr :deep(svg text) { font-family: Georgia, 'Songti SC', serif; }
.gr :deep(.racing-bars-controls), .gr :deep([class*='control']) { opacity: 0.85; }
</style>

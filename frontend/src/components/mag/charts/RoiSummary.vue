<template>
  <!-- ROI 篇 · 左页：各类型 ROI 四分位速览（中位数 + 离散度） -->
  <div class="rsum">
    <p class="rsum__head">类型 ROI 榜 · 中位数排序</p>
    <div v-for="b in boxes" :key="b.genre" class="rsum__row">
      <span class="rsum__genre">{{ b.genre }}</span>
      <span class="rsum__track">
        <u class="rsum__iqr" :style="iqrStyle(b)" />
        <i class="rsum__med" :style="{ left: `${pos(b.median)}%` }" />
      </span>
      <span class="rsum__val">{{ b.median.toFixed(2) }}×</span>
    </div>
    <p class="rsum__note">条带是常见区间，竖线是中位数；回报 = 票房 ÷ 预算。右页看每部影片的散点。</p>
  </div>
</template>

<script setup>
import { computed, inject } from 'vue'

const data = inject('mag-data')

const boxes = computed(() => (data.correlations?.roi_by_genre || []).slice(0, 10))
const maxAll = computed(() => Math.max(3, ...boxes.value.map((b) => b.max)))
const pos = (v) => Math.min(100, (v / maxAll.value) * 100)
const iqrStyle = (b) => ({ left: `${pos(b.q1)}%`, width: `${Math.max(1.5, pos(b.q3) - pos(b.q1))}%` })
</script>

<style scoped>
.rsum { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.rsum__head { margin: 0 0 10px; font-family: 'Orbitron', sans-serif; font-size: 8.5px; letter-spacing: 2px; color: #9A8264; }
.rsum__row { display: flex; align-items: center; gap: 10px; padding: 6px 0; }
.rsum__genre { width: 64px; font-size: 12px; font-weight: 600; color: #2A1F14; text-align: right; }
.rsum__track { position: relative; flex: 1; height: 16px; background: rgba(107, 78, 46, 0.08); border-radius: 3px; }
.rsum__iqr { position: absolute; top: 3px; bottom: 3px; background: rgba(194, 65, 12, 0.35); border-radius: 2px; }
.rsum__med { position: absolute; top: 1px; bottom: 1px; width: 2.5px; background: #A63030; transform: translateX(-50%); }
.rsum__val { width: 52px; font-family: Georgia, serif; font-size: 12.5px; color: #8B4513; text-align: right; }
.rsum__note { margin: 10px 0 0; font-size: 9.5px; line-height: 1.7; color: #9A8264; }
</style>

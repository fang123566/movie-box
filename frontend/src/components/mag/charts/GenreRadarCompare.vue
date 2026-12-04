<template>
  <!--
    类型多维画像 · 借鉴开源 Demo 的「指标切换 + 雷达」效果。
    四个视角对应的数值全部来自 /insights/correlations.profiles 的现算画像，
    归一化到 0-100 只是为了让不同量纲画在一张网上，不写死任何数值。
    按钮切换看哪个维度组合，图例可点选/隐藏单个类型。
    ★ 只在浮层里渲染，关闭即随浮层卸载。
  -->
  <div class="grc">
    <div class="grc__head">
      <h3 class="grc__title">一个类型的性格，不止看评分</h3>
      <div class="grc__metrics">
        <button
          v-for="m in metrics"
          :key="m.id"
          type="button"
          class="grc__metric"
          :class="{ 'is-on': current === m.id }"
          @click="current = m.id"
        >{{ m.name }}</button>
      </div>
    </div>
    <div ref="el" class="grc__chart" />
  </div>
</template>

<script setup>
import { computed, inject, ref, watch } from 'vue'
import { useChart, U } from '../../screen/useChart.js'
import { FONT } from '../../insights/echarts.js'

const data = inject('mag-data')
const current = ref('all')
const metrics = [
  { id: 'all', name: '综合' },
  { id: 'rating', name: '口碑' },
  { id: 'market', name: '市场' },
  { id: 'scale', name: '体量' },
]

/* profiles 真实字段：movies / avg_rating / hit_rate / median_roi / avg_runtime */
const DIMS = {
  all: ['movies', 'avg_rating', 'hit_rate', 'median_roi', 'avg_runtime'],
  rating: ['avg_rating', 'hit_rate', 'avg_runtime'],
  market: ['median_roi', 'movies', 'hit_rate'],
  scale: ['movies', 'avg_runtime', 'median_roi'],
}
const LABEL = {
  movies: '产量', avg_rating: '均分', hit_rate: '8 分率',
  median_roi: '回报', avg_runtime: '片长',
}
const PALETTE = ['#C2410C', '#A67C2E', '#0F766E', '#4A7FB5', '#6D28D9', '#8B4513']

const profiles = computed(() => (data?.correlations?.profiles || []).slice(0, 6))
const dims = computed(() => DIMS[current.value] || DIMS.all)

/* 每个维度按当前画像里的最大值归一化到 100，量纲不同也能同图比较 */
const maxes = computed(() => {
  const m = {}
  for (const k of dims.value) {
    m[k] = Math.max(0.0001, ...profiles.value.map((p) => Math.abs(Number(p[k]) || 0)))
  }
  return m
})
const norm = (p, k) => Math.round((Math.abs(Number(p[k]) || 0) / maxes.value[k]) * 100)

const option = computed(() => ({
  backgroundColor: 'transparent',
  textStyle: { fontFamily: FONT },
  tooltip: {
    trigger: 'item',
    backgroundColor: '#FFFCF4', borderColor: '#8B7355', borderWidth: 1,
    textStyle: { color: U.text, fontSize: 11 },
    formatter: (p) => {
      const prof = profiles.value.find((x) => x.genre === p.name) || profiles.value[p.dataIndex]
      if (!prof) return ''
      const rows = dims.value.map((k) => `${LABEL[k]} ${prof[k] ?? '—'}`).join('<br/>')
      return `<b>${prof.genre}</b><br/>${rows}`
    },
  },
  legend: {
    bottom: 0, data: profiles.value.map((p) => p.genre),
    textStyle: { color: U.text2, fontSize: 9 }, itemWidth: 12, itemHeight: 8,
  },
  radar: {
    indicator: dims.value.map((k) => ({ name: LABEL[k], max: 100 })),
    radius: '62%', center: ['50%', '48%'], shape: 'polygon',
    axisName: { color: U.text2, fontSize: 11, fontWeight: 600 },
    splitNumber: 4,
    splitLine: { lineStyle: { color: 'rgba(154,96,40,.22)' } },
    splitArea: { areaStyle: { color: ['rgba(255,255,255,.42)', 'rgba(166,124,46,.05)'] } },
    axisLine: { lineStyle: { color: 'rgba(154,96,40,.3)' } },
  },
  series: [{
    type: 'radar',
    data: profiles.value.map((p, i) => ({
      name: p.genre,
      value: dims.value.map((k) => norm(p, k)),
      lineStyle: { width: 2, color: PALETTE[i % PALETTE.length] },
      itemStyle: { color: PALETTE[i % PALETTE.length], borderColor: '#FFFCF4', borderWidth: 1 },
      areaStyle: { color: PALETTE[i % PALETTE.length], opacity: 0.07 },
    })),
    animationDuration: 700,
  }],
}))

const { el, set } = useChart(() => option.value)
watch(option, (o) => set(o))
</script>

<style scoped>
.grc { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.grc__head { flex: 0 0 auto; padding: 2px 0 8px; }
.grc__title { margin: 0 0 10px; font-family: Georgia, 'Songti SC', serif; font-size: 18px; color: #2A1F14; font-weight: 600; }
.grc__metrics { display: flex; gap: 8px; flex-wrap: wrap; }
.grc__metric {
  padding: 5px 14px; border: 1px solid #8B4513; border-radius: 20px;
  background: #FFFCF4; color: #2A1F14; font-size: 11px; font-weight: 600; cursor: pointer;
  transition: all .2s ease;
}
.grc__metric:hover { border-color: #A63030; transform: translateY(-1px); }
.grc__metric.is-on { background: linear-gradient(160deg, #A0522D, #8B4513); color: #FFF6E9; border-color: #A63030; }
.grc__chart { flex: 1 1 auto; min-height: 0; width: 100%; }
</style>

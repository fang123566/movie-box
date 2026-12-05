<template>
  <!--
    口碑页 · 类型性格雷达（Apache ECharts 官方 radar）
    ------------------------------------------------------------
    数据：/insights/correlations 的 profiles[]（真实类型画像：
    avg_rating / avg_votes / hit_rate / median_roi / avg_runtime / movies）。
    五个维度按各自真实上下界归一到 0–100（映射写死在注释里，数值全来自接口）。
    可切换对比类型，悬浮看真实原值。无 mock、无卡片外框。
  -->
  <div class="rsr">
    <div class="rsr__head">
      <div class="rsr__head-l">
        <i class="rsr__head-bar" />
        <span class="rsr__zh">每类片都有自己的性格</span>
        <span class="rsr__en">GENRE PROFILE RADAR</span>
      </div>
      <div class="rsr__switch">
        <button v-for="g in genres" :key="g" type="button"
          class="rsr__btn" :class="{ 'is-on': active === g }" @click="active = g">{{ g }}</button>
      </div>
    </div>
    <div ref="el" class="rsr__chart" />
    <p v-if="!option.series[0].data.length" class="rsr__empty">类型画像加载中…</p>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useChart, U } from './useChart'

const props = defineProps({
  // correlations.profiles: [{ genre, movies, avg_rating, avg_votes, avg_runtime, hit_rate, median_roi }]
  profiles: { type: Array, default: () => [] },
})

const DIM = [
  { key: 'avg_rating', name: '口碑', max: 10 },
  { key: 'hit_rate', name: '高分片占比', max: null }, // 用 0–1 归一
  { key: 'avg_votes', name: '观众热度', max: null }, // 用样本最大归一
  { key: 'median_roi', name: '投入产出', max: null }, // 用样本最大归一
  { key: 'avg_runtime', name: '片长', max: 180 },
]

const genres = computed(() => (props.profiles || []).slice(0, 8).map((p) => p.genre))
const active = ref('')
watch(genres, (g) => { if (!g.includes(active.value)) active.value = g[0] || '' }, { immediate: true })

const maxima = computed(() => {
  const ps = props.profiles || []
  const mx = (key) => Math.max(1e-6, ...ps.map((p) => Number(p[key]) || 0))
  return { avg_votes: mx('avg_votes'), median_roi: mx('median_roi') }
})

function norm(p, d) {
  const v = Number(p?.[d.key]) || 0
  if (d.key === 'hit_rate') return Math.min(100, Math.round(v * 100))
  if (d.max) return Math.min(100, Math.round((v / d.max) * 100))
  return Math.min(100, Math.round((v / maxima.value[d.key]) * 100))
}

// tooltip 里展示真实原值，不显示归一后的百分比
function raw(p, d) {
  const v = Number(p?.[d.key]) || 0
  if (d.key === 'hit_rate') return `${(v * 100).toFixed(0)}%`
  if (d.key === 'avg_rating') return `${v.toFixed(2)} 分`
  if (d.key === 'median_roi') return `${v.toFixed(2)}×`
  if (d.key === 'avg_runtime') return `${v.toFixed(0)} 分钟`
  return Math.round(v).toLocaleString()
}

const current = computed(() => (props.profiles || []).find((p) => p.genre === active.value) || null)

const option = computed(() => ({
  backgroundColor: 'transparent',
  textStyle: { fontFamily: U.cn },
  tooltip: {
    trigger: 'item',
    backgroundColor: 'rgba(253,250,244,.97)', borderColor: 'rgba(139,69,19,.35)',
    textStyle: { color: U.text, fontSize: 13, fontFamily: U.cn },
    formatter: () => {
      const p = current.value
      if (!p) return ''
      return `<b>${p.genre}</b><br/>${DIM.map((d) => `${d.name} ${raw(p, d)}`).join('<br/>')}<br/>共 ${p.movies} 部真片`
    },
  },
  radar: {
    center: ['50%', '54%'], radius: '66%',
    indicator: DIM.map((d) => ({ name: d.name, max: 100 })),
    shape: 'polygon', splitNumber: 4,
    axisName: { color: U.text2, fontSize: 12 },
    splitLine: { lineStyle: { color: 'rgba(107,78,46,0.16)' } },
    splitArea: { areaStyle: { color: ['rgba(194,65,12,0.03)', 'rgba(15,118,110,0.03)'] } },
    axisLine: { lineStyle: { color: 'rgba(107,78,46,0.2)' } },
  },
  series: [{
    type: 'radar',
    data: current.value ? [{
      value: DIM.map((d) => norm(current.value, d)),
      name: current.value.genre,
      areaStyle: { color: 'rgba(194,65,12,0.24)' },
      lineStyle: { color: U.orange, width: 2 },
      itemStyle: { color: U.orange },
      symbolSize: 5,
    }] : [],
  }],
}))

const { el, set } = useChart(() => option.value)
watch(option, (o) => set(o))
</script>

<style scoped>
.rsr { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.rsr__head { flex: none; display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.rsr__head-l { display: flex; align-items: center; gap: 8px; }
.rsr__head-bar { width: 3px; height: 13px; border-radius: 2px; background: linear-gradient(180deg, #A0522D, #9C7A47); }
.rsr__zh { font-size: 15px; font-weight: 800; color: #6B4E2E; letter-spacing: 1px; }
.rsr__en { font-family: var(--u-font-tech, 'Orbitron'), sans-serif; font-size: 11px; letter-spacing: 1.6px; color: #A69072; }
.rsr__switch { display: flex; flex-wrap: wrap; gap: 4px; }
.rsr__btn {
  border: 1px solid rgba(139, 94, 28, .4); border-radius: 14px;
  padding: 3px 9px; cursor: pointer; font-family: inherit;
  font-size: 12px; color: #6B4A22; background: rgba(255, 252, 244, .9);
}
.rsr__btn.is-on { color: #FFF6E9; background: linear-gradient(160deg, #A0522D, #8B4513); border-color: #8B4513; }
.rsr__chart { flex: 1 1 auto; min-height: 0; width: 100%; }
.rsr__empty { margin: auto; font-size: 13px; color: #8B7355; }
</style>

<template>
  <!--
    口碑页 · 类型版图演变（面积流图，Apache ECharts 官方 line + area 堆叠）
    ------------------------------------------------------------
    用户贴的 timeline-race 是条形竞赛（属柱状/条状，本项目已禁）。
    改用面积流图：横轴年代、纵轴各类型真实影片数堆叠，看类型版图此消彼长。
    数据 = /insights/matrix 的 rows[].cells[].movies + decades，无硬编码。
    点击图例筛类型、点图面 emit 年份，均无卡片外框。
  -->
  <div class="rgf">
    <div class="rgf__head">
      <div class="rgf__head-l">
        <i class="rgf__head-bar" />
        <span class="rgf__zh">类型版图怎么变</span>
        <span class="rgf__en">GENRE SHIFT BY DECADE</span>
      </div>
      <span class="rgf__hint">点图例只看一类 · 每条色带是一类片的真实数量</span>
    </div>
    <div ref="el" class="rgf__chart" />
    <p v-if="!series.length" class="rgf__empty">类型年代矩阵加载中…</p>
  </div>
</template>

<script setup>
import { computed, watch } from 'vue'
import { useChart, U } from './useChart'

const props = defineProps({
  // matrix: { decades:[...], rows:[{ genre, total, cells:[{decade, movies, avg_rating}] }] }
  matrix: { type: Object, default: null },
})
const emit = defineEmits(['pick'])

const COLORS = ['#C2410C', '#0F766E', '#A67C2E', '#4A7FB5', '#6D28D9', '#B45309']

const decades = computed(() => (props.matrix?.decades || []).filter((d) => d >= 1990))

const series = computed(() => {
  const rows = props.matrix?.rows || []
  const ds = decades.value
  // 取总量前 6 的类型（真片数排序），面积堆叠才不会被长尾淹没
  const top = [...rows].sort((a, b) => (b.total || 0) - (a.total || 0)).slice(0, 6)
  return top.map((r, i) => ({
    name: r.genre,
    type: 'line',
    stack: 'genres',
    smooth: 0.3,
    symbol: 'circle',
    symbolSize: 6,
    lineStyle: { width: 1.6, color: COLORS[i % COLORS.length] },
    itemStyle: { color: COLORS[i % COLORS.length] },
    areaStyle: { opacity: 0.62, color: COLORS[i % COLORS.length] },
    emphasis: { focus: 'series' },
    data: ds.map((d) => (r.cells || []).find((c) => c.decade === d)?.movies || 0),
  }))
})

const option = computed(() => ({
  backgroundColor: 'transparent',
  textStyle: { fontFamily: U.cn },
  color: COLORS.slice(0, 6),
  tooltip: {
    trigger: 'axis',
    backgroundColor: 'rgba(253,250,244,.97)', borderColor: 'rgba(139,69,19,.35)',
    textStyle: { color: U.text, fontSize: 11, fontFamily: U.cn },
    axisPointer: { type: 'line' },
    formatter: (ps) => {
      if (!ps?.length) return ''
      const year = ps[0].axisValue
      const rows = ps.filter((p) => p.value > 0)
        .sort((a, b) => b.value - a.value)
        .map((p) => `${p.marker} ${p.seriesName} ${p.value} 部`)
      return `<b>${year} 年代</b><br/>${rows.join('<br/>')}`
    },
  },
  legend: {
    top: 0, left: 0, itemWidth: 10, itemHeight: 8, itemGap: 10,
    textStyle: { fontSize: 10, color: U.text2 },
  },
  grid: { left: 8, right: 16, top: 34, bottom: 6, containLabel: true },
  xAxis: {
    type: 'category', boundaryGap: false,
    data: decades.value.map((d) => `${String(d).slice(2)}年代`),
    axisLine: { lineStyle: { color: U.grid } }, axisTick: { show: false },
    axisLabel: { color: U.text2, fontSize: 10 },
  },
  yAxis: {
    type: 'value', name: '影片数',
    nameTextStyle: { fontSize: 9, color: U.text2 },
    axisLabel: { fontSize: 9, color: U.text2 },
    splitLine: { lineStyle: { color: 'rgba(107,78,46,0.08)' } },
  },
  series: series.value,
}))

const { el, set, chart } = useChart(() => option.value, {
  onUpdate(c) {
    c.off('click')
    c.on('click', (p) => emit('pick', { decade: p.name, genre: p.seriesName }))
  },
})
watch(option, (o) => set(o))
</script>

<style scoped>
.rgf { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.rgf__head { flex: none; display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.rgf__head-l { display: flex; align-items: center; gap: 8px; }
.rgf__head-bar { width: 3px; height: 13px; border-radius: 2px; background: linear-gradient(180deg, #C2410C, #A67C2E); }
.rgf__zh { font-size: 13px; font-weight: 800; color: #6B4E2E; letter-spacing: 1px; }
.rgf__en { font-family: var(--u-font-tech, 'Orbitron'), sans-serif; font-size: 9px; letter-spacing: 1.6px; color: #A69072; }
.rgf__hint { font-size: 10px; color: #8B7355; }
.rgf__chart { flex: 1 1 auto; min-height: 0; width: 100%; }
.rgf__empty { margin: auto; font-size: 11px; color: #8B7355; }
@media (max-width: 900px) { .rgf__hint { display: none; } }
</style>

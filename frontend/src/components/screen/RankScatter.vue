<!--
  口碑排名展厅 · 口碑气泡图（Apache ECharts 官方 scatter 示例，GitHub 开源）
  ============================================================
  横轴票数（对数）、纵轴评分、气泡大小=票数、颜色=主类型。
  交互全部来自官方能力：点图例按类型筛选、点气泡看影片、悬浮高亮同类型。
  数据：/search/movies 真实影片（rating / votes / genres_zh / movie_id）。
-->
<template>
  <div class="rsc">
    <div class="rsc__head">
      <div class="rsc__head-l">
        <i class="rsc__head-bar" />
        <span class="rsc__zh">口碑与人气</span>
        <span class="rsc__en">RATING × VOTES</span>
      </div>
      <span class="rsc__hint">点类型筛选 · 点气泡看影片</span>
    </div>
    <div ref="el" class="rsc__chart" />
    <p v-if="!points" class="rsc__empty">影片数据加载中…</p>
  </div>
</template>

<script setup>
import { computed, watch } from 'vue'
import { useChart, U } from './useChart.js'

const props = defineProps({
  movies: { type: Array, default: () => [] },
})
const emit = defineEmits(['pick'])

const COLORS = ['#B58A52', '#5B7A70', '#A0522D', '#4A7189', '#9A8BB0', '#9A5B52']

const model = computed(() => {
  const list = (props.movies || []).filter(
    (m) => Number(m.rating) > 0 && Number(m.votes) >= 200 && m.movie_id,
  )
  const genreCount = new Map()
  for (const m of list) for (const g of (m.genres_zh || []).slice(0, 2)) {
    genreCount.set(g, (genreCount.get(g) || 0) + 1)
  }
  const topGenres = [...genreCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map((x) => x[0])
  const series = topGenres.map((g, i) => ({
    name: g,
    color: COLORS[i % COLORS.length],
    data: list.filter((m) => (m.genres_zh || []).slice(0, 2).includes(g)).map((m) => ({
      value: [Number(m.votes), Number(m.rating)],
      movie: m,
      symbolSize: Math.max(7, Math.min(30, 6 + Math.sqrt(Number(m.votes)) / 14)),
    })),
  }))
  return { series, topGenres }
})

const points = computed(() => model.value.series.reduce((s, x) => s + x.data.length, 0))

function buildOption() {
  return {
    backgroundColor: 'transparent',
    textStyle: { fontFamily: U.cn },
    grid: { left: 8, right: 14, top: 34, bottom: 30, containLabel: true },
    legend: {
      top: 0, left: 0, itemWidth: 9, itemHeight: 9, itemGap: 10,
      textStyle: { fontSize: 13, color: U.text2 },
      data: model.value.series.map((s) => s.name),
    },
    tooltip: {
      trigger: 'item',
      backgroundColor: 'rgba(253,250,244,.97)', borderColor: 'rgba(139,69,19,.35)',
      textStyle: { color: U.text, fontSize: 15, fontFamily: U.cn },
      formatter: (p) => {
        const m = p.data?.movie
        if (!m) return ''
        return `<b>《${m.title}》</b><br/>${m.rating} 分 · ${Number(m.votes).toLocaleString()} 人看过<br/>${(m.genres_zh || []).slice(0, 2).join(' / ')}`
      },
    },
    xAxis: {
      type: 'log', name: '看过的人', nameLocation: 'middle', nameGap: 18,
      nameTextStyle: { fontSize: 13, color: U.text2 },
      axisLabel: { fontSize: 13, color: U.text2, formatter: (v) => v >= 10000 ? `${v / 10000}万` : v },
      axisLine: { lineStyle: { color: U.grid } }, splitLine: { lineStyle: { color: 'rgba(107,78,46,0.08)' } },
    },
    yAxis: {
      type: 'value', min: 5, max: 10, name: '评分',
      nameTextStyle: { fontSize: 13, color: U.text2 },
      axisLabel: { fontSize: 13, color: U.text2 }, splitLine: { lineStyle: { color: 'rgba(107,78,46,0.08)' } },
    },
    series: model.value.series.map((s) => ({
      name: s.name, type: 'scatter', data: s.data,
      itemStyle: { color: s.color, opacity: 0.78, borderColor: '#FFFDF6', borderWidth: 1 },
      emphasis: { focus: 'series', scale: 1.35, itemStyle: { opacity: 1 } },
      animationDelay: (i) => i * 8,
    })),
  }
}

const option = computed(buildOption)
const { el, set, chart } = useChart(() => option.value, {
  onUpdate(c) {
    c.off('click')
    c.on('click', (p) => { if (p.data?.movie) emit('pick', p.data.movie) })
  },
})
watch(option, (o) => set(o))
</script>

<style scoped>
.rsc { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.rsc__head { flex: none; display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.rsc__head-l { display: flex; align-items: center; gap: 8px; }
.rsc__head-bar { width: 3px; height: 13px; background: linear-gradient(to bottom, var(--u-orange), var(--u-cyan)); }
.rsc__zh { font-size: 17px; font-weight: 700; letter-spacing: 1.4px; color: var(--u-text); }
.rsc__en { font-family: var(--u-font-tech); font-size: 13px; letter-spacing: 1.2px; color: rgba(125,107,82,.9); }
.rsc__hint { font-size: 13.5px; color: var(--u-text-2); white-space: nowrap; }
.rsc__chart { flex: 1 1 auto; min-height: 0; }
.rsc__empty { flex: 1; display: grid; place-items: center; font-size: 15px; color: var(--u-text-2); }
</style>

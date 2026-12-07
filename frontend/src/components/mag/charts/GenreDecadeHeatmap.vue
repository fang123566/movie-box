<template>
  <!-- 年代流向篇 · 右页主屏：类型 × 年代影片数热力（悬停看均分） -->
  <div class="gdh">
    <div ref="el" class="gdh__chart" />
    <p class="gdh__note">{{ conclusion }}</p>
  </div>
</template>

<script setup>
import { computed, inject, watch } from 'vue'
import { useChart, U } from '../../screen/useChart'

const data = inject('mag-data')
const ui = inject('mag-ui')

const model = computed(() => {
  const decades = data.matrix?.decades || []
  const rows = data.matrix?.rows || []
  const genres = rows.map((r) => r.genre)
  const filled = new Map()
  rows.forEach((r, gi) => {
    for (const c of r.cells || []) {
      filled.set(`${gi}:${decades.indexOf(c.decade)}`, c)
    }
  })
  // 画出全部格子；零值用 -1 映射到独立的淡色，避免早期年代整列空白
  const cells = []
  rows.forEach((_, gi) => {
    decades.forEach((__, di) => {
      const c = filled.get(`${gi}:${di}`)
      const n = c?.movies || 0
      cells.push([di, gi, n > 0 ? n : -1, c?.avg_rating ?? null, n])
    })
  })
  return { decades, genres, cells }
})

const conclusion = computed(() => {
  const rows = data.matrix?.rows || []
  const decades = data.matrix?.decades || []
  let best = null
  rows.forEach((r) => (r.cells || []).forEach((c) => {
    if (c.movies > 1 && (!best || c.movies > best.movies)) best = { genre: r.genre, decade: c.decade, movies: c.movies }
  }))
  const active = decades.filter((d) => rows.some((r) => (r.cells || []).some((c) => c.decade === d && c.movies > 0))).length
  if (!best) return '年代与类型的交叉分布。'
  return `${best.genre}在 ${best.decade}s 最集中（${best.movies} 部）；${active}/${decades.length} 个年代有收录，颜色越深影片越多。`
})

const option = computed(() => {
  const { decades, genres, cells } = model.value
  const max = Math.max(1, ...cells.map((c) => c[2]))
  return {
    backgroundColor: 'transparent',
    textStyle: { fontFamily: U.cn },
    grid: { left: 70, right: 16, top: 12, bottom: 46 },
    tooltip: {
      backgroundColor: '#FFFDF6',
      borderColor: 'rgba(107,78,46,0.4)',
      textStyle: { color: U.text, fontSize: 11 },
      formatter(p) {
        const [di, gi, , avg, real] = p.value
        return `<b>${genres[gi]} · ${decades[di]}s</b><br/>影片：${real} 部<br/>均分：${avg != null ? avg.toFixed(2) : '—'}`
      },
    },
    xAxis: {
      type: 'category',
      data: decades.map((d) => `${d}s`),
      axisLabel: { fontSize: 9, color: U.text2 },
      splitArea: { show: false },
    },
    yAxis: {
      type: 'category',
      data: genres,
      axisLabel: { fontSize: 9.5, color: U.text2 },
    },
    visualMap: {
      min: -1,
      max,
      calculable: false,
      show: false,
      inRange: { color: ['#EEE3CC', '#F2E8D5', '#D9B87C', '#C2410C', '#7A1F1F'] },
    },
    series: [{
      type: 'heatmap',
      // 点左页年代柱后聚焦该列；其余列淡出，仍由 ECharts 自己渲染
      data: cells.map((c) => ({
        value: c,
        itemStyle: {
          opacity: ui?.decade == null || decades[c[0]] === ui.decade ? 1 : 0.24,
        },
      })),
      label: {
        show: true,
        fontSize: 9,
        color: '#6B5A43',
        formatter: (p) => p.value[4] > 0 ? String(p.value[4]) : '',
      },
      itemStyle: { borderColor: '#FBF6E9', borderWidth: 1.5, borderRadius: 2 },
      emphasis: { itemStyle: { shadowBlur: 6, shadowColor: 'rgba(58,42,26,0.4)' } },
    }],
  }
})

const { el, set } = useChart(() => option.value, {
  onUpdate(chart) {
    chart.on('click', (p) => {
      if (!ui || !Array.isArray(p.value)) return
      const decade = model.value.decades[p.value[0]]
      if (decade != null) ui.decade = ui.decade === decade ? null : decade
    })
  },
})
watch(option, (o) => set(o))
</script>

<style scoped>
.gdh { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.gdh__chart { flex: 1 1 auto; min-height: 0; }
.gdh__note { margin: 6px 0 0; font-size: 11px; color: #9A8264; }
</style>

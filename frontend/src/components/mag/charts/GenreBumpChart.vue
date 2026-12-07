<template>
  <!-- 类型口碑篇 · 右页主屏：各类型口碑位次随年代变化（折线排位图），左页点选高亮 -->
  <div class="gbc">
    <div ref="el" class="gbc__chart" />
    <p class="gbc__note">纵轴 = 该年代类型口碑排名（1 为最高）；缺分年代不断线、不虚构。点图例可隐藏/显示单个类型。</p>
  </div>
</template>

<script setup>
import { computed, inject, watch } from 'vue'
import { useChart, U } from '../../screen/useChart'

const data = inject('mag-data')
const ui = inject('mag-ui')

const LINE_COLORS = ['#C2410C', '#0F766E', '#0369A1', '#A78BFA', '#B0892C', '#E11D48', '#4A7FB5', '#6D28D9']

/* 每个年代按 avg_rating 排名（只排有分的类型，位次 1 = 最高） */
const model = computed(() => {
  const decades = data.matrix?.decades || []
  const rows = data.matrix?.rows || []
  const rankOf = new Map()
  for (const d of decades) {
    const scored = rows
      .map((r) => ({ genre: r.genre, cell: (r.cells || []).find((c) => c.decade === d) }))
      .filter((x) => x.cell && x.cell.avg_rating != null)
      .sort((a, b) => b.cell.avg_rating - a.cell.avg_rating)
    scored.forEach((x, i) => rankOf.set(`${x.genre}|${d}`, i + 1))
  }
  const topGenres = [...rows]
    .map((r) => ({ genre: r.genre, total: r.total }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 8)
    .map((r) => r.genre)
  return { decades, topGenres, rankOf }
})

const option = computed(() => {
  const { decades, topGenres, rankOf } = model.value
  return {
    backgroundColor: 'transparent',
    textStyle: { fontFamily: U.cn },
    grid: { left: 40, right: 20, top: 40, bottom: 28 },
    legend: {
      top: 0, left: 0, itemWidth: 10, itemHeight: 8,
      textStyle: { fontSize: 10, color: U.text2 },
      type: 'scroll',
    },
    tooltip: {
      trigger: 'item',
      backgroundColor: '#FFFDF6',
      borderColor: 'rgba(107,78,46,0.4)',
      textStyle: { color: U.text, fontSize: 11 },
      formatter(p) {
        return `<b>${p.seriesName}</b><br/>${p.axisValue}s · 口碑第 ${p.value} 位`
      },
    },
    xAxis: {
      type: 'category',
      data: decades.map((d) => `${d}s`),
      boundaryGap: false,
      axisLabel: { fontSize: 9.5, color: U.text2 },
      axisLine: { lineStyle: { color: 'rgba(107,78,46,0.4)' } },
    },
    yAxis: {
      type: 'value',
      inverse: true,
      min: 1,
      name: '位次',
      nameTextStyle: { fontSize: 9, color: U.text2 },
      axisLabel: { fontSize: 9.5, color: U.text2 },
      splitLine: { lineStyle: { color: U.grid } },
    },
    series: topGenres.map((genre, gi) => ({
      name: genre,
      type: 'line',
      connectNulls: false,
      symbolSize: (v, p) => (ui.genre === genre ? 8 : 4),
      lineStyle: {
        width: ui.genre === genre ? 3.5 : 1.6,
        color: LINE_COLORS[gi % LINE_COLORS.length],
        opacity: ui.genre && ui.genre !== genre ? 0.22 : 1,
      },
      itemStyle: { color: LINE_COLORS[gi % LINE_COLORS.length], opacity: ui.genre && ui.genre !== genre ? 0.25 : 1 },
      emphasis: { lineStyle: { width: 3.5, opacity: 1 }, itemStyle: { opacity: 1 } },
      data: decades.map((d) => rankOf.get(`${genre}|${d}`) ?? null),
    })),
  }
})

const { el, set } = useChart(() => option.value)
watch(option, (o) => set(o))
</script>

<style scoped>
.gbc { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.gbc__chart { flex: 1 1 auto; min-height: 0; }
.gbc__note { margin: 6px 0 0; font-size: 11px; color: #9A8264; line-height: 1.7; }
</style>

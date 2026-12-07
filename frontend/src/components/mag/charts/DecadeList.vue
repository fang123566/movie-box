<template>
  <!-- 年代流向篇 · 左页：ECharts 横向条形图（产量 × 口碑），点柱联动右页热力图 -->
  <div class="dl">
    <p class="dl__head">年代档案 · 产量 × 口碑</p>
    <div ref="el" class="dl__chart" />
    <p class="dl__note">{{ conclusion }}</p>
  </div>
</template>

<script setup>
import { computed, inject, watch } from 'vue'
import { useChart, U } from '../../screen/useChart'

const data = inject('mag-data')
const ui = inject('mag-ui')

const buckets = computed(() => (data.trends?.buckets || []).slice().sort((a, b) => a.decade - b.decade))
const maxMovies = computed(() => Math.max(1, ...buckets.value.map((b) => b.movies)))
const total = computed(() => buckets.value.reduce((s, b) => s + b.movies, 0))

const share = (n) => (total.value ? ((n / total.value) * 100).toFixed(1) : '0.0')

const conclusion = computed(() => {
  const rows = buckets.value.filter((b) => b.movies > 0)
  if (!rows.length) return '暂无年代数据。'
  const top = rows.reduce((a, b) => (b.movies > a.movies ? b : a))
  const recent = rows.filter((b) => b.decade >= 2000).reduce((s, b) => s + b.movies, 0)
  const recentPct = total.value ? Math.round((recent / total.value) * 100) : 0
  const best = rows.filter((b) => b.avg_rating != null).reduce((a, b) => (!a || b.avg_rating > a.avg_rating ? b : a), null)
  const parts = [`${top.decade}s 收录最多（${top.movies} 部，占 ${share(top.movies)}%）`]
  if (recentPct) parts.push(`2000 年后作品占 ${recentPct}%`)
  if (best) parts.push(`${best.decade}s 口碑最高（${best.avg_rating.toFixed(1)} 分）`)
  return parts.join('；') + '。'
})

/* 用开源 ECharts 画条形图：tooltip / 标签 / 点击选中都交给组件本身 */
const option = computed(() => {
  const rows = buckets.value
  return {
    backgroundColor: 'transparent',
    textStyle: { fontFamily: U.cn },
    grid: { left: 52, right: 118, top: 8, bottom: 18 },
    tooltip: {
      trigger: 'item',
      backgroundColor: '#FFFDF6',
      borderColor: 'rgba(107,78,46,0.4)',
      textStyle: { color: U.text, fontSize: 11 },
      formatter(p) {
        const d = p.data || {}
        return `<b>${d.decade}s</b><br/>影片：${d.value} 部<br/>占比：${d.share}%<br/>均分：${d.avg != null ? d.avg.toFixed(2) : '—'}`
      },
    },
    xAxis: {
      type: 'value',
      max: Math.ceil(maxMovies.value * 1.02),
      splitLine: { lineStyle: { color: 'rgba(107,78,46,0.09)' } },
      axisLabel: { show: false },
      axisTick: { show: false },
      axisLine: { show: false },
    },
    yAxis: {
      type: 'category',
      inverse: true,
      data: rows.map((b) => `${b.decade}s`),
      axisTick: { show: false },
      axisLine: { show: false },
      axisLabel: { fontSize: 10, color: U.text2, fontFamily: 'Georgia, serif' },
    },
    series: [{
      type: 'bar',
      barWidth: '56%',
      data: rows.map((b) => ({
        value: b.movies,
        decade: b.decade,
        share: share(b.movies),
        avg: b.avg_rating,
        itemStyle: {
          color: b.movies === maxMovies.value ? '#A63030' : '#C4A460',
          opacity: ui?.decade == null || ui.decade === b.decade ? 1 : 0.42,
          borderRadius: [0, 3, 3, 0],
        },
      })),
      label: {
        show: true,
        position: 'right',
        distance: 6,
        fontSize: 9.5,
        color: U.text2,
        formatter: (p) => {
          const d = p.data || {}
          return `${d.value} 部 · ${d.share}%${d.avg != null ? ` / ${d.avg.toFixed(1)}分` : ''}`
        },
      },
      emphasis: { itemStyle: { color: '#8C3A2E' } },
    }],
  }
})

const { el, set } = useChart(() => option.value, {
  onUpdate(chart) {
    chart.on('click', (p) => {
      if (!ui || p.dataIndex == null) return
      const b = buckets.value[p.dataIndex]
      if (!b) return
      ui.decade = ui.decade === b.decade ? null : b.decade
    })
  },
})
watch(option, (o) => set(o))
</script>

<style scoped>
.dl { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.dl__head { margin: 0 0 8px; font-family: 'Orbitron', sans-serif; font-size: 10px; letter-spacing: 2px; color: #9A8264; }
.dl__chart { flex: 1 1 auto; min-height: 0; }
.dl__note { margin: 8px 0 0; font-size: 11px; line-height: 1.7; color: #9A8264; }
</style>

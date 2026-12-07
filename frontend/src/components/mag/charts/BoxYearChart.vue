<template>
  <!-- 票房篇 · 右页主屏：年度票房柱 + 影片数线（双轴），点击年份看该年头部影片 -->
  <div class="byc">
    <div ref="el" class="byc__chart" />
    <div v-if="yearDetail" class="byc__detail">
      <p class="byc__detail-head">{{ ui.boxYear }} 年 · 该年票房头部影片</p>
      <div v-for="m in yearDetail" :key="m.movie_id" class="byc__film">
        <b>{{ m.title || m.title_en }}</b>
        <span>{{ yi(m.revenue) }}</span>
      </div>
    </div>
    <p v-else class="byc__hint">点击柱形 · 展开该年头部影片</p>
  </div>
</template>

<script setup>
import { computed, inject, watch } from 'vue'
import { useChart, U } from '../../screen/useChart'

const data = inject('mag-data')
const ui = inject('mag-ui')

const rows = computed(() => (data.boxOffice?.years || []).slice(-16))
const yi = (usd) => (usd ? `$${(usd / 1e8).toFixed(2)}亿` : '—')

const option = computed(() => ({
  backgroundColor: 'transparent',
  textStyle: { fontFamily: U.cn },
  grid: { left: 52, right: 46, top: 34, bottom: 30 },
  legend: {
    top: 0, right: 0, itemWidth: 10, itemHeight: 8,
    textStyle: { fontSize: 10, color: U.text2 },
    data: ['年度票房(亿美元)', '影片数'],
  },
  tooltip: {
    trigger: 'axis',
    backgroundColor: '#FFFDF6',
    borderColor: 'rgba(107,78,46,0.4)',
    textStyle: { color: U.text, fontSize: 11 },
    formatter(ps) {
      const year = ps[0]?.axisValue
      const rev = ps.find((p) => p.seriesName.includes('票房'))
      const cnt = ps.find((p) => p.seriesName === '影片数')
      return `<b>${year} 年</b><br/>票房：${yi((rev?.value || 0) * 1e8)}<br/>影片：${cnt?.value ?? '—'} 部`
    },
  },
  xAxis: {
    type: 'category',
    data: rows.value.map((r) => r.year),
    axisLabel: { fontSize: 9.5, color: U.text2 },
    axisLine: { lineStyle: { color: 'rgba(107,78,46,0.4)' } },
  },
  yAxis: [
    {
      type: 'value',
      name: '亿美元',
      nameTextStyle: { fontSize: 9, color: U.text2 },
      axisLabel: { fontSize: 9.5, color: U.text2 },
      splitLine: { lineStyle: { color: U.grid } },
    },
    {
      type: 'value',
      name: '部',
      nameTextStyle: { fontSize: 9, color: U.text2 },
      axisLabel: { fontSize: 9.5, color: U.text2 },
      splitLine: { show: false },
    },
  ],
  series: [
    {
      name: '年度票房(亿美元)',
      type: 'bar',
      data: rows.value.map((r) => Math.round((r.revenue / 1e8) * 10) / 10),
      barWidth: '52%',
      itemStyle: {
        borderRadius: [2, 2, 0, 0],
        color: (p) => (rows.value[p.dataIndex]?.year === ui.boxYear ? '#A63030' : '#C4A460'),
      },
      emphasis: { itemStyle: { color: '#A63030' } },
    },
    {
      name: '影片数',
      type: 'line',
      yAxisIndex: 1,
      data: rows.value.map((r) => r.movies),
      smooth: true,
      symbolSize: 5,
      lineStyle: { color: U.cyan, width: 2 },
      itemStyle: { color: U.cyan },
    },
  ],
}))

/* 点击年份 → 联动详情（真实 gallery 按年过滤，票房倒序） */
function onClick(p) {
  const year = rows.value[p.dataIndex]?.year
  if (year) ui.boxYear = ui.boxYear === year ? null : year
}
const { el, set } = useChart(() => option.value, { onUpdate: (c) => c.on('click', onClick) })
watch(option, (o) => set(o))

const yearDetail = computed(() => {
  if (!ui.boxYear) return null
  const list = (data.boxOffice?.gallery || [])
    .filter((m) => m.year === ui.boxYear)
    .sort((a, b) => b.revenue - a.revenue)
  return list.length ? list.slice(0, 3) : null
})
</script>

<style scoped>
.byc { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.byc__chart { flex: 1 1 auto; min-height: 0; }
.byc__detail {
  flex: 0 0 auto;
  margin-top: 8px;
  padding: 10px 14px;
  border: 1px solid rgba(107, 78, 46, 0.35);
  border-left: 3px solid #A63030;
  border-radius: 2px;
  background: #FFFDF6;
}
.byc__detail-head { margin: 0 0 6px; font-size: 12.5px; font-weight: 700; color: #A63030; letter-spacing: 1px; }
.byc__film { display: flex; justify-content: space-between; padding: 4px 0; border-bottom: 1px dashed rgba(107, 78, 46, 0.2); font-size: 13.5px; }
.byc__film b { color: #2A1F14; font-weight: 600; }
.byc__film span { font-family: Georgia, serif; color: #8B4513; }
.byc__hint { margin: 8px 0 0; font-size: 12px; color: #9A8264; letter-spacing: 1px; text-align: center; }
</style>

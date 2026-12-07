<template>
  <!-- ROI 篇 · 右页主屏：预算 × 票房散点 + 最小二乘回归线（R² 如实标注） -->
  <div class="brs">
    <div ref="el" class="brs__chart" />
    <p class="brs__note">
      {{ reg ? `最小二乘拟合：R² = ${reg.r2.toFixed(3)}（n = ${reg.n}）· 票房 = ${reg.slope.toFixed(2)} × 预算 ${reg.intercept >= 0 ? '+' : '−'} ${Math.abs(reg.intercept / 1e8).toFixed(2)}亿` : '数据不足，暂不呈现' }}
      <span>单位：亿美元；悬停看片名</span>
    </p>
  </div>
</template>

<script setup>
import { computed, inject, watch } from 'vue'
import { useChart, U } from '../../screen/useChart'

const data = inject('mag-data')

const pts = computed(() => data.correlations?.scatter || [])
const reg = computed(() => data.correlations?.regression || null)

const option = computed(() => {
  const xs = pts.value.map((p) => p.x / 1e8)
  const ys = pts.value.map((p) => p.y / 1e8)
  const xmax = Math.ceil(Math.max(2, ...xs) * 1.08)
  const ymax = Math.ceil(Math.max(2, ...ys) * 1.08)
  const line = reg.value
    ? [[0, (reg.value.intercept / 1e8)], [xmax, (reg.value.slope * xmax * 1e8 + reg.value.intercept) / 1e8]]
    : []
  return {
    backgroundColor: 'transparent',
    textStyle: { fontFamily: U.cn },
    grid: { left: 52, right: 22, top: 26, bottom: 36 },
    tooltip: {
      backgroundColor: '#FFFDF6',
      borderColor: 'rgba(107,78,46,0.4)',
      textStyle: { color: U.text, fontSize: 11 },
      formatter(p) {
        if (p.seriesName !== '影片') return ''
        const d = p.data.meta
        return `<b>${d.title}</b><br/>预算 $${(d.x / 1e8).toFixed(2)}亿 · 票房 $${(d.y / 1e8).toFixed(2)}亿`
      },
    },
    xAxis: {
      type: 'value', name: '预算(亿美元)', max: xmax,
      nameTextStyle: { fontSize: 9, color: U.text2 },
      axisLabel: { fontSize: 9.5, color: U.text2 },
      splitLine: { lineStyle: { color: U.grid } },
    },
    yAxis: {
      type: 'value', name: '票房(亿美元)', max: ymax,
      nameTextStyle: { fontSize: 9, color: U.text2 },
      axisLabel: { fontSize: 9.5, color: U.text2 },
      splitLine: { lineStyle: { color: U.grid } },
    },
    series: [
      {
        name: '影片',
        type: 'scatter',
        data: pts.value.map((p) => ({
          value: [p.x / 1e8, p.y / 1e8],
          meta: p,
          symbolSize: 9,
          itemStyle: { color: 'rgba(166,48,48,0.7)', borderColor: 'rgba(122,31,31,0.9)', borderWidth: 0.6 },
        })),
        emphasis: { itemStyle: { color: '#A63030' } },
      },
      ...(line.length ? [{
        name: '回归线',
        type: 'line',
        data: line,
        symbol: 'none',
        silent: true,
        lineStyle: { color: '#0F766E', width: 1.8, type: 'dashed' },
        tooltip: { show: false },
      }] : []),
    ],
  }
})

const { el, set } = useChart(() => option.value)
watch(option, (o) => set(o))
</script>

<style scoped>
.brs { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.brs__chart { flex: 1 1 auto; min-height: 0; }
.brs__note { margin: 6px 0 0; font-size: 11.5px; color: #6B5A43; display: flex; justify-content: space-between; gap: 12px; }
.brs__note span { color: #9A8264; font-size: 11px; }
</style>

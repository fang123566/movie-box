<template>
  <!--
    年代流向展厅 · 年代 × 类型热力矩阵（Apache ECharts heatmap）
    ------------------------------------------------------------
    复用图里 ECharts 的「热力图」能力：横向年代、纵向类型，
    格子颜色 = 该年代该类型的真实影片数（来自 /insights/matrix）。
    与河流图同源但不同视角：河流看走势，热力看密度峰值。
    点击格子联动底部胶片轨与年代剖面；悬停看真实部数。
  -->
  <div class="eh">
    <header class="eh__head">
      <div class="eh__title"><i />密度矩阵 <em>ECHARTS · HEATMAP</em></div>
      <button type="button" class="eh__sort" :class="{ 'is-on': sorted }" @click="sorted = !sorted">
        {{ sorted ? '按总量' : '按年代' }}
      </button>
    </header>
    <div ref="el" class="eh__chart" />
    <footer class="eh__foot">
      <span class="eh__scale">颜色越深＝真片越多</span>
      <span class="eh__pick">{{ pickText }}</span>
    </footer>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useChart, U } from './useChart.js'

const props = defineProps({ matrix: { type: Object, default: null } })
const emit = defineEmits(['pick'])

const sorted = ref(false)
const picked = ref(null)

const decades = computed(() => (props.matrix?.decades || []).filter((d) => {
  const n = (props.matrix?.rows || []).reduce((s, r) =>
    s + ((r.cells || []).find((c) => c.decade === d)?.movies || 0), 0)
  return n >= 10
}))
const rows = computed(() => [...(props.matrix?.rows || [])].sort((a, b) =>
  sorted.value ? (b.total || 0) - (a.total || 0) : 0).slice(0, 8))

const cells = computed(() => {
  const out = []
  rows.value.forEach((r, yi) => {
    decades.value.forEach((d, xi) => {
      const c = (r.cells || []).find((c) => c.decade === d)
      out.push([xi, yi, c?.movies || 0])
    })
  })
  return out
})
const maxV = computed(() => Math.max(...cells.value.map((c) => c[2]), 1))
const pickText = computed(() => picked.value
  ? `${picked.value.decade}s · ${picked.value.genre} ${picked.value.n} 部` : '点格子联动胶片')

const option = computed(() => ({
  backgroundColor: 'transparent',
  animationDuration: 900,
  grid: { left: 60, right: 8, top: 8, bottom: 26, containLabel: false },
  tooltip: {
    position: 'top',
    backgroundColor: 'rgba(253,250,244,.97)',
    borderColor: 'rgba(139,94,28,.35)',
    textStyle: { color: U.text, fontSize: 11.5 },
    formatter: (p) => `${rows.value[p.value[1]]?.genre || ''} · ${decades.value[p.value[0]]}s<br/><b>${p.value[2]} 部真片</b>`,
  },
  xAxis: {
    type: 'category',
    data: decades.value.map((d) => `${d}s`),
    splitArea: { show: true },
    axisLine: { lineStyle: { color: 'rgba(107,78,46,.35)' } },
    axisTick: { show: false },
    axisLabel: { color: U.text2, fontSize: 10.5, fontFamily: U.cn },
  },
  yAxis: {
    type: 'category',
    data: rows.value.map((r) => r.genre),
    splitArea: { show: true },
    axisLine: { show: false },
    axisTick: { show: false },
    axisLabel: { color: U.text2, fontSize: 10.5, fontFamily: U.cn },
  },
  visualMap: {
    min: 0, max: maxV.value, calculable: false, orient: 'horizontal',
    left: 'center', bottom: 0, itemWidth: 9, itemHeight: 70,
    show: false,
    inRange: { color: ['#F5EEE2', '#DCC3A6', '#C08A62', '#A0522D', '#7C2D12'] },
  },
  series: [{
    type: 'heatmap',
    data: cells.value,
    progressive: 0,
    itemStyle: { borderColor: '#FBF8F1', borderWidth: 1.6, borderRadius: 2 },
    emphasis: {
      itemStyle: { shadowBlur: 8, shadowColor: 'rgba(124,45,18,.5)', borderColor: '#7C2D12', borderWidth: 1.6 },
    },
  }],
}))

const { el, chart, set } = useChart(() => option.value, {
  onUpdate(c) {
    c.off('click')
    c.on('click', (p) => {
      if (p.seriesType !== 'heatmap') return
      const d = decades.value[p.value[0]]
      const genre = rows.value[p.value[1]]?.genre
      picked.value = { decade: d, genre, n: p.value[2] }
      emit('pick', { decade: d, genre, focus: 'heatmap' })
    })
  },
})
watch(option, (o) => set(o))
</script>

<style scoped>
.eh { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.eh__head { flex: none; display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.eh__title { display: flex; align-items: center; gap: 7px; font-size: 13.5px; font-weight: 800; color: #6B4E2E; white-space: nowrap; }
.eh__title i { width: 3px; height: 13px; border-radius: 2px; background: linear-gradient(180deg, #A0522D, #9C7A47); }
.eh__title em { font-family: var(--u-font-tech, 'Orbitron'), sans-serif; font-style: normal; font-size: 9px; letter-spacing: 1.2px; color: #A69072; }
.eh__sort {
  flex: none; padding: 2px 8px; cursor: pointer; font-family: inherit; font-size: 10.5px; font-weight: 700;
  color: #8B7355; background: transparent; border: 1px solid rgba(107,78,46,.24); border-radius: 12px;
}
.eh__sort.is-on { color: #FFF6E9; background: #A0522D; border-color: #A0522D; }
.eh__chart { flex: 1 1 auto; min-height: 0; margin-top: 4px; }
.eh__foot { flex: none; display: flex; align-items: center; justify-content: space-between; gap: 6px; padding-top: 5px; border-top: 1px solid rgba(107,78,46,.16); font-size: 10.5px; color: #8B7355; }
.eh__scale { flex: none; }
.eh__pick { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; color: #6B4E2E; font-weight: 700; }
@media (max-width: 1100px) { .eh__title em { display: none; } }
</style>

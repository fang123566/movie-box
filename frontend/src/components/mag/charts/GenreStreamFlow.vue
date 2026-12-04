<template>
  <!--
    类型流图 · 借鉴开源 Demo 的「堆叠面积 + 年代筛选 + 播放扫描」效果。
    每一条带 = 一个真实类型，带宽 = 该年代收录影片数，来自 /insights/matrix。
    播放键逐年扫过，年份大数字跟着走；数据全部现算，没有随机波形。
    ★ 只在浮层里渲染，关闭即卸载，定时器随组件销毁。
  -->
  <div class="gsf">
    <div class="gsf__bar">
      <label class="gsf__label">年代</label>
      <select v-model="range" class="gsf__select" @change="stopPlay">
        <option value="all">全部</option>
        <option value="recent">近三十年</option>
        <option value="modern">2000 年后</option>
      </select>
      <button type="button" class="gsf__play" @click="togglePlay">{{ playing ? '⏸ 暂停' : '▶ 播放' }}</button>
      <span class="gsf__year">{{ shownYear || '——' }}</span>
    </div>
    <div ref="el" class="gsf__chart" />
    <p class="gsf__hint">类型片数随年代此消彼长 · 带越宽，那个年代这类片越多</p>
  </div>
</template>

<script setup>
import { computed, inject, onBeforeUnmount, ref, watch } from 'vue'
import { useChart, U } from '../../screen/useChart.js'
import { FONT } from '../../insights/echarts.js'

const data = inject('mag-data')
const range = ref('all')
const playing = ref(false)
const shownYear = ref('')
let timer = null

/* matrix.rows[].cells[] → { decade, [genre]: movies }，只取真实有片数的年代 */
const decades = computed(() => {
  const ds = (data?.matrix?.decades || []).map(Number).filter((n) => Number.isFinite(n))
  if (range.value === 'recent') return ds.filter((d) => d >= 1990)
  if (range.value === 'modern') return ds.filter((d) => d >= 2000)
  return ds
})

/* 片数最多的 8 个类型做堆叠带，避免十几条带糊成一片 */
const topGenres = computed(() => {
  const rows = [...(data?.matrix?.rows || [])].sort((a, b) => b.total - a.total).slice(0, 8)
  return rows.map((r) => ({
    genre: r.genre,
    cells: new Map((r.cells || []).map((c) => [Number(c.decade), c.movies])),
  }))
})

const PALETTE = ['#8B4513', '#C2410C', '#A67C2E', '#0F766E', '#4A7FB5', '#6D28D9', '#B45309', '#7D6B52']

const option = computed(() => {
  const ds = decades.value
  const genres = topGenres.value
  const series = genres.map((g, i) => ({
    name: g.genre,
    type: 'line',
    stack: 'total',
    smooth: 0.35,
    symbol: 'none',
    lineStyle: { width: 0 },
    areaStyle: { color: PALETTE[i % PALETTE.length], opacity: 0.82 },
    emphasis: { focus: 'series' },
    data: ds.map((d) => g.cells.get(d) || 0),
  }))
  return {
    backgroundColor: 'transparent',
    textStyle: { fontFamily: FONT },
    color: PALETTE,
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'line', lineStyle: { color: '#A63030', width: 1.5 } },
      backgroundColor: '#FFFCF4', borderColor: '#8B7355', borderWidth: 1,
      textStyle: { color: U.text, fontSize: 11 },
      order: 'valueDesc',
      formatter: (params) => {
        if (!params?.length) return ''
        const head = `<div style="font-weight:700;margin-bottom:5px;color:#A63030">${params[0].axisValue} 年代</div>`
        return head + params.filter((p) => p.value > 0).slice(0, 8).map((p) =>
          `<div style="display:flex;justify-content:space-between;gap:24px">
             <span><i style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${p.color};margin-right:6px"></i>${p.seriesName}</span>
             <b>${p.value}</b>
           </div>`).join('')
      },
    },
    legend: {
      data: genres.map((g) => g.genre), bottom: 0,
      textStyle: { color: U.text2, fontSize: 9 }, itemWidth: 12, itemHeight: 8,
    },
    grid: { left: 8, right: 12, top: 14, bottom: 34, containLabel: true },
    xAxis: {
      type: 'category', boundaryGap: false, data: ds.map((d) => `${d}`),
      axisLine: { lineStyle: { color: '#8B7355' } },
      axisTick: { show: false },
      axisLabel: { color: U.text2, fontSize: 10 },
    },
    yAxis: {
      type: 'value',
      axisLine: { show: false }, axisTick: { show: false },
      axisLabel: { color: U.text2, fontSize: 10 },
      splitLine: { lineStyle: { color: U.grid, type: 'dashed' } },
    },
    series,
  }
})

const { el, set, chart } = useChart(() => option.value)
watch(option, (o) => set(o))

/* 播放：逐年推进高亮，年份大数字跟着走；到尾循环回第一年 */
function tick() {
  const ds = decades.value
  if (!ds.length || !chart()) return
  const label = `${ds[step % ds.length]}`
  const idx = ds.findIndex((d) => `${d}` === label)
  shownYear.value = label
  chart().dispatchAction({ type: 'showTip', seriesIndex: 0, dataIndex: Math.max(0, idx) })
  step += 1
}
let step = 0
function togglePlay() {
  if (playing.value) { stopPlay(); return }
  if (!decades.value.length) return
  playing.value = true
  step = 0
  tick()
  timer = setInterval(tick, 900)
}
function stopPlay() {
  playing.value = false
  if (timer) { clearInterval(timer); timer = null }
  shownYear.value = ''
  chart()?.dispatchAction({ type: 'hideTip' })
}
onBeforeUnmount(stopPlay)
</script>

<style scoped>
.gsf { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.gsf__bar { flex: 0 0 auto; display: flex; align-items: center; gap: 10px; padding: 2px 0 10px; }
.gsf__label { font-size: 11px; color: #9A8264; font-weight: 600; }
.gsf__select {
  padding: 5px 10px; border: 1px solid #8B4513; border-radius: 4px;
  background: #FFFCF4; color: #2A1F14; font-size: 11px; cursor: pointer;
}
.gsf__select:focus { outline: none; border-color: #A63030; }
.gsf__play {
  padding: 6px 16px; border: 2px solid #5C4326;
  border-radius: 255px 16px 225px 16px / 16px 225px 16px 255px;
  background: linear-gradient(160deg, #A0522D, #8B4513);
  color: #FFF6E9; font-size: 11px; font-weight: 600; cursor: pointer;
}
.gsf__play:hover { box-shadow: 0 4px 8px rgba(74,40,20,.3); }
.gsf__year { margin-left: auto; font-family: var(--u-font-tech, Orbitron), monospace; font-size: 20px; font-weight: 700; color: #A63030; letter-spacing: 2px; }
.gsf__chart { flex: 1 1 auto; min-height: 0; width: 100%; }
.gsf__hint { flex: 0 0 auto; margin: 6px 0 0; text-align: center; font-size: 9px; letter-spacing: .5px; color: #9A8264; }
</style>

<template>
  <!--
    年代流向展厅 · 形态变形（Apache Vizzu 0.18，GitHub 开源）
    ------------------------------------------------------------
    图里列的「动态效果」方案：同一份真实数据，在堆叠柱 → 面积 → 散点之间平滑变形。
    数据全部来自 /insights/matrix：真实类型 × 年代的影片数，不用官方示例的假数据。
    交互：点步骤按钮跳到指定形态；自动巡览每 3.6s 变形一次，悬停暂停。
  -->
  <div class="mf" @mouseenter="hovered = true" @mouseleave="hovered = false">
    <header class="mf__head">
      <div class="mf__title"><i />形态变形 <em>VIZZU · MORPH</em></div>
      <button class="mf__play" :class="{ 'is-on': playing }" type="button" @click="playing = !playing">
        {{ playing ? '‖ 暂停' : '▶ 巡览' }}
      </button>
    </header>

    <div class="mf__stage">
      <div ref="el" class="mf__chart" />
      <p v-if="!ready" class="mf__loading">正在载入变形引擎…</p>
    </div>

    <footer class="mf__foot">
      <div class="mf__steps">
        <button
          v-for="(s, i) in steps"
          :key="s.key"
          type="button"
          :class="{ 'is-on': i === step }"
          @click="goStep(i)"
        >{{ s.label }}</button>
      </div>
      <span class="mf__note">{{ note }}</span>
    </footer>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import Vizzu from 'vizzu'
import wasmUrl from 'vizzu/cvizzu.wasm?url'

const props = defineProps({
  matrix: { type: Object, default: null },
})

const el = ref(null)
const ready = ref(false)
const playing = ref(true)
const hovered = ref(false)
const step = ref(0)
let chart = null
let tour = null
let chain = Promise.resolve()

const steps = [
  { key: 'column', label: '堆叠柱', desc: '每个年代的真片数，按类型堆叠' },
  { key: 'area', label: '面积流', desc: '同样的数据换成面积，看类型此消彼长' },
  { key: 'scatter', label: '散点', desc: '横轴换成占比，看每类在各年代的位置' },
]
const note = computed(() => steps[step.value]?.desc || '')

const rows = computed(() => {
  const out = []
  for (const r of props.matrix?.rows || []) {
    for (const c of r.cells || []) {
      out.push({ decade: `${c.decade}s`, genre: r.genre, movies: c.movies || 0 })
    }
  }
  return out
})

const series = computed(() => ({
  series: [
    { name: '年代', values: rows.value.map((r) => r.decade) },
    { name: '类型', values: rows.value.map((r) => r.genre) },
    { name: '影片数', values: rows.value.map((r) => r.movies) },
  ],
}))

const style = {
  backgroundColor: '#FFFCF5',
  fontFamily: 'system-ui, sans-serif',
  // 0.18 的坐标轴样式嵌在 plot 下（plot.xAxis / plot.yAxis），放根级会被判为无效参数。
  plot: {
    backgroundColor: '#FFFCF5', paddingTop: '8%', paddingLeft: '4%',
    xAxis: { label: { color: '#6B5238', fontSize: '13px' }, title: { color: '#8B7355', fontSize: '13px' } },
    yAxis: { label: { color: '#6B5238', fontSize: '13px' }, title: { color: '#8B7355', fontSize: '13px' } },
  },
  legend: { backgroundColor: '#FFFCF5', label: { color: '#6B5238', fontSize: '13px' } },
  title: { color: '#6B4E2E', fontSize: '16px' },
  logo: { width: '0%' },
}

function target(i) {
  const base = {
    data: series.value,
    config: {
      x: '年代',
      y: '影片数',
      color: '类型',
      title: '类型 × 年代 · 同一份真数据的三种看法',
      geometry: 'rectangle',
    },
    style,
  }
  if (i === 1) base.config.geometry = 'area'
  if (i === 2) {
    base.config.x = '影片数'
    base.config.y = '类型'
    base.config.geometry = 'circle'
    base.config.title = '散点视角 · 每类在年代里的真片数'
  }
  return base
}

function goStep(i) {
  step.value = i
  if (!chart || !ready.value) return
  chain = chain.then(() => chart.animate(target(i), { duration: 900 })).catch(() => {})
}

function startTour() {
  stopTour()
  tour = window.setInterval(() => {
    if (!playing.value || hovered.value || !ready.value) return
    goStep((step.value + 1) % steps.length)
  }, 3600)
}
function stopTour() { if (tour) { window.clearInterval(tour); tour = null } }

async function init() {
  if (!rows.value.length || chart || !el.value) return
  try {
    Vizzu.options({ wasmUrl })
    chart = new Vizzu(el.value)
    await chart.initializing
    await chart.animate(target(0), { duration: 0 })
    ready.value = true
    startTour()
  } catch (e) {
    console.error('Vizzu 初始化失败', e)
    chart = null
  }
}

onMounted(init)

/* 数据到位后再初始化一次：父组件的接口数据可能是异步到达。
   注意不能在这里调 onMounted()，脱离 setup 后它不会注册回调。 */
watch(rows, (rs, old) => {
  if (rs.length && !old.length && !chart) init()
})

onBeforeUnmount(() => {
  stopTour()
  try { chart?.detach() } catch { /* 已销毁 */ }
  chart = null
})
</script>

<style scoped>
.mf { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.mf__head { flex: none; display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.mf__title { display: flex; align-items: center; gap: 8px; font-size: 16px; font-weight: 800; color: #6B4E2E; white-space: nowrap; }
.mf__title i { width: 3px; height: 14px; border-radius: 2px; background: linear-gradient(180deg, #A0522D, #9C7A47); }
.mf__title em { font-family: var(--u-font-tech, 'Orbitron'), sans-serif; font-style: normal; font-size: 11.5px; letter-spacing: 1.4px; color: #A69072; }
.mf__play {
  flex: none; padding: 4px 10px; cursor: pointer; font-family: inherit; font-size: 13.5px; font-weight: 700;
  color: #6B4A22; background: rgba(255, 252, 244, .94);
  border: 1.2px solid rgba(139, 94, 28, .42); border-radius: 14px;
}
.mf__play.is-on { color: #FFF6E9; background: linear-gradient(160deg, #A0522D, #8B4513); border-color: #8B4513; }
.mf__stage { position: relative; flex: 1 1 auto; min-height: 0; margin-top: 6px; }
.mf__chart { position: absolute; inset: 0; }
.mf__loading { position: absolute; inset: 0; display: grid; place-items: center; margin: 0; font-size: 14px; color: #8B7355; }
.mf__foot { flex: none; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding-top: 6px; border-top: 1px solid rgba(107, 78, 46, .16); }
.mf__steps { display: flex; gap: 4px; flex: none; }
.mf__steps button {
  padding: 3px 9px; cursor: pointer; font-family: inherit; font-size: 13.5px; font-weight: 700;
  color: #7D6B52; background: transparent; border: 1px solid rgba(107, 78, 46, .24); border-radius: 12px;
}
.mf__steps button.is-on { color: #FFF6E9; background: #A0522D; border-color: #A0522D; }
.mf__note { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-size: 13px; color: #8B7355; }
@media (max-width: 1100px) { .mf__note { display: none; } }
</style>

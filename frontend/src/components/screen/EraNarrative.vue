<template>
  <!--
    年代流向展厅 · 数据叙事（VisActor VChart 2.x，GitHub 开源）
    ------------------------------------------------------------
    图里标的「重点关注 · 数据叙事」：用 VChart 的 updateSpec 过渡能力，
    把同一份真数据从面积 → 折线 → 构成面积平滑变形，配真数字解说。
    数据全部来自 /insights/matrix：真实类型 × 年代的影片数，不用假数据。
    Vue3 生命周期手动管理：onMounted 建、watch 更新、onBeforeUnmount release。
  -->
  <div class="en" @mouseenter="hovered = true" @mouseleave="hovered = false">
    <header class="en__head">
      <div class="en__title"><i />数据叙事 <em>VCHART · STORY</em></div>
      <button class="en__play" :class="{ 'is-on': playing }" type="button" @click="playing = !playing">
        {{ playing ? '‖ 暂停' : '▶ 播放' }}
      </button>
    </header>

    <div ref="el" class="en__chart" />

    <footer class="en__foot">
      <span class="en__chapter">0{{ step + 1 }} / 0{{ chapters.length }}</span>
      <p class="en__text">{{ chapter.text }}</p>
      <div class="en__dots">
        <button
          v-for="(_, i) in chapters"
          :key="i"
          type="button"
          :class="{ 'is-on': i === step }"
          :aria-label="`第 ${i + 1} 章`"
          @click="goChapter(i)"
        />
      </div>
    </footer>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import VChart from '@visactor/vchart/esm/vchart-simple'

const props = defineProps({
  matrix: { type: Object, default: null },
})

const el = ref(null)
const playing = ref(true)
const hovered = ref(false)
const step = ref(0)
let chart = null
let tour = null

const COLORS = ['#A0522D', '#5B7A70', '#9C7A47', '#6C839B', '#85749A', '#8B6B47', '#7E8B6C']
const decades = computed(() => (props.matrix?.decades || []).filter((d) => {
  const total = (props.matrix?.rows || []).reduce((s, r) =>
    s + ((r.cells || []).find((c) => c.decade === d)?.movies || 0), 0)
  return total >= 10
}))
const genres = computed(() => [...(props.matrix?.rows || [])]
  .sort((a, b) => (b.total || 0) - (a.total || 0)).slice(0, 7))

const values = computed(() => {
  const out = []
  for (const g of genres.value) {
    for (const d of decades.value) {
      out.push({
        decade: `${d}s`,
        genre: g.genre,
        movies: (g.cells || []).find((c) => c.decade === d)?.movies || 0,
      })
    }
  }
  return out
})

const peak = computed(() => {
  const last = decades.value[decades.value.length - 1]
  const list = genres.value
    .map((g) => ({ name: g.genre, n: (g.cells || []).find((c) => c.decade === last)?.movies || 0 }))
    .sort((a, b) => b.n - a.n)
  return { decade: last, top: list[0], total: list.reduce((s, x) => s + x.n, 0) }
})

const chapters = computed(() => [
  {
    type: 'area',
    text: `同一批真片按年代铺开：${decades.value[0]}s 到 ${decades.value[decades.value.length - 1]}s，河面越来越宽。`,
  },
  {
    type: 'line',
    text: '换成折线看走势：每条线是一个类型，起落就是它在这十年里的真实部数。',
  },
  {
    type: 'area',
    text: peak.value.top
      ? `${peak.value.decade}s 共 ${peak.value.total} 部，${peak.value.top.name}最多，${peak.value.top.n} 部。`
      : '数据加载中…',
  },
])

const chapter = computed(() => chapters.value[step.value] || chapters.value[0])

function spec() {
  const c = chapter.value
  const last = step.value === 2
  return {
    type: c.type,
    data: {
      values: last
        ? values.value.filter((v) => v.decade === `${peak.value.decade}s`)
        : values.value,
    },
    xField: last ? 'genre' : 'decade',
    yField: 'movies',
    seriesField: last ? undefined : 'genre',
    color: {
      type: 'ordinal',
      domain: genres.value.map((g) => g.genre),
      range: COLORS,
    },
    stack: step.value !== 1,
    area: { visible: c.type === 'area' },
    point: { visible: c.type === 'line' },
    axes: [
      {
        orient: 'bottom',
        label: { style: { fill: '#6B5238', fontSize: 13 } },
        domainLine: { visible: true, style: { stroke: 'rgba(107,78,46,.35)' } },
        grid: { visible: false },
      },
      {
        orient: 'left',
        label: { style: { fill: '#8B7355', fontSize: 12.5 } },
        grid: { style: { stroke: 'rgba(107,78,46,.12)' } },
      },
    ],
    legends: step.value === 1
      ? [{ visible: true, orient: 'top', position: 'end', item: { labelStyle: { fill: '#6B5238', fontSize: 12.5 } } }]
      : [{ visible: false }],
    tooltip: { visible: true },
    animation: { appear: { duration: 700 }, update: { duration: 900, easing: 'cubicInOut' } },
    background: 'transparent',
  }
}

function goChapter(i) {
  step.value = i
  if (chart) chart.updateSpec(spec())
}

function startTour() {
  stopTour()
  tour = window.setInterval(() => {
    if (!playing.value || hovered.value || !values.value.length) return
    goChapter((step.value + 1) % chapters.value.length)
  }, 3400)
}
function stopTour() { if (tour) { window.clearInterval(tour); tour = null } }

function init() {
  if (!values.value.length || chart || !el.value) return
  chart = new VChart(spec(), { dom: el.value, autoResize: true })
  chart.renderAsync()
  startTour()
}

onMounted(init)

watch(values, (v, old) => {
  if (!v.length || v.length === old.length) return
  if (chart) chart.updateSpec(spec())
  else init()
})

onBeforeUnmount(() => {
  stopTour()
  try { chart?.release() } catch { /* 已销毁 */ }
  chart = null
})
</script>

<style scoped>
.en { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.en__head { flex: none; display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.en__title { display: flex; align-items: center; gap: 8px; font-size: 16px; font-weight: 800; color: #6B4E2E; white-space: nowrap; }
.en__title i { width: 3px; height: 14px; border-radius: 2px; background: linear-gradient(180deg, #9C7A47, #A0522D); }
.en__title em { font-family: var(--u-font-tech, 'Orbitron'), sans-serif; font-style: normal; font-size: 11.5px; letter-spacing: 1.4px; color: #A69072; }
.en__play {
  flex: none; padding: 4px 10px; cursor: pointer; font-family: inherit; font-size: 13.5px; font-weight: 700;
  color: #6B4A22; background: rgba(255, 252, 244, .94);
  border: 1.2px solid rgba(139, 94, 28, .42); border-radius: 14px;
}
.en__play.is-on { color: #FFF6E9; background: linear-gradient(160deg, #A0522D, #8B4513); border-color: #8B4513; }
.en__chart { flex: 1 1 auto; min-height: 0; margin: 6px 0 2px; }
.en__foot { flex: none; display: flex; align-items: center; gap: 10px; padding-top: 6px; border-top: 1px solid rgba(107, 78, 46, .16); }
.en__chapter { flex: none; font-family: Georgia, serif; font-size: 15px; font-weight: 700; color: #9A3412; }
.en__text { flex: 1 1 auto; min-width: 0; margin: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-size: 13.5px; color: #6B5238; }
.en__dots { flex: none; display: flex; gap: 4px; }
.en__dots button { width: 8px; height: 8px; padding: 0; cursor: pointer; background: transparent; border: 1px solid rgba(107, 78, 46, .42); border-radius: 50%; }
.en__dots button.is-on { background: #A0522D; border-color: #A0522D; }
@media (max-width: 1100px) { .en__text { display: none; } }
</style>

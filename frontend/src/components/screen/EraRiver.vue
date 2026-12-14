<template>
  <!--
    年代流向展厅 · 主视觉：Apache ECharts 官方 themeRiver（GitHub 开源）
    ------------------------------------------------------------
    数据全部来自 /insights/matrix：真实类型 × 年代的影片数。
    「数量」看各年代真片数的此消彼长；「结构」把每个年代拉成同宽，看类型构成。
    交互：色签筛单类 / 点河流或年代刻度联动年代剖面 / 自动巡览年代 / 悬停暂停。
  -->
  <div class="erv">
    <header class="erv__top">
      <div class="erv__title">
        <i class="erv__bar" />
        <span>河面即影片数</span>
        <em>GENRE CURRENTS · {{ decades[0] }}s — {{ decades[decades.length - 1] }}s</em>
      </div>
      <div class="erv__ctrl">
        <button class="erv__mode" type="button" @click="shareMode = !shareMode">
          {{ shareMode ? '看数量' : '看结构' }}
        </button>
        <button class="erv__play" :class="{ 'is-on': playing }" type="button" @click="playing = !playing">
          {{ playing ? '‖ 暂停巡览' : '▶ 自动巡览' }}
        </button>
      </div>
    </header>

    <div class="erv__legend">
      <button
        v-for="g in genres"
        :key="g.name"
        class="erv__chip"
        :class="{ 'is-on': activeGenre === g.name }"
        :style="{ '--chip': g.color }"
        type="button"
        @click="toggleGenre(g.name)"
      ><i />{{ g.name }}</button>
      <button v-if="activeGenre" class="erv__reset" type="button" @click="activeGenre = null">全部类型</button>
    </div>

    <div class="erv__stage" @mouseenter="hovered = true" @mouseleave="hovered = false">
      <div ref="el" class="erv__chart" />
      <div class="erv__sheen" aria-hidden="true" />
      <div class="erv__labels" aria-hidden="true">
        <span
          v-for="l in endLabels"
          :key="l.name"
          class="erv__elabel"
          :style="{ top: `${l.y}px`, color: l.color }"
        >{{ l.name }}</span>
      </div>
      <div v-if="cursorX != null" class="erv__cursor" :style="{ left: `${cursorX}px` }" aria-hidden="true">
        <b>{{ activeDecade }}s</b>
      </div>
    </div>

    <footer class="erv__foot">
      <p class="erv__caption">{{ caption }}</p>
      <div class="erv__decades">
        <button
          v-for="d in decades"
          :key="d"
          type="button"
          :class="{ 'is-on': d === activeDecade }"
          @click="setDecade(d)"
        >{{ String(d).slice(2) }}s</button>
      </div>
    </footer>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useChart, U } from './useChart'

const props = defineProps({
  matrix: { type: Object, default: null },
})
const emit = defineEmits(['pick'])

const COLORS = ['#A0522D', '#5B7A70', '#9C7A47', '#6C839B', '#85749A', '#8B6B47', '#7E8B6C']
const activeGenre = ref(null)
const shareMode = ref(false)
const playing = ref(true)
const hovered = ref(false)
const activeDecade = ref(null)
const cursorX = ref(null)
const endLabels = ref([])

const allRows = computed(() => props.matrix?.rows || [])
const rawDecades = computed(() => props.matrix?.decades || [])
const totalOf = (d) => allRows.value.reduce((s, r) =>
  s + ((r.cells || []).find((c) => c.decade === d)?.movies || 0), 0)

// 早期年代只有个位数影片，留着会变成看不见的细线；从 10 部起画真河
const decades = computed(() => rawDecades.value.filter((d) => totalOf(d) >= 10))
const genres = computed(() => [...allRows.value]
  .sort((a, b) => (b.total || 0) - (a.total || 0))
  .slice(0, 7)
  .map((r, i) => ({ name: r.genre, total: r.total || 0, color: COLORS[i % COLORS.length], row: r })))
const shownGenres = computed(() =>
  activeGenre.value ? genres.value.filter((g) => g.name === activeGenre.value) : genres.value)

const countOf = (row, d) => (row?.cells || []).find((c) => c.decade === d)?.movies || 0
const countMap = computed(() => {
  const m = {}
  allRows.value.forEach((r) => decades.value.forEach((d) => { m[`${r.genre}|${d}`] = countOf(r, d) }))
  return m
})

/* 数量模式：真实影片数。结构模式：每个年代拉成同宽，河宽=该类占该年代的比例。 */
const riverRows = computed(() => {
  const out = []
  shownGenres.value.forEach((g) => {
    decades.value.forEach((d) => {
      const n = countOf(g.row, d)
      const v = shareMode.value ? (totalOf(d) ? (n / totalOf(d)) * 100 : 0) : n
      out.push({ name: g.name, decade: d, count: n, item: [`${d}/01/01`, v, g.name] })
    })
  })
  return out
})

const decadeTotals = computed(() => Object.fromEntries(decades.value.map((d) => [d, totalOf(d)])))

const option = computed(() => ({
  backgroundColor: 'transparent',
  animation: true,
  animationDuration: 1750,
  animationEasing: 'cubicOut',
  animationDelay: (i) => (i || 0) * 12,
  animationDurationUpdate: 720,
  animationEasingUpdate: 'cubicInOut',
  color: shownGenres.value.map((g) => g.color),
  textStyle: { fontFamily: U.cn },
  tooltip: {
    trigger: 'item',
    backgroundColor: 'rgba(253,250,244,.97)',
    borderColor: 'rgba(139,69,19,.35)',
    textStyle: { color: U.text, fontSize: 15, fontFamily: U.cn },
    formatter: (p) => {
      const item = p?.data
      if (!Array.isArray(item)) return ''
      const d = new Date(item[0]).getFullYear()
      const n = countMap.value[`${item[2]}|${d}`] || 0
      return `<b>${d} 年代</b><br/>${item[2]} ${n} 部`
    },
  },
    singleAxis: {
      type: 'time', left: 8, right: 92, top: 8, bottom: 8, splitNumber: 5,
    axisLine: { show: false }, axisTick: { show: false }, splitLine: { show: false },
    axisLabel: {
      color: U.text2, fontSize: 14.5, margin: 12,
      formatter: (v) => `${new Date(v).getFullYear()}s`,
    },
  },
  series: [{
    type: 'themeRiver',
    coordinateSystem: 'singleAxis',
    data: riverRows.value.map((r) => r.item),
    left: 8, right: 92, top: 10, bottom: 10,
    itemStyle: { borderWidth: 1, borderColor: 'rgba(255,252,244,.7)', opacity: 0.9 },
    label: { show: false },
    emphasis: { focus: 'none', label: { show: false }, itemStyle: { opacity: 1 } },
  }],
}))

const { el, chart, set } = useChart(() => option.value, {
  onUpdate(c) {
    c.on('finished', () => {
      readLayout(c)
      placeEndLabels(c)
    })
    c.off('click')
    c.on('click', (p) => {
      const item = p?.data
      if (!Array.isArray(item)) return
      const decade = new Date(item[0]).getFullYear()
      const genre = item[2]
      setDecade(decade)
      emit('pick', { decade, genre, count: countMap.value[`${genre}|${decade}`] || 0 })
    })
  },
})
watch(option, (o) => set(o))

/* ECharts 已算好的布局：右端河名 + 年代游标，不自己猜像素 */
let rect = null
function readLayout(c) {
  try {
    const data = c.getModel()?.getSeriesByIndex?.(0)?.getData?.()
    const info = data?.getLayout('layoutInfo')
    if (info?.rect) rect = info.rect
  } catch { /* 布局未就绪 */ }
}
function placeEndLabels(c) {
  try {
    const data = c.getModel()?.getSeriesByIndex?.(0)?.getData?.()
    if (!data || !data.count() || !rect) return
    const names = shownGenres.value.map((g) => g.name)
    const out = []
    names.forEach((name) => {
      let last = -1
      for (let i = 0; i < data.count(); i++) if (data.get('name', i) === name) last = i
      if (last < 0) return
      const lay = data.getItemLayout(last)
      if (!lay) return
      const g = shownGenres.value.find((x) => x.name === name)
      out.push({
        name,
        color: g?.color || '#6B4E2E',
        y: Math.round(rect.y + lay.y0 + lay.y / 2),
      })
    })
    endLabels.value = out
  } catch { /* 下一次 finished 补上 */ }
}
function moveCursor() {
  const ds = decades.value
  const i = ds.indexOf(activeDecade.value)
  if (!rect || i < 0 || ds.length < 2) { cursorX.value = null; return }
  cursorX.value = Math.round(rect.x + (i / (ds.length - 1)) * rect.width)
}

const caption = computed(() => {
  const d = activeDecade.value
  if (!d) return '悬停看年代 · 点色带联动下方年代剖面'
  const top = [...genres.value]
    .map((g) => ({ name: g.name, n: countOf(g.row, d) }))
    .sort((a, b) => b.n - a.n).slice(0, 3)
  return `${d} 年代共 ${decadeTotals.value[d] || 0} 部 · ${top.map((t) => `${t.name} ${t.n}`).join(' / ')}`
})

function toggleGenre(name) {
  activeGenre.value = activeGenre.value === name ? null : name
  const d = activeDecade.value || decades.value[decades.value.length - 1]
  if (d) emit('pick', { decade: d, genre: activeGenre.value || name })
}
function setDecade(d) {
  activeDecade.value = d
  moveCursor()
}

/* 自动巡览：沿年代走一遍，真实数字跟着变；鼠标进入或点选后暂停 */
let tour = null
function startTour() {
  stopTour()
  tour = window.setInterval(() => {
    if (!playing.value || hovered.value || !decades.value.length) return
    const i = decades.value.indexOf(activeDecade.value)
    setDecade(decades.value[(i + 1) % decades.value.length])
  }, 2600)
}
function stopTour() { if (tour) { window.clearInterval(tour); tour = null } }
onMounted(() => {
  if (decades.value.length) setDecade(decades.value[decades.value.length - 1])
  startTour()
})
watch(decades, (ds) => { if (ds.length && !ds.includes(activeDecade.value)) setDecade(ds[ds.length - 1]) })
onBeforeUnmount(stopTour)
</script>

<style scoped>
.erv { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.erv__top { flex: none; display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.erv__title { display: flex; align-items: baseline; gap: 10px; min-width: 0; }
.erv__bar { align-self: center; width: 3px; height: 16px; border-radius: 2px; background: linear-gradient(180deg, #A0522D, #9C7A47); }
.erv__title span { font-size: 20px; font-weight: 800; letter-spacing: 1px; color: #6B4E2E; white-space: nowrap; }
.erv__title em { font-family: var(--u-font-tech, 'Orbitron'), sans-serif; font-style: normal; font-size: 13px; letter-spacing: 1.8px; color: #A69072; white-space: nowrap; }
.erv__ctrl { display: flex; gap: 7px; flex: none; }
.erv__mode, .erv__play {
  padding: 5px 12px; cursor: pointer; font-family: inherit; font-size: 14.5px; font-weight: 700;
  color: #6B4A22; background: rgba(255, 252, 244, .94);
  border: 1.2px solid rgba(139, 94, 28, .42); border-radius: 16px;
  transition: transform .18s, background .18s, color .18s;
}
.erv__mode:hover, .erv__play:hover { transform: translateY(-1px); border-color: #A0522D; }
.erv__play.is-on, .erv__mode:active { color: #FFF6E9; background: linear-gradient(160deg, #A0522D, #8B4513); border-color: #8B4513; }
.erv__legend { flex: none; display: flex; align-items: center; gap: 6px; overflow-x: auto; padding: 11px 0 6px; scrollbar-width: none; }
.erv__legend::-webkit-scrollbar { display: none; }
.erv__chip {
  flex: none; display: inline-flex; align-items: center; gap: 6px; padding: 4px 11px;
  cursor: pointer; font-family: inherit; font-size: 14.5px; color: #6B5238;
  background: rgba(255, 252, 244, .92); border: 1px solid rgba(139, 94, 28, .34); border-radius: 15px;
  transition: transform .18s, background .18s, color .18s;
}
.erv__chip i { width: 8px; height: 8px; border-radius: 50%; background: var(--chip); }
.erv__chip:hover { transform: translateY(-1px); }
.erv__chip.is-on { color: #FFF6E9; background: linear-gradient(160deg, #A0522D, #8B4513); border-color: #8B4513; }
.erv__reset { flex: none; padding: 4px 10px; cursor: pointer; font-family: inherit; font-size: 14px; color: #9A3412; background: rgba(255, 252, 244, .92); border: 1px solid rgba(154, 52, 18, .4); border-radius: 15px; }
.erv__stage { position: relative; flex: 1 1 auto; min-height: 0; }
.erv__chart { position: absolute; inset: 0; }
.erv__sheen {
  position: absolute; inset: 0; pointer-events: none; opacity: .11;
  background: linear-gradient(104deg, transparent 40%, rgba(255,255,255,.92) 50%, transparent 60%);
  background-size: 220% 100%; animation: erv-flow 8s linear infinite; mix-blend-mode: screen;
}
@keyframes erv-flow { from { background-position: 125% 0; } to { background-position: -125% 0; } }
.erv__labels { position: absolute; inset: 0; pointer-events: none; }
.erv__elabel {
  position: absolute; right: 10px; transform: translateY(-50%);
  font-size: 11.5px; font-weight: 800; letter-spacing: .2px;
  padding: 1px 5px; border-radius: 8px; white-space: nowrap;
  background: rgba(255, 253, 246, .92);
  border: 1px solid rgba(107, 78, 46, .16);
}
.erv__cursor {
  position: absolute; top: 10px; bottom: 10px; width: 1px; pointer-events: none;
  background: repeating-linear-gradient(180deg, rgba(122, 61, 21, .6) 0 5px, transparent 5px 10px);
  transition: left .7s cubic-bezier(.2,.8,.2,1);
}
.erv__cursor b {
  position: absolute; top: -2px; left: 6px; font-family: Georgia, serif; font-size: 15px;
  color: #8B4513; background: rgba(255, 253, 246, .9); padding: 1px 5px; border-radius: 4px;
}
/* ⭐ 底栏：结论一句话 + 年代刻度。窄栏里结论必须让位，禁止 flex 把文字挤成竖排 */
.erv__foot {
  flex: none; display: flex; align-items: center; gap: 8px;
  padding-top: 6px; border-top: 1px solid rgba(107, 78, 46, .18);
}
.erv__caption {
  flex: 1 1 auto; min-width: 0; margin: 0;
  font-size: 13.5px; font-weight: 700; color: #9A3412;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
/* 年代刻度收进固定宽度横滚区，不再和结论抢空间 */
.erv__decades {
  flex: 0 0 auto; display: flex; gap: 4px; max-width: 54%;
  overflow-x: auto; scrollbar-width: none;
}
.erv__decades::-webkit-scrollbar { display: none; }
.erv__decades button {
  flex: none; padding: 3px 8px; cursor: pointer; font-family: Georgia, serif; font-size: 13px;
  color: #7D6B52; background: transparent; border: 1px solid rgba(107, 78, 46, .22); border-radius: 12px;
}
.erv__decades button.is-on { color: #FFF6E9; background: #A0522D; border-color: #A0522D; }
@media (max-width: 900px) { .erv__title em, .erv__caption { display: none; } }
@media (prefers-reduced-motion: reduce) { .erv__sheen { animation: none; } }
</style>

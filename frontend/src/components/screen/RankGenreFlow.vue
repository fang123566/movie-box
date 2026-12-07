<template>
  <!--
    口碑页 · 年代流向（Apache ECharts 官方 themeRiver 主题河流图）
    ------------------------------------------------------------
    2026-12-05 重设计：旧堆叠面积图改成真正「河流」——色带从中心向两侧
    展开、宽度=该年代该类真片数。数据只来自 /insights/matrix 的 rows[].cells[]，
    无硬编码。交互：点色带筛底部海报轨、点色签只看一类、悬停看年代数；
    动画：入场河流展开 + 自动轮流高亮 + 河面波光。全部零新增依赖。
  -->
  <div class="rgf">
    <div class="rgf__head">
      <div class="rgf__head-row">
        <div class="rgf__head-l">
          <i class="rgf__head-bar" />
          <span class="rgf__zh">类型版图怎么流</span>
          <span class="rgf__en">GENRE RIVER · 1990—2020</span>
        </div>
        <span class="rgf__hint">河面越宽，那个年代这类片越多</span>
      </div>
      <div class="rgf__chips">
        <button
          v-for="g in genres"
          :key="g.name"
          class="rgf__chip"
          :class="{ 'is-on': active === g.name }"
          :style="{ '--chip': g.color }"
          type="button"
          @click="toggle(g.name)"
        ><i />{{ g.name }}</button>
        <button v-if="active" class="rgf__all" type="button" @click="active = null">全部</button>
      </div>
    </div>

    <div class="rgf__stage">
      <div
        ref="el"
        class="rgf__chart"
        @mouseenter="paused = true"
        @mouseleave="paused = false"
      />
      <div class="rgf__sheen" aria-hidden="true" />
      <!-- 河名贴在各自河段右端：ECharts 内置 label 固定落在起点，4 个年代时会挤成一团 -->
      <div class="rgf__labels" aria-hidden="true">
        <span
          v-for="l in endLabels"
          :key="l.name"
          class="rgf__elabel"
          :style="{ top: `${l.y}px`, color: l.color }"
        >{{ l.name }}</span>
      </div>
    </div>

    <div class="rgf__foot">
      <span class="rgf__beat">{{ beat || '色带会自己流动 · 点一下看对应真片' }}</span>
      <span class="rgf__count">{{ visibleGenres.length }} 类 · {{ decades.length }} 个年代</span>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useChart, U } from './useChart'

const props = defineProps({
  // matrix: { decades:[...], rows:[{ genre, total, cells:[{decade, movies, avg_rating}] }] }
  matrix: { type: Object, default: null },
})
const emit = defineEmits(['pick'])

// 低饱和大地色（与 useChart.U 同源），一条河一个色，筛选后颜色不变
const COLORS = ['#A0522D', '#5B7A70', '#9C7A47', '#6C839B', '#85749A', '#8B6B47', '#7E8B6C']

const active = ref(null)
const paused = ref(false)
const beat = ref('')

const decades = computed(() => (props.matrix?.decades || []).filter((d) => d >= 1990))
const genres = computed(() => {
  const rows = props.matrix?.rows || []
  return [...rows]
    .sort((a, b) => (b.total || 0) - (a.total || 0))
    .slice(0, 7)
    .map((r, i) => ({ name: r.genre, total: r.total || 0, color: COLORS[i % COLORS.length], row: r }))
})
const visibleGenres = computed(() =>
  active.value ? genres.value.filter((g) => g.name === active.value) : genres.value,
)

/* 主题河流的数据项格式（ECharts 官方）：[时间, 数值, 名称] */
const riverRows = computed(() => {
  const out = []
  visibleGenres.value.forEach((g) => {
    decades.value.forEach((d) => {
      const cell = (g.row.cells || []).find((c) => c.decade === d)
      out.push({
        name: g.name,
        decade: d,
        value: cell?.movies || 0,
        item: [`${d}/01/01`, cell?.movies || 0, g.name],
      })
    })
  })
  return out
})

const option = computed(() => ({
  backgroundColor: 'transparent',
  animation: true,
  animationDuration: 1700,
  animationEasing: 'cubicOut',
  animationDelay: (i) => (i || 0) * 14,
  animationDurationUpdate: 720,
  animationEasingUpdate: 'cubicInOut',
  color: visibleGenres.value.map((g) => g.color),
  textStyle: { fontFamily: U.cn },
  tooltip: {
    trigger: 'item',
    backgroundColor: 'rgba(253,250,244,.97)',
    borderColor: 'rgba(139,69,19,.35)',
    textStyle: { color: U.text, fontSize: 15, fontFamily: U.cn },
    formatter: (p) => {
      const item = p?.data
      if (!Array.isArray(item)) return ''
      return `<b>${new Date(item[0]).getFullYear()} 年代</b><br/>${item[2]} ${item[1]} 部`
    },
  },
  singleAxis: {
    type: 'time',
    left: 6, right: 12, top: 8, bottom: 8,
    splitNumber: 4,
    axisLine: { show: false },
    axisTick: { show: false },
    axisLabel: {
      color: U.text2, fontSize: 14.5, margin: 10,
      formatter: (v) => {
        const y = new Date(v).getFullYear()
        return y % 10 === 0 ? `${String(y).slice(2)}s` : ''
      },
    },
    splitLine: { show: false },
  },
  series: [{
    type: 'themeRiver',
    coordinateSystem: 'singleAxis',
    data: riverRows.value.map((r) => r.item),
    left: 6, right: 12, top: 10, bottom: 10,
    itemStyle: { borderWidth: 1, borderColor: 'rgba(255,252,244,.65)', opacity: 0.88 },
    // 内置 label 只会落在河流起点（indices[0]），4 个年代时 7 个名字叠成一团；
    // 关掉它，改由 endLabels 按布局贴在每条河的右端。
    label: { show: false },
    emphasis: {
      // focus:'self' 会把其余河段淡化到近白：自动轮播时整张图长期发灰，
      // 这里用 'none' 只强调当前段，保留所有河流的真实配色。
      focus: 'none',
      // 高亮态也必须关掉内置 label，否则轮播时名字又冒到河流左端
      label: { show: false },
      itemStyle: { opacity: 1 },
    },
  }],
}))

/* 河名浮层：读 ECharts 已算好的河流布局，把名字贴到每条河最右端。
   不用 DOM 猜坐标，也不拦截 canvas 点击。 */
const endLabels = ref([])
let lastLabelKey = ''
function placeLabels(c) {
  try {
    const data = c.getModel()?.getSeriesByIndex?.(0)?.getData?.()
    if (!data || !data.count()) return
    const info = data.getLayout('layoutInfo')
    if (!info?.rect) return
    const names = visibleGenres.value.map((g) => g.name)
    const key = `${names.join('|')}:${Math.round(info.rect.width)}`
    if (key === lastLabelKey) return
    lastLabelKey = key
    const out = []
    names.forEach((name) => {
      let last = -1
      for (let i = 0; i < data.count(); i++) if (data.get('name', i) === name) last = i
      if (last < 0) return
      const lay = data.getItemLayout(last)
      if (!lay) return
      const g = visibleGenres.value.find((x) => x.name === name)
      out.push({
        name,
        color: g?.color || '#6B4E2E',
        y: Math.round(info.rect.y + (info.boundaryGap?.[0] || 0) + lay.y0 + lay.y / 2),
      })
    })
    endLabels.value = out
  } catch { /* 布局未就绪时跳过，下一次 finished 会补上 */ }
}
watch(visibleGenres, () => { lastLabelKey = '' })

const { el, chart, set } = useChart(() => option.value, {
  onUpdate(c) {
    c.on('finished', () => placeLabels(c))
    c.off('click')
    c.on('click', (p) => {
      const item = p?.data
      if (!Array.isArray(item)) return
      const genre = item[2]
      const decade = new Date(item[0]).getFullYear()
      beat.value = `${genre} · ${decade}年代 · ${item[1]} 部`
      emit('pick', { genre, decade })
      paused.value = true
      // 点选后短暂让出轮播，避免高亮跳走；鼠标移出即恢复
      window.setTimeout(() => { paused.value = false }, 2400)
    })
  },
})
watch(option, (o) => set(o))

function toggle(name) {
  active.value = active.value === name ? null : name
}

/* 自动轮流高亮一条河段：给静态图一点「水在流」的呼吸感 */
let flowTimer = null
let focusIdx = -1
function stopFlow() {
  if (flowTimer) { window.clearInterval(flowTimer); flowTimer = null }
}
function startFlow() {
  stopFlow()
  focusIdx = -1
  flowTimer = window.setInterval(() => {
    if (paused.value) return
    const c = chart()
    const rows = riverRows.value
    if (!c || !rows.length) return
    if (focusIdx >= 0 && focusIdx < rows.length) {
      c.dispatchAction({ type: 'downplay', seriesIndex: 0, dataIndex: focusIdx })
    }
    focusIdx = (focusIdx + 1) % rows.length
    c.dispatchAction({ type: 'highlight', seriesIndex: 0, dataIndex: focusIdx })
    const r = rows[focusIdx]
    beat.value = `${r.name} · ${r.decade}年代 · ${r.value} 部`
  }, 1900)
}
onMounted(startFlow)
watch(riverRows, () => { beat.value = ''; startFlow() })
onBeforeUnmount(stopFlow)
</script>

<style scoped>
.rgf { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.rgf__head { flex: none; display: flex; flex-direction: column; gap: 6px; }
.rgf__head-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.rgf__head-l { display: flex; align-items: center; gap: 8px; min-width: 0; }
.rgf__head-bar { flex: none; width: 3px; height: 13px; border-radius: 2px; background: linear-gradient(180deg, #A0522D, #9C7A47); }
.rgf__zh { font-size: 17px; font-weight: 800; color: #6B4E2E; letter-spacing: 1px; white-space: nowrap; }
.rgf__en { font-family: var(--u-font-tech, 'Orbitron'), sans-serif; font-size: 13px; letter-spacing: 1.6px; color: #A69072; white-space: nowrap; }
.rgf__hint { font-size: 14px; color: #8B7355; white-space: nowrap; }
.rgf__chips { display: flex; align-items: center; gap: 5px; overflow-x: auto; padding-bottom: 2px; scrollbar-width: none; }
.rgf__chips::-webkit-scrollbar { display: none; }
.rgf__chip {
  flex: none; display: inline-flex; align-items: center; gap: 5px;
  padding: 3px 9px; cursor: pointer; font-family: inherit; font-size: 14px;
  color: #6B5238; background: rgba(255, 252, 244, .9);
  border: 1px solid rgba(139, 94, 28, .34); border-radius: 14px;
  transition: background .2s, color .2s, transform .2s;
}
.rgf__chip i { width: 7px; height: 7px; border-radius: 50%; background: var(--chip); }
.rgf__chip:hover { transform: translateY(-1px); border-color: #A0522D; }
.rgf__chip.is-on { color: #FFF6E9; background: linear-gradient(160deg, #A0522D, #8B4513); border-color: #8B4513; }
.rgf__all {
  flex: none; padding: 3px 9px; cursor: pointer; font-family: inherit; font-size: 14px;
  color: #9A3412; background: rgba(255, 252, 244, .9);
  border: 1px solid rgba(154, 52, 18, .42); border-radius: 14px;
}
.rgf__stage { position: relative; flex: 1 1 auto; min-height: 0; }
.rgf__chart { position: absolute; inset: 0; width: 100%; height: 100%; }
.rgf__sheen {
  position: absolute; inset: 0; pointer-events: none; opacity: .12;
  background: linear-gradient(105deg, transparent 39%, rgba(255,255,255,.9) 50%, transparent 61%);
  background-size: 230% 100%;
  animation: rgf-flow 7.5s linear infinite;
  mix-blend-mode: screen;
}
@keyframes rgf-flow { from { background-position: 130% 0; } to { background-position: -130% 0; } }
.rgf__labels { position: absolute; inset: 0; pointer-events: none; }
.rgf__elabel {
  position: absolute; right: 12px; transform: translateY(-50%);
  font-size: 14.5px; font-weight: 800; white-space: nowrap;
  text-shadow: 0 1px 0 rgba(255, 252, 244, .95), 0 0 4px rgba(255, 252, 244, .9);
}
.rgf__foot { flex: none; display: flex; align-items: center; justify-content: space-between; gap: 10px; padding-top: 3px; }
.rgf__beat { font-size: 14.5px; color: #9A3412; font-weight: 700; }
.rgf__count { font-size: 13.5px; color: rgba(107, 78, 46, .62); white-space: nowrap; }
@media (max-width: 900px) { .rgf__hint, .rgf__en { display: none; } }
@media (prefers-reduced-motion: reduce) { .rgf__sheen { animation: none; } }
</style>

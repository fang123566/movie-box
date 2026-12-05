<!--
  口碑排名展厅 · 导演 → 类型 桑基流向（Apache ECharts 官方 sankey，GitHub 开源）
  ============================================================
  左列 = 至少 2 部作品的高分导演，右列 = 他们真正拍过的类型。
  带宽 = 该导演拍过的该类型影片数。emphasis.focus:'adjacency' 是官方交互：
  点/悬停一个节点，只留下与它相连的流向，一眼看清"谁拍什么"。
  点击节点向上emit筛选，联动旁边的海报轨。
  数据：/search/movies 真实影片（director / genres_zh / rating）。
-->
<template>
  <div class="rsq">
    <div class="rsq__head">
      <div class="rsq__head-l">
        <i class="rsq__head-bar" />
        <span class="rsq__zh">谁在拍什么</span>
        <span class="rsq__en">DIRECTOR → GENRE</span>
      </div>
      <span class="rsq__hint">点导演或类型只看相关影片</span>
    </div>
    <div ref="el" class="rsq__chart" />
    <p v-if="!links.length" class="rsq__empty">影片数据加载中…</p>
  </div>
</template>

<script setup>
import { computed, watch } from 'vue'
import { useChart, U } from './useChart.js'

const props = defineProps({
  movies: { type: Array, default: () => [] },
})
const emit = defineEmits(['pick'])

const model = computed(() => {
  const list = (props.movies || []).filter((m) => Number(m.rating) > 0 && String(m.director || '').trim())
  const dirs = new Map()
  for (const m of list) {
    const d = String(m.director).trim()
    const g = (m.genres_zh || [])[0]
    if (!g) continue
    const key = `${d}|${g}`
    const x = dirs.get(key) || { director: d, genre: g, n: 0, sum: 0 }
    x.n += 1; x.sum += Number(m.rating)
    dirs.set(key, x)
  }
  // 每位导演至少 2 部、均分靠前；类型按流量取前 7
  const byDir = new Map()
  for (const x of dirs.values()) {
    const y = byDir.get(x.director) || { n: 0, sum: 0 }
    y.n += x.n; y.sum += x.sum
    byDir.set(x.director, y)
  }
  const topDirs = [...byDir.entries()].filter(([, v]) => v.n >= 2)
    .sort((a, b) => b[1].sum / b[1].n - a[1].sum / a[1].n).slice(0, 7).map((x) => x[0])
  const rows = [...dirs.values()].filter((x) => topDirs.includes(x.director))
  const genreCount = new Map()
  for (const x of rows) genreCount.set(x.genre, (genreCount.get(x.genre) || 0) + x.n)
  const topGenres = [...genreCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 7).map((x) => x[0])
  const used = rows.filter((x) => topGenres.includes(x.genre))
  const nodes = [
    ...topDirs.map((d) => ({ name: d, kind: 'director', itemStyle: { color: U.gold } })),
    ...topGenres.map((g) => ({ name: g, kind: 'genre', itemStyle: { color: U.cyan } })),
  ]
  const links = used.map((x) => ({ source: x.director, target: x.genre, value: x.n }))
  return { nodes, links, topDirs, topGenres }
})

const links = computed(() => model.value.links)

function buildOption() {
  const { nodes, links } = model.value
  return {
    backgroundColor: 'transparent',
    textStyle: { fontFamily: U.cn },
    tooltip: {
      trigger: 'item',
      backgroundColor: 'rgba(253,250,244,.97)', borderColor: 'rgba(139,69,19,.35)',
      textStyle: { color: U.text, fontSize: 13 },
      formatter: (p) => p.dataType === 'edge'
        ? `${p.data.source} → ${p.data.target}<br/>${p.data.value} 部`
        : `${p.name} · ${p.value ?? ''}`,
    },
    series: [{
      type: 'sankey', left: 6, right: 74, top: 8, bottom: 8,
      nodeWidth: 10, nodeGap: 9, nodeAlign: 'justify',
      data: nodes, links,
      lineStyle: { color: 'gradient', curveness: 0.5, opacity: 0.42 },
      label: { color: U.text, fontSize: 12 },
      emphasis: { focus: 'adjacency', lineStyle: { opacity: 0.72 } },
      animationDuration: 800, animationDelay: (i) => i * 30,
    }],
  }
}

const option = computed(buildOption)
const { el, set } = useChart(() => option.value, {
  onUpdate(c) {
    c.off('click')
    c.on('click', (p) => {
      if (p.dataType !== 'node' || !p.name) return
      const kind = model.value.topDirs.includes(p.name) ? 'director' : 'genre'
      emit('pick', { kind, name: p.name })
    })
  },
})
watch(option, (o) => set(o))
</script>

<style scoped>
.rsq { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.rsq__head { flex: none; display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.rsq__head-l { display: flex; align-items: center; gap: 8px; }
.rsq__head-bar { width: 3px; height: 13px; background: linear-gradient(to bottom, var(--u-gold), var(--u-cyan)); }
.rsq__zh { font-size: 15px; font-weight: 700; letter-spacing: 1.4px; color: var(--u-text); }
.rsq__en { font-family: var(--u-font-tech); font-size: 11px; letter-spacing: 1.2px; color: rgba(125,107,82,.9); }
.rsq__hint { font-size: 11.5px; color: var(--u-text-2); white-space: nowrap; }
.rsq__chart { flex: 1 1 auto; min-height: 0; }
.rsq__empty { flex: 1; display: grid; place-items: center; font-size: 13px; color: var(--u-text-2); }
</style>

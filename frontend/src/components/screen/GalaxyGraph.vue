<template>
  <!--
    全库星图 · 基于 GitHub 开源项目 vasturiano/3d-force-graph（MIT, 6.6k stars）
    每颗星 = 一部真实影片；金色枢纽 = 类型；连线 = 影片所属类型。
    颜色越暖 = 评分越高，星星越大 = 讨论越多，越靠近中心 = 越热门。
  -->
  <div ref="host" class="gg__host" />
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import ForceGraph3D from '3d-force-graph'
import { interpolatePlasma } from 'd3-scale-chromatic'

const props = defineProps({
  movies: { type: Array, default: () => [] },
  paused: { type: Boolean, default: false },
})
const emit = defineEmits(['hover'])
const router = useRouter()
const host = ref(null)
let graph = null
let ro = null

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const fmtVotes = (v) => {
  const n = Number(v) || 0
  return n >= 10000 ? `${(n / 10000).toFixed(1)} 万` : n.toLocaleString('zh-CN')
}

/* 评分 → 颜色：matplotlib plasma 感知均匀色标（D3 d3-scale-chromatic，ISC），
   深紫(低) → 品红 → 橙 → 亮黄(高)，与 NASA 深空底天然合拍，且"越暖=越高分"一眼可读。
   评分域 5.5~9.5 线性映射，clamp 防越界；0.08 起步避免低分星暗到看不见。 */
function ratingColor(r) {
  const n = Number(r)
  if (!Number.isFinite(n)) return interpolatePlasma(0.08)
  const t = Math.min(1, Math.max(0, (n - 5.5) / 4))
  return interpolatePlasma(0.08 + t * 0.84)
}

/* 真实数据 → 图数据：类型枢纽 + 影片节点 + 归属连线 */
function buildData() {
  const list = (props.movies || []).filter((m) => m && m.movie_id)
  const counts = new Map()
  for (const m of list) {
    const g = (m.genres_zh || [])[0] || '其他'
    counts.set(g, (counts.get(g) || 0) + 1)
  }
  const genres = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([name, count]) => ({ id: `g:${name}`, kind: 'genre', name, count, val: 10 + Math.sqrt(count) * 2 }))
  const hubs = new Map(genres.map((g) => [g.name, g]))

  /* 类型枢纽围成一圈，每部片绕着自己的类型星团排布。
     用库的 fx/fy/fz 固定位置：仍是开源力导向图渲染与交互，但星团不会随机飘散，
     观众每次进来看到的星座形状一致，读图更稳。 */
  const R = 54
  genres.forEach((g, i) => {
    const a = (i / Math.max(1, genres.length)) * Math.PI * 2 - Math.PI / 2
    g.fx = g.x = Math.cos(a) * R
    g.fz = g.z = Math.sin(a) * R
    g.fy = g.y = (i % 3 - 1) * 7
  })

  const nodes = [...genres]
  const links = []
  const seen = new Map()
  list.forEach((m, idx) => {
    const g = (m.genres_zh || [])[0] || '其他'
    const hub = hubs.get(g) || hubs.get('其他') || genres[0]
    if (!hub) return
    const rating = Number(m.rating) || 0
    const k = seen.get(hub.name) || 0
    seen.set(hub.name, k + 1)
    const a = k * 2.399963 + idx * 0.17
    const rad = 8 + Math.sqrt(k) * 3.1
    nodes.push({
      id: `m:${m.movie_id}`,
      kind: 'movie',
      movie: m,
      name: m.title_zh || m.title || m.movie_id,
      rating,
      votes: Number(m.votes) || 0,
      val: 2 + Math.sqrt(Math.max(0, Number(m.votes) || 0)) / 300,
      fx: hub.fx + Math.cos(a) * rad,
      fz: hub.fz + Math.sin(a) * rad,
      fy: ((rating - 7.2) / 1.4) * 13 + Math.sin(k * 1.7) * 2,
      x: hub.fx + Math.cos(a) * rad,
      z: hub.fz + Math.sin(a) * rad,
      y: ((rating - 7.2) / 1.4) * 13 + Math.sin(k * 1.7) * 2,
    })
    links.push({ source: `m:${m.movie_id}`, target: hub.id })
  })
  return { nodes, links }
}

/* 库自带悬浮标签：海报 + 片名 + 评分 + 类型，电影爱好者一眼看懂 */
function nodeLabel(node) {
  if (node.kind === 'genre') {
    return `<div class="gg-label gg-label--hub">${esc(node.name)}<span>${node.count} 部影片</span></div>`
  }
  const m = node.movie || {}
  const poster = m.poster_url
    ? `<img class="gg-label__poster" src="${esc(m.poster_url)}" alt="" />`
    : ''
  const genres = (m.genres_zh || []).slice(0, 3).join(' / ') || '类型未标'
  return `<div class="gg-label">${poster}<div class="gg-label__body">
    <b>${esc(node.name)}</b>
    <span>${node.rating ? node.rating.toFixed(1) : '—'} 分 · ${fmtVotes(node.votes)} 人看过</span>
    <small>${esc(genres)}</small>
  </div></div>`
}

/* 3d-force-graph 每次 graphData 都会把 fx/fy/fz 清空（见 three-forcegraph 源码），
   所以要在装载数据后把固定坐标放回去，星团形状才不会每次随机漂。 */
function pinNodes(data) {
  for (const n of data.nodes) {
    n.fx = n.x
    n.fy = n.y
    n.fz = n.z
  }
}

function setData() {
  if (!graph) return
  const data = buildData()
  graph.graphData(data)
  pinNodes(data)
}

function focus(node) {
  if (!graph || node.x == null) return
  const len = Math.hypot(node.x, node.y || 0, node.z || 0) || 1
  const d = 150
  graph.cameraPosition(
    { x: node.x + (node.x / len) * d, y: (node.y || 0) + ((node.y || 0) / len) * d, z: node.z + (node.z / len) * d },
    node,
    900,
  )
}

onMounted(() => {
  graph = ForceGraph3D()(host.value)
    .nodeId('id')
    .nodeLabel(nodeLabel)
    .nodeColor((n) => (n.kind === 'genre' ? interpolatePlasma(0.97) : ratingColor(n.rating)))
    .nodeVal((n) => n.val)
    .nodeRelSize(1.5)
    .nodeOpacity(0.92)
    .linkColor(() => 'rgba(232, 208, 170, 0.26)')
    .linkOpacity(0.45)
    .linkWidth(0.5)
    .backgroundColor('rgba(0,0,0,0)')
    .showNavInfo(false)
    .warmupTicks(0)
    .cooldownTicks(0)
    .onNodeHover((n) => {
      if (host.value) host.value.style.cursor = n ? 'pointer' : 'grab'
      emit('hover', n?.kind === 'movie' ? n.movie : null)
    })
    .onNodeClick((n) => {
      if (n?.kind === 'movie') router.push({ name: 'movie', params: { id: n.movie.movie_id } })
      else if (n?.kind === 'genre') focus(n)
    })

  setData()
  setTimeout(() => graph?.zoomToFit(700, 160), 350)

  if (props.paused) graph.pauseAnimation()
  ro = new ResizeObserver(() => {
    if (!graph || !host.value) return
    graph.width(host.value.clientWidth).height(host.value.clientHeight)
  })
  ro.observe(host.value)
})

watch(() => props.movies, () => {
  /* 数据是异步到的：重新固定坐标并取景，否则会沿用空图的初始镜头 */
  setData()
  setTimeout(() => graph?.zoomToFit(700, 160), 320)
})
watch(() => props.paused, (p) => {
  if (!graph) return
  p ? graph.pauseAnimation() : graph.resumeAnimation()
})

onBeforeUnmount(() => {
  ro?.disconnect()
  graph?._destructor?.()
  graph = null
})
</script>

<style>
.gg__host { width: 100%; height: 100%; cursor: grab; }
.gg__host canvas { display: block; }
.gg-label {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 168px;
  max-width: 250px;
  padding: 7px 9px;
  border: 1px solid rgba(139, 115, 85, 0.42);
  border-radius: 6px;
  background: #FFFCF4;
  color: #3A2E20;
  font-family: inherit;
  box-shadow: 0 6px 18px rgba(74, 44, 20, 0.16);
}
.gg-label__poster { width: 42px; height: 60px; object-fit: cover; border-radius: 3px; flex: none; }
.gg-label__body { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.gg-label__body b { font-size: 12px; line-height: 1.3; color: #2A1F14; }
.gg-label__body span { font-size: 11px; color: #8B4513; }
.gg-label__body small { font-size: 10px; color: #7D6B52; }
.gg-label--hub { flex-direction: column; gap: 2px; min-width: 0; font-size: 12px; font-weight: 500; text-align: center; }
.gg-label--hub span { font-size: 10px; color: #8B4513; }
</style>

<template>
  <!--
    年代关系网络：Sigma.js v4（GitHub 12k stars, MIT）+ graphology + ForceAtlas2，
    与影评洞察「类型关系」同一套成熟开源方案，不是手写 canvas。
    节点 / 边全部由本年代真实影片现算：类型 = 该年代真实类型并统计片数；
    导演只保留拍过 2 部以上的真导演（避免一堆 1 部片挤成一条线）；
    边 = 类型共现次数 + 导演确实拍过该类型。暖白皮书风配色，不沿用展厅暗色。
  -->
  <div class="en">
    <div ref="host" class="en__canvas" />
    <div class="en__legend">
      <span><i style="background:#A67C2E" />类型</span>
      <span><i style="background:#0F766E" />常客导演</span>
      <em>拖动平移 · 滚轮缩放 · 点节点看详情</em>
    </div>
    <Transition name="en-fade">
      <div v-if="picked" class="en__card">
        <div class="en__card-top">
          <span :style="{ color: picked.kind === 'genre' ? '#A63030' : '#0F766E' }">
            {{ picked.kind === 'genre' ? '类型' : '导演' }}
          </span>
          <button type="button" aria-label="关闭" @click="clearPick">×</button>
        </div>
        <h4>{{ picked.name }}</h4>
        <p class="en__stat">
          {{ picked.kind === 'genre' ? '本年代收录' : '本年代拍过' }}
          <b>{{ picked.value }}</b> 部
        </p>
        <div v-if="picked.relations.length" class="en__rel">
          <span>最常一起出现</span>
          <div v-for="r in picked.relations" :key="r.name" class="en__rel-row">
            <i :style="{ background: r.kind === 'genre' ? '#A67C2E' : '#0F766E' }" />
            <span>{{ r.name }}</span><em>{{ r.weight }} 部</em>
          </div>
        </div>
      </div>
    </Transition>
  </div>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import Graph from 'graphology'
import Sigma from 'sigma'
import forceAtlas2 from 'graphology-layout-forceatlas2'

const props = defineProps({ era: { type: Object, default: null } })

/* 暖白皮书页配色：类型走原系统棕金，常客导演用青绿区分 */
const GOLD = ['#A67C2E', '#A63030', '#B45309', '#8B7355', '#C4A460', '#9A6B2F', '#0F766E', '#4A7FB5', '#6D28D9', '#7D6B52']
const LABEL = '#3A2E20'
const SETTINGS = {
  labelDensity: 2.2,            // 书页小图：让更多节点标签有机会显示
  labelGridCellSize: 16,
  labelRenderedSizeThreshold: 3, // 小节点也标字，但由 grid 避让防重叠
  labelFont: 'PingFang SC, Microsoft YaHei, sans-serif',
  labelSize: 11,
  labelWeight: '500',
  stagePadding: 14,
  minCameraRatio: 0.28,
  maxCameraRatio: 1.5,          // 世界坐标放大后不需要 Sigma 再放大视图，否则节点变巨球
  enableEdgeEvents: false,
}

const host = ref(null)
const picked = ref(null)
let renderer = null
let graph = null
let ro = null

/* ---------- 用本年代真实影片建图 ---------- */
function buildGraph() {
  const movies = props.era?.movies || []
  const gs = (props.era?.genres || []).slice(0, 10)
  if (!gs.length || !movies.length) return null
  const g = new Graph({ type: 'undirected' })

  // 类型节点（真实片数决定大小）
  const maxG = Math.max(1, ...gs.map((x) => x.count))
  gs.forEach((x, i) => {
    const a = (i / gs.length) * Math.PI * 2
    g.addNode(`g:${x.genre}`, {
      x: Math.cos(a) * 90, y: Math.sin(a) * 90,
      label: x.genre, kind: 'genre', value: x.count,
      size: 6 + Math.sqrt(x.count / maxG) * 7,
      color: GOLD[i % GOLD.length], labelColor: LABEL,
    })
  })

  // 常客导演：本年代真实拍过 2 部以上，避免一堆 1 部片挤成直线
  const dmap = new Map()
  for (const m of movies) {
    const d = String(m.director || '').trim()
    if (d && d !== '—') dmap.set(d, (dmap.get(d) || 0) + 1)
  }
  const dirs = [...dmap.entries()].filter(([, c]) => c >= 2).sort((a, b) => b[1] - a[1]).slice(0, 5)
  dirs.forEach(([d, c], i) => {
    const a = (i / Math.max(1, dirs.length)) * Math.PI * 2 + 0.4
    g.addNode(`d:${d}`, {
      x: Math.cos(a) * 150, y: Math.sin(a) * 150,
      label: d.length > 12 ? `${d.slice(0, 11)}…` : d, kind: 'director', value: c,
      size: 5 + Math.sqrt(c) * 1.6,
      color: '#0F766E', labelColor: LABEL,
    })
  })

  // 边：类型共现 + 导演确实拍过该类型
  const pair = new Map()
  const dirEdges = []
  for (const m of movies) {
    const names = (m.genres_zh || []).filter((n) => g.hasNode(`g:${n}`))
    for (let i = 0; i < names.length; i++) {
      for (let j = i + 1; j < names.length; j++) {
        const k = [names[i], names[j]].sort().join('|')
        pair.set(k, (pair.get(k) || 0) + 1)
      }
    }
    const d = String(m.director || '').trim()
    if (dirs.some(([x]) => x === d)) {
      for (const n of names) dirEdges.push([`d:${d}`, `g:${n}`, 1])
    }
  }
  const add = (source, target, weight, kind) => {
    if (!g.hasNode(source) || !g.hasNode(target) || source === target || g.hasEdge(source, target)) return
    g.addEdge(source, target, {
      weight, kind,
      size: Math.min(3.4, 0.5 + Math.log2(1 + weight) * 0.7),
      color: kind === 'dir' ? 'rgba(15,118,110,0.26)' : 'rgba(166,124,46,0.32)',
    })
  }
  for (const [k, v] of [...pair.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20)) {
    const [s, t] = k.split('|')
    add(`g:${s}`, `g:${t}`, v, 'co')
  }
  for (const [s, t, w] of dirEdges) add(s, t, w, 'dir')

  // 官方力导向布局：一次性算出坐标，不跑持续动画
  forceAtlas2.inferSettings(g)
  forceAtlas2.assign(g, { iterations: 180, settings: { gravity: 0.6, scalingRatio: 55, strongGravityMode: true } })
  return g
}

function makePick(id) {
  const a = graph?.getNodeAttributes(id)
  if (!a) return null
  const rel = []
  graph.forEachNeighbor(id, (nid) => {
    const n = graph.getNodeAttributes(nid)
    const e = graph.getEdgeAttributes(id, nid)
    rel.push({ name: n.label, kind: n.kind, weight: e?.weight || 0 })
  })
  rel.sort((x, y) => y.weight - x.weight)
  return { id, name: a.label, kind: a.kind, value: a.value, relations: rel.slice(0, 4) }
}
function clearPick() { picked.value = null; renderer?.refresh() }

/* ---------- 渲染器：书页隐藏态尺寸为 0，等 ResizeObserver 看见再建 ---------- */
function createRenderer() {
  if (!host.value || host.value.clientWidth < 40) return
  renderer?.kill()
  picked.value = null
  graph = buildGraph()
  if (!graph) return
  renderer = new Sigma(graph, host.value, {
    settings: SETTINGS,
    nodeReducer: (node, data) => {
      if (!picked.value) return data
      const keep = node === picked.value.id || graph.areNeighbors(node, picked.value.id)
      return keep ? data : { ...data, color: 'rgba(139,115,85,0.14)', label: '' }
    },
    edgeReducer: (edge, data) => {
      if (!picked.value) return data
      const [a, b] = graph.extremities(edge)
      return (a === picked.value.id || b === picked.value.id)
        ? { ...data, color: 'rgba(166,48,48,0.55)' }
        : { ...data, color: 'rgba(139,115,85,0.03)' }
    },
  })
  renderer.on('clickNode', ({ node }) => {
    picked.value = makePick(node)
    // 点类型节点 → 交给年代页的类型筛选（与书页其它图表同一事件）
    const a = graph?.getNodeAttributes(node)
    if (a?.kind === 'genre') window.dispatchEvent(new CustomEvent('era-genre', { detail: a.label }))
    renderer.refresh()
  })
  renderer.on('clickStage', clearPick)
}

onMounted(() => {
  ro = new ResizeObserver(() => {
    // 书页翻走后容器宽度归 0，Sigma 刷新会报 "Container has no width"；
    // 只在真正有尺寸时建 / 刷，隐藏态什么都不做。
    if (!host.value || host.value.clientWidth < 40) return
    if (!renderer) createRenderer()
    else renderer.refresh()
  })
  if (host.value) ro.observe(host.value)
  createRenderer()
})

/* 数据异步到达后重建 */
watch(() => props.era, () => createRenderer())

onBeforeUnmount(() => {
  ro?.disconnect()
  renderer?.kill()
  renderer = null
  graph = null
})
</script>

<style scoped>
.en { position: relative; width: 100%; height: 100%; }
.en__canvas { width: 100%; height: 100%; }
.en__canvas :deep(canvas) { display: block; }
.en__legend {
  position: absolute; left: 2px; bottom: 0;
  display: flex; align-items: center; gap: 10px;
  font-size: 9.5px; color: #9A8264;
}
.en__legend span { display: inline-flex; align-items: center; gap: 4px; }
.en__legend i { width: 6px; height: 6px; border-radius: 50%; }
.en__legend em { font-style: normal; color: #B4A185; }
.en__card {
  position: absolute; right: 2px; top: 2px; width: 152px;
  padding: 8px 10px;
  background: #FFFDF6;
  border: 1px solid rgba(139, 115, 85, 0.4);
  border-left: 2px solid #A67C2E;
  box-shadow: 0 6px 18px rgba(58, 42, 26, 0.18);
}
.en__card-top { display: flex; align-items: center; justify-content: space-between; font-size: 9.5px; letter-spacing: 1px; }
.en__card-top button { border: 0; background: none; cursor: pointer; font-size: 15.5px; line-height: 1; color: #9A8264; padding: 0 2px; }
.en__card h4 { margin: 4px 0; font-family: Georgia, 'Songti SC', serif; font-size: 13.5px; font-weight: 400; color: #2A1F14; line-height: 1.3; }
.en__stat { margin: 0 0 6px; font-size: 10.5px; color: #8A7355; }
.en__stat b { font-family: Georgia, serif; font-size: 13.5px; color: #A63030; }
.en__rel { border-top: 1px solid rgba(139, 115, 85, 0.22); padding-top: 5px; }
.en__rel > span { font-size: 9.5px; letter-spacing: 1px; color: #A69072; }
.en__rel-row { display: flex; align-items: center; gap: 5px; margin-top: 4px; font-size: 10.5px; color: #5C4A36; }
.en__rel-row i { width: 5px; height: 5px; border-radius: 50%; flex: none; }
.en__rel-row span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.en__rel-row em { font-style: normal; font-size: 9.5px; color: #9A8264; }
.en-fade-enter-active, .en-fade-leave-active { transition: opacity 0.18s ease; }
.en-fade-enter-from, .en-fade-leave-to { opacity: 0; }
</style>

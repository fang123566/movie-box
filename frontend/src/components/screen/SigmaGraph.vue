<template>
  <!--
    影人 × 类型关系网（Sigma.js v4 · GitHub 12k stars · MIT）
    节点/边全部来自 /insights/knowledge-graph 的真实共现分析（34 节点 / 72 边）。
    节点越大=出现在越多影片里；线越粗=越常被一起提起；点击任一节点只看它的关系。
  -->
  <div class="sg">
    <div ref="host" class="sg__canvas" />
    <div v-if="!ready" class="sg__loading">正在整理影人关系…</div>

    <!-- 点击节点后的真实结论卡（无硬框，只用渐变与细线） -->
    <transition name="sg-card">
      <div v-if="picked" class="sg__card">
        <div class="sg__card-top">
          <span class="sg__kind" :style="{ color: KIND_COLOR[picked.kind] }">{{ KIND_NAME[picked.kind] }}</span>
          <button class="sg__close" type="button" @click="clearPick" aria-label="关闭">×</button>
        </div>
        <h4>{{ picked.name }}</h4>
        <p class="sg__card-stat">
          出现在 <b>{{ picked.value }}</b> 部影片里<span v-if="picked.avgRating"> · 平均 <b>{{ picked.avgRating.toFixed(1) }}</b> 分</span>
        </p>
        <div class="sg__card-rel" v-if="picked.relations.length">
          <span class="sg__rel-title">最常和它一起出现的</span>
          <div v-for="r in picked.relations" :key="r.name" class="sg__rel-row">
            <i :style="{ background: KIND_COLOR[r.kind] }" />
            <span class="sg__rel-name">{{ r.name }}</span>
            <span class="sg__rel-w">{{ r.weight }} 部</span>
          </div>
        </div>
        <p class="sg__card-hint">点别处取消聚焦 · 拖动平移 · 滚轮缩放</p>
      </div>
    </transition>

    <!-- 常驻图例：无边框，直接排在角落 -->
    <div class="sg__legend">
      <span><i :style="{ background: KIND_COLOR.genre }" />类型</span>
      <span><i :style="{ background: KIND_COLOR.director }" />导演</span>
      <span><i :style="{ background: KIND_COLOR.actor }" />演员</span>
    </div>
    <div v-if="picked" class="sg__reset"><button type="button" @click="clearPick">看全图 ↗</button></div>
  </div>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import Graph from 'graphology'
import Sigma from 'sigma'
import forceAtlas2 from 'graphology-layout-forceatlas2'

const props = defineProps({ knowledge: { type: Object, default: null } })

/* 配色来源：Catppuccin Mocha（GitHub 最流行的暗色主题之一，MIT 许可）。
   在深空底上柔和、高辨识、长时间看不刺眼。 */
const KIND_COLOR = { genre: '#F9E2AF', director: '#94E2D5', actor: '#CBA6F7' }
const KIND_NAME = { genre: '类型', director: '导演', actor: '演员' }
const EDGE_GENRE = 'rgba(249, 226, 175, 0.40)'
const EDGE_PERSON = 'rgba(205, 214, 244, 0.24)'
const NODE_LABEL = '#CDD6F4'
const SETTINGS = {
  renderEdgeLabels: false,
  labelDensity: 0.72,
  labelRenderedSizeThreshold: 3,
  labelGridCellSize: 70,
  stagePadding: 26,
  minCameraRatio: 0.35,
  maxCameraRatio: 2.8,
  enableEdgeEvents: false,
}

const host = ref(null)
const ready = ref(false)
const picked = ref(null)
let renderer = null
let graph = null
let ro = null

/* ---------- 构建 graphology 图（真实数据 + 官方力导向布局） ---------- */
function buildGraph(k) {
  if (!k?.nodes?.length) return null
  const g = new Graph({ type: 'undirected' })

  const nodes = [...k.nodes].sort((a, b) => {
    const order = { genre: 0, director: 1, actor: 2 }
    return order[a.kind] - order[b.kind] || (b.value || 0) - (a.value || 0)
  })
  const maxVal = Math.max(1, ...nodes.map((n) => n.value || 0))

  nodes.forEach((n, i) => {
    const kind = ['genre', 'director', 'actor'].includes(n.kind) ? n.kind : 'genre'
    const isGenre = kind === 'genre'
    const ring = isGenre ? 22 : 52
    const a = (i / nodes.length) * Math.PI * 2 + (isGenre ? 0 : 0.35)
    g.addNode(n.id, {
      x: Math.cos(a) * ring,
      y: Math.sin(a) * ring,
      label: n.name,
      kind,
      value: n.value || 0,
      avgRating: n.avg_rating || 0,
      // 类型 11~22px，影人 7~15px（屏幕像素半径）——放大到主视觉可读
      size: isGenre ? 11 + Math.sqrt((n.value || 0) / maxVal) * 11 : 7 + Math.sqrt((n.value || 0) / maxVal) * 8,
      color: KIND_COLOR[kind],
      labelColor: NODE_LABEL,
    })
  })

  for (const l of k.links || []) {
    if (!g.hasNode(l.source) || !g.hasNode(l.target) || l.source === l.target) continue
    if (g.hasEdge(l.source, l.target)) continue
    g.addEdge(l.source, l.target, {
      weight: l.weight || 0,
      lift: l.lift || 0,
      linkKind: l.kind || '',
      size: Math.min(5.5, 0.55 + Math.log2(1 + (l.weight || 0)) * 0.6),
      color: l.kind === 'genre-genre' ? EDGE_GENRE : EDGE_PERSON,
    })
  }

  // 官方力导向布局：少量迭代定形（不跑动画，不持续占 GPU）
  forceAtlas2.inferSettings(g)
  forceAtlas2.assign(g, { iterations: 160, settings: { gravity: 0.32, scalingRatio: 14, strongGravityMode: true } })
  return g
}

/* ---------- 点选节点：组装真实结论卡 ---------- */
function makePick(id) {
  const attrs = graph?.getNodeAttributes(id)
  if (!attrs) return null
  const rel = []
  graph.forEachNeighbor(id, (nid) => {
    const n = graph.getNodeAttributes(nid)
    // graphology 的 forEachNeighbor 第二参是邻居节点属性，边权重要用 getEdgeAttributes 取
    const e = graph.getEdgeAttributes(id, nid)
    rel.push({ name: n.label, kind: n.kind, weight: e?.weight || 0 })
  })
  rel.sort((a, b) => b.weight - a.weight)
  return {
    id, name: attrs.label, kind: attrs.kind, value: attrs.value,
    avgRating: attrs.avgRating, relations: rel.slice(0, 5),
  }
}
function clearPick() { picked.value = null; renderer?.refresh() }

/* ---------- 渲染器创建 / 销毁 ---------- */
function createRenderer(k) {
  renderer?.kill()
  picked.value = null
  graph = buildGraph(k)
  if (!graph || !host.value) return
  renderer = new Sigma(graph, host.value, {
    settings: SETTINGS,
    nodeReducer: (node, data) => {
      if (!picked.value) return data
      const keep = node === picked.value.id || graph.areNeighbors(node, picked.value.id)
      return keep ? data : { ...data, color: 'rgba(205,214,244,0.12)', label: '' }
    },
    edgeReducer: (edge, data) => {
      if (!picked.value) return data
      const [a, b] = graph.extremities(edge)
      const keep = a === picked.value.id || b === picked.value.id
      return keep ? { ...data, color: 'rgba(249,226,175,0.88)' } : { ...data, color: 'rgba(205,214,244,0.03)' }
    },
  })
  renderer.on('clickNode', ({ node }) => { picked.value = makePick(node); renderer.refresh() })
  renderer.on('clickStage', clearPick)
  ready.value = true
}

onMounted(() => {
  if (props.knowledge?.nodes?.length) createRenderer(props.knowledge)
  ro = new ResizeObserver(() => renderer?.refresh())
  if (host.value) ro.observe(host.value)
})

/* 数据异步到达后重建（首屏 knowledge 为空） */
watch(() => props.knowledge, (k) => {
  if (k?.nodes?.length) createRenderer(k)
})

onBeforeUnmount(() => {
  ro?.disconnect()
  renderer?.kill()
  renderer = null
  graph = null
})
</script>

<style scoped>
.sg { position: relative; width: 100%; height: 100%; }
.sg__canvas { width: 100%; height: 100%; }
.sg__canvas :deep(canvas) { display: block; }
.sg__loading {
  position: absolute; inset: 0; display: grid; place-items: center;
  font-size: 13px; letter-spacing: 2px; color: rgba(232, 182, 90, 0.7);
}
.sg__legend, .sg__reset {
  position: absolute; bottom: 2px; left: 2px;
  display: flex; gap: 14px; font-size: 12px; color: rgba(205, 214, 244, 0.68);
}
.sg__legend i { display: inline-block; width: 7px; height: 7px; border-radius: 50%; margin-right: 5px; }
.sg__reset { left: auto; right: 2px; }
.sg__reset button {
  border: none; background: none; color: #F9E2AF; font-size: 12px;
  padding: 0; cursor: pointer; border-bottom: 1px solid rgba(249, 226, 175, 0.42);
}
.sg__card {
  position: absolute; right: 2px; top: 2px; width: 218px;
  padding: 12px 14px;
  background: linear-gradient(155deg, rgba(24, 24, 37, 0.92), rgba(17, 17, 27, 0.82));
  border-left: 2px solid #F9E2AF;
  box-shadow: 0 14px 34px rgba(0, 0, 0, 0.38);
  backdrop-filter: blur(10px);
  color: #CDD6F4;
}
.sg__card-top { display: flex; align-items: center; justify-content: space-between; }
.sg__kind { font-size: 11px; letter-spacing: 2px; }
.sg__close { border: none; background: none; color: rgba(205, 214, 244, 0.5); font-size: 19px; line-height: 1; cursor: pointer; padding: 0 2px; }
.sg__card h4 { margin: 6px 0 5px; font-family: Georgia, 'Songti SC', serif; font-size: 18px; font-weight: 400; line-height: 1.3; color: #F9E2AF; }
.sg__card-stat { margin: 0 0 9px; font-size: 12.5px; color: rgba(205, 214, 244, 0.72); }
.sg__card-stat b { color: #F9E2AF; font-family: var(--u-font-tech); font-size: 14px; }
.sg__card-rel { border-top: 1px solid rgba(249, 226, 175, 0.2); padding-top: 7px; }
.sg__rel-title { font-size: 11px; letter-spacing: 1px; color: rgba(249, 226, 175, 0.8); }
.sg__rel-row { display: flex; align-items: center; gap: 6px; margin-top: 5px; font-size: 12.5px; }
.sg__rel-row i { width: 6px; height: 6px; border-radius: 50%; flex: none; }
.sg__rel-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sg__rel-w { color: rgba(205, 214, 244, 0.55); font-size: 12px; }
.sg__card-hint { margin: 9px 0 0; font-size: 11px; color: rgba(205, 214, 244, 0.4); }
.sg-card-enter-active, .sg-card-leave-active { transition: opacity 0.22s ease, transform 0.22s ease; }
.sg-card-enter-from, .sg-card-leave-to { opacity: 0; transform: translateX(10px); }
</style>

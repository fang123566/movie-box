<template>
  <!--
    年代流向展厅 · 类型共现关系网（D3.js 力导向，图里标「创意自由度最高」）
    ------------------------------------------------------------
    数据全部来自真实片库：节点 = 类型（大小按该类型真片数），
    连线 = 同一部片同时挂这两个类型的真实共现次数（粗细按次数）。
    用 d3-force 做物理布局，D3 原生 drag + 悬停高亮 + 点击联动海报轨。
    零 mock、零 d3-cloud，画布内自绘，不用传统图表模板。
  -->
  <div class="gn" @mouseleave="hover = null">
    <header class="gn__head">
      <div class="gn__title"><i />类型关系网 <em>D3 · FORCE</em></div>
      <span class="gn__hint">线越粗＝同片共现越多</span>
    </header>
    <div ref="wrap" class="gn__stage">
      <svg ref="svg" class="gn__svg" />
      <p v-if="!ready" class="gn__loading">正在编织关系网…</p>
    </div>
    <footer class="gn__foot">
      <span class="gn__node">{{ nodeCount }} 个类型</span>
      <span class="gn__edge">{{ edgeCount }} 条共现</span>
      <span class="gn__pick">{{ hover ? `${hover.a} × ${hover.b} · ${hover.n} 部同片` : '拖动节点 · 悬停看共现' }}</span>
    </footer>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  forceSimulation, forceLink, forceManyBody, forceCenter, forceCollide, forceX, forceY,
} from 'd3-force'
import { select } from 'd3-selection'

const props = defineProps({
  matrix: { type: Object, default: null },
  movies: { type: Array, default: () => [] },
})
const emit = defineEmits(['pick'])

const wrap = ref(null)
const svg = ref(null)
const ready = ref(false)
const hover = ref(null)

const colors = ['#A0522D', '#5B7A70', '#9C7A47', '#6C839B', '#85749A', '#8B6B47', '#7E8B6C', '#B07D62']

/* 真数据：类型节点 + 共现边。片库每部片的 genres_zh 都可能多标签，
   两两组合累加就是真实共现次数，没有任何估算。 */
const graph = computed(() => {
  const totals = new Map()
  for (const r of props.matrix?.rows || []) totals.set(r.genre, r.total || 0)
  const co = new Map()
  for (const m of props.movies || []) {
    const gs = [...new Set(m.genres_zh || [])].filter((g) => totals.has(g)).slice(0, 5)
    for (let i = 0; i < gs.length; i++) {
      for (let j = i + 1; j < gs.length; j++) {
        const key = [gs[i], gs[j]].sort().join('|')
        co.set(key, (co.get(key) || 0) + 1)
      }
    }
  }
  const nodes = [...totals.entries()]
    .sort((a, b) => b[1] - a[1]).slice(0, 9)
    .map(([id, n], i) => ({ id, n, color: colors[i % colors.length] }))
  const ids = new Set(nodes.map((d) => d.id))
  const links = [...co.entries()]
    .map(([k, n]) => { const [a, b] = k.split('|'); return { source: a, target: b, n } })
    .filter((l) => ids.has(l.source) && ids.has(l.target) && l.n >= 2)
    .sort((a, b) => b.n - a.n).slice(0, 22)
  return { nodes, links }
})
const nodeCount = computed(() => graph.value.nodes.length)
const edgeCount = computed(() => graph.value.links.length)

let sim = null
let ro = null
let svgSel = null

function render() {
  const g = graph.value
  if (!svg.value || !wrap.value || !g.nodes.length) return
  const w = wrap.value.clientWidth || 280
  const h = wrap.value.clientHeight || 240
  const maxN = Math.max(...g.nodes.map((d) => d.n), 1)
  const maxE = Math.max(...g.links.map((d) => d.n), 1)
  const rOf = (n) => 8 + 15 * Math.sqrt(n / maxN)

  svgSel = select(svg.value)
  svgSel.selectAll('*').remove()
  svgSel.attr('viewBox', `0 0 ${w} ${h}`)

  const defs = svgSel.append('defs')
  const glow = defs.append('filter').attr('id', 'gn-glow')
  glow.append('feGaussianBlur').attr('stdDeviation', 2).attr('result', 'b')
  const merge = glow.append('feMerge')
  merge.append('feMergeNode').attr('in', 'b')
  merge.append('feMergeNode').attr('in', 'SourceGraphic')

  const linkG = svgSel.append('g')
  const link = linkG.selectAll('line').data(g.links).join('line')
    .attr('stroke', '#8B7355')
    .attr('stroke-opacity', (d) => 0.18 + 0.4 * (d.n / maxE))
    .attr('stroke-width', (d) => 0.7 + 3.2 * (d.n / maxE))
    .attr('stroke-linecap', 'round')

  const nodeG = svgSel.append('g')
  const node = nodeG.selectAll('g').data(g.nodes).join('g')
    .attr('cursor', 'grab')
    .on('mouseenter', (event, d) => {
      const near = g.links.filter((l) => l.source.id === d.id || l.target.id === d.id)
        .sort((a, b) => b.n - a.n)[0]
      if (near) hover.value = { a: near.source.id, b: near.target.id, n: near.n }
      link.attr('stroke-opacity', (l) => (l.source.id === d.id || l.target.id === d.id ? 0.92 : 0.08))
      node.attr('opacity', (n) => (n.id === d.id ||
        g.links.some((l) => l.n > 1 && ((l.source.id === d.id && l.target.id === n.id) ||
          (l.target.id === d.id && l.source.id === n.id))) ? 1 : 0.45))
    })
    .on('mouseleave', () => {
      hover.value = null
      link.attr('stroke-opacity', (l) => 0.18 + 0.4 * (l.n / maxE))
      node.attr('opacity', 1)
    })
    .on('click', (event, d) => emit('pick', { genre: d.id, decade: null }))

  node.append('circle')
    .attr('r', (d) => rOf(d.n))
    .attr('fill', (d) => d.color)
    .attr('fill-opacity', 0.86)
    .attr('stroke', '#FFFCF5')
    .attr('stroke-width', 1.6)
    .attr('filter', 'url(#gn-glow)')
  node.append('text')
    .text((d) => d.id)
    .attr('text-anchor', 'middle')
    .attr('dy', (d) => rOf(d.n) + 12)
    .attr('font-size', 10.5)
    .attr('font-weight', 700)
    .attr('fill', '#4A3622')

  sim?.stop()
  sim = forceSimulation(g.nodes)
    .force('link', forceLink(g.links).id((d) => d.id).distance((d) => 46 + 26 * (1 - d.n / maxE)).strength(0.5))
    .force('charge', forceManyBody().strength(-150))
    .force('center', forceCenter(w / 2, h / 2))
    .force('x', forceX(w / 2).strength(0.05))
    .force('y', forceY(h / 2).strength(0.06))
    .force('collide', forceCollide().radius((d) => rOf(d.n) + 9))
    .on('tick', () => {
      link
        .attr('x1', (d) => d.source.x).attr('y1', (d) => d.source.y)
        .attr('x2', (d) => d.target.x).attr('y2', (d) => d.target.y)
      node.attr('transform', (d) => `translate(${d.x},${d.y})`)
    })

  /* 原生指针拖拽：固定被拖节点，松开解除固定。
     用 SVG 坐标换算（viewBox 可能不等于 CSS 像素），不依赖 d3-drag。 */
  node.each(function (d) {
    const el = this
    let dragging = false
    const pt = (e) => {
      const box = svg.value.getBoundingClientRect()
      return {
        x: (e.clientX - box.left) * (w / box.width),
        y: (e.clientY - box.top) * (h / box.height),
      }
    }
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return
      dragging = true
      el.setPointerCapture?.(e.pointerId)
      sim.alphaTarget(0.28).restart()
      const p = pt(e); d.fx = p.x; d.fy = p.y
    })
    el.addEventListener('pointermove', (e) => {
      if (!dragging) return
      const p = pt(e); d.fx = p.x; d.fy = p.y
    })
    const end = () => {
      if (!dragging) return
      dragging = false
      sim.alphaTarget(0); d.fx = null; d.fy = null
    }
    el.addEventListener('pointerup', end)
    el.addEventListener('pointercancel', end)
  })

  ready.value = true
}

onMounted(() => {
  render()
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => render())
    ro.observe(wrap.value)
  }
})
watch(graph, () => render())
onBeforeUnmount(() => { sim?.stop(); ro?.disconnect(); svgSel?.selectAll('*').remove() })
</script>

<style scoped>
.gn { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.gn__head { flex: none; display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.gn__title { display: flex; align-items: center; gap: 7px; font-size: 15.5px; font-weight: 800; color: #6B4E2E; white-space: nowrap; }
.gn__title i { width: 3px; height: 13px; border-radius: 2px; background: linear-gradient(180deg, #85749A, #A0522D); }
.gn__title em { font-family: var(--u-font-tech, 'Orbitron'), sans-serif; font-style: normal; font-size: 11px; letter-spacing: 1.2px; color: #A69072; }
.gn__hint { font-size: 12px; color: #9A856A; white-space: nowrap; }
.gn__stage { position: relative; flex: 1 1 auto; min-height: 0; margin-top: 4px; }
.gn__svg { width: 100%; height: 100%; display: block; }
.gn__loading { position: absolute; inset: 0; display: grid; place-items: center; margin: 0; font-size: 13px; color: #8B7355; }
.gn__foot { flex: none; display: flex; align-items: center; gap: 8px; padding-top: 5px; border-top: 1px solid rgba(107,78,46,.16); font-size: 12.5px; color: #8B7355; }
.gn__node, .gn__edge { flex: none; font-weight: 700; color: #6B4E2E; }
.gn__pick { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
@media (max-width: 1100px) { .gn__hint { display: none; } }
</style>

<template>
  <!--
    关系网络 · 借鉴开源 Demo 的「预设切换 + 力导向 + 邻域聚焦」效果。
    数据全部来自 /insights/knowledge-graph 的真实共现（类型 / 导演 / 演员），
    没有写死任何影片；三档预设只是切换真实节点的观察视角。
    ★ 只在浮层里渲染，关闭即随浮层卸载，避免 PageFlip 克隆 canvas。
  -->
  <div class="mng">
    <div class="mng__bar">
      <button
        v-for="p in presets"
        :key="p.id"
        type="button"
        class="mng__btn"
        :class="{ 'is-on': view === p.id }"
        @click="setView(p.id)"
      >{{ p.name }}</button>
    </div>
    <div ref="el" class="mng__chart" />
    <p class="mng__hint">拖动缩放 · 悬停看关联 · 点节点聚焦它的关系</p>
  </div>
</template>

<script setup>
import { computed, inject, ref, watch } from 'vue'
import { useChart, U } from '../../screen/useChart.js'
import { FONT } from '../../insights/echarts.js'

const data = inject('mag-data')
const view = ref('all')
const presets = [
  { id: 'all', name: '全景' },
  { id: 'director', name: '导演圈' },
  { id: 'actor', name: '演员圈' },
]
const CATS = [
  { name: 'genre', label: '类型' },
  { name: 'director', label: '导演' },
  { name: 'actor', label: '演员' },
]
const COLOR = { genre: '#A67C2E', director: '#C2410C', actor: '#0F766E' }

/* 按视角挑真实节点与边：全景全量；导演圈=类型+导演；演员圈=类型+演员 */
const graph = computed(() => {
  const kg = data?.knowledge
  if (!kg?.nodes?.length) return { nodes: [], links: [] }
  if (view.value === 'all') return { nodes: kg.nodes, links: kg.links || [] }
  const keepKinds = view.value === 'director' ? ['genre', 'director'] : ['genre', 'actor']
  const ids = new Set(kg.nodes.filter((n) => keepKinds.includes(n.kind)).map((n) => n.id))
  return {
    nodes: kg.nodes.filter((n) => ids.has(n.id)),
    links: (kg.links || []).filter((l) => ids.has(l.source) && ids.has(l.target)),
  }
})

const option = computed(() => {
  const g = graph.value
  const nodes = g.nodes.map((n) => ({
    id: n.id,
    name: n.name,
    value: n.value,
    category: CATS.findIndex((c) => c.name === n.kind),
    symbolSize: Math.max(12, Math.min(64, Math.sqrt(Number(n.value) || 1) * 7)),
    itemStyle: { color: COLOR[n.kind] || U.gold, borderColor: '#FFFCF4', borderWidth: 1.5 },
    label: { show: true, color: U.text, fontSize: 10, position: 'right' },
  }))
  const links = g.links.map((l) => ({
    source: l.source,
    target: l.target,
    value: l.weight,
    lineStyle: {
      width: Math.max(1, Math.min(4, (Number(l.weight) || 1) * 0.6)),
      color: 'rgba(139, 115, 85, 0.32)',
      curveness: 0.08,
    },
  }))
  return {
    backgroundColor: 'transparent',
    textStyle: { fontFamily: FONT },
    tooltip: {
      backgroundColor: '#FFFCF4', borderColor: '#8B7355', borderWidth: 1,
      textStyle: { color: U.text, fontSize: 11 },
      formatter: (p) => {
        if (p.dataType === 'node') {
          const n = p.data
          const kind = CATS.find((c) => c.name === (data?.knowledge?.nodes || []).find((x) => x.id === n.id)?.kind)
          const rating = (data?.knowledge?.nodes || []).find((x) => x.id === n.id)?.avg_rating
          return `<b>${n.name}</b><br/>${kind?.label || '影人'} · 关联 ${n.value} 条${rating ? `<br/>相关均分 ${rating}` : ''}`
        }
        return `${p.data.source} ↔ ${p.data.target}<br/>共现 ${p.data.value || 1} 部`
      },
    },
    legend: [{
      data: CATS.map((c) => c.label),
      bottom: 0, textStyle: { color: U.text2, fontSize: 10 }, itemWidth: 12, itemHeight: 10,
    }],
    series: [{
      type: 'graph',
      layout: 'force',
      roam: true,
      draggable: true,
      data: nodes,
      links,
      categories: CATS.map((c) => ({ name: c.label })),
      force: { repulsion: 260, edgeLength: [70, 150], gravity: 0.08, friction: 0.6 },
      emphasis: { focus: 'adjacency', lineStyle: { width: 3, color: '#A63030' } },
      lineStyle: { opacity: 0.7 },
      animationDuration: 600,
    }],
  }
})

/* ECharts 按需注册表里已 use(GraphChart)；useChart 必须传 getter，再 watch 补异步数据 */
const { el, set } = useChart(() => option.value)
watch(option, (o) => set(o))
function setView(id) { view.value = id }
</script>

<style scoped>
.mng { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.mng__bar { flex: 0 0 auto; display: flex; gap: 8px; justify-content: center; padding: 2px 0 10px; }
.mng__btn {
  padding: 6px 16px; border: 2px solid #5C4326;
  border-radius: 255px 16px 225px 16px / 16px 225px 16px 255px;
  background: linear-gradient(160deg, #A0522D, #8B4513);
  color: #FFF6E9; font-size: 11px; font-weight: 600; letter-spacing: .05em;
  cursor: pointer; transition: transform .16s ease, box-shadow .16s ease;
}
.mng__btn:hover { transform: translateY(-1px); box-shadow: 0 4px 8px rgba(74,40,20,.3); }
.mng__btn.is-on { background: linear-gradient(160deg, #B45309, #92400E); border-color: #A63030; }
.mng__chart { flex: 1 1 auto; min-height: 0; width: 100%; }
.mng__hint { flex: 0 0 auto; margin: 6px 0 0; text-align: center; font-size: 9px; letter-spacing: .5px; color: #9A8264; }
</style>

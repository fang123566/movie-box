<template>
  <!--
    口碑页 · 三层流向桑基（Apache ECharts 官方 sankey，GitHub 开源）
    ------------------------------------------------------------
    数据：/insights/flows 的真实 nodes/links（类型→年代→口碑档，63 条真链接）。
    已去掉用户贴的 FlowSankey（该文件根本不存在）与 AnalysisCard 手绘外框，
    直接铺纸面。点节点高亮相邻路径，悬浮显示真实影片数。无 mock。
  -->
  <div class="rfs">
    <div class="rfs__head">
      <div class="rfs__head-l">
        <i class="rfs__head-bar" />
        <span class="rfs__zh">片子都流向了哪里</span>
        <span class="rfs__en">GENRE → DECADE → RATING</span>
      </div>
      <span class="rfs__hint">{{ linkCount }} 条真实流向 · 点节点看相邻路径</span>
    </div>
    <div ref="el" class="rfs__chart" />
    <p v-if="!linkCount" class="rfs__empty">流向数据加载中…</p>
  </div>
</template>

<script setup>
import { computed, watch } from 'vue'
import { useChart, U } from './useChart'

const props = defineProps({
  // flows: { nodes:[{name,kind,value}], links:[{source,target,value}], ... }
  flows: { type: Object, default: null },
})
const emit = defineEmits(['pick'])

const linkCount = computed(() => (props.flows?.links || []).length)

const NODE_COLOR = { genre: U.orange, decade: U.gold, tier: U.cyan }

const option = computed(() => ({
  backgroundColor: 'transparent',
  textStyle: { fontFamily: U.cn, color: U.text2, fontSize: 14 },
  tooltip: {
    trigger: 'item',
    backgroundColor: 'rgba(253,250,244,.97)', borderColor: 'rgba(139,69,19,.35)',
    textStyle: { color: U.text, fontSize: 15, fontFamily: U.cn },
    formatter: (p) => {
      if (p.dataType === 'edge') {
        return `${p.data.source} → ${p.data.target}<br/>${p.data.value} 部影片`
      }
      return `${p.name}<br/>${p.value != null ? `${p.value} 部` : ''}`
    },
  },
  series: [{
    type: 'sankey',
    left: 8, right: 96, top: 10, bottom: 8,
    nodeWidth: 12, nodeGap: 9,
    data: (props.flows?.nodes || []).map((n) => ({
      name: n.name,
      itemStyle: { color: NODE_COLOR[n.kind] || U.gold, borderWidth: 0 },
    })),
    links: (props.flows?.links || []).map((l) => ({
      source: l.source, target: l.target, value: l.value,
    })),
    // ⭐ 63 个节点全开标签会竖着叠成一列（用户反馈重叠）：
    // 默认全部隐藏，悬浮时才显示当前节点名；平时靠色带 + tooltip 读懂流向。
    label: {
      show: false,
      color: U.text, fontSize: 12.5,
      formatter: (p) => String(p.name).replace(/^(D-|G-|T-)/, ''),
    },
    emphasis: {
      focus: 'adjacency',
      label: { show: true, fontSize: 13, fontWeight: 'bold' },
    },
    lineStyle: { color: 'gradient', opacity: 0.42, curveness: 0.5 },
  }],
}))

const { el, set, chart } = useChart(() => option.value, {
  onUpdate(c) {
    c.off('click')
    c.on('click', (p) => {
      if (p.dataType === 'node') emit('pick', { name: p.name, value: p.value })
    })
  },
})
watch(option, (o) => set(o))
</script>

<style scoped>
.rfs { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.rfs__head { flex: none; display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.rfs__head-l { display: flex; align-items: center; gap: 8px; }
.rfs__head-bar { width: 3px; height: 13px; border-radius: 2px; background: linear-gradient(180deg, #A0522D, #9C7A47); }
.rfs__zh { font-size: 17px; font-weight: 800; color: #6B4E2E; letter-spacing: 1px; }
.rfs__en { font-family: var(--u-font-tech, 'Orbitron'), sans-serif; font-size: 13px; letter-spacing: 1.6px; color: #A69072; }
.rfs__hint { font-size: 14px; color: #8B7355; }
.rfs__chart { flex: 1 1 auto; min-height: 0; width: 100%; }
.rfs__empty { margin: auto; font-size: 15px; color: #8B7355; }
@media (max-width: 900px) { .rfs__hint { display: none; } }
</style>

<template>
  <!--
    类型 × 影人「谱系环」（用户开源清单里的 Zoomable Sunburst 效果）
    · 完全复用 Apache ECharts 官方 SunburstChart（已注册，零新增依赖）
    · 数据来自 /insights/knowledge-graph 的真实共现边：
      内圈 = 类型，外圈 = 与该类型同片出现最多的导演 / 演员，弧长 = 影片数
    · 悬停看真实部数，点击任一弧段 → 口碑页底部海报轨筛出对应的真片
  -->
  <AnalysisCard
    kicker="GENRE × PEOPLE / SUNBURST"
    title="从一种类型，找到常在一起的人"
    :note="note"
  >
    <div class="ks">
      <div class="ks__main">
        <div ref="chartEl" class="ks__chart" role="img" aria-label="类型与影人的谱系环图" />
        <ul class="ks__list">
          <li v-for="(p, i) in topPeople" :key="i">
            <button type="button" @click="emit('pick', { kind: p.kind, name: p.name })">
              <i :class="['ks__dot', `ks__dot--${p.kind}`]" />
              <span class="ks__name">{{ p.name }}</span>
              <span class="ks__genre">{{ p.genre }}</span>
              <b>{{ p.value }} 部</b>
            </button>
          </li>
        </ul>
      </div>
      <div class="ks__legend">
        <span><i class="ks__dot ks__dot--genre" />类型</span>
        <span><i class="ks__dot ks__dot--director" />导演</span>
        <span><i class="ks__dot ks__dot--actor" />演员</span>
        <span class="ks__hint">点任意一圈，下方只看相关真片</span>
      </div>
    </div>
  </AnalysisCard>
</template>

<script setup>
import { computed, watch } from 'vue'
import AnalysisCard from './AnalysisCard.vue'
import { useChart, U } from './useChart.js'

const props = defineProps({ knowledge: { type: Object, default: null } })
const emit = defineEmits(['pick'])

const COLOR = { genre: U.orange, director: U.cyan, actor: U.violet }

/* 只取真实共现边里最强的类型与影人，避免外圈碎片化 */
const tree = computed(() => {
  const k = props.knowledge
  if (!k?.nodes?.length || !k?.links?.length) return null
  const byId = new Map(k.nodes.map((n) => [n.id, n]))
  const genres = k.nodes
    .filter((n) => n.kind === 'genre')
    .sort((a, b) => (b.value || 0) - (a.value || 0))
    .slice(0, 9)
  const children = genres.map((g) => {
    const people = k.links
      .filter((l) => {
        const s = byId.get(l.source), t = byId.get(l.target)
        return (s?.id === g.id && (t?.kind === 'director' || t?.kind === 'actor')) ||
               (t?.id === g.id && (s?.kind === 'director' || s?.kind === 'actor'))
      })
      .map((l) => {
        const other = byId.get(l.source) === g ? byId.get(l.target) : byId.get(l.source)
        return { name: other.name, value: l.weight || 0, kind: other.kind, genre: g.name }
      })
      .sort((a, b) => b.value - a.value)
      .slice(0, 3)
    return { name: g.name, value: g.value || 0, kind: 'genre', children: people }
  }).filter((g) => g.children.length)
  if (!children.length) return null
  return { name: '电影', children }
})

/* 右侧可读清单：把最小的几段弧讲成大字，避免小图上看不清标签 */
const topPeople = computed(() => {
  const all = (tree.value?.children || []).flatMap((g) =>
    g.children.map((p) => ({ ...p, kind: p.kind })))
  const best = new Map()
  for (const p of all) {
    const old = best.get(p.name)
    if (!old || p.value > old.value) best.set(p.name, p)
  }
  return [...best.values()].sort((a, b) => b.value - a.value).slice(0, 6)
})

const note = computed(() => {
  const k = props.knowledge
  const top = (k?.links || [])
    .filter((l) => l.kind !== 'genre-genre')
    .sort((a, b) => (b.weight || 0) - (a.weight || 0))[0]
  if (!top) return '类型与影人的真实合作谱系'
  const byId = new Map((k?.nodes || []).map((n) => [n.id, n]))
  const s = byId.get(top.source), t = byId.get(top.target)
  const person = s?.kind === 'genre' ? t : s
  const genre = s?.kind === 'genre' ? s : t
  return `${person?.name || '影人'} 最常见的合作是「${genre?.name || '类型'}」：${top.weight} 部影片`
})

const option = computed(() => ({
  animationDuration: 900,
  animationDurationUpdate: 700,
  tooltip: {
    trigger: 'item',
    backgroundColor: 'rgba(42,31,20,.94)',
    borderColor: '#A0522D',
    textStyle: { color: '#FFF6E9', fontSize: 13 },
    formatter: (p) => {
      const d = p.data || {}
      if (d.kind === 'genre') return `${d.name}<br/>收录 ${d.value} 部影片`
      return `${d.name}<br/>与「${d.genre}」同片 ${d.value} 部`
    },
  },
  series: [{
    type: 'sunburst',
    center: ['50%', '52%'],
    radius: ['17%', '88%'],
    sort: null,
    data: tree.value ? [tree.value] : [],
    label: {
      minAngle: 9,
      fontSize: 14,
      fontWeight: 600,
      color: '#FFF8EC',
      formatter: (p) => (p.name.length > 6 ? p.name.slice(0, 5) + '…' : p.name),
    },
    itemStyle: { borderColor: '#FFF8EC', borderWidth: 1.6 },
    levels: [
      {},
      {
        r0: '17%', r: '45%',
        itemStyle: { borderWidth: 2.4 },
        label: { rotate: 'radial', fontSize: 16, fontWeight: 700, color: '#FFF6E9' },
      },
      {
        r0: '47%', r: '86%',
        label: { show: false },
      },
    ],
    emphasis: { focus: 'ancestor' },
  }],
}))

const { el: chartEl, set } = useChart(() => option.value, {
  onUpdate(chart) {
    chart.on('click', (p) => {
      const d = p.data || {}
      if (!d.kind || d.kind === 'genre') return
      emit('pick', { kind: d.kind, name: d.name })
    })
  },
})

watch(tree, () => set(option.value))
</script>

<style scoped>
.ks { height: 100%; min-height: 0; display: flex; flex-direction: column; }
.ks__main { flex: 1 1 auto; min-height: 0; display: grid; grid-template-columns: minmax(0, .92fr) minmax(0, 1.08fr); gap: 6px; }
.ks__chart { min-height: 0; width: 100%; }
.ks__list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; justify-content: center; gap: 3px; min-height: 0; }
.ks__list button {
  width: 100%; display: flex; align-items: center; gap: 6px;
  padding: 3px 7px; cursor: pointer; text-align: left;
  border: 1px solid rgba(139, 94, 28, .24); border-radius: 14px;
  background: rgba(255, 252, 244, .86); color: #4A3C2A; font-family: inherit;
  font-size: 13.5px; line-height: 1.2;
}
.ks__list button:hover { border-color: #A0522D; background: #FFF6DF; }
.ks__name { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 700; }
.ks__genre { flex: none; color: #8B7355; font-size: 12.5px; }
.ks__list b { flex: none; font-family: Georgia, serif; font-size: 13.5px; color: #9A3412; }
.ks__legend {
  flex: none; display: flex; align-items: center; gap: 15px;
  padding: 5px 2px 0; font-size: 13px; color: #6F5C44;
}
.ks__legend span { display: inline-flex; align-items: center; gap: 6px; }
.ks__dot { width: 9px; height: 9px; border-radius: 50%; display: inline-block; }
.ks__dot--genre { background: #A0522D; }
.ks__dot--director { background: #5B7A70; }
.ks__dot--actor { background: #85749A; }
.ks__hint { margin-left: auto; color: #9A8264; }
@media (max-width: 1100px) { .ks__hint { display: none; } }
</style>

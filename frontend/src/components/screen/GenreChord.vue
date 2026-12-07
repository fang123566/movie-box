<template>
  <!--
    类型 × 影人合作弦图（截图清单第 10 项 Chord Diagram，D3 官方开源实现）
    · 数据全部来自 /insights/knowledge-graph 的真实共现边（links: source/target/weight/kind）
    · 环上每一段 = 一个类型 / 导演 / 演员；弦带宽度 = 共同出演的影片数
    · 悬停任一弧段淡出无关弦并弹出真实数字，点击锁定/解锁（不出现 lift 等口径词）
  -->
  <AnalysisCard
    kicker="GENRE × PEOPLE / CHORD"
    title="谁和谁，总在同一部片里出现"
    :note="note"
    :tabs="tabs"
  >
    <template #default="{ tab }">
      <div class="gch" v-sketch="{ sel:'.gch__hint', stagger:0, maxDelay:0 }">
        <div ref="stage" class="gch__stage">
          <svg
            v-if="ready && shownChords.length"
            :viewBox="`0 0 ${size} ${size}`"
            class="gch__svg"
            role="img"
            aria-label="类型与导演演员的真实合作弦图"
          >
            <g :transform="`translate(${size / 2},${size / 2})`">
              <!-- 弦带：分组按当前 tab 过滤；悬停/锁定高亮 -->
              <path
                v-for="(c, i) in shownChords"
                :key="'c' + i"
                class="gch__ribbon"
                :d="ribbonPath(c)"
                :fill="ribbonColor(c)"
                :class="{ 'is-dim': dimChord(c), 'is-hot': hotChord(c) }"
                @mouseenter="onChord(c, $event)"
                @mousemove="moveTip($event)"
                @mouseleave="clearHover"
              />
              <!-- 环弧：类型/导演/演员三段色，按 value 定宽 -->
              <path
                v-for="(g, i) in model?.groups || []"
                :key="'g' + i"
                class="gch__arc"
                :d="arcPath(g)"
                :fill="groupColor(g)"
                :class="{ 'is-pick': picked === g.index, 'is-fade': picked !== null && picked !== g.index }"
                @mouseenter="onGroup(g, $event)"
                @mousemove="moveTip($event)"
                @mouseleave="clearHover"
                @click="togglePick(g.index)"
              />
              <!-- 环外标签：只画有名字的顶梁节点（避免密密麻麻） -->
              <text
                v-for="(l, i) in labels"
                :key="'l' + i"
                class="gch__label"
                :x="l.x"
                :y="l.y"
                :transform="`rotate(${l.rot}, ${l.x}, ${l.y})`"
                :text-anchor="l.anchor"
                :fill="groupColor(l.group)"
              >{{ l.text }}</text>
            </g>
          </svg>
          <div v-else class="gch__empty">图谱读取中…</div>

          <!-- 悬停信息卡：只讲真实数字，不讲口径 -->
          <div
            v-if="tip"
            class="gch__tip"
            :style="{ left: tip.x + 'px', top: tip.y + 'px' }"
          >{{ tip.text }}</div>
        </div>

        <div class="gch__legend">
          <span><i style="background:#A0522D" />类型</span>
          <span><i style="background:#5B7A70" />导演</span>
          <span><i style="background:#85749A" />演员</span>
          <span class="gch__hint">悬停看合作影片数 · 点击锁定</span>
        </div>
      </div>
    </template>
  </AnalysisCard>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { chord as d3chord, ribbon as d3ribbon } from 'd3-chord'
import { arc as d3arc } from 'd3-shape'
import AnalysisCard from './AnalysisCard.vue'

const props = defineProps({ knowledge: { type: Object, default: null } })

/* 弦图规模：类型 9 + 演员/导演各取共现最强的若干个，环上约 20 段，密而不乱 */
const MAX_PEOPLE = 11
const size = 460          // viewBox 边长（模板要用小写）
const RADIUS = 168
const THICK = 15

const COLOR = { genre: '#A0522D', director: '#5B7A70', actor: '#85749A' }
const tabs = [
  { key: 'all', label: '全部合作' },
  { key: 'director', label: '类型 × 导演' },
  { key: 'actor', label: '类型 × 演员' },
]
const active = ref('all')

const stage = ref(null)
const ready = ref(false)
const picked = ref(null)      // 锁定的环段 index
const hovered = ref(null)     // 悬停的环段/chord
const tip = ref(null)
let ro = null

/* ---------- 由真实共现边构造方阵 ---------- */
const model = computed(() => {
  const k = props.knowledge
  if (!k?.nodes?.length || !k?.links?.length) return null
  const byId = new Map(k.nodes.map((n) => [n.id, n]))
  // 只保留指向真实节点、且是「类型 ↔ 影人」的边（导演/演员维度），类型↔类型边另不进弦图矩阵
  const links = k.links.filter((l) => {
    const s = byId.get(l.source), t = byId.get(l.target)
    if (!s || !t) return false
    return s.kind !== t.kind && (s.kind === 'genre' || t.kind === 'genre')
  })
  if (!links.length) return null

  // 每个影人取最强共现，按 kind 取前 MAX_PEOPLE 个
  const personScore = new Map()
  for (const l of links) {
    const p = byId.get(l.source).kind === 'genre' ? l.target : l.source
    personScore.set(p, Math.max(personScore.get(p) || 0, l.weight || 0))
  }
  const pickPeople = (kind) =>
    [...personScore.entries()]
      .filter(([id]) => byId.get(id)?.kind === kind)
      .sort((a, b) => b[1] - a[1])
      .slice(0, MAX_PEOPLE)
      .map(([id]) => byId.get(id))

  const nodes = [
    ...k.nodes.filter((n) => n.kind === 'genre'),
    ...pickPeople('director'),
    ...pickPeople('actor'),
  ]
  const index = new Map(nodes.map((n, i) => [n.id, i]))
  const n = nodes.length
  if (n < 3) return null
  // 对称矩阵：共现影片数；d3.chord 会把 diagonal 当自环，这里置 0
  const matrix = Array.from({ length: n }, () => new Array(n).fill(0))
  for (const l of links) {
    const i = index.get(l.source), j = index.get(l.target)
    if (i === undefined || j === undefined || i === j) continue
    matrix[i][j] = Math.max(matrix[i][j], l.weight || 0)
    matrix[j][i] = matrix[i][j]
  }
  const layout = d3chord().padAngle(0.045).sortSubgroups((a, b) => b - a)(matrix)
  return { nodes, matrix, groups: layout.groups, chords: layout }
})

const groupOf = (i) => model.value?.nodes[i]
const groupColor = (g) => COLOR[groupOf(g.index)?.kind] || '#8B7355'

/* 当前 tab 下展示的弦 */
const shownChords = computed(() => {
  const m = model.value
  if (!m) return []
  return m.chords.filter((c) => {
    const s = groupOf(c.source.index), t = groupOf(c.target.index)
    if (!s || !t) return false
    if (active.value === 'all') return true
    return s.kind === 'genre' && t.kind === active.value ||
           t.kind === 'genre' && s.kind === active.value
  })
})

/* 结论先行：把最强共现讲成一句人话 */
const note = computed(() => {
  const k = props.knowledge
  const top = (k?.links || []).filter((l) => l.kind !== 'genre-genre')
    .sort((a, b) => b.weight - a.weight)[0]
  if (!top) return '类型与影人的合作图谱'
  const byId = new Map((k?.nodes || []).map((n) => [n.id, n]))
  const g = byId.get(top.source)?.kind === 'genre' ? byId.get(top.source) : byId.get(top.target)
  const p = byId.get(top.source)?.kind === 'genre' ? byId.get(top.target) : byId.get(top.source)
  return `${p?.name || '影人'} 与「${g?.name || '类型'}」合作最多：${top.weight} 部影片`
})

/* ---------- D3 路径 ---------- */
const arcGen = d3arc().innerRadius(RADIUS).outerRadius(RADIUS + THICK)
  .startAngle((d) => d.startAngle).endAngle((d) => d.endAngle)
const ribbonGen = d3ribbon().radius(RADIUS - 1)

function arcPath(g) { return arcGen(g) || '' }
function ribbonPath(c) { return ribbonGen(c) || '' }
function ribbonColor(c) {
  const s = groupOf(c.source.index)
  const t = groupOf(c.target.index)
  const color = (s?.kind === 'genre' ? t : s)?.kind === 'director' ? '#5B7A70' : '#85749A'
  return color
}

function dimChord(c) {
  const focus = picked.value !== null ? picked.value : hovered.value?.index
  if (focus === null || focus === undefined) return false
  return c.source.index !== focus && c.target.index !== focus
}
function hotChord(c) {
  const focus = picked.value !== null ? picked.value : hovered.value?.index
  return focus !== null && focus !== undefined && (c.source.index === focus || c.target.index === focus)
}

/* 环外标签：取每段宽 > 0.09 弧度的节点，名字太长截断
   坑：d3 弦图角度 0 在正上方、顺时针增大。旧写法按「>180°」翻转，
   把左上半圈（180°~270°）的文字转成 90°~180° 倒着读。
   正确做法：只在左半圈（90°~270°）翻 180°，让所有文字保持在 -90°~90° 可读区。 */
const labels = computed(() => {
  const m = model.value
  if (!m) return []
  const out = []
  m.groups.forEach((g) => {
    const span = g.endAngle - g.startAngle
    if (span < 0.09) return
    const node = m.nodes[g.index]
    if (!node) return
    const mid = (g.startAngle + g.endAngle) / 2
    const theta = ((mid * 180 / Math.PI) % 360 + 360) % 360 // d3 角度：0 正上、顺时针
    const flip = theta > 90 && theta <= 270               // 左半圈才翻转，避免倒字
    const a = mid - Math.PI / 2
    const r = RADIUS + THICK + 12
    const x = Math.cos(a) * r
    const y = Math.sin(a) * r
    out.push({
      x, y, group: g,
      rot: flip ? theta - 180 : theta,
      anchor: flip ? 'end' : 'start',
      text: node.name.length > 10 ? node.name.slice(0, 9) + '…' : node.name,
    })
  })
  return out
})

/* ---------- 交互 ---------- */
function onGroup(g, e) {
  hovered.value = { index: g.index, kind: 'group' }
  const node = groupOf(g.index)
  const rels = (props.knowledge?.links || [])
    .filter((l) => l.source === node.id || l.target === node.id)
    .filter((l) => l.kind !== 'genre-genre')
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 3)
  const byId = new Map((props.knowledge?.nodes || []).map((n) => [n.id, n]))
  const lines = rels.map((l) => {
    const otherId = l.source === node.id ? l.target : l.source
    return `· ${byId.get(otherId)?.name || ''} ${l.weight} 部`
  })
  tip.value = {
    x: relPos(e).x, y: relPos(e).y,
    text: `${node.name} · 共 ${node.value || 0} 部\n${lines.join('\n') || '—'}`,
  }
}
function onChord(c, e) {
  const s = groupOf(c.source.index), t = groupOf(c.target.index)
  const w = c.source.value
  tip.value = {
    x: relPos(e).x, y: relPos(e).y,
    text: `${s.name} × ${t.name}\n共同出演 ${w} 部影片`,
  }
  hovered.value = { index: null }
}
function moveTip(e) {
  if (!tip.value) return
  const p = relPos(e)
  tip.value = { ...tip.value, x: p.x, y: p.y }
}
function relPos(e) {
  const r = stage.value?.getBoundingClientRect()
  return r ? { x: e.clientX - r.left + 12, y: e.clientY - r.top + 12 } : { x: 12, y: 12 }
}
function clearHover() { hovered.value = null; tip.value = null }
function togglePick(i) { picked.value = picked.value === i ? null : i }

function onResize() {
  if (!stage.value || !model.value) return
  ready.value = true
}
onMounted(() => {
  ro = new ResizeObserver(onResize)
  if (stage.value) ro.observe(stage.value)
  onResize()
})
onBeforeUnmount(() => ro?.disconnect())
watch(() => props.knowledge, () => { ready.value = false; nextTickReady() })
function nextTickReady() { Promise.resolve().then(onResize) }
</script>

<style scoped>
.gch { position: relative; height: 100%; min-height: 0; display: flex; flex-direction: column; }
.gch__stage { position: relative; flex: 1 1 0; min-height: 0; display: grid; place-items: center; overflow: hidden; }
/* viewBox 固定 460 正方形，取容器短边等比缩放居中，避免被 flex 拉成宽扁导致图形跑偏 */
.gch__svg { width: 100%; height: 100%; max-width: min(100%, 68vh); max-height: 100%; overflow: visible; }
.gch__empty { font-size: 15px; color: #8B7355; }
.gch__ribbon { fill-opacity: 0.5; stroke: rgba(74,60,44,.22); stroke-width: .5; transition: fill-opacity .2s; cursor: pointer; }
.gch__ribbon.is-dim { fill-opacity: 0.07; }
.gch__ribbon.is-hot { fill-opacity: 0.82; stroke: #4A3C2C; stroke-width: .8; }
.gch__arc { stroke: #FFFCF4; stroke-width: 1; cursor: pointer; transition: opacity .2s; }
.gch__arc.is-pick { stroke: #2A1F14; stroke-width: 2; }
.gch__arc.is-fade { opacity: .34; }
.gch__label { font-size: 15px; font-family: 'Kaiti SC', KaiTi, Georgia, serif; font-weight: 700; pointer-events: none; }
.gch__tip {
  position: absolute; z-index: 5; pointer-events: none; white-space: pre-line;
  max-width: 260px; padding: 8px 12px; font-size: 14px; line-height: 1.55;
  color: #FFF6E9; background: rgba(42, 31, 20, .94); border: 1px solid #A0522D;
  border-radius: 3px 9px 3px 9px; box-shadow: 0 6px 18px rgba(0,0,0,.2);
}
.gch__legend { flex: none; display: flex; align-items: center; gap: 16px; padding: 6px 0 0; font-size: 13.5px; color: #6F5C44; }
.gch__legend span { display: inline-flex; align-items: center; gap: 5px; }
.gch__legend i { width: 8px; height: 8px; border-radius: 50%; }
.gch__hint { margin-left: auto; color: #9A8264; }
@media (max-width: 900px) { .gch__hint { display: none; } }
</style>

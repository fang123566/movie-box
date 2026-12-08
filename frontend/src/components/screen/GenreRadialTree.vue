<template>
  <!--
    类型关系 · 环形谱系树（用户开源清单里的 Radial Tidy Tree）
    · 用 D3 hierarchy + tree 布局，把 /insights/knowledge-graph 的真关系铺成环形树：
      树心 → 类型 → 与该类型同片最多的导演/演员；圆圈大小=真片数，枝长=层级。
    · 悬停看真数字，点节点锁定说明；可缩放、旋转，不依赖 mock。
  -->
  <div class="grt" :class="{ 'is-dark': dark }">
    <div class="grt__head">
      <div class="grt__tools" role="group" aria-label="谱系树操作">
        <button type="button" aria-label="缩小" @click="zoomOut">−</button>
        <button type="button" aria-label="放大" @click="zoomIn">＋</button>
        <button type="button" @click="spin">旋转 45°</button>
      </div>
    </div>

    <div class="grt__stage">
      <svg v-if="root" viewBox="0 0 820 820" class="grt__svg" role="img" aria-label="类型与影人环形谱系树">
        <g :transform="`translate(410,410) rotate(${rotate}) scale(${zoom})`">
          <path
            v-for="(l, i) in links"
            :key="'l' + i"
            class="grt__link"
            :class="{ 'is-hot': isOnPath(l.target) }"
            :d="linkPath(l)"
          />
          <g
            v-for="n in nodes"
            :key="n.data.id || n.data.name"
            class="grt__node"
            :class="[`is-${n.data.kind}`, { 'is-active': active === n.data.id, 'is-dim': active && !isOnPath(n) }]"
            :transform="nodeTransform(n)"
            @mouseenter="active = n.data.id"
            @mouseleave="active = null"
            @click="active = n.data.id"
          >
            <circle :r="radiusOf(n)" :fill="colorOf(n.data.kind)" />
            <title>{{ nodeTitle(n) }}</title>
            <text
              v-if="showLabel(n)"
              class="grt__label"
              :transform="labelTransform(n)"
              :text-anchor="labelAnchor(n)"
              :fill="colorOf(n.data.kind)"
            >{{ labelText(n) }}</text>
          </g>
        </g>
      </svg>
      <p v-else class="grt__empty">图谱读取中…</p>
    </div>

    <div class="grt__detail">
      <span class="grt__detail-kind">{{ detail.kind }}</span>
      <b>{{ detail.name }}</b>
      <span class="grt__detail-num">{{ detail.value }}</span>
      <span class="grt__detail-note">{{ detail.note }}</span>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { hierarchy, tree } from 'd3-hierarchy'
import { linkRadial } from 'd3-shape'

const props = defineProps({
  knowledge: { type: Object, default: null },
  dark: { type: Boolean, default: false },
})

const SIZE = 720
// viewBox 用 820×820（中心 410），比原来的 720 多留 50px 边距给外圈标签：
// 标签最远 = R + 10(偏移) + ~100(7个字) = 268+110 = 378 < 410，既不被裁又保持大树。
const R = 268
const COLOR = { root: '#8B7355', genre: '#A0522D', director: '#5B7A70', actor: '#85749A' }
const zoom = ref(1)
const rotate = ref(0)
const active = ref(null)

function zoomIn() { zoom.value = Math.min(1.65, +(zoom.value + 0.12).toFixed(2)) }
function zoomOut() { zoom.value = Math.max(0.72, +(zoom.value - 0.12).toFixed(2)) }
function spin() { rotate.value = (rotate.value + 45) % 360 }

/* 真数据：每个类型取与它同片最多的 3 位导演/演员 */
const root = computed(() => {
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
        return { id: other.id, name: other.name, kind: other.kind, value: l.weight || 0, genre: g.name }
      })
      .sort((a, b) => b.value - a.value)
      .slice(0, 3)
    return { id: g.id, name: g.name, kind: 'genre', value: g.value || 0, children: people }
  }).filter((g) => g.children.length)
  if (!children.length) return null
  const h = hierarchy({ id: 'root', name: '电影', kind: 'root', children })
  return tree().size([2 * Math.PI, R])(h)
})
const nodes = computed(() => root.value?.descendants() || [])
const links = computed(() => root.value?.links() || [])

const radial = linkRadial().angle((d) => d.x).radius((d) => d.y)
function linkPath(l) { return radial(l) || '' }
function nodeTransform(n) {
  const a = n.x * 180 / Math.PI - 90
  return `rotate(${a}) translate(${n.y},0)`
}
function radiusOf(n) {
  if (n.depth === 0) return 10
  if (n.depth === 1) return Math.max(5, Math.min(10, Math.sqrt(n.data.value || 1) / 2))
  return Math.max(3.5, Math.min(7, Math.sqrt(n.data.value || 1) * 1.6))
}
function colorOf(kind) { return COLOR[kind] || '#8B7355' }
function showLabel(n) { return n.depth === 0 || n.depth === 1 || (n.depth === 2 && n.data.value >= 6) }
function labelText(n) { const s = String(n.data.name || ''); return s.length > 7 ? s.slice(0, 6) + '…' : s }
function labelAngle(n) { return n.x * 180 / Math.PI - 90 }
function labelTransform(n) {
  const a = labelAngle(n)
  const flip = a > 90 && a < 270
  return `rotate(${flip ? a + 180 : a}) translate(${n.depth === 1 ? 13 : 10},0)`
}
function labelAnchor(n) { return labelAngle(n) > 90 && labelAngle(n) < 270 ? 'end' : 'start' }
function nodeTitle(n) {
  if (n.depth === 0) return '电影 · 全部真实类型'
  if (n.depth === 1) return `${n.data.name} · 收录 ${n.data.value} 部影片`
  return `${n.data.name} · 与「${n.data.genre}」同片 ${n.data.value} 部`
}
function isOnPath(n) {
  if (!active.value) return false
  let cur = n
  while (cur) {
    if (cur.data?.id === active.value) return true
    cur = cur.parent
  }
  return false
}

/* 结论先行：最强的一条类型关系 + 当前选中节点 */
const detail = computed(() => {
  const found = nodes.value.find((n) => n.data.id === active.value)
  if (found) {
    if (found.depth === 1) {
      const top = [...found.children].sort((a, b) => b.data.value - a.data.value)[0]
      return {
        kind: '类型', name: found.data.name, value: `${found.data.value} 部影片`,
        note: top ? `常一起出现：${top.data.name} ${top.data.value} 部` : '',
      }
    }
    if (found.depth === 2) {
      return {
        kind: found.data.kind === 'director' ? '导演' : '演员', name: found.data.name,
        value: `${found.data.value} 部`, note: `与「${found.data.genre}」同片`,
      }
    }
    return { kind: '全库', name: '电影', value: `${props.knowledge?.total_movies || 0} 部`, note: '点任一圈层看真实合作' }
  }
  const top = (props.knowledge?.links || [])
    .filter((l) => l.kind === 'genre-genre')
    .sort((a, b) => (b.weight || 0) - (a.weight || 0))[0]
  const byId = new Map((props.knowledge?.nodes || []).map((n) => [n.id, n]))
  if (!top) return { kind: '全库', name: '电影', value: `${props.knowledge?.total_movies || 0} 部`, note: '点任一圈层看真实合作' }
  return {
    kind: '常见搭档', name: `${byId.get(top.source)?.name || ''} × ${byId.get(top.target)?.name || ''}`,
    value: `${top.weight} 部`, note: '两种类型一起出现的真片数',
  }
})
</script>

<style scoped>
.grt { height: 100%; min-height: 0; display: flex; flex-direction: column; }
.grt__head { flex: none; display: flex; align-items: center; justify-content: flex-end; gap: 12px; }
.grt__kicker { margin: 0; font-size: 12px; letter-spacing: 1.6px; color: #8B7355; font-weight: 700; }
.grt__head h4 { margin: 2px 0 0; font-family: 'Kaiti SC', KaiTi, serif; font-size: 20px; color: #3A2E20; }
.grt__tools { display: flex; gap: 5px; }
.grt__tools button {
  padding: 4px 10px; cursor: pointer; border-radius: 16px;
  border: 1px solid rgba(139,94,28,.48); background: rgba(255,252,244,.9);
  color: #6B4A22; font-family: inherit; font-size: 13px; font-weight: 700;
}
.grt__tools button:hover { background: #FFF2D8; }
.grt__stage { flex: 1 1 auto; min-height: 0; display: grid; place-items: center; overflow: hidden; }
/* 树必须完整落在 canvas 内：尺寸严格跟随 stage，不再用 62vh 把它撑出容器
   （关系网 canvas 实测仅 ~288px 高，62vh≈608px 会让标签飞到标题区被裁）。 */
.grt__svg { width: 100%; height: 100%; max-width: 100%; max-height: 100%; overflow: hidden; aspect-ratio: 1 / 1; }
.grt__link { fill: none; stroke: rgba(139,107,71,.36); stroke-width: 1.4; transition: stroke .2s, stroke-width .2s; }
.grt__link.is-hot { stroke: #A0522D; stroke-width: 2.6; }
.grt__node { cursor: pointer; transition: opacity .2s; }
.grt__node circle { stroke: #FFF8EC; stroke-width: 1.4; }
.grt__node.is-dim { opacity: .32; }
.grt__node.is-active circle { stroke: #2A1F14; stroke-width: 2.4; }
.grt__label { font-size: 14px; font-weight: 700; paint-order: stroke; stroke: #FFF8EC; stroke-width: 3px; stroke-linejoin: round; }
.grt__empty { font-size: 14px; color: #8B7355; }
.grt__detail {
  flex: none; display: flex; align-items: baseline; gap: 9px; flex-wrap: wrap;
  padding-top: 6px; border-top: 1px solid rgba(139,107,71,.2);
  font-size: 13.5px; color: #6F5C44;
}
.grt__detail-kind { color: #9A8264; }
.grt__detail b { font-family: 'Kaiti SC', KaiTi, serif; font-size: 17px; color: #4A3C2A; }
.grt__detail-num { font-family: Georgia, serif; font-size: 17px; font-weight: 700; color: #9A3412; }
.grt__detail-note { margin-left: auto; color: #8B7355; }

/* 星图展厅是深蓝衬底，切深底配色（与暗色 HUD 同源） */
.grt.is-dark .grt__kicker { color: #E8B65A; }
.grt.is-dark .grt__head h4 { color: #FFF6E9; }
.grt.is-dark .grt__tools button { background: rgba(14, 22, 40, .82); border-color: rgba(232, 182, 90, .5); color: #F3E2C0; }
.grt.is-dark .grt__tools button:hover { background: rgba(232, 182, 90, .2); }
.grt.is-dark .grt__link { stroke: rgba(232, 182, 90, .38); }
.grt.is-dark .grt__link.is-hot { stroke: #F0B35B; }
.grt.is-dark .grt__node circle { stroke: #0E1628; }
.grt.is-dark .grt__node.is-active circle { stroke: #FFF6E9; }
.grt.is-dark .grt__label { fill: #FFF6E9; stroke: rgba(8, 14, 28, .92); }
.grt.is-dark .grt__detail { border-top-color: rgba(232, 182, 90, .3); color: #D9CBB2; }
.grt.is-dark .grt__detail-kind, .grt.is-dark .grt__detail-note { color: #B49A70; }
.grt.is-dark .grt__detail b { color: #FFF6E9; }
.grt.is-dark .grt__detail-num { color: #F0B35B; }
</style>

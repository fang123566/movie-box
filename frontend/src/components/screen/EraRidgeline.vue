<template>
  <!--
    年代流向展厅 · 类型起伏山峦图（D3 手绘 SVG，Joyplot 作品级效果）
    ------------------------------------------------------------
    每条山脊 = 一个类型的真实影片数随年代的起伏曲线（/insights/matrix）。
    用 d3-shape 的 curveBasis 做平滑、d3-scale 做坐标映射，纯 SVG 手绘，
    不套图表模板 —— 对应参考图里 D3.js「创意自由度最高」的定制交互作品。
    悬停读年代真实部数，点击山脊联动年代剖面与胶片轨。
  -->
  <div class="er__wrap">
    <header class="er__head">
      <div class="er__title"><i />类型起伏 <em>D3.JOYPLOT</em></div>
      <button type="button" class="er__mode" :class="{ 'is-on': share }" @click="share = !share">
        {{ share ? '看份额' : '看数量' }}
      </button>
    </header>
    <svg ref="svg" class="er__svg" role="img" aria-label="各类型影片数随年代起伏的山峦图" />
    <footer class="er__foot">
      <span>山越高＝该年代这类真片越多</span>
      <span>{{ pickText }}</span>
    </footer>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { area, curveBasis } from 'd3-shape'
import { scaleLinear } from 'd3-scale'

const props = defineProps({ matrix: { type: Object, default: null } })
const emit = defineEmits(['pick'])

const svg = ref(null)
const share = ref(false)
const picked = ref(null)
let ro = null

const decades = computed(() => (props.matrix?.decades || []).filter((d) => {
  const n = (props.matrix?.rows || []).reduce((s, r) =>
    s + ((r.cells || []).find((c) => c.decade === d)?.movies || 0), 0)
  return n >= 10
}))
const rows = computed(() => [...(props.matrix?.rows || [])]
  .sort((a, b) => (b.total || 0) - (a.total || 0)).slice(0, 7))

/* 每个年代的总片数（份额模式用来归一化） */
const totals = computed(() => decades.value.map((d) => (props.matrix?.rows || [])
  .reduce((s, r) => s + ((r.cells || []).find((c) => c.decade === d)?.movies || 0), 0)))

const pickText = computed(() => picked.value
  ? `${picked.value.decade}s · ${picked.value.genre} ${picked.value.n} 部`
  : '点山脊联动胶片')

function draw() {
  const el = svg.value
  if (!el || !decades.value.length) return
  const W = el.clientWidth || 320
  const H = el.clientHeight || 220
  const padL = 6, padR = 6, padT = 12, padB = 20
  const band = (H - padT - padB) / rows.value.length

  const x = scaleLinear().domain([0, decades.value.length - 1]).range([padL, W - padR])
  /* Joyplot 标准做法：每条山脊按自身峰值归一化，各条都有独立起伏；
     看数量仍用真实值定峰高比例，看份额则按该年代总量归一化。 */
  const valuesOf = (r) => decades.value.map((d, i) => {
    const c = (r.cells || []).find((x2) => x2.decade === d)
    const n = c?.movies || 0
    return share.value ? n / Math.max(1, totals.value[i]) : n
  })
  const y = scaleLinear().domain([0, 1]).range([0, band * 1.35])

  const gen = area()
    .x((_, i) => x(i))
    .y0(0)
    .y1((v) => y(v))
    .curve(curveBasis)

  const NS = 'http://www.w3.org/2000/svg'
  el.setAttribute('viewBox', `0 0 ${W} ${H}`)
  el.innerHTML = ''

  const palette = ['#A0522D', '#5B7A70', '#6C839B', '#85749A', '#9C7A47', '#B07A6B', '#7E8C63']

  rows.value.forEach((r, ri) => {
    const raw = valuesOf(r)
    const peak = Math.max(1, ...raw)
    const vals = raw.map((v) => v / peak)   // 自身峰值归一化 → 每条都有起伏
    const baseY = padT + ri * band
    const g = document.createElementNS(NS, 'g')
    g.setAttribute('transform', `translate(0,${baseY + band * 0.92})`)
    g.style.cursor = 'pointer'

    const path = document.createElementNS(NS, 'path')
    path.setAttribute('d', gen(vals))
    path.setAttribute('fill', palette[ri % palette.length])
    path.setAttribute('fill-opacity', '0.86')
    path.setAttribute('stroke', palette[ri % palette.length])
    path.setAttribute('stroke-opacity', '0.95')
    path.setAttribute('stroke-width', '1')
    g.appendChild(path)

    /* 山脊上的类型名（左端起点，奶油底描边保证可读） */
    const label = document.createElementNS(NS, 'text')
    label.setAttribute('x', String(padL + 2))
    label.setAttribute('y', String(-band * 0.28))
    label.setAttribute('font-size', '11.5')
    label.setAttribute('font-weight', '700')
    label.setAttribute('fill', '#3E2E1E')
    label.setAttribute('paint-order', 'stroke')
    label.setAttribute('stroke', '#FFF9EC')
    label.setAttribute('stroke-width', '3')
    label.textContent = r.genre
    g.appendChild(label)

    /* 悬停：逐年代读数 */
    decades.value.forEach((d, di) => {
      const hit = document.createElementNS(NS, 'rect')
      hit.setAttribute('x', String(x(di) - (W / decades.value.length) / 2))
      hit.setAttribute('y', String(-band * 1.3))
      hit.setAttribute('width', String(W / decades.value.length))
      hit.setAttribute('height', String(band * 1.3))
      hit.setAttribute('fill', 'transparent')
      hit.addEventListener('mouseenter', () => {
        path.setAttribute('fill-opacity', '1')
        const n = (r.cells || []).find((x2) => x2.decade === d)?.movies || 0
        picked.value = { decade: d, genre: r.genre, n }
      })
      hit.addEventListener('mouseleave', () => path.setAttribute('fill-opacity', '0.86'))
      hit.addEventListener('click', () => emit('pick', { decade: d, genre: r.genre }))
      g.appendChild(hit)
    })
    el.appendChild(g)
  })

  /* 底部年代刻度 */
  decades.value.forEach((d, i) => {
    const t = document.createElementNS(NS, 'text')
    t.setAttribute('x', String(x(i)))
    t.setAttribute('y', String(H - 4))
    t.setAttribute('text-anchor', 'middle')
    t.setAttribute('font-size', '10')
    t.setAttribute('font-family', 'Georgia, serif')
    t.setAttribute('fill', '#8C7A62')
    t.textContent = `${d}s`
    el.appendChild(t)
  })
}

onMounted(() => {
  draw()
  ro = new ResizeObserver(draw)
  if (svg.value) ro.observe(svg.value)
})
watch(() => [props.matrix, share.value], draw, { deep: false })
onBeforeUnmount(() => { if (ro) ro.disconnect() })
</script>

<style scoped>
.er__wrap { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.er__head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px; }
.er__title { display: flex; align-items: center; gap: 7px; font-size: 14.5px; font-weight: 800; color: #4A3622; }
.er__title i { width: 7px; height: 7px; border-radius: 50%; background: #A0522D; }
.er__title em { font-family: var(--u-font-tech, 'Orbitron'), sans-serif; font-size: 11px; letter-spacing: 1px; color: #A69072; font-style: normal; }
.er__mode { cursor: pointer; border: 1px solid rgba(139, 115, 85, .4); background: rgba(255, 252, 244, .8); color: #8B7355; border-radius: 999px; font-size: 12.5px; padding: 3px 11px; }
.er__mode.is-on { background: #A0522D; color: #FFF6E6; border-color: #A0522D; }
.er__svg { flex: 1 1 auto; min-height: 0; width: 100%; display: block; }
.er__foot { display: flex; justify-content: space-between; gap: 8px; font-size: 12px; color: #9A8264; padding-top: 3px; }
.er__foot span:last-child { color: #8B4513; font-family: Georgia, 'Songti SC', serif; }
</style>

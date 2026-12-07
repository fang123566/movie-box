<template>
  <!--
    全球版图：基于开源 globe.gl（MIT，Three.js 封装）。
    球面用 NASA Blue Marble 本地贴图，国界来自 Natural Earth / world-atlas，
    光柱=真实拍摄地，弧线=真实合拍共现，数字全部来自 /insights/globe。
  -->
  <div class="cg__wrap" @mousemove="onMouseMove">
    <div ref="host" class="cg__host"></div>
    <div v-if="countries.length" class="cg__controls" aria-label="地球控制">
      <button type="button" class="cg__ctl" :aria-pressed="!rotating" @click="toggleRotate">
        <span aria-hidden="true">{{ rotating ? 'Ⅱ' : '▶' }}</span>{{ rotating ? '暂停旋转' : '继续旋转' }}
      </button>
      <button type="button" class="cg__ctl" :aria-pressed="arcsOn" @click="toggleArcs">
        <span aria-hidden="true">⌁</span>{{ arcsOn ? '隐藏弧线' : '显示弧线' }}
      </button>
      <button type="button" class="cg__ctl" @click="resetView"><span aria-hidden="true">◎</span>重置视角</button>
    </div>
    <div v-show="tip.on" class="cg__tip" :style="{ left: tip.x + 'px', top: tip.y + 'px' }">
      <div class="cg__tip-head">
        <span class="cg__tip-flag" aria-hidden="true">{{ tip.flag }}</span>
        <span class="cg__tip-title"><b>{{ tip.name }}</b><small>{{ tip.kind === 'place' ? '真实拍摄地' : '合拍出品地' }}</small></span>
      </div>
      <div class="cg__tip-row"><span>收录影片</span><b>{{ tip.count }} 部</b></div>
      <div v-if="tip.kind !== 'place'" class="cg__tip-row"><span>平均评分</span><b>{{ tip.rating }} 分</b></div>
      <div v-if="tip.kind !== 'place'" class="cg__tip-row"><span>真实票数</span><b>{{ tip.votes }}</b></div>
      <div v-if="tip.kind === 'place'" class="cg__tip-row"><span>所在位置</span><b>{{ tip.coord }}</b></div>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import * as THREE from 'three'
import Globe from 'globe.gl'
import { feature } from 'topojson-client'
import worldTopo from 'world-atlas/countries-110m.json'
import earthTexture from '../../assets/earth-blue-marble.jpg'
import { countryByEn, geoOf, tierColor, fmtVotes } from './countryGeo'

const props = defineProps({
  globe: { type: Object, default: null },
})

const host = ref(null)
const rotating = ref(true)
const arcsOn = ref(true)
const tip = reactive({ on: false, x: 0, y: 0, name: '', count: 0, rating: '—', votes: '—', flag: '🎬', kind: '', coord: '' })

/* 世界边界：Natural Earth 110m，177 个国家多边形，离线打包不依赖 CDN */
const WORLD = feature(worldTopo, worldTopo.objects.countries).features

const countries = computed(() => props.globe?.countries || [])
const locations = computed(() => props.globe?.locations || [])
const arcs = computed(() => props.globe?.arcs || [])

const countryByName = new Map() // 中文名 → 统计（每次数据到达刷新）
const CAP_COLORS = {
  hi: 'rgba(249, 201, 123, 0.62)',
  mid: 'rgba(148, 226, 213, 0.52)',
  low: 'rgba(137, 220, 235, 0.42)',
}

function statOf(poly) {
  const zh = countryByEn(poly?.properties?.name)
  return zh ? countryByName.get(zh) : null
}
function capOf(poly) {
  const c = statOf(poly)
  if (!c) return 'rgba(0, 0, 0, 0)'
  return c.movies >= 50 ? CAP_COLORS.hi : c.movies >= 10 ? CAP_COLORS.mid : CAP_COLORS.low
}
function altitudeOf(poly) {
  const c = statOf(poly)
  return c ? 0.006 + Math.min(c.movies / 354, 1) * 0.035 : 0
}
function showTip() {
  if (!host.value) return
  const rect = host.value.getBoundingClientRect()
  const x = mouseX - rect.left + 18
  const y = mouseY - rect.top + 18
  tip.x = x > rect.width - 236 ? x - 258 : x
  tip.y = y > rect.height - 170 ? y - 188 : y
  tip.on = true
}

let g = null
let ro = null
let mouseX = 0
let mouseY = 0

function renderData() {
  if (!g) return
  countryByName.clear()
  for (const c of countries.value) countryByName.set(c.name, c)

  const places = locations.value.slice(0, 160)
  const links = arcs.value.slice(0, 16).map((a) => {
    const s = geoOf(a.source), t = geoOf(a.target)
    return s && t ? { ...a, sx: s.lon, sy: s.lat, tx: t.lon, ty: t.lat } : null
  }).filter(Boolean)

  g.polygonsData(WORLD)
    .polygonCapColor(capOf)
    .polygonAltitude(altitudeOf)
    .polygonSideColor(() => 'rgba(255, 255, 255, 0.05)')
    .polygonStrokeColor(() => 'rgba(246, 239, 227, 0.24)')

  g.pointsData(places)
    .pointLat('lat')
    .pointLng('lon')
    .pointAltitude((d) => 0.022 + Math.min((d.movies || 1) / 33, 1) * 0.13)
    .pointRadius((d) => 0.18 + Math.min((d.movies || 1) / 33, 1) * 0.42)
    .pointColor((d) => tierColor(d.movies))
    .pointsMerge(false)

  g.ringsData(places.slice(0, 44))
    .ringLat('lat')
    .ringLng('lon')
    .ringColor(() => (t) => `rgba(255, 226, 160, ${0.85 * (1 - t)})`)
    .ringMaxRadius((d) => 1.4 + Math.min((d.movies || 1) / 33, 1) * 2.2)
    .ringPropagationSpeed(1.4)
    .ringRepeatPeriod(1300)

  g.arcsData(arcsOn.value ? links : [])
    .arcStartLat('sy')
    .arcStartLng('sx')
    .arcEndLat('ty')
    .arcEndLng('tx')
    .arcColor((d) => ['rgba(255, 233, 184, 0.62)', 'rgba(148, 226, 213, 0.5)'])
    .arcAltitudeAutoScale(0.4)
    .arcStroke((d) => 0.2 + Math.min(d.weight / 74, 1) * 0.55)
    .arcDashLength(0.32)
    .arcDashGap(0.14)
    .arcDashInitialGap(() => Math.random() * 0.6)
    .arcDashAnimateTime(2600)

  /* 合拍国也用光点标出（香港等无独立国界的地区靠它显形） */
  g.labelsData(countries.value.filter((c) => geoOf(c.name)).slice(0, 12))
    .labelLat((d) => geoOf(d.name).lat)
    .labelLng((d) => geoOf(d.name).lon)
    .labelText((d) => d.name)
    .labelSize(0.55)
    .labelDotRadius(0.2)
    .labelColor(() => '#F6EFE3')
    .labelAltitude(0.03)
}

onMounted(() => {
  const el = host.value
  if (!el) return
  g = Globe({ animateIn: false, rendererConfig: { antialias: true, alpha: true } })(el)
  g.width(el.clientWidth || 900)
    .height(el.clientHeight || 620)
    .backgroundColor('rgba(0, 0, 0, 0)')
    .globeImageUrl(earthTexture)
    .showAtmosphere(true)
    .atmosphereColor('#F6D9A0')
    .atmosphereAltitude(0.17)
    .globeMaterial(new THREE.MeshPhongMaterial({
      color: 0xffffff,
      shininess: 6,
      specular: new THREE.Color(0x334455),
      transparent: true,
      opacity: 1,
    }))
    /* 双光源：主光模拟日照（暖白）、补光提亮背光面（冷蓝），球面立体又不死黑。
       globe.gl 的 .lights() 接收真正的 THREE.Light 实例，不能传对象字面量。 */
    .lights((() => {
      const ambient = new THREE.AmbientLight(0x9fb4d0, 1.5)
      const sun = new THREE.DirectionalLight(0xfff3d6, 2.2)
      sun.position.set(1, 0.6, 1)
      const fill = new THREE.DirectionalLight(0x6a86b8, 0.9)
      fill.position.set(-1, -0.3, -0.6)
      return [ambient, sun, fill]
    })())
    .onPointHover((d) => {
      if (!d) { tip.on = false; return }
      tip.kind = 'place'; tip.name = d.name; tip.flag = '📍'
      tip.count = d.movies
      tip.coord = `${Math.abs(d.lat).toFixed(1)}°${d.lat >= 0 ? 'N' : 'S'} ${Math.abs(d.lon).toFixed(1)}°${d.lon >= 0 ? 'E' : 'W'}`
      showTip()
    })
    .onPolygonHover((poly) => {
      if (!poly) { tip.on = false; return }
      const zh = countryByEn(poly.properties?.name)
      const c = zh && countryByName.get(zh)
      if (!c) { tip.on = false; return }
      tip.kind = 'country'; tip.name = zh; tip.flag = geoOf(zh)?.flag || '🎬'
      tip.count = c.movies
      tip.rating = c.avg_rating ?? '—'
      tip.votes = fmtVotes(c.avg_votes)
      showTip()
    })
    .onGlobeClick(() => { tip.on = false })

  const ctl = g.controls()
  ctl.autoRotate = true
  ctl.autoRotateSpeed = 0.42
  ctl.enableDamping = true
  ctl.dampingFactor = 0.08
  ctl.minDistance = 110
  ctl.maxDistance = 420
  ctl.enablePan = false
  g.pointOfView({ lat: 42, lng: -46, altitude: 2.6 }, 0)

  ro = new ResizeObserver(() => {
    if (!g || !el) return
    g.width(el.clientWidth || 900).height(el.clientHeight || 620)
  })
  ro.observe(el)
  renderData()
})

watch(() => props.globe, renderData)

onBeforeUnmount(() => {
  ro?.disconnect()
  if (g) {
    g.pauseAnimation()
    try { g.renderer().dispose() } catch { /* 容器已卸载 */ }
  }
  g = null
})

function onMouseMove(e) { mouseX = e.clientX; mouseY = e.clientY }
function toggleRotate() {
  rotating.value = !rotating.value
  if (g) g.controls().autoRotate = rotating.value
}
function toggleArcs() {
  arcsOn.value = !arcsOn.value
  renderData()
}
function resetView() {
  if (!g) return
  g.camera().position.set(0, 90, 320)
  const c = g.controls()
  c.target.set(0, 0, 0)
  c.update()
}
</script>

<style scoped>
.cg__wrap { position: absolute; inset: 0; }
/* globe.gl 初始化会清空挂载元素的子节点，画布必须独占 host，浮层作兄弟节点 */
.cg__host { position: absolute; inset: 0; }
.cg__host :deep(canvas) { display: block; cursor: grab; }
.cg__controls { position: absolute; left: 364px; bottom: 160px; z-index: 3; display: flex; gap: 8px; pointer-events: none; }
.cg__ctl {
  pointer-events: auto; display: inline-flex; align-items: center; gap: 7px;
  padding: 8px 14px; font-size: 13px; letter-spacing: .5px; color: #F6EFE3;
  background: rgba(9, 15, 30, .72); border: 1px solid rgba(232, 182, 90, .42);
  border-radius: 18px; backdrop-filter: blur(10px); cursor: pointer;
  transition: background .2s ease, border-color .2s ease, transform .2s ease;
}
.cg__ctl span { font-family: Georgia, serif; color: #E8B65A; font-size: 14px; }
.cg__ctl:hover { background: rgba(30, 42, 70, .88); border-color: rgba(232, 182, 90, .85); transform: translateY(-2px); }
.cg__ctl[aria-pressed="true"] { background: rgba(232, 182, 90, .2); border-color: rgba(232, 182, 90, .75); }
.cg__tip {
  position: absolute; z-index: 5; width: 218px; padding: 13px 15px; pointer-events: none;
  background: #FFFCF4; border: 1px solid rgba(139, 115, 85, .45); border-radius: 8px;
  box-shadow: 0 14px 38px rgba(4, 8, 20, .55); color: #2A1F14;
}
.cg__tip-head { display: flex; align-items: center; gap: 10px; padding-bottom: 9px; margin-bottom: 8px; border-bottom: 1px solid rgba(139, 115, 85, .25); }
.cg__tip-flag { font-size: 26px; line-height: 1; }
.cg__tip-title { display: flex; flex-direction: column; gap: 2px; }
.cg__tip-title b { font-family: Georgia, 'Songti SC', serif; font-size: 17px; }
.cg__tip-title small { font-size: 11px; letter-spacing: 1.5px; color: #9A8264; }
.cg__tip-row { display: flex; justify-content: space-between; gap: 8px; margin: 5px 0; font-size: 12.5px; color: #7D6B52; }
.cg__tip-row b { font-family: Georgia, serif; font-weight: 600; color: #8B4513; }
@media (max-width: 1180px) { .cg__controls { left: 300px; bottom: 124px; } }
@media (max-width: 900px) { .cg__controls { left: 22px; bottom: 132px; flex-wrap: wrap; } .cg__ctl { padding: 6px 10px; font-size: 12px; } }
</style>

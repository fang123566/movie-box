<template>
  <!--
    deck.gl 数据地球（开源 Apache-2.0，vis.gl 生态）。
    与 globe.gl 逼真卫星地球互补：这个 tab 用 deck.gl 官方 _GlobeView 把数据本身做成地球——
      ① 国界多边形按该国真实影片数上色
      ② 国家立体柱 ColumnLayer：柱高=真实出品影片数（/insights/globe）
      ③ 拍摄地光点 ScatterplotLayer + 合拍弧线 ArcLayer
    经纬度只做定位，所有数值来自真实接口，不造假。
    ⚠️ GlobeView 下单张 2D 卫星贴图无法球面化，逼真卫星地球请用「3D 地球」tab（globe.gl）。
  -->
  <div class="dg__wrap">
    <div class="dg__space" aria-hidden="true"></div>
    <div ref="host" class="dg__host"></div>
    <div class="dg__controls" aria-label="地球控制">
      <button type="button" class="dg__ctl" :aria-pressed="!rotating" @click="toggleRotate">
        <span aria-hidden="true">{{ rotating ? 'Ⅱ' : '▶' }}</span>{{ rotating ? '暂停旋转' : '继续旋转' }}
      </button>
      <button type="button" class="dg__ctl" :aria-pressed="arcsOn" @click="toggleArcs">
        <span aria-hidden="true">⌁</span>{{ arcsOn ? '隐藏弧线' : '显示弧线' }}
      </button>
      <button type="button" class="dg__ctl" @click="resetView"><span aria-hidden="true">◎</span>重置视角</button>
    </div>
    <div class="dg__hint">拖动旋转 · 滚轮缩放 · 悬停看真实数字</div>
  </div>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Deck, _GlobeView as GlobeView } from '@deck.gl/core'
import { ArcLayer, ColumnLayer, GeoJsonLayer, ScatterplotLayer } from '@deck.gl/layers'
import { feature } from 'topojson-client'
import worldTopo from 'world-atlas/countries-110m.json'
import { countryByEn, geoOf } from './countryGeo'

/* 世界边界：Natural Earth 110m 本地打包，177 国多边形，不依赖 CDN */
const WORLD = feature(worldTopo, worldTopo.objects.countries).features

const props = defineProps({ globe: { type: Object, default: null } })

const host = ref(null)
const rotating = ref(true)
const arcsOn = ref(true)
let deck = null
let timer = null
let longitude = 20
const START = { longitude: 20, latitude: 20, zoom: 1.35 }

/* 国家立体柱：真实出品影片数 → 柱高 */
function countryData() {
  return (props.globe?.countries || [])
    .map((c) => {
      const g = geoOf(c.name)
      return g ? { ...c, coord: [g.lon, g.lat] } : null
    }).filter(Boolean)
}

/* 合拍弧线：国家名映射经纬度，粗细=真实共现次数 */
function arcData() {
  if (!arcsOn.value) return []
  return (props.globe?.arcs || [])
    .map((a) => {
      const s = geoOf(a.source), t = geoOf(a.target)
      return s && t ? { ...a, from: [s.lon, s.lat], to: [t.lon, t.lat] } : null
    }).filter(Boolean)
}

function buildLayers() {
  const maxMovies = Math.max(1, ...countryData().map((c) => c.movies))
  const maxPlace = Math.max(1, ...(props.globe?.locations || []).map((l) => l.movies || 1))
  const statByName = new Map((props.globe?.countries || []).map((c) => [c.name, c]))

  return [
    /* ① 数据地球：本地国界多边形，按该国真实影片数上色（无卫星贴图——
       GlobeView 下单张 2D 贴图无法球面化，逼真卫星地球由 earth tab 的 globe.gl 提供） */
    new GeoJsonLayer({
      id: 'dg-land',
      data: WORLD,
      filled: true,
      stroked: true,
      getFillColor: (f) => {
        const zh = countryByEn(f?.properties?.name)
        const c = zh ? statByName.get(zh) : null
        if (!c) return [24, 34, 56, 220]
        const t = c.movies / maxMovies
        return [Math.round(48 + t * 150), Math.round(70 + t * 70), Math.round(96 + t * 20), 235]
      },
      getLineColor: [150, 180, 210, 120],
      lineWidthMinPixels: 0.5,
      pickable: false,
      updateTriggers: { getFillColor: [statByName, maxMovies] },
    }),
    /* ② 国家立体柱：真实出品影片数 → 柱高 */
    new ColumnLayer({
      id: 'dg-country',
      data: countryData(),
      disk: false,
      radius: 320000,
      extruded: true,
      getPosition: (d) => d.coord,
      getElevation: (d) => 20000 + (d.movies / maxMovies) * 900000,
      getFillColor: (d) => {
        const t = d.movies / maxMovies
        return [Math.round(168 + t * 32), Math.round(82 + t * 28), Math.round(45 + t * 20), 225]
      },
      getLineColor: [255, 244, 220, 90],
      lineWidthMinPixels: 0.5,
      pickable: true,
      updateTriggers: { getElevation: [maxMovies], getFillColor: [maxMovies] },
    }),
    new ScatterplotLayer({
      id: 'dg-place',
      data: (props.globe?.locations || []).slice(0, 160),
      radiusUnits: 'pixels',
      getPosition: (d) => [d.lon, d.lat],
      getRadius: (d) => 2.5 + Math.min((d.movies || 1) / maxPlace, 1) * 7,
      getFillColor: (d) => {
        const t = Math.min((d.movies || 1) / maxPlace, 1)
        return [Math.round(232 - t * 40), Math.round(182 + t * 40), Math.round(90 + t * 60), 235]
      },
      stroked: true,
      getLineColor: [255, 252, 240, 200],
      lineWidthMinPixels: 1,
      pickable: true,
      updateTriggers: { getRadius: [maxPlace], getFillColor: [maxPlace] },
    }),
    new ArcLayer({
      id: 'dg-arc',
      data: arcData(),
      getSourcePosition: (d) => d.from,
      getTargetPosition: (d) => d.to,
      getSourceColor: [255, 224, 160, 180],
      getTargetColor: [148, 214, 200, 170],
      getWidth: (d) => 0.8 + Math.min(d.weight / 74, 1) * 2.6,
      greatCircle: true,
      widthUnits: 'pixels',
      pickable: true,
    }),
  ]
}

function render() {
  if (deck) deck.setProps({ layers: buildLayers() })
}

function toggleRotate() { rotating.value = !rotating.value }
function toggleArcs() { arcsOn.value = !arcsOn.value; render() }
function resetView() {
  longitude = START.longitude
  if (deck) deck.setProps({ initialViewState: { ...START } })
}

function startSpin() {
  timer = setInterval(() => {
    if (!rotating.value || !deck) return
    longitude = (longitude + 0.25) % 360
    deck.setProps({ initialViewState: { ...START, longitude } })
  }, 60)
}

onMounted(() => {
  deck = new Deck({
    parent: host.value,
    views: [new GlobeView({ id: 'globe', controller: true })],
    initialViewState: { ...START },
    // 透明底：让底层星空渐变透出来，卫星贴图才是主角
    parameters: { clearColor: [0, 0, 0, 0] },
    layers: buildLayers(),
    getTooltip: ({ object, layer }) => {
      if (!object) return null
      if (layer?.id === 'dg-country') {
        return { text: `${object.name} · ${object.movies} 部出品 · 均分 ${object.avg_rating}`, style: tipStyle }
      }
      if (layer?.id === 'dg-place') {
        return { text: `${object.name} · ${object.movies} 部在此拍摄`, style: tipStyle }
      }
      if (layer?.id === 'dg-arc') {
        return { text: `${object.source} ⇄ ${object.target} · ${object.weight} 部合拍`, style: tipStyle }
      }
      return null
    },
  })
  startSpin()
})

const tipStyle = {
  background: 'rgba(38, 30, 20, .92)', color: '#FFF6E6', fontSize: '14px',
  padding: '8px 12px', borderRadius: '4px', border: '1px solid rgba(232,182,90,.5)',
}

watch(() => props.globe, render, { deep: false })

onBeforeUnmount(() => {
  if (timer) clearInterval(timer)
  if (deck) { deck.finalize(); deck = null }
})
</script>

<style scoped>
.dg__wrap { position: absolute; inset: 0; background: #080d18; }
/* 深空背景：径向渐变 + 程序化星点，纯 CSS 不依赖图片 */
.dg__space {
  position: absolute; inset: 0; z-index: 0;
  background:
    radial-gradient(1px 1px at 12% 22%, rgba(255,255,255,.7) 50%, transparent 51%),
    radial-gradient(1px 1px at 78% 14%, rgba(255,240,210,.6) 50%, transparent 51%),
    radial-gradient(1.5px 1.5px at 34% 68%, rgba(255,255,255,.5) 50%, transparent 51%),
    radial-gradient(1px 1px at 91% 55%, rgba(200,220,255,.6) 50%, transparent 51%),
    radial-gradient(1px 1px at 56% 88%, rgba(255,255,255,.45) 50%, transparent 51%),
    radial-gradient(2px 2px at 66% 38%, rgba(255,235,190,.5) 50%, transparent 51%),
    radial-gradient(circle at 50% 48%, #16233b 0%, #0b1222 46%, #05080f 100%);
}
.dg__host { position: absolute; inset: 0; z-index: 1; }
.dg__host :deep(canvas) { display: block; cursor: grab; }
.dg__controls { position: absolute; left: 364px; bottom: 160px; z-index: 3; display: flex; gap: 8px; pointer-events: none; }
.dg__ctl {
  pointer-events: auto; cursor: pointer; background: rgba(30, 42, 70, .82);
  border: 1px solid rgba(232, 182, 90, .45); color: #F3E6CD; border-radius: 999px;
  font-size: 13px; letter-spacing: .3px; padding: 6px 13px; display: inline-flex; align-items: center; gap: 6px;
  transition: transform .18s ease, background .18s ease;
}
.dg__ctl span { font-family: Georgia, serif; color: #E8B65A; font-size: 14px; }
.dg__ctl:hover { background: rgba(30, 42, 70, .92); border-color: rgba(232, 182, 90, .85); transform: translateY(-2px); }
.dg__ctl[aria-pressed="true"] { background: rgba(232, 182, 90, .2); border-color: rgba(232, 182, 90, .75); }
.dg__hint { position: absolute; right: 20px; bottom: 166px; z-index: 3; font-size: 12.5px; letter-spacing: .6px; color: #9A8264; }
</style>

<script setup>
// ============================================================
// 平面足迹地图 —— 原独立页 /map 的内容，收进影评洞察「全球版图」。
// 底图 Leaflet + OSM（免费无 key），点位来自 /fun/map；
// 点开标记按需拉 /fun/map/movies，小海报列表可直接进影片详情。
//
// 与独立页的差别：容器是洞察馆底层画布的一块安全区，HUD 浮在四周，
// 所以地图本身做暗色处理，让暖金文字/控件在上面读得清。
// ============================================================
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { api } from '../../api'

const props = defineProps({
  points: { type: Array, default: () => [] },
  note: { type: String, default: '' },
  skipped: { type: Number, default: 0 },
})

const router = useRouter()
const mapEl = ref(null)
const panelOpen = ref(true)
const kindFilter = ref('all')
const minMovies = ref(1)
const kw = ref('')

let map = null
let layer = null
let ro = null

const filtered = computed(() => props.points.filter((p) => {
  if (kindFilter.value !== 'all' && p.kind !== kindFilter.value) return false
  if ((p.movies || 0) < minMovies.value) return false
  if (kw.value && !String(p.name || '').includes(kw.value.trim())) return false
  return true
}))
const nameHints = computed(() => props.points.map((p) => p.name))
const KIND_COLOR = { filming: '#F2A55A', narrative: '#7FC8F8', country: '#C9BBA0' }
const kindLabel = (k) => ({ filming: '拍摄地', narrative: '故事发生地', country: '制作国家' }[k] || '地点')
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

// ---- 信息窗：异步拉影片列表，事件委托接点击 ----
const popupMovies = ref([])
const popupTotal = ref(0)
const popupLoading = ref(false)
const popupName = ref('')

function popupHtml() {
  const rows = popupMovies.value.map((m) => `
    <button type="button" class="mappop__movie" data-mid="${esc(m.movie_id)}">
      <img class="mappop__poster" src="${esc(m.poster_url || '')}" alt="" loading="lazy"
           onerror="this.style.visibility='hidden'" />
      <span class="mappop__minfo">
        <span class="mappop__mtitle">${esc(m.title_zh || m.title || m.movie_id)}</span>
        <span class="mappop__mmeta">${m.release_date ? esc(String(m.release_date).slice(0, 4)) : '—'} · ★ ${m.rating != null ? Number(m.rating).toFixed(1) : '—'}</span>
      </span>
    </button>`).join('')
  const more = popupTotal.value > popupMovies.value.length
    ? `<div class="mappop__more">还有 ${popupTotal.value - popupMovies.value.length} 部，去检索页看全部</div>` : ''
  const body = popupLoading.value
    ? '<div class="mappop__loading">正在找这个地点的影片…</div>'
    : rows || '<div class="mappop__loading">这个地点暂未关联到影片</div>'
  return `<div class="mappop"><div class="mappop__kind">${esc(kindLabel(popupKind.value))}</div>
    <div class="mappop__name">${esc(popupName.value)}</div>
    <div class="mappop__list">${body}</div>${more}</div>`
}
const popupKind = ref('')

function loadPopupMovies(p, popup) {
  popupName.value = p.name
  popupKind.value = p.kind
  popupMovies.value = []
  popupTotal.value = p.movies || 0
  popupLoading.value = true
  if (popup) popup.setContent(popupHtml())
  api.mapMovies(p.name, 10).then((data) => {
    popupMovies.value = data?.hits || []
    popupTotal.value = data?.total ?? popupTotal.value
    popupLoading.value = false
    if (popup && popupName.value === p.name) popup.setContent(popupHtml())
  }).catch(() => {
    popupLoading.value = false
    if (popup && popupName.value === p.name) popup.setContent(popupHtml())
  })
}

function onPopupClick(e) {
  const btn = e.target.closest?.('.mappop__movie')
  if (!btn) return
  const mid = btn.getAttribute('data-mid')
  if (mid) router.push(`/movie/${encodeURIComponent(mid)}`)
}

function drawMarkers() {
  if (!map) return
  if (layer) { map.removeLayer(layer); layer = null }
  layer = L.layerGroup().addTo(map)
  filtered.value.forEach((p) => {
    const color = KIND_COLOR[p.kind] || KIND_COLOR.country
    const radius = 5 + Math.min(Math.log2((p.movies || 1) + 1), 3)
    const c = L.circleMarker([p.lat, p.lon], {
      radius, color: '#FFF6E9', weight: 1.6, fillColor: color, fillOpacity: 0.92,
    })
    c.bindTooltip(`${p.name} · ${p.movies || 0} 部`, { direction: 'top', className: 'fm__tip' })
    c.on('mouseover', () => c.setRadius(radius + 3))
    c.on('mouseout', () => c.setRadius(radius))
    c.on('click', () => {
      map.flyTo([p.lat, p.lon], Math.max(map.getZoom(), 7), { duration: 0.8 })
      loadPopupMovies(p, c.getPopup())
    })
    c.bindPopup(popupHtml(), { maxWidth: 300, className: 'fm__popup' })
    c.addTo(layer)
  })
}

function randomJump() {
  if (!filtered.value.length) return
  const p = filtered.value[Math.floor(Math.random() * filtered.value.length)]
  map.flyTo([p.lat, p.lon], 8, { duration: 1 })
  loadPopupMovies(p, L.popup({ maxWidth: 300, className: 'fm__popup' }).setLatLng([p.lat, p.lon]).openOn(map))
}

onMounted(() => {
  map = L.map(mapEl.value, { zoomControl: true, worldCopyJump: true, attributionControl: true })
    .setView([38, 25], 3)
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19,
  }).addTo(map)
  map.on('click', onPopupClick)
  drawMarkers()
  ro = new ResizeObserver(() => map?.invalidateSize())
  if (mapEl.value) ro.observe(mapEl.value)
})

onBeforeUnmount(() => {
  ro?.disconnect()
  ro = null
  if (map) { map.remove(); map = null }
  layer = null
})

watch([kindFilter, minMovies, kw], drawMarkers)
watch(() => props.points, () => { if (map) { map.closePopup(); drawMarkers() } })
</script>

<template>
  <div class="fm__view">
    <div ref="mapEl" class="fm__canvas" aria-label="观影足迹平面地图"></div>

    <div class="fm__filter" :class="{ 'is-collapsed': !panelOpen }">
      <div class="fm__filter-head">
        <span>按足迹挑地方</span>
        <button type="button" :aria-label="panelOpen ? '收起筛选' : '展开筛选'" @click="panelOpen = !panelOpen">{{ panelOpen ? '−' : '+' }}</button>
      </div>
      <div v-if="panelOpen" class="fm__filter-body">
        <label class="fm__label" for="fm-kind">地点类型</label>
        <select id="fm-kind" v-model="kindFilter" class="fm__select">
          <option value="all">全部</option>
          <option value="filming">拍摄地</option>
          <option value="narrative">故事发生地</option>
          <option value="country">制作国家</option>
        </select>

        <label class="fm__label" for="fm-min">至少 {{ minMovies }} 部影片在此</label>
        <input id="fm-min" v-model.number="minMovies" type="range" min="1" max="10" class="fm__range" />

        <label class="fm__label" for="fm-kw">地点名</label>
        <input id="fm-kw" v-model="kw" class="fm__input" list="fm-name-hints" placeholder="如 伦敦、洛杉矶" />
        <datalist id="fm-name-hints">
          <option v-for="n in nameHints" :key="n" :value="n" />
        </datalist>
      </div>
    </div>

    <button type="button" class="fm__random" @click="randomJump">🎯 随便飞一个地方</button>

    <div class="fm__stat">
      图上 {{ filtered.length }} 处真实地点
      <span v-if="skipped"> · {{ skipped }} 处有地名无坐标</span>
      <span v-if="note" class="fm__note"> · {{ note }}</span>
    </div>
  </div>
</template>

<style scoped>
.fm__view { position: absolute; left: 360px; right: 24px; top: 74px; bottom: 126px; z-index: 1; }
.fm__canvas { position: absolute; inset: 0; background: #0d1526; }
/* OSM 标准瓦片压暗去饱和，融进洞察馆暖金 HUD；标记与弹窗保持高亮 */
.fm__view :deep(.leaflet-tile-pane) { filter: brightness(.52) saturate(.72) sepia(.24) contrast(1.12); }
.fm__view :deep(.leaflet-control-attribution) {
  background: rgba(7, 12, 25, .72); color: #C7BBA6; font-size: 10px; padding: 1px 5px;
}
.fm__view :deep(.leaflet-control-attribution a) { color: #E8B65A; }
.fm__view :deep(.leaflet-bar a) {
  background: rgba(7, 12, 25, .86); color: #F6EFE3; border-color: rgba(232, 182, 90, .38);
}
.fm__view :deep(.leaflet-bar a:hover) { background: #8B4513; }
.fm__view :deep(.fm__tip) {
  background: rgba(7, 12, 25, .92); color: #FFF6E9; border: 1px solid rgba(232, 182, 90, .5);
  box-shadow: none; font-size: 13px; padding: 4px 8px; border-radius: 3px;
}
.fm__view :deep(.fm__tip::before) { display: none; }
.fm__view :deep(.fm__popup .leaflet-popup-content-wrapper) {
  background: #FFFDF6; color: #2A1F14; border: 1px solid #C4A460; border-radius: 3px;
  box-shadow: 4px 6px 0 rgba(42, 31, 20, .22);
}
.fm__view :deep(.fm__popup .leaflet-popup-tip) { background: #FFFDF6; border: 1px solid #C4A460; }
.fm__view :deep(.fm__popup .leaflet-popup-content) { margin: 12px 14px; width: 268px !important; }

.fm__filter {
  /* 顶部 70px 让开展厅的 .room-nav 导览条（在 hud 层，压在地图之上） */
  position: absolute; left: 12px; top: 70px; z-index: 500; width: 190px;
  background: rgba(255, 253, 246, .94); color: #2A1F14;
  border: 1px solid rgba(107, 78, 46, .32); border-left: 3px solid #8B4513;
  box-shadow: 3px 4px 0 rgba(7, 12, 25, .28);
}
.fm__filter.is-collapsed { width: 150px; }
.fm__filter-head {
  display: flex; align-items: center; justify-content: space-between;
  padding: 8px 10px; font-size: 13px; font-weight: 700; letter-spacing: .04em;
  border-bottom: 1px solid rgba(107, 78, 46, .22);
}
.fm__filter-head button { border: 0; background: transparent; cursor: pointer; font-size: 18px; line-height: 1; color: #8B4513; }
.fm__filter-body { display: flex; flex-direction: column; gap: 5px; padding: 9px 10px 11px; }
.fm__label { font-size: 11.5px; letter-spacing: .04em; color: #8A7355; }
.fm__select, .fm__input {
  width: 100%; padding: 5px 7px; font-size: 13px; color: #2A1F14;
  background: #FFFDF6; border: 1px solid rgba(107, 78, 46, .32); border-radius: 2px;
}
.fm__range { width: 100%; accent-color: #8B4513; }
.fm__random {
  position: absolute; right: 12px; top: 70px; z-index: 500;
  padding: 7px 13px; font-size: 13px; font-weight: 700; letter-spacing: .04em;
  color: #FFF6E9; cursor: pointer;
  border: 2px solid #5C4326; border-radius: 255px 16px 225px 16px / 16px 225px 16px 255px;
  background: linear-gradient(160deg, #A0522D, #8B4513);
  box-shadow: 3px 3px 0 rgba(7, 12, 25, .3);
}
.fm__random:hover { filter: brightness(1.1); }
.fm__stat {
  position: absolute; left: 12px; bottom: 10px; z-index: 500;
  max-width: calc(100% - 24px); padding: 6px 10px;
  font-size: 12px; color: #F6EFE3; letter-spacing: .03em;
  background: rgba(7, 12, 25, .82); border-left: 2px solid #E8B65A;
}
.fm__note { color: #C7BBA6; }
.fm__view :deep(.mappop) { min-width: 220px; max-width: 268px; }
.fm__view :deep(.mappop__kind) { display: inline-block; margin-bottom: 3px; font-size: 11px; letter-spacing: 2px; color: #A63030; }
.fm__view :deep(.mappop__name) { font-family: Georgia, 'Songti SC', serif; font-size: 19px; }
.fm__view :deep(.mappop__list) { max-height: 210px; overflow-y: auto; margin-top: 7px; }

@media (max-width: 1180px) { .fm__view { left: 300px; } }
@media (max-width: 900px) {
  .fm__view { left: 12px; right: 12px; top: 96px; bottom: 140px; }
  .fm__filter { width: 160px; }
}
</style>

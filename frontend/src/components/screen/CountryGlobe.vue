<template>
  <!-- 全球版图：发光经纬网 + 光柱脉冲 + 流动弧线，数字全部来自真实接口 -->
  <div ref="host" class="cg__host">
    <div v-if="items.length" class="cg__controls" aria-label="地球控制">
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
        <span class="cg__tip-title"><b>{{ tip.name }}</b><small>拍摄地画像</small></span>
      </div>
      <div class="cg__tip-row"><span>收录影片</span><b>{{ tip.count }} 部</b></div>
      <div class="cg__tip-row"><span>平均评分</span><b>{{ tip.rating }} 分</b></div>
      <div class="cg__tip-row"><span>真实票数</span><b>{{ tip.votes }}</b></div>
      <div class="cg__tip-genres"><span v-for="g in tip.genres" :key="g">{{ g }}</span></div>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

const props = defineProps({
  regions: { type: Object, default: null },
  movies: { type: Array, default: () => [] },
})
const host = ref(null)
const rotating = ref(true)
const arcsOn = ref(true)
const tip = reactive({ on: false, x: 0, y: 0, name: '', count: 0, rating: '—', votes: '—', flag: '🎬', genres: [] })

/* 地理中心点只用于定位；所有数字来自接口 */
const CENTROID = {
  美国: [39, -98], 中国: [35, 104], 日本: [36, 138], 法国: [46, 2], 英国: [54, -2],
  韩国: [36, 128], 德国: [51, 10], 加拿大: [56, -106], 意大利: [42, 12], 西班牙: [40, -4],
  印度: [22, 79], 澳大利亚: [-25, 134], 巴西: [-10, -52], 墨西哥: [23, -102],
  阿根廷: [-38, -64], 俄罗斯: [61, 105], 中国香港: [22.3, 114.2], 中国台湾: [23.7, 121],
  泰国: [15, 101], 伊朗: [32, 54], 波兰: [52, 19], 瑞典: [62, 15], 荷兰: [52, 5],
  新西兰: [-41, 174], 新加坡: [1.3, 103.8], 爱尔兰: [53, -8], 比利时: [51, 4],
}
const FLAG = {
  美国: '🇺🇸', 中国: '🇨🇳', 日本: '🇯🇵', 法国: '🇫🇷', 英国: '🇬🇧', 韩国: '🇰🇷', 德国: '🇩🇪',
  加拿大: '🇨🇦', 意大利: '🇮🇹', 西班牙: '🇪🇸', 印度: '🇮🇳', 澳大利亚: '🇦🇺', 巴西: '🇧🇷',
  墨西哥: '🇲🇽', 阿根廷: '🇦🇷', 俄罗斯: '🇷🇺', 中国香港: '🇭🇰', 中国台湾: '🇹🇼',
  泰国: '🇹🇭', 伊朗: '🇮🇷', 波兰: '🇵🇱', 瑞典: '🇸🇪', 荷兰: '🇳🇱', 新西兰: '🇳🇿',
  新加坡: '🇸🇬', 爱尔兰: '🇮🇪', 比利时: '🇧🇪',
}
const TIER_COLORS = [0xF9E2AF, 0x94E2D5, 0x89DCEB]
const ARC_COLORS = [0xF9E2AF, 0x94E2D5, 0xCBA6F7, 0xF38BA8, 0x89DCEB]
const R = 42

const items = computed(() => (props.regions?.items || [])
  .filter((it) => CENTROID[it.country] && (it.movies || 0) > 0)
  .sort((a, b) => (b.movies || 0) - (a.movies || 0)).slice(0, 14))
const tierOf = (n) => (n > 100 ? 0 : n >= 30 ? 1 : 2)
const fmtVotes = (n) => {
  const v = Number(n) || 0
  return v >= 10000 ? `${(v / 10000).toFixed(1)} 万` : v.toLocaleString('zh-CN')
}

let scene, camera, renderer, controls, ro, globe, raf
let markerGroup, arcGroup
const markers = [], pulsars = [], flows = [], disposables = []

function latLng(lat, lng, r) {
  const phi = (90 - lat) * Math.PI / 180
  const theta = (lng + 180) * Math.PI / 180
  return new THREE.Vector3(
    -r * Math.sin(phi) * Math.cos(theta),
    r * Math.cos(phi),
    r * Math.sin(phi) * Math.sin(theta),
  )
}
function clearGroup(group) {
  if (!group) return
  for (const child of [...group.children]) {
    group.remove(child)
    child.geometry?.dispose()
    if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose())
    else child.material?.dispose()
  }
}
function addGraticule() {
  const mat = new THREE.LineBasicMaterial({ color: 0xE8B65A, transparent: true, opacity: 0.16, depthWrite: false })
  disposables.push(mat)
  for (let lng = -180; lng < 180; lng += 30) {
    const pts = []
    for (let lat = -88; lat <= 88; lat += 4) pts.push(latLng(lat, lng, R + 0.08))
    const geo = new THREE.BufferGeometry().setFromPoints(pts)
    globe.add(new THREE.Line(geo, mat)); disposables.push(geo)
  }
  for (const lat of [-60, -30, 0, 30, 60]) {
    const pts = []
    for (let lng = -180; lng < 180; lng += 5) pts.push(latLng(lat, lng, R + 0.09))
    const geo = new THREE.BufferGeometry().setFromPoints(pts)
    globe.add(new THREE.LineLoop(geo, mat)); disposables.push(geo)
  }
}
function addStarField() {
  const geo = new THREE.BufferGeometry(), arr = []
  for (let i = 0; i < 1400; i++) {
    const r = 260 + Math.random() * 420, a = Math.random() * Math.PI * 2, b = Math.acos(2 * Math.random() - 1)
    arr.push(r * Math.sin(b) * Math.cos(a), r * Math.cos(b), r * Math.sin(b) * Math.sin(a))
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3))
  const mat = new THREE.PointsMaterial({ color: 0xFFE7B4, size: 1.1, transparent: true, opacity: 0.72 })
  scene.add(new THREE.Points(geo, mat)); disposables.push(geo, mat)
}

function build() {
  if (!scene || !globe) return
  clearGroup(markerGroup); clearGroup(arcGroup)
  markers.length = 0; pulsars.length = 0; flows.length = 0
  const list = items.value
  if (!list.length) return
  const max = Math.max(...list.map((i) => i.movies || 0))

  const genreByCountry = new Map()
  for (const it of list) genreByCountry.set(it.country, new Set())
  for (const m of props.movies || []) {
    const c = (m.countries || [])[0]
    if (!genreByCountry.has(c)) continue
    const g = (m.genres_zh || [])[0]
    if (g) genreByCountry.get(c).add(g)
  }

  list.forEach((it, idx) => {
    const pos = latLng(...CENTROID[it.country], R + 0.2)
    const ratio = (it.movies || 0) / max
    const size = 0.75 + ratio * 2.2
    const color = TIER_COLORS[tierOf(it.movies || 0)]
    const dir = pos.clone().normalize()

    const core = new THREE.Mesh(new THREE.SphereGeometry(size, 16, 16), new THREE.MeshBasicMaterial({ color }))
    core.position.copy(pos); core.userData = { item: it }
    markerGroup.add(core); markers.push(core)

    const glow = new THREE.Mesh(new THREE.SphereGeometry(size * 1.8, 14, 14),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, depthWrite: false }))
    glow.position.copy(pos); markerGroup.add(glow)

    const pulse = new THREE.Mesh(new THREE.SphereGeometry(size * 2.5, 14, 14),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending }))
    pulse.position.copy(pos); markerGroup.add(pulse)
    pulsars.push({ mesh: pulse, phase: idx * 0.73 })

    const h = 1.5 + ratio * 5.5
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, h, 8),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.52, depthWrite: false }))
    pillar.position.copy(pos).addScaledVector(dir, h / 2)
    pillar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)
    markerGroup.add(pillar)
  })

  let drawn = 0
  for (let i = 0; i < list.length && drawn < 20; i++) {
    for (let j = i + 1; j < list.length && drawn < 20; j++) {
      const a = genreByCountry.get(list[i].country) || new Set()
      const b = genreByCountry.get(list[j].country) || new Set()
      const shared = [...a].filter((g) => b.has(g))
      if (shared.length < 2) continue
      const start = latLng(...CENTROID[list[i].country], R + 0.2)
      const end = latLng(...CENTROID[list[j].country], R + 0.2)
      const mid = start.clone().add(end).multiplyScalar(0.5).normalize()
        .multiplyScalar(R + 10 + shared.length * 2.2)
      const curve = new THREE.QuadraticBezierCurve3(start, mid, end)
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.09 + shared.length * 0.035, 6, false),
        new THREE.MeshBasicMaterial({ color: ARC_COLORS[drawn % ARC_COLORS.length], transparent: true, opacity: 0.5, depthWrite: false }))
      arcGroup.add(tube)
      for (let k = 0; k < 2; k++) {
        const p = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 8),
          new THREE.MeshBasicMaterial({ color: 0xFFF1C9, transparent: true, opacity: 0.95, depthWrite: false }))
        arcGroup.add(p)
        flows.push({ mesh: p, curve, offset: k * 0.5 + drawn * 0.07, speed: 0.7 + shared.length * 0.08 })
      }
      drawn++
    }
  }
  arcGroup.visible = arcsOn.value
  renderOnce()
}
function renderOnce() { if (renderer && scene && camera) renderer.render(scene, camera) }

function onPointerMove(e) {
  const rect = host.value?.getBoundingClientRect()
  if (!rect || !camera) return
  const mouse = new THREE.Vector2(
    ((e.clientX - rect.left) / rect.width) * 2 - 1,
    -((e.clientY - rect.top) / rect.height) * 2 + 1,
  )
  const ray = new THREE.Raycaster()
  ray.setFromCamera(mouse, camera)
  const hits = ray.intersectObjects(markers, false)
  if (!hits.length) { tip.on = false; host.value.style.cursor = 'grab'; return }
  const it = hits[0].object.userData.item
  const gs = new Map()
  let votes = 0
  for (const m of props.movies || []) {
    if (!(m.countries || []).includes(it.country)) continue
    votes += Number(m.votes) || 0
    const g = (m.genres_zh || [])[0]
    if (g) gs.set(g, (gs.get(g) || 0) + 1)
  }
  tip.name = it.country
  tip.count = it.movies || 0
  tip.rating = (Number(it.avg_rating) || 0).toFixed(1)
  tip.votes = votes ? fmtVotes(votes) : '—'
  tip.genres = [...gs.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([g, n]) => `${g} ${n} 部`)
  if (!tip.genres.length) tip.genres = ['类型暂无标注']
  tip.flag = FLAG[it.country] || '🎬'
  tip.x = Math.min(e.clientX - rect.left + 18, rect.width - 236)
  tip.y = Math.min(Math.max(e.clientY - rect.top - 40, 8), rect.height - 190)
  tip.on = true
  host.value.style.cursor = 'pointer'
}
function resize() {
  if (!renderer || !host.value) return
  camera.aspect = (host.value.clientWidth || 1) / (host.value.clientHeight || 1)
  camera.updateProjectionMatrix()
  renderer.setSize(host.value.clientWidth || 1, host.value.clientHeight || 1, false)
  renderOnce()
}
function animate(t) {
  raf = requestAnimationFrame(animate)
  controls.update()
  for (const p of pulsars) {
    const s = 1 + 0.28 * (0.5 + 0.5 * Math.sin(t * 0.0022 + p.phase))
    p.mesh.scale.setScalar(s)
    p.mesh.material.opacity = 0.19 * (1.35 - s)
  }
  for (const f of flows) f.mesh.position.copy(f.curve.getPoint((t * 0.00009 * f.speed + f.offset) % 1))
  renderer.render(scene, camera)
}
function toggleRotate() { rotating.value = !rotating.value; controls.autoRotate = rotating.value }
function toggleArcs() { arcsOn.value = !arcsOn.value; if (arcGroup) arcGroup.visible = arcsOn.value }
function resetView() { camera.position.set(0, 34, 138); controls.target.set(0, 0, 0); controls.update() }

onMounted(() => {
  scene = new THREE.Scene()
  camera = new THREE.PerspectiveCamera(52, 1, 0.1, 900)
  camera.position.set(0, 34, 138)
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
  renderer.domElement.className = 'cg__canvas'
  host.value.appendChild(renderer.domElement)
  controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.dampingFactor = 0.06
  controls.minDistance = 72
  controls.maxDistance = 260
  controls.enablePan = false
  controls.autoRotate = true
  controls.autoRotateSpeed = 0.45

  const geo = new THREE.SphereGeometry(R, 64, 64)
  const mat = new THREE.MeshPhongMaterial({
    color: 0x16213e, emissive: 0x0c1530, emissiveIntensity: 0.85, shininess: 42,
    transparent: true, opacity: 0.94,
  })
  globe = new THREE.Mesh(geo, mat)
  scene.add(globe)
  disposables.push(geo, mat)

  const ag = new THREE.SphereGeometry(R * 1.06, 48, 48)
  const am = new THREE.MeshBasicMaterial({ color: 0xE8B65A, transparent: true, opacity: 0.11, side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false })
  globe.add(new THREE.Mesh(ag, am))
  const hg = new THREE.SphereGeometry(R * 1.1, 48, 48)
  const hm = new THREE.MeshBasicMaterial({ color: 0x89DCEB, transparent: true, opacity: 0.028, side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false })
  globe.add(new THREE.Mesh(hg, hm))
  disposables.push(ag, am, hg, hm)

  addGraticule()
  addStarField()
  scene.add(new THREE.AmbientLight(0x9fb4d8, 1.7))
  const warm = new THREE.DirectionalLight(0xFFE7B4, 1.5); warm.position.set(90, 80, 120); scene.add(warm)
  const cool = new THREE.DirectionalLight(0x89DCEB, 0.6); cool.position.set(-90, -30, -60); scene.add(cool)

  markerGroup = new THREE.Group(); arcGroup = new THREE.Group()
  globe.add(markerGroup); globe.add(arcGroup)
  build(); resize()
  renderer.domElement.addEventListener('pointermove', onPointerMove)
  renderer.domElement.addEventListener('pointerleave', () => { tip.on = false })
  ro = new ResizeObserver(resize); ro.observe(host.value)
  raf = requestAnimationFrame(animate)
})
watch(() => [props.regions, props.movies], build)
onBeforeUnmount(() => {
  cancelAnimationFrame(raf); ro?.disconnect()
  clearGroup(markerGroup); clearGroup(arcGroup)
  disposables.forEach((d) => d.dispose?.())
  controls?.dispose()
  renderer?.domElement?.removeEventListener('pointermove', onPointerMove)
  renderer?.dispose(); renderer?.domElement?.remove()
  scene = null
})
</script>

<style scoped>
.cg__host { position: absolute; inset: 0; }
.cg__host :deep(.cg__canvas) { display: block; width: 100%; height: 100%; cursor: grab; }
.cg__controls { position: absolute; left: 364px; bottom: 160px; z-index: 3; display: flex; gap: 8px; pointer-events: none; }
.cg__ctl {
  pointer-events: auto; display: inline-flex; align-items: center; gap: 7px;
  padding: 8px 14px; font-size: 11px; letter-spacing: .5px; color: #F6EFE3;
  background: rgba(9, 15, 30, .72); border: 1px solid rgba(232, 182, 90, .42);
  border-radius: 18px; backdrop-filter: blur(10px); cursor: pointer;
  transition: background .2s ease, border-color .2s ease, transform .2s ease;
}
.cg__ctl span { font-family: Georgia, serif; color: #E8B65A; font-size: 12px; }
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
.cg__tip-title b { font-family: Georgia, 'Songti SC', serif; font-size: 15px; }
.cg__tip-title small { font-size: 9px; letter-spacing: 1.5px; color: #9A8264; }
.cg__tip-row { display: flex; justify-content: space-between; gap: 8px; margin: 5px 0; font-size: 10.5px; color: #7D6B52; }
.cg__tip-row b { font-family: Georgia, serif; font-weight: 600; color: #8B4513; }
.cg__tip-genres { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 10px; padding-top: 9px; border-top: 1px solid rgba(139, 115, 85, .2); }
.cg__tip-genres span { padding: 3px 7px; font-size: 9.5px; color: #5C4326; background: rgba(232, 182, 90, .2); border-radius: 10px; }
@media (max-width: 1180px) { .cg__controls { left: 300px; bottom: 124px; } }
@media (max-width: 900px) { .cg__controls { left: 22px; bottom: 132px; flex-wrap: wrap; } .cg__ctl { padding: 6px 10px; font-size: 10px; } }
</style>

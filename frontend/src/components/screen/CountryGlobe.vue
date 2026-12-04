<template>
  <!--
    全库星图 · 全球版图（参考 Three.js 3D 地球网络，数据全部真实）
      · 光点 = 主出品国，大小 = 真实影片数（/insights/regions）。
      · 弧线 = 两个国家都拍过的热门类型（从影片库现算），不是编造的"合作关系"。
      · 悬停光点出真实数字；可拖动旋转、滚轮缩放、自动旋转。
  -->
  <div ref="host" class="cg__host">
    <div v-show="tip.on" class="cg__tip" :style="{ left: tip.x + 'px', top: tip.y + 'px' }">
      <b>{{ tip.name }}</b>
      <span>{{ tip.count }} 部影片 · 均分 {{ tip.rating }}</span>
      <small>{{ tip.genres }}</small>
    </div>
  </div>
</template>

<script setup>
import { onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

const props = defineProps({
  regions: { type: Object, default: null },
  movies: { type: Array, default: () => [] },
})
const host = ref(null)
const tip = reactive({ on: false, x: 0, y: 0, name: '', count: 0, rating: '—', genres: '' })

/* 国家/地区中心点（公共地理坐标，仅用于示意定位） */
const CENTROID = {
  美国: [39, -98], 中国: [35, 104], 日本: [36, 138], 法国: [46, 2], 英国: [54, -2],
  韩国: [36, 128], 德国: [51, 10], 加拿大: [56, -106], 意大利: [42, 12], 西班牙: [40, -4],
  印度: [22, 79], 澳大利亚: [-25, 134], 巴西: [-10, -52], 墨西哥: [23, -102],
  阿根廷: [-38, -64], 俄罗斯: [61, 105], 中国香港: [22.3, 114.2], 中国台湾: [23.7, 121],
  泰国: [15, 101], 伊朗: [32, 54], 波兰: [52, 19], 瑞典: [62, 15], 荷兰: [52, 5],
  新西兰: [-41, 174], 新加坡: [1.3, 103.8], 爱尔兰: [53, -8], 比利时: [51, 4],
}
const ARC_COLORS = [0xF9E2AF, 0x94E2D5, 0xCBA6F7, 0xF38BA8, 0x89DCEB]

let scene, camera, renderer, controls, ro, globe, raf
let markerGroup, arcGroup
const markers = []
const disposables = []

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
    child.material?.dispose()
  }
}

function build() {
  if (!scene || !globe) return
  clearGroup(markerGroup)
  clearGroup(arcGroup)
  markers.length = 0

  const items = (props.regions?.items || [])
    .filter((it) => CENTROID[it.country] && (it.movies || 0) > 0)
    .sort((a, b) => (b.movies || 0) - (a.movies || 0))
    .slice(0, 14)
  if (!items.length) return

  const max = Math.max(...items.map((i) => i.movies || 0))

  // 每个国家真实热门类型（影片的 genres_zh[0]）
  const genreByCountry = new Map()
  for (const it of items) genreByCountry.set(it.country, new Set())
  for (const m of props.movies || []) {
    const c = (m.countries || [])[0]
    if (!genreByCountry.has(c)) continue
    const g = (m.genres_zh || [])[0]
    if (g) genreByCountry.get(c).add(g)
  }

  items.forEach((it) => {
    const pos = latLng(...CENTROID[it.country], 42)
    const ratio = (it.movies || 0) / max
    const size = 0.8 + ratio * 2.4

    const dotGeo = new THREE.SphereGeometry(size, 16, 16)
    const dotMat = new THREE.MeshBasicMaterial({ color: 0xF9E2AF })
    const dot = new THREE.Mesh(dotGeo, dotMat)
    dot.position.copy(pos)
    dot.userData = { item: it }
    markerGroup.add(dot)
    markers.push(dot)

    const glowGeo = new THREE.SphereGeometry(size * 1.9, 14, 14)
    const glowMat = new THREE.MeshBasicMaterial({ color: 0xE8B65A, transparent: true, opacity: 0.24 })
    const glow = new THREE.Mesh(glowGeo, glowMat)
    glow.position.copy(pos)
    markerGroup.add(glow)
  })

  // 弧线：两个国家都拍过的类型 >= 2 个才连，宽度 = 共有类型数（真实计算）
  let drawn = 0
  for (let i = 0; i < items.length && drawn < 18; i++) {
    for (let j = i + 1; j < items.length && drawn < 18; j++) {
      const a = genreByCountry.get(items[i].country) || new Set()
      const b = genreByCountry.get(items[j].country) || new Set()
      const shared = [...a].filter((g) => b.has(g))
      if (shared.length < 2) continue
      const start = latLng(...CENTROID[items[i].country], 42)
      const end = latLng(...CENTROID[items[j].country], 42)
      const mid = start.clone().add(end).multiplyScalar(0.5).normalize().multiplyScalar(42 + 12 + shared.length * 2)
      const curve = new THREE.QuadraticBezierCurve3(start, mid, end)
      const geo = new THREE.TubeGeometry(curve, 42, 0.12 + shared.length * 0.05, 6, false)
      const mat = new THREE.MeshBasicMaterial({
        color: ARC_COLORS[drawn % ARC_COLORS.length], transparent: true, opacity: 0.62,
      })
      arcGroup.add(new THREE.Mesh(geo, mat))
      drawn++
    }
  }
  renderOnce()
}

function renderOnce() { if (renderer && scene && camera) renderer.render(scene, camera) }

function onPointerMove(e) {
  const rect = host.value?.getBoundingClientRect()
  if (!rect) return
  const mouse = new THREE.Vector2(
    ((e.clientX - rect.left) / rect.width) * 2 - 1,
    -((e.clientY - rect.top) / rect.height) * 2 + 1,
  )
  const ray = new THREE.Raycaster()
  ray.setFromCamera(mouse, camera)
  // 光点挂在旋转的 globe 上，射线自动带世界矩阵
  const hits = ray.intersectObjects(markers, false)
  if (!hits.length) { tip.on = false; host.value.style.cursor = 'grab'; return }
  const it = hits[0].object.userData.item
  const gs = new Map()
  for (const m of props.movies || []) {
    if (!(m.countries || []).includes(it.country)) continue
    const g = (m.genres_zh || [])[0]
    if (g) gs.set(g, (gs.get(g) || 0) + 1)
  }
  const top = [...gs.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([g, n]) => `${g} ${n} 部`).join(' · ')
  tip.name = it.country
  tip.count = it.movies || 0
  tip.rating = (Number(it.avg_rating) || 0).toFixed(1)
  tip.genres = top || '类型暂无标注'
  tip.x = Math.min(e.clientX - rect.left + 16, rect.width - 220)
  tip.y = Math.min(e.clientY - rect.top + 14, rect.height - 84)
  tip.on = true
  host.value.style.cursor = 'pointer'
}

function resize() {
  if (!renderer || !host.value) return
  const w = host.value.clientWidth || 1
  const h = host.value.clientHeight || 1
  camera.aspect = w / h
  camera.updateProjectionMatrix()
  renderer.setSize(w, h, false)
  renderOnce()
}

function animate() {
  raf = requestAnimationFrame(animate)
  controls.update()
  renderer.render(scene, camera)
}

onMounted(() => {
  scene = new THREE.Scene()
  camera = new THREE.PerspectiveCamera(52, 1, 0.1, 800)
  camera.position.set(0, 35, 140)

  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
  renderer.domElement.className = 'cg__canvas'
  host.value.appendChild(renderer.domElement)

  controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.dampingFactor = 0.06
  controls.minDistance = 70
  controls.maxDistance = 260
  controls.enablePan = false
  controls.autoRotate = true
  controls.autoRotateSpeed = 0.45

  const geo = new THREE.SphereGeometry(42, 48, 48)
  const mat = new THREE.MeshPhongMaterial({
    color: 0x16213e, emissive: 0x0b1226, shininess: 28, transparent: true, opacity: 0.9,
  })
  globe = new THREE.Mesh(geo, mat)
  scene.add(globe)
  disposables.push(geo, mat)

  const wire = new THREE.WireframeGeometry(geo)
  const wireMat = new THREE.LineBasicMaterial({ color: 0x8B7355, transparent: true, opacity: 0.16 })
  globe.add(new THREE.LineSegments(wire, wireMat))
  disposables.push(wire, wireMat)

  scene.add(new THREE.AmbientLight(0x8899bb, 1.6))
  const light = new THREE.DirectionalLight(0xffe6b8, 1.4)
  light.position.set(90, 80, 120)
  scene.add(light)

  markerGroup = new THREE.Group()
  arcGroup = new THREE.Group()
  globe.add(markerGroup)
  globe.add(arcGroup)
  build()
  resize()
  renderer.domElement.addEventListener('pointermove', onPointerMove)
  renderer.domElement.addEventListener('pointerleave', () => { tip.on = false })
  ro = new ResizeObserver(resize)
  ro.observe(host.value)
  animate()
})

watch(() => [props.regions, props.movies], build)
onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  ro?.disconnect()
  clearGroup(markerGroup)
  clearGroup(arcGroup)
  disposables.forEach((d) => d.dispose?.())
  controls?.dispose()
  renderer?.domElement?.removeEventListener('pointermove', onPointerMove)
  renderer?.dispose()
  renderer?.domElement?.remove()
  scene = null
})
</script>

<style scoped>
.cg__host { position: absolute; inset: 0; }
.cg__host :deep(.cg__canvas) { display: block; width: 100%; height: 100%; cursor: grab; }
.cg__tip {
  position: absolute; z-index: 5; min-width: 200px;
  padding: 10px 13px; pointer-events: none;
  background: #FFFCF4; border: 1px solid rgba(139, 115, 85, .45); border-radius: 6px;
  box-shadow: 0 10px 30px rgba(4, 8, 20, .45); color: #2A1F14;
  display: flex; flex-direction: column; gap: 4px;
}
.cg__tip b { font-family: Georgia, 'Songti SC', serif; font-size: 14px; }
.cg__tip span { font-size: 11px; color: #8B4513; }
.cg__tip small { font-size: 10px; color: #7D6B52; }
</style>

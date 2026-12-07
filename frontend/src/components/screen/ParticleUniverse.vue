<template>
  <!--
    全库星图 · Three.js 粒子宇宙（参考开源 Three.js 粒子星空效果，全部改为真实影片）
      · 每颗彩色星 = 一部真实影片（当前最热的 200 部）；淡蓝星尘/星云底图只是装饰，不可点；
        大小 = 讨论热度；位置随布局切换平滑过渡。
      · 悬停出真实海报/片名/评分/人数，点击进影片详情。
      · 底层常驻，只暂停动画不卸载 WebGL context（反复销毁会掉显存）。
  -->
  <div ref="host" class="pu__host">
    <div
      v-show="tip.on"
      ref="tipEl"
      class="pu__tip"
      :style="{ left: tip.x + 'px', top: tip.y + 'px' }"
    >
      <div class="pu__tip-head">
        <img v-if="tip.movie?.poster_url" :src="tip.movie.poster_url" alt="" class="pu__tip-poster" />
        <div class="pu__tip-body">
          <b>{{ tipTitle }}</b>
          <span>{{ tipRating }} 分 · {{ fmtVotes(tip.movie?.votes) }} 人看过</span>
        </div>
      </div>
      <div class="pu__tip-genre">{{ tipGenres }}</div>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { interpolatePlasma } from 'd3-scale-chromatic'

const props = defineProps({
  movies: { type: Array, default: () => [] },
  paused: { type: Boolean, default: false },
  layout: { type: String, default: 'sphere' },
  colorMode: { type: String, default: 'rating' },
})
const emit = defineEmits(['hover'])
const router = useRouter()

const host = ref(null)
const tipEl = ref(null)
const tip = reactive({ on: false, x: 0, y: 0, movie: null })

const fmtVotes = (v) => {
  const n = Number(v) || 0
  return n >= 10000 ? `${(n / 10000).toFixed(1)} 万` : n.toLocaleString('zh-CN')
}
const tipTitle = computed(() => tip.movie?.title_zh || tip.movie?.title || '影片')
const tipRating = computed(() => (Number(tip.movie?.rating) || 0).toFixed(1))
const tipGenres = computed(() => (tip.movie?.genres_zh || []).slice(0, 3).join(' / ') || '类型未标')

/* 类型配色：与知识图谱的 Catppuccin 柔和色系同源，八色循环 */
const GENRE_COLORS = [
  '#F9E2AF', '#94E2D5', '#CBA6F7', '#F38BA8',
  '#89DCEB', '#A6E3A1', '#FAB387', '#B4BEFE',
]
const GENRE_NAME = (m) => (m?.genres_zh || [])[0] || '其他'

/* 评分 → plasma 感知均匀色（越暖 = 越受喜欢） */
function ratingColor(r) {
  const n = Number(r)
  const t = Number.isFinite(n) ? Math.min(1, Math.max(0, (n - 5.5) / 4)) : 0.1
  return interpolatePlasma(0.08 + t * 0.84)
}

/* 由 id 生成稳定伪随机：每次进来星座形状一致，不随机漂 */
function hashUnit(id) {
  const s = String(id ?? '')
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return ((h >>> 0) % 100000) / 100000
}

let scene, camera, renderer, controls, ro
let starGroup, pointCloud, backdropStars
let geometry, material
let posAttr, colorAttr, sizeAttr
let items = []
let raf = 0
let hoverIndex = -1
let pointerInside = false
let pointerX = 0
let pointerY = 0
let downX = 0
let downY = 0
let dragged = false
const tmpWorld = new THREE.Vector3()
const tmpProj = new THREE.Vector3()
const clock = new THREE.Clock()

/* 顶点着色器：每颗星自带尺寸与颜色（PointsMaterial 不支持逐点尺寸） */
const VERT = `
  attribute vec3 aColor;
  attribute float aSize;
  varying vec3 vColor;
  void main() {
    vColor = aColor;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = clamp(aSize * (580.0 / max(1.0, -mv.z)), 3.4, 38.0);
    gl_Position = projectionMatrix * mv;
  }
`
const FRAG = `
  varying vec3 vColor;
  void main() {
    vec2 d = gl_PointCoord - vec2(0.5);
    float r = length(d);
    if (r > 0.5) discard;
    /* 亮核心 + 柔光晕：叠加混合下像真的恒星，而不是扁平圆点 */
    float core = smoothstep(0.2, 0.02, r);
    float halo = smoothstep(0.5, 0.14, r) * 0.42;
    vec3 col = mix(vColor, vec3(1.0), core * 0.5); // 白热核心更像恒星
    gl_FragColor = vec4(col, core + halo);
  }
`

function genreIndex(name, names) {
  const i = names.indexOf(name)
  return i < 0 ? 0 : i
}

/* 由真实影片生成四种布局的目标坐标 */
function targetFor(item, rank, total, names) {
  const n = Math.max(1, total)
  const t = rank / n
  const u = item.u
  const v = item.v
  const w = item.w
  switch (props.layout) {
    case 'galaxy': {
      // 星系旋臂 = 真实主类型，越热议越靠核心
      const arm = genreIndex(item.genre, names)
      // 每臂只转约 150°，八条臂彼此分开；热议的片在核心，冷门在外缘
      const angle = (arm / Math.max(1, names.length)) * Math.PI * 2 + t * 2.6 + (u - 0.5) * 0.26
      const radius = 12 + t * 64 + (v - 0.5) * 4
      return new THREE.Vector3(Math.cos(angle) * radius, (w - 0.5) * 10 * (1 - t * 0.5), Math.sin(angle) * radius)
    }
    case 'helix': {
      const strand = rank % 2 === 0 ? 0 : Math.PI
      const angle = t * Math.PI * 7 + strand
      return new THREE.Vector3(Math.cos(angle) * 24, (t - 0.5) * 76, Math.sin(angle) * 24)
    }
    case 'scatter': {
      // 散点：纵轴就是真实评分，横纵平面用稳定散列铺开
      const y = (item.rating - 7.2) * 8 + (v - 0.5) * 9
      return new THREE.Vector3((u - 0.5) * 118, y, (w - 0.5) * 118)
    }
    default: {
      // 球面：Fibonacci 均匀分布
      const phi = Math.acos(1 - 2 * (rank + 0.5) / n)
      const theta = Math.PI * (3 - Math.sqrt(5)) * rank
      const r = 46 + (u - 0.5) * 4
      return new THREE.Vector3(
        r * Math.cos(theta) * Math.sin(phi),
        r * Math.cos(phi),
        r * Math.sin(theta) * Math.sin(phi),
      )
    }
  }
}

function rebuildData() {
  if (!scene) return
  const list = (props.movies || []).filter((m) => m && m.movie_id)
  if (!list.length) return

  if (pointCloud) {
    starGroup.remove(pointCloud)
    geometry?.dispose()
    material?.dispose()
  }

  const sorted = [...list].sort((a, b) => (Number(b.votes) || 0) - (Number(a.votes) || 0))
  const counts = new Map()
  for (const m of sorted) {
    const g = GENRE_NAME(m)
    counts.set(g, (counts.get(g) || 0) + 1)
  }
  const names = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name]) => name)

  items = sorted.map((m, i) => {
    const votes = Number(m.votes) || 0
    return {
      movie: m,
      genre: GENRE_NAME(m),
      rating: Number(m.rating) || 0,
      u: hashUnit(String(m.movie_id) + 'u'),
      v: hashUnit(String(m.movie_id) + 'v'),
      w: hashUnit(String(m.movie_id) + 'w'),
      size: Math.min(5, 2 + Math.sqrt(votes) / 190),
      target: targetFor({ movie: m, genre: GENRE_NAME(m), rating: Number(m.rating) || 0, u: hashUnit(String(m.movie_id) + 'u'), v: hashUnit(String(m.movie_id) + 'v'), w: hashUnit(String(m.movie_id) + 'w') }, i, sorted.length, names),
    }
  })

  const count = items.length
  const positions = new Float32Array(count * 3)
  const colors = new Float32Array(count * 3)
  const sizes = new Float32Array(count)
  items.forEach((it, i) => {
    // 从场景中心散开，形成"聚拢"的开场动画
    it.current = it.target.clone().multiplyScalar(0.18)
    positions[i * 3] = it.current.x
    positions[i * 3 + 1] = it.current.y
    positions[i * 3 + 2] = it.current.z
    sizes[i] = it.size
  })

  geometry = new THREE.BufferGeometry()
  posAttr = new THREE.BufferAttribute(positions, 3)
  colorAttr = new THREE.BufferAttribute(colors, 3)
  sizeAttr = new THREE.BufferAttribute(sizes, 1)
  posAttr.setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('position', posAttr)
  geometry.setAttribute('aColor', colorAttr)
  geometry.setAttribute('aSize', sizeAttr)

  material = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
  pointCloud = new THREE.Points(geometry, material)
  pointCloud.frustumCulled = false
  starGroup.add(pointCloud)
  applyColors()
}

function applyColors() {
  if (!colorAttr || !items.length) return
  const names = [...new Set(items.map((it) => it.genre))].slice(0, 8)
  const arr = colorAttr.array
  items.forEach((it, i) => {
    const c = props.colorMode === 'genre'
      ? new THREE.Color(GENRE_COLORS[genreIndex(it.genre, names) % GENRE_COLORS.length])
      : new THREE.Color(ratingColor(it.rating))
    arr[i * 3] = c.r
    arr[i * 3 + 1] = c.g
    arr[i * 3 + 2] = c.b
  })
  colorAttr.needsUpdate = true
  if (!props.paused) renderOnce()
}

function applyLayout() {
  if (!items.length) return
  const names = [...new Set(items.map((it) => it.genre))].slice(0, 8)
  items.forEach((it, i) => { it.target = targetFor(it, i, items.length, names) })
  // 每种布局给合适取景距离，球面不缩成一小团、星系不溢出画面
  const dist = { sphere: 108, galaxy: 152, helix: 132, scatter: 150 }[props.layout] || 138
  if (camera) {
    camera.position.setLength(dist)
    controls?.update()
  }
  if (props.paused) renderOnce()
}

function createBackdropStars() {
  const g = new THREE.BufferGeometry()
  const n = 1200 // 装饰性星尘：数量与亮度都压低，避免被误认为可点的影片
  const arr = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    arr[i * 3] = (Math.random() - 0.5) * 340
    arr[i * 3 + 1] = (Math.random() - 0.5) * 340
    arr[i * 3 + 2] = (Math.random() - 0.5) * 340
  }
  g.setAttribute('position', new THREE.BufferAttribute(arr, 3))
  const m = new THREE.PointsMaterial({
    color: 0xa9bde0, size: 0.8, transparent: true, opacity: 0.26, sizeAttenuation: false,
  })
  backdropStars = new THREE.Points(g, m)
  scene.add(backdropStars)
}

function hideTip() {
  if (hoverIndex !== -1) {
    hoverIndex = -1
    emit('hover', null)
  }
  tip.on = false
  if (host.value) host.value.style.cursor = 'grab'
}

/* 屏幕空间命中：按星点实际画出来的像素位置找最近的一颗。
   比 Raycaster 的固定世界阈值更贴合肉眼所见，星群密集时也点得准。 */
function hitAt(px, py) {
  if (!items.length || !camera || !starGroup || !host.value) return -1
  starGroup.updateMatrixWorld()
  const w = host.value.clientWidth
  const h = host.value.clientHeight
  let best = -1
  let bestD2 = Infinity
  for (let i = 0; i < items.length; i++) {
    const it = items[i]
    tmpWorld.copy(it.current).applyMatrix4(starGroup.matrixWorld)
    tmpProj.copy(tmpWorld).project(camera)
    if (tmpProj.z < -1 || tmpProj.z > 1) continue
    const sx = (tmpProj.x * 0.5 + 0.5) * w
    const sy = (-tmpProj.y * 0.5 + 0.5) * h
    const dx = sx - px
    const dy = sy - py
    const d2 = dx * dx + dy * dy
    const dist = Math.max(1, camera.position.distanceTo(tmpWorld))
    const pxSize = Math.min(38, Math.max(3.4, it.size * (580 / dist)))
    const radius = Math.max(14, pxSize * 1.1) // 小星点也给 14px 宽容区，手不用瞄准
    if (d2 <= radius * radius && d2 < bestD2) { best = i; bestD2 = d2 }
  }
  return best
}

function pick() {
  if (!tipEl.value) return
  const idx = hitAt(pointerX, pointerY)
  if (idx < 0) {
    hideTip()
    return
  }
  if (idx !== hoverIndex) {
    hoverIndex = idx
    tip.movie = items[idx].movie
    emit('hover', items[idx].movie)
  }
  tip.x = Math.min(pointerX + 18, host.value.clientWidth - 258)
  tip.y = Math.min(pointerY + 16, host.value.clientHeight - 116)
  tip.on = true
  host.value.style.cursor = 'pointer'
}

function localPoint(e) {
  const rect = renderer?.domElement?.getBoundingClientRect()
  return rect ? { x: e.clientX - rect.left, y: e.clientY - rect.top } : null
}

function onPointerDown(e) {
  downX = e.clientX
  downY = e.clientY
  dragged = false
}

function onPointerMove(e) {
  pointerInside = true
  const p = localPoint(e)
  if (!p) return
  pointerX = p.x
  pointerY = p.y
  if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) dragged = true
}

function onPointerLeave() {
  pointerInside = false
  hideTip()
}

function onClick(e) {
  if (dragged) return // 拖动旋转时不要误进详情
  const p = localPoint(e)
  const idx = p ? hitAt(p.x, p.y) : -1
  if (idx >= 0 && items[idx]) {
    router.push({ name: 'movie', params: { id: items[idx].movie.movie_id } })
  }
}

function renderOnce() {
  if (renderer && scene && camera) renderer.render(scene, camera)
}

function animate() {
  raf = requestAnimationFrame(animate)
  const dt = Math.min(0.05, clock.getDelta())
  // 星点在缓慢旋转：即使鼠标不动，也要每帧重算，星星转到指针下就会亮起来
  if (pointerInside) pick()
  if (props.paused) return
  if (posAttr && items.length) {
    const arr = posAttr.array
    const k = 1 - Math.pow(0.001, dt) // 与帧率无关的平滑插值
    items.forEach((it, i) => {
      it.current.lerp(it.target, k)
      arr[i * 3] = it.current.x
      arr[i * 3 + 1] = it.current.y
      arr[i * 3 + 2] = it.current.z
    })
    posAttr.needsUpdate = true
  }
  starGroup.rotation.y += dt * 0.045
  controls.update()
  renderer.render(scene, camera)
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

onMounted(() => {
  scene = new THREE.Scene()
  camera = new THREE.PerspectiveCamera(62, 1, 0.1, 1200)
  camera.position.set(0, 12, 138)

  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
  renderer.domElement.className = 'pu__canvas'
  host.value.appendChild(renderer.domElement)

  controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.dampingFactor = 0.06
  controls.rotateSpeed = 0.55
  controls.minDistance = 42
  controls.maxDistance = 260
  controls.enablePan = false

  starGroup = new THREE.Group()
  scene.add(starGroup)
  createBackdropStars()
  rebuildData()
  resize()

  renderer.domElement.addEventListener('pointerdown', onPointerDown)
  renderer.domElement.addEventListener('pointermove', onPointerMove)
  renderer.domElement.addEventListener('pointerleave', onPointerLeave)
  renderer.domElement.addEventListener('click', onClick)
  ro = new ResizeObserver(resize)
  ro.observe(host.value)
  animate()
})

watch(() => props.movies, () => { rebuildData(); applyLayout() })
watch(() => props.layout, applyLayout)
watch(() => props.colorMode, applyColors)
watch(() => props.paused, (p) => { if (!p) renderOnce() })

onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  ro?.disconnect()
  if (renderer) {
    renderer.domElement.removeEventListener('pointerdown', onPointerDown)
    renderer.domElement.removeEventListener('pointermove', onPointerMove)
    renderer.domElement.removeEventListener('pointerleave', onPointerLeave)
    renderer.domElement.removeEventListener('click', onClick)
  }
  controls?.dispose()
  geometry?.dispose()
  material?.dispose()
  backdropStars?.geometry?.dispose()
  backdropStars?.material?.dispose()
  renderer?.dispose()
  renderer?.domElement?.remove()
  scene = null
})
</script>

<style scoped>
.pu__host { position: absolute; inset: 0; }
.pu__host :deep(.pu__canvas) { display: block; width: 100%; height: 100%; cursor: grab; }
.pu__host :deep(.pu__canvas:active) { cursor: grabbing; }

/* 悬停卡片：暖白纸面 + 棕金细边，延续 /screen 的编辑式视觉 */
.pu__tip {
  position: absolute;
  z-index: 5;
  width: 246px;
  padding: 10px 12px;
  pointer-events: none;
  background: #FFFCF4;
  border: 1px solid rgba(139, 115, 85, 0.45);
  border-radius: 6px;
  box-shadow: 0 10px 30px rgba(4, 8, 20, 0.45);
  color: #2A1F14;
}
.pu__tip-head { display: flex; align-items: center; gap: 9px; }
.pu__tip-poster { width: 42px; height: 60px; object-fit: cover; border-radius: 3px; flex: none; background: #E4D7BC; }
.pu__tip-body { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.pu__tip-body b { font-family: Georgia, 'Songti SC', serif; font-size: 16px; font-weight: 600; line-height: 1.3; }
.pu__tip-body span { font-size: 13px; color: #8B4513; }
.pu__tip-genre {
  margin-top: 8px; padding-top: 7px;
  border-top: 1px solid rgba(139, 115, 85, 0.22);
  font-size: 12.5px; color: #7D6B52;
}
</style>

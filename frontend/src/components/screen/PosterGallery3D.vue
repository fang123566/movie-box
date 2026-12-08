<template>
  <!--
    海报长廊：滚动穿行的 3D 画廊（复用 dgreenheck/threejs-image-gallery 的
    「真实图片贴平面 + 滚轮驱动」骨架，改成沿走廊直线飞行的相机路径）。
    ⚠️ 海报全部来自真实接口 /api/v1/search/movies 的 poster_url（走 /api/v1/img 代理），
       零 mock、零编造；点击海报 emit select 联动真实影片详情。
  -->
  <div ref="wrap" class="pg3" tabindex="0" @wheel.prevent="onWheel" @keydown="onKey">
    <canvas ref="canvas" class="pg3__canvas" />

    <!-- 刊头：不遮海报，靠左上 -->
    <div class="pg3__head">
      <span class="pg3__kicker">CHAPTER 01 · POSTER CORRIDOR</span>
      <b>滚动，走进片海</b>
      <span class="pg3__sub">两侧是真实海报 · 点击任一张看它的故事</span>
    </div>

    <!-- 底部：进度 + 前后翻 -->
    <div class="pg3__bar">
      <button type="button" aria-label="上一张" @click="step(-1)">‹</button>
      <div class="pg3__track"><i :style="{ width: pct + '%' }" /></div>
      <span class="pg3__count">{{ index + 1 }} / {{ posters.length }}</span>
      <button type="button" aria-label="下一张" @click="step(1)">›</button>
    </div>

    <!-- 当前正对的海报：真实片名/年份/评分 -->
    <div v-if="current" class="pg3__now">
      <span class="pg3__now-year">{{ current.year || '—' }}</span>
      <b>{{ current.title_zh || current.title }}</b>
      <span>{{ (Number(current.rating) || 0).toFixed(1) }} 分 · {{ fmtVotes(current.votes) }}</span>
      <router-link :to="{ name: 'movie', params: { id: current.movie_id } }">看详情 →</router-link>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import * as THREE from 'three'

const props = defineProps({
  movies: { type: Array, default: () => [] },
})
const emit = defineEmits(['select'])

const wrap = ref(null)
const canvas = ref(null)
const index = ref(0)
const pct = ref(0)

/* 取有真实海报的影片，最多 24 部（内存纪律：纹理数量封顶） */
const posters = computed(() =>
  (props.movies || []).filter((m) => m && m.poster_url && m.movie_id).slice(0, 24),
)
const current = computed(() => posters.value[index.value] || null)
const fmtVotes = (v) => {
  const n = Number(v) || 0
  return n >= 10000 ? `${(n / 10000).toFixed(1)} 万人看过` : `${n.toLocaleString('zh-CN')} 人看过`
}

/* ---- three.js 场景（生命周期内全部持有，卸载时统一释放） ---- */
let renderer, scene, camera, raf = 0, ro = null
let targetZ = 4
const posters3d = []
const resources = new Set()
let disposed = false

const GAP = 6.2       // 相邻海报的 z 间距
const START_Z = -8
const WALL_X = 3.4
const EYE_Y = 2.3
const LABEL_W = 2.2
const TILT = 0.42     // 海报朝相机微转，避免完全贴墙导致正面看成窄条

function track(o) {
  if (o && typeof o.dispose === 'function') resources.add(o)
  return o
}

/* 海报下方的中文名牌：CanvasTexture 画真片名/评分，不额外请求 */
function makeLabel(movie) {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 128
  const ctx = c.getContext('2d')
  ctx.clearRect(0, 0, 512, 128)
  ctx.fillStyle = 'rgba(9,14,26,0.82)'
  ctx.fillRect(0, 0, 512, 128)
  ctx.fillStyle = '#E8B65A'
  ctx.fillRect(0, 0, 512, 4)
  ctx.textAlign = 'center'
  ctx.fillStyle = '#F6EFE3'
  ctx.font = 'bold 42px "Songti SC", "Noto Serif SC", serif'
  const title = String(movie.title_zh || movie.title || '').slice(0, 12)
  ctx.fillText(title, 256, 62, 470)
  ctx.fillStyle = '#C7BBA6'
  ctx.font = '26px Georgia, serif'
  ctx.fillText(`${(Number(movie.rating) || 0).toFixed(1)}  ·  ${movie.year || ''}`, 256, 104, 470)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return track(tex)
}

function build() {
  const host = wrap.value
  const cv = canvas.value
  if (!host || !cv || !posters.value.length) return

  // preserveDrawingBuffer 让像素可被回读（自动化回归要验证海报真的画出来了）
  renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: false, preserveDrawingBuffer: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.15

  scene = new THREE.Scene()
  scene.background = new THREE.Color(0x070b14)
  scene.fog = new THREE.Fog(0x070b14, 14, 92)

  camera = new THREE.PerspectiveCamera(62, 1, 0.1, 200)
  camera.position.set(0, EYE_Y, 4)

  scene.add(new THREE.AmbientLight(0x9fb4d0, 0.85))
  const warm = new THREE.DirectionalLight(0xffe3b0, 1.5)
  warm.position.set(2, 8, 6)
  scene.add(warm)
  const fill = new THREE.DirectionalLight(0x6a86b8, 0.7)
  fill.position.set(-3, 4, -10)
  scene.add(fill)

  /* 地面：暖金纵线收束到消失点，给出「穿行」的纵深参照 */
  const floorGeo = track(new THREE.PlaneGeometry(30, 260))
  const floorMat = track(new THREE.MeshStandardMaterial({ color: 0x0d1424, roughness: 0.95, metalness: 0.05 }))
  const floor = new THREE.Mesh(floorGeo, floorMat)
  floor.rotation.x = -Math.PI / 2
  floor.position.set(0, 0, -80)
  scene.add(floor)

  const lineMat = track(new THREE.LineBasicMaterial({ color: 0xE8B65A, transparent: true, opacity: 0.32 }))
  for (const x of [-WALL_X, 0, WALL_X]) {
    const g = track(new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(x, 0.012, 8), new THREE.Vector3(x, 0.012, -170),
    ]))
    scene.add(new THREE.Line(g, lineMat))
  }
  /* 每 6.2 单位一道横向刻度，穿过去时能看见「过了一层」 */
  for (let z = 4; z > -165; z -= GAP) {
    const g = track(new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-WALL_X, 0.014, z), new THREE.Vector3(WALL_X, 0.014, z),
    ]))
    scene.add(new THREE.Line(g, lineMat))
  }

  /* 海报：左右墙交替，平面朝向走廊中心 */
  const loader = new THREE.TextureLoader()
  posters.value.forEach((movie, i) => {
    const side = i % 2 === 0 ? -1 : 1
    const z = START_Z - i * GAP

    const frameGeo = track(new THREE.BoxGeometry(2.44, 3.54, 0.06))
    const frameMat = track(new THREE.MeshStandardMaterial({ color: 0x2a2119, roughness: 0.6, metalness: 0.25 }))
    const frame = new THREE.Mesh(frameGeo, frameMat)
    frame.position.set(side * WALL_X, EYE_Y + 0.15, z)
    frame.rotation.y = side < 0 ? Math.PI / 2 - TILT : -Math.PI / 2 + TILT
    scene.add(frame)

    const tex = track(loader.load(movie.poster_url, undefined, undefined, () => {
      // 加载失败也保留真实片名的名牌，不留空白
    }))
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4)
    const artGeo = track(new THREE.PlaneGeometry(2.2, 3.3))
    const artMat = track(new THREE.MeshStandardMaterial({
      map: tex, color: 0xffffff, roughness: 0.9,
      emissive: new THREE.Color(0x000000), side: THREE.DoubleSide,
    }))
    const art = new THREE.Mesh(artGeo, artMat)
    art.position.set(side * (WALL_X - 0.041), EYE_Y + 0.15, z)
    art.rotation.y = side < 0 ? Math.PI / 2 - TILT : -Math.PI / 2 + TILT
    art.userData = { movie, i }
    scene.add(art)
    posters3d.push({ mesh: art, mat: artMat, z, i })

    const labelGeo = track(new THREE.PlaneGeometry(LABEL_W, 0.55))
    const labelMat = track(new THREE.MeshBasicMaterial({ map: makeLabel(movie), transparent: true, side: THREE.DoubleSide }))
    const label = new THREE.Mesh(labelGeo, labelMat)
    label.position.set(side * (WALL_X - 0.05), EYE_Y - 1.95, z)
    label.rotation.y = side < 0 ? Math.PI / 2 - TILT : -Math.PI / 2 + TILT
    scene.add(label)
  })

  /* 尽头：一道暖金光门，暗示走廊有终点 */
  const glowGeo = track(new THREE.PlaneGeometry(6.4, 5.4))
  const glowMat = track(new THREE.MeshBasicMaterial({ color: 0xF2C66B, transparent: true, opacity: 0.55, fog: false }))
  const glow = new THREE.Mesh(glowGeo, glowMat)
  glow.position.set(0, EYE_Y, START_Z - posters.value.length * GAP - 8)
  scene.add(glow)

  resize()
  ro = new ResizeObserver(resize)
  ro.observe(host)
  host.addEventListener('pointermove', onMove)
  host.addEventListener('click', onClick)
  targetZ = 4
  loop()
}

function resize() {
  if (!renderer || !camera || !wrap.value) return
  const w = wrap.value.clientWidth || 1
  const h = wrap.value.clientHeight || 1
  renderer.setSize(w, h, false)
  camera.aspect = w / h
  camera.updateProjectionMatrix()
}

const raycaster = new THREE.Raycaster()
const pointer = new THREE.Vector2()
let hoverIndex = -1
function pick(ev) {
  if (!camera || !wrap.value) return null
  const r = wrap.value.getBoundingClientRect()
  pointer.x = ((ev.clientX - r.left) / r.width) * 2 - 1
  pointer.y = -((ev.clientY - r.top) / r.height) * 2 + 1
  raycaster.setFromCamera(pointer, camera)
  const hit = raycaster.intersectObjects(posters3d.map((p) => p.mesh), false)[0]
  return hit ? hit.object.userData : null
}
function onMove(ev) {
  const d = pick(ev)
  const next = d ? d.i : -1
  if (next !== hoverIndex) {
    hoverIndex = next
    if (wrap.value) wrap.value.style.cursor = next >= 0 ? 'pointer' : 'default'
  }
}
function onClick(ev) {
  const d = pick(ev)
  if (!d) return
  index.value = d.i
  emit('select', d.movie)
}

function onWheel(ev) {
  const span = posters.value.length * GAP
  targetZ = Math.max(-span - 6, Math.min(4, targetZ - ev.deltaY * 0.024))
}
function onKey(ev) {
  if (ev.key === 'ArrowDown' || ev.key === 'PageDown') { step(1); ev.preventDefault() }
  if (ev.key === 'ArrowUp' || ev.key === 'PageUp') { step(-1); ev.preventDefault() }
}
function step(dir) {
  const next = Math.max(0, Math.min(posters.value.length - 1, index.value + dir))
  index.value = next
  targetZ = START_Z - next * GAP + 3.8
  emit('select', posters.value[next])
}

function loop() {
  if (disposed) return
  raf = requestAnimationFrame(loop)
  if (!camera || !renderer || !scene) return
  camera.position.z += (targetZ - camera.position.z) * 0.09

  /* 当前正对的海报 = 离相机最近的一张；名牌随之更新 */
  let best = 0
  let bestD = Infinity
  for (const p of posters3d) {
    const d = Math.abs(p.z + 3.8 - camera.position.z)
    if (d < bestD) { bestD = d; best = p.i }
  }
  if (best !== index.value) index.value = best
  pct.value = Math.max(0, Math.min(100, (4 - camera.position.z) / (posters.value.length * GAP + 4) * 100))

  /* 悬停/选中海报微微自发光，给出命中反馈 */
  for (const p of posters3d) {
    const on = p.i === hoverIndex || p.i === index.value
    p.mat.emissive.setHex(on ? 0x3a2a12 : 0x000000)
  }
  renderer.render(scene, camera)
}

function dispose() {
  disposed = true
  cancelAnimationFrame(raf)
  if (ro) { ro.disconnect(); ro = null }
  if (wrap.value) {
    wrap.value.removeEventListener('pointermove', onMove)
    wrap.value.removeEventListener('click', onClick)
  }
  resources.forEach((o) => { try { o.dispose() } catch (e) { /* noop */ } })
  resources.clear()
  posters3d.length = 0
  if (renderer) { renderer.dispose(); renderer.forceContextLoss(); renderer = null }
  scene = null
  camera = null
}

onMounted(() => { if (posters.value.length) build() })
onBeforeUnmount(dispose)
</script>

<style scoped>
.pg3 {
  position: absolute;
  inset: 0;
  overflow: hidden;
  border-radius: 2px;
  background: #070b14;
  pointer-events: auto;
  outline: none;
}
.pg3__canvas { display: block; width: 100%; height: 100%; }

.pg3__head {
  position: absolute;
  left: 20px;
  top: 16px;
  display: flex;
  flex-direction: column;
  gap: 3px;
  pointer-events: none;
  text-shadow: 0 2px 12px rgba(0, 0, 0, 0.9);
}
.pg3__kicker { font-family: var(--u-font-tech); font-size: 11px; letter-spacing: 2px; color: #E8B65A; }
.pg3__head b { font-family: Georgia, 'Songti SC', serif; font-size: 24px; font-weight: 400; letter-spacing: 1.2px; color: #F6EFE3; }
.pg3__sub { font-size: 12px; color: #C7BBA6; }

.pg3__bar {
  position: absolute;
  left: 20px;
  right: 20px;
  bottom: 14px;
  display: flex;
  align-items: center;
  gap: 12px;
}
.pg3__bar button {
  flex: none;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  border: 1px solid rgba(232, 182, 90, 0.55);
  background: rgba(9, 14, 26, 0.8);
  color: #F6EFE3;
  font-size: 19px;
  line-height: 1;
  cursor: pointer;
}
.pg3__bar button:hover { background: #E8B65A; color: #2A1E0C; }
.pg3__track { flex: 1; height: 3px; border-radius: 3px; background: rgba(246, 239, 227, 0.16); overflow: hidden; }
.pg3__track i { display: block; height: 100%; background: linear-gradient(90deg, #D7A957, #F2C66B); transition: width .25s ease; }
.pg3__count { flex: none; font-family: Georgia, serif; font-size: 13px; color: #E8B65A; min-width: 54px; text-align: right; }

.pg3__now {
  position: absolute;
  right: 20px;
  top: 16px;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
  padding: 10px 14px;
  border-radius: 2px;
  background: rgba(9, 14, 26, 0.78);
  text-shadow: 0 1px 8px rgba(0, 0, 0, 0.8);
}
.pg3__now-year { font-family: Georgia, serif; font-size: 12px; letter-spacing: 1px; color: #E8B65A; }
.pg3__now b { font-family: Georgia, 'Songti SC', serif; font-size: 18px; font-weight: 400; color: #F6EFE3; }
.pg3__now span { font-size: 12px; color: #C7BBA6; }
.pg3__now a { margin-top: 3px; font-size: 12px; color: #E8B65A; text-decoration: none; }
.pg3__now a:hover { text-decoration: underline; }
</style>

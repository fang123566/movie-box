<template>
  <!--
    海报 3D 画廊 · 开源 Swiper（MIT, GitHub 41k+ stars）的 Coverflow 效果。
    真实海报可拖拽 / 滚轮 / 键盘浏览，点当前海报进影片档案；仅在书页内使用。
    PageFlip 的 disableFlipByClick 已挡整页翻页，这里拖拽不会误翻页。
  -->
  <div v-if="items.length" class="pc">
    <Swiper
      :modules="modules"
      effect="coverflow"
      :coverflow-effect="{ rotate: 38, stretch: 0, depth: 120, modifier: 1.1, slideShadows: true }"
      :slides-per-view="'auto'"
      :centered-slides="true"
      :loop="items.length > 2"
      :grab-cursor="true"
      :speed="650"
      :autoplay="items.length > 2 ? { delay: 2600, disableOnInteraction: true, pauseOnMouseEnter: true } : false"
      :pagination="{ clickable: true, dynamicBullets: true }"
      :keyboard="{ enabled: true }"
      :mousewheel="{ forceToAxis: true }"
      class="pc__swiper"
      @slide-change="onSlide"
    >
      <SwiperSlide v-for="(m, i) in items" :key="m.key" class="pc__slide">
        <button type="button" class="pc__poster" :aria-label="`查看《${m.caption}》`" @click="open(m)">
          <img :src="m.poster" :alt="m.caption" draggable="false" />
          <span class="pc__cap">{{ m.caption }}</span>
        </button>
      </SwiperSlide>
    </Swiper>
    <p class="pc__hint">拖动海报 · 滚轮切换 · 点封面看影片</p>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { Swiper, SwiperSlide } from 'swiper/vue'
import { EffectCoverflow, Pagination, Keyboard, Mousewheel, Autoplay } from 'swiper/modules'
import 'swiper/css'
import 'swiper/css/effect-coverflow'
import 'swiper/css/pagination'

const props = defineProps({ items: { type: Array, default: () => [] } })
const modules = [EffectCoverflow, Pagination, Keyboard, Mousewheel, Autoplay]
const active = ref(0)

function onSlide(sw) { active.value = sw.realIndex }
function open(m) {
  if (m.movieId) window.location.hash = `#/movie/${encodeURIComponent(m.movieId)}`
}
</script>

<style scoped>
.pc { width: 100%; }
.pc__swiper { width: 100%; padding: 10px 0 22px; }
.pc__slide { width: 138px; }
.pc__poster {
  position: relative;
  display: block;
  width: 138px;
  padding: 0;
  border: 2px solid rgba(107, 78, 46, 0.5);
  border-radius: 3px;
  background: #3B2E20;
  overflow: hidden;
  cursor: pointer;
  box-shadow: 0 10px 22px rgba(58, 42, 26, 0.35);
  transition: border-color 0.25s ease, box-shadow 0.25s ease;
}
.pc__poster:hover { border-color: #A63030; box-shadow: 0 14px 28px rgba(120, 40, 30, 0.4); }
.pc__poster img { display: block; width: 100%; height: 196px; object-fit: cover; filter: sepia(0.12); }
.pc__cap {
  position: absolute;
  left: 0; right: 0; bottom: 0;
  padding: 12px 5px 4px;
  font-size: 10.5px;
  line-height: 1.25;
  color: #FFF6E6;
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  background: linear-gradient(180deg, transparent, rgba(42, 31, 20, 0.92));
}
.pc__hint { margin: 0; font-size: 10px; letter-spacing: 0.8px; color: #9A8264; text-align: center; }
.pc :deep(.swiper-pagination-bullet) { background: #8B4513; }
.pc :deep(.swiper-pagination-bullet-active) { background: #A63030; }
</style>

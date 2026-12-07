<template>
  <!--
    海报胶片条：真实海报横排（杂志"图片带"位）。
    齿孔边 + 微怀旧滤镜 + 悬停浮起，铺满整栏宽度。
  -->
  <div v-if="items.length" class="rail" :class="{ 'rail--tight': tight }">
    <div class="rail__strip">
      <figure v-for="m in items" :key="m.key" class="rail__cell" :title="m.caption">
        <span
          class="rail__poster"
          :style="m.poster ? { backgroundImage: `url(${m.poster})` } : {}"
        />
        <figcaption v-if="!tight">{{ m.caption }}</figcaption>
      </figure>
    </div>
  </div>
</template>

<script setup>
defineProps({
  items: { type: Array, default: () => [] }, // [{ key, poster, caption }]
  tight: { type: Boolean, default: false },  // 紧凑模式：只露海报不露字
})
</script>

<style scoped>
.rail {
  flex: 0 0 auto;
  padding: 6px 5px;
  background: #2A1F14;
  border-radius: 2px;
  position: relative;
}
/* 齿孔 */
.rail::before, .rail::after {
  content: '';
  position: absolute;
  left: 6px;
  right: 6px;
  height: 4px;
  background-image: radial-gradient(circle, rgba(251, 246, 233, 0.85) 1.3px, transparent 1.4px);
  background-size: 14px 4px;
  background-repeat: repeat-x;
}
.rail::before { top: 1px; }
.rail::after { bottom: 1px; }
.rail__strip {
  display: flex;
  gap: 6px;
  overflow: hidden;
}
.rail__cell {
  flex: 1 1 0;
  min-width: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.rail__poster {
  display: block;
  height: 86px;
  background: #3B2E20 center/cover no-repeat;
  border: 1px solid rgba(245, 234, 212, 0.18);
  filter: sepia(0.22) saturate(0.94);
  transition: transform 0.25s cubic-bezier(0.2, 0.8, 0.2, 1), filter 0.25s ease;
}
.rail--tight .rail__poster { height: 64px; }
.rail__cell:hover .rail__poster {
  transform: translateY(-4px) scale(1.04);
  filter: sepia(0.05) saturate(1.05);
  box-shadow: 0 8px 16px rgba(0, 0, 0, 0.45);
  z-index: 2;
  position: relative;
}
.rail__cell figcaption {
  font-size: 10px;
  color: #C9B896;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  text-align: center;
  letter-spacing: 0.5px;
}
</style>

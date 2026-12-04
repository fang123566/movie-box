<template>
  <!-- 地区篇 · 左页：主出品国产量榜（点击联动右页散点） -->
  <div class="rb">
    <p class="rb__head">主出品国产量榜 · 点击查看口碑坐标</p>
    <button
      v-for="(r, i) in top"
      :key="r.country"
      type="button"
      class="rb__row"
      :class="{ 'is-on': ui.region === r.country }"
      @click="ui.region = ui.region === r.country ? null : r.country"
    >
      <span class="rb__rank">{{ i + 1 }}</span>
      <span class="rb__country">{{ r.country }}</span>
      <span class="rb__bar"><u :style="{ width: `${(r.movies / max) * 100}%` }" /></span>
      <span class="rb__meta"><b>{{ r.movies }}</b> 部<i v-if="r.avg_rating != null"> · {{ r.avg_rating.toFixed(2) }}</i></span>
    </button>
    <p class="rb__note">按影片的主要出品地归类，一眼看出哪里拍得最多。</p>
  </div>
</template>

<script setup>
import { computed, inject } from 'vue'

const data = inject('mag-data')
const ui = inject('mag-ui')

const top = computed(() => (data.regions?.items || []).slice(0, 10))
const max = computed(() => Math.max(1, ...top.value.map((r) => r.movies)))
</script>

<style scoped>
.rb { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.rb__head { margin: 0 0 8px; font-family: 'Orbitron', sans-serif; font-size: 8.5px; letter-spacing: 2px; color: #9A8264; }
.rb__row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 7px 6px;
  border: none;
  border-bottom: 1px solid rgba(107, 78, 46, 0.14);
  background: transparent;
  cursor: pointer;
  color: inherit;
  transition: background 0.18s ease;
}
.rb__row:hover, .rb__row.is-on { background: rgba(166, 48, 48, 0.07); }
.rb__rank { font-family: Georgia, serif; font-size: 15px; font-weight: 700; color: #A63030; width: 18px; }
.rb__country { width: 92px; min-width: 0; font-size: 12.5px; font-weight: 600; color: #2A1F14; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.rb__bar { flex: 1; height: 10px; background: rgba(107, 78, 46, 0.1); border-radius: 4px; overflow: hidden; }
.rb__bar u { display: block; height: 100%; background: linear-gradient(90deg, #C4A460, #A63030); border-radius: 4px; }
.rb__meta { width: 108px; font-size: 10.5px; color: #6B5A43; text-align: right; }
.rb__meta b { font-family: Georgia, serif; color: #A63030; }
.rb__meta i { font-style: normal; color: #9A8264; }
.rb__note { margin: 10px 0 0; font-size: 9.5px; line-height: 1.7; color: #9A8264; }
</style>

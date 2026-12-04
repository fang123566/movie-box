<template>
  <!-- 类型口碑篇 · 左页：类型均分横向条（点击联动右页位次折线高亮） -->
  <div class="grb">
    <p class="grb__head">类型口碑榜 · 点击高亮右页走势</p>
    <button
      v-for="g in top"
      :key="g.genre"
      type="button"
      class="grb__row"
      :class="{ 'is-on': ui.genre === g.genre }"
      @click="ui.genre = ui.genre === g.genre ? null : g.genre"
    >
      <span class="grb__genre">{{ g.genre }}</span>
      <span class="grb__bar"><u :style="{ width: `${(g.avg_rating / 10) * 100}%` }" /></span>
      <span class="grb__val">{{ g.avg_rating.toFixed(2) }}</span>
      <span class="grb__n">{{ g.movies }} 部</span>
    </button>
    <p class="grb__note">评分来自影片资料，看看观众怎么评价每一类。</p>
  </div>
</template>

<script setup>
import { computed, inject } from 'vue'

const data = inject('mag-data')
const ui = inject('mag-ui')

const top = computed(() =>
  (data.sentiment?.by_genre || [])
    .filter((g) => g.avg_rating != null)
    .sort((a, b) => b.avg_rating - a.avg_rating)
    .slice(0, 10),
)
</script>

<style scoped>
.grb { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.grb__head { margin: 0 0 8px; font-family: 'Orbitron', sans-serif; font-size: 8.5px; letter-spacing: 2px; color: #9A8264; }
.grb__row {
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
.grb__row:hover, .grb__row.is-on { background: rgba(166, 48, 48, 0.07); }
.grb__genre { width: 64px; font-size: 12.5px; font-weight: 600; color: #2A1F14; text-align: right; }
.grb__bar { flex: 1; height: 10px; background: rgba(107, 78, 46, 0.1); border-radius: 5px; overflow: hidden; }
.grb__bar u {
  display: block;
  height: 100%;
  background: linear-gradient(90deg, #C4A460, #A63030);
  border-radius: 5px;
  transition: width 0.5s cubic-bezier(0.2, 0.8, 0.2, 1);
}
.grb__val { font-family: Georgia, serif; font-size: 13px; color: #A63030; width: 36px; }
.grb__n { font-size: 9.5px; color: #9A8264; width: 44px; text-align: right; }
.grb__note { margin: 10px 0 0; font-size: 9.5px; line-height: 1.7; color: #9A8264; }
</style>

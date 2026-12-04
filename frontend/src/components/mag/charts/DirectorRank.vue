<template>
  <!-- 导演篇 · 左页：导演口碑榜（作品均分，≥2 部才进榜），点击联动右页作品谱系 -->
  <div class="dr">
    <p class="dr__head">导演口碑榜 · 点击看作品谱系</p>
    <button
      v-for="(d, i) in top"
      :key="d.name"
      type="button"
      class="dr__row"
      :class="{ 'is-on': ui.director === d.name }"
      @click="ui.director = ui.director === d.name ? null : d.name"
    >
      <span class="dr__rank">{{ i + 1 }}</span>
      <span class="dr__name">{{ d.name }}</span>
      <span class="dr__bar"><u :style="{ width: `${(d.avg / 10) * 100}%` }" /></span>
      <span class="dr__avg">{{ d.avg.toFixed(2) }}</span>
      <span class="dr__cnt">{{ d.count }} 部</span>
    </button>
    <p class="dr__note">只看有评分的作品，均分为简单平均。</p>
  </div>
</template>

<script setup>
import { computed, inject } from 'vue'
import { groupDirectors } from '../chapterStats'

const data = inject('mag-data')
const ui = inject('mag-ui')

const top = computed(() => groupDirectors(data.movies).filter((g) => g.count >= 2).slice(0, 10))
</script>

<style scoped>
.dr { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.dr__head { margin: 0 0 8px; font-family: 'Orbitron', sans-serif; font-size: 8.5px; letter-spacing: 2px; color: #9A8264; }
.dr__row {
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
.dr__row:hover, .dr__row.is-on { background: rgba(166, 48, 48, 0.07); }
.dr__rank { font-family: Georgia, serif; font-size: 15px; font-weight: 700; color: #A63030; width: 18px; }
.dr__name { width: 128px; min-width: 0; font-size: 12.5px; font-weight: 600; color: #2A1F14; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dr__bar { flex: 1; height: 9px; background: rgba(107, 78, 46, 0.1); border-radius: 4px; overflow: hidden; }
.dr__bar u { display: block; height: 100%; background: linear-gradient(90deg, #C4A460, #A63030); border-radius: 4px; }
.dr__avg { font-family: Georgia, serif; font-size: 13px; color: #A63030; width: 38px; text-align: right; }
.dr__cnt { font-size: 9.5px; color: #9A8264; width: 40px; text-align: right; }
.dr__note { margin: 10px 0 0; font-size: 9.5px; line-height: 1.7; color: #9A8264; }
</style>

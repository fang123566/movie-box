<template>
  <!-- 平台分歧篇 · 左页：中西评分差榜单（豆瓣 − TMDB），点击联动右页散点 -->
  <div class="gl">
    <p class="gl__head">评分差榜 · 点击定位右页散点</p>
    <button
      v-for="d in top"
      :key="d.movie_id"
      type="button"
      class="gl__row"
      :class="{ 'is-on': ui.gapPick === d.movie_id }"
      @click="ui.gapPick = ui.gapPick === d.movie_id ? null : d.movie_id"
    >
      <span class="gl__title">{{ d.title || '未命名' }}</span>
      <span class="gl__scale">
        <u class="gl__dot gl__dot--tmdb" :style="{ left: `${pos(d.tmdb_rating)}%` }" :title="`TMDB ${d.tmdb_rating}`" />
        <u class="gl__dot gl__dot--douban" :style="{ left: `${pos(d.douban_rating)}%` }" :title="`豆瓣 ${d.douban_rating}`" />
      </span>
      <span class="gl__gap" :class="d.gap >= 0 ? 'is-pos' : 'is-neg'">
        {{ d.gap >= 0 ? '+' : '' }}{{ d.gap.toFixed(1) }}
      </span>
    </button>
    <p class="gl__legend">
      <i class="gl__lg gl__lg--douban" /> 豆瓣
      <i class="gl__lg gl__lg--tmdb" /> TMDB
      <span class="gl__lg-note">差距 = 豆瓣 − TMDB，正数 = 国内观众更爱</span>
    </p>
  </div>
</template>

<script setup>
import { computed, inject } from 'vue'

const data = inject('mag-data')
const ui = inject('mag-ui')

const top = computed(() =>
  (data.douban?.rating_divergence || [])
    .filter((d) => d.tmdb_rating != null && d.douban_rating != null)
    .slice()
    .sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap))
    .slice(0, 9),
)
const pos = (r) => Math.min(100, Math.max(0, ((r - 5) / 5) * 100))
</script>

<style scoped>
.gl { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.gl__head { margin: 0 0 8px; font-family: 'Orbitron', sans-serif; font-size: 10px; letter-spacing: 2px; color: #9A8264; }
.gl__row {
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
.gl__row:hover, .gl__row.is-on { background: rgba(166, 48, 48, 0.07); }
.gl__title { width: 172px; min-width: 0; font-size: 13.5px; font-weight: 600; color: #2A1F14; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.gl__scale { position: relative; flex: 1; height: 14px; background: linear-gradient(90deg, rgba(107,78,46,0.08), rgba(107,78,46,0.16)); border-radius: 3px; }
.gl__dot { position: absolute; top: 50%; width: 9px; height: 9px; border-radius: 50%; transform: translate(-50%, -50%); transition: left 0.4s ease; }
.gl__dot--douban { background: #C2410C; }
.gl__dot--tmdb { background: #0F766E; }
.gl__gap { font-family: Georgia, serif; font-size: 14.5px; width: 48px; text-align: right; }
.gl__gap.is-pos { color: #A63030; }
.gl__gap.is-neg { color: #0F766E; }
.gl__legend { display: flex; align-items: center; gap: 8px; margin: 10px 0 0; font-size: 11.5px; color: #6B5A43; }
.gl__lg { width: 9px; height: 9px; border-radius: 50%; display: inline-block; }
.gl__lg--douban { background: #C2410C; }
.gl__lg--tmdb { background: #0F766E; }
.gl__lg-note { margin-left: 6px; color: #9A8264; font-size: 11px; }
</style>

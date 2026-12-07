<template>
  <!-- 平台分歧篇 · 右页主屏：豆瓣 × TMDB 评分散点 + y=x 参考线，点击出档案 -->
  <div class="dsc">
    <div ref="el" class="dsc__chart" />
    <div v-if="picked" class="dsc__card">
      <span
        v-if="pickedPoster"
        class="dsc__poster"
        :style="{ backgroundImage: `url(${pickedPoster})` }"
      />
      <div class="dsc__card-main">
        <b>{{ picked.title }}</b>
        <span>{{ picked.year || '年份不详' }} · {{ (picked.genres || []).slice(0, 2).join(' / ') || '类型不详' }}</span>
        <div class="dsc__scores">
          <i class="is-tmdb">TMDB {{ picked.tmdb_rating.toFixed(1) }}</i>
          <i class="is-douban">豆瓣 {{ picked.douban_rating.toFixed(1) }}</i>
          <u :class="picked.gap >= 0 ? 'is-pos' : 'is-neg'">{{ picked.gap >= 0 ? '+' : '' }}{{ picked.gap.toFixed(1) }}</u>
        </div>
      </div>
    </div>
    <p v-else class="dsc__hint">点击散点 · 查看影片双平台档案（左页榜单同步定位）</p>
  </div>
</template>

<script setup>
import { computed, inject, watch } from 'vue'
import { useChart, U } from '../../screen/useChart'

const data = inject('mag-data')
const ui = inject('mag-ui')

const pts = computed(() => (data.douban?.rating_divergence || [])
  .filter((d) => d.tmdb_rating != null && d.douban_rating != null)
  .map((d) => ({ ...d })))

const option = computed(() => ({
  backgroundColor: 'transparent',
  textStyle: { fontFamily: U.cn },
  grid: { left: 44, right: 20, top: 30, bottom: 34 },
  tooltip: {
    backgroundColor: '#FFFDF6',
    borderColor: 'rgba(107,78,46,0.4)',
    textStyle: { color: U.text, fontSize: 11 },
    formatter(p) {
      const d = p.data.meta
      return `<b>${d.title}</b><br/>TMDB ${d.tmdb_rating.toFixed(1)} · 豆瓣 ${d.douban_rating.toFixed(1)}<br/>差距 ${d.gap >= 0 ? '+' : ''}${d.gap.toFixed(1)}`
    },
  },
  xAxis: {
    type: 'value', min: 5.5, max: 9.5, name: 'TMDB',
    nameTextStyle: { fontSize: 9, color: U.text2 },
    axisLabel: { fontSize: 9.5, color: U.text2 },
    splitLine: { lineStyle: { color: U.grid } },
  },
  yAxis: {
    type: 'value', min: 5.5, max: 9.5, name: '豆瓣',
    nameTextStyle: { fontSize: 9, color: U.text2 },
    axisLabel: { fontSize: 9.5, color: U.text2 },
    splitLine: { lineStyle: { color: U.grid } },
  },
  series: [
    {
      type: 'scatter',
      data: pts.value.map((d) => ({
        value: [d.tmdb_rating, d.douban_rating],
        meta: d,
        itemStyle: {
          color: d.gap >= 0 ? '#C2410C' : '#0F766E',
          opacity: ui.gapPick && ui.gapPick !== d.movie_id ? 0.25 : 0.85,
          borderColor: ui.gapPick === d.movie_id ? '#2A1F14' : 'transparent',
          borderWidth: ui.gapPick === d.movie_id ? 2 : 0,
        },
        symbolSize: ui.gapPick === d.movie_id ? 15 : 10,
      })),
      emphasis: { itemStyle: { opacity: 1 } },
    },
    {
      type: 'line',
      data: [[5.5, 5.5], [9.5, 9.5]],
      symbol: 'none',
      silent: true,
      lineStyle: { color: 'rgba(107,78,46,0.5)', type: 'dashed', width: 1 },
      tooltip: { show: false },
    },
  ],
}))

function onClick(p) {
  const id = p.data?.meta?.movie_id
  if (id) ui.gapPick = ui.gapPick === id ? null : id
}
const { el, set } = useChart(() => option.value, { onUpdate: (c) => c.on('click', onClick) })
watch(option, (o) => set(o))

const picked = computed(() => pts.value.find((d) => d.movie_id === ui.gapPick) || null)
const pickedPoster = computed(() => {
  if (!picked.value) return null
  const m = (data.movies || []).find((mv) => String(mv.movie_id) === String(picked.value.movie_id))
  return m?.poster_url || null
})
</script>

<style scoped>
.dsc { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.dsc__chart { flex: 1 1 auto; min-height: 0; }
.dsc__card {
  flex: 0 0 auto;
  margin-top: 8px;
  padding: 10px 14px;
  border: 1px solid rgba(107, 78, 46, 0.35);
  border-left: 3px solid #A63030;
  border-radius: 2px;
  background: #FFFDF6;
  display: flex;
  align-items: center;
  gap: 12px;
  animation: dsc-in 0.28s ease;
}
@keyframes dsc-in { from { opacity: 0; transform: translateY(6px); } }
.dsc__poster {
  width: 46px;
  height: 64px;
  flex: 0 0 auto;
  background: #E4D6BC center/cover no-repeat;
  border: 1px solid rgba(107, 78, 46, 0.3);
  filter: sepia(0.2);
}
.dsc__card-main { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.dsc__card b { font-family: Georgia, 'Songti SC', serif; font-size: 15px; color: #2A1F14; }
.dsc__card > span { font-size: 12px; color: #9A8264; }
.dsc__scores { display: flex; gap: 10px; align-items: center; margin-top: 4px; }
.dsc__scores i { font-style: normal; font-size: 12.5px; padding: 2px 8px; border-radius: 10px; }
.dsc__scores i.is-tmdb { background: rgba(15, 118, 110, 0.12); color: #0F766E; }
.dsc__scores i.is-douban { background: rgba(194, 65, 12, 0.12); color: #C2410C; }
.dsc__scores u { text-decoration: none; font-family: Georgia, serif; font-size: 15.5px; font-weight: 700; }
.dsc__scores u.is-pos { color: #A63030; }
.dsc__scores u.is-neg { color: #0F766E; }
.dsc__hint { margin: 8px 0 0; font-size: 12px; color: #9A8264; letter-spacing: 1px; text-align: center; }
</style>

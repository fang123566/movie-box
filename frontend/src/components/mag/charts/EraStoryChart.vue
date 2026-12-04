<template>
  <!-- 年代卷 · 右页：这一段的高分影片榜 + 类型联动，点击影片查看真实档案 -->
  <div class="esc">
    <p class="esc__head">{{ chapter.zh }} · 高分代表</p>
    <div ref="el" class="esc__chart" />
    <p class="esc__note">{{ conclusion }}</p>
  </div>
</template>

<script setup>
import { computed, inject, watch } from 'vue'
import { useChart, U } from '../../screen/useChart'

const props = defineProps({
  chapter: { type: Object, required: true },
})
const data = inject('mag-data')
const ui = inject('mag-ui')

const era = computed(() => data?.eras?.[props.chapter.key] || null)
const list = computed(() => {
  const movies = [...(era.value?.movies || [])]
    .filter((m) => Number(m.rating) > 0)
    .filter((m) => !ui?.eraGenre || (m.genres_zh || []).includes(ui.eraGenre))
    .sort((a, b) => b.rating - a.rating || (b.votes || 0) - (a.votes || 0))
    .slice(0, 8)
    .reverse()
  return movies
})

const conclusion = computed(() => {
  if (!era.value) return '这一段的影片还在整理中。'
  if (!list.value.length) return '这个类型在这一段还没有收录影片。'
  const best = list.value[list.value.length - 1]
  const genre = ui?.eraGenre ? `「${ui.eraGenre}」` : ''
  return `${genre}${genre ? '中' : ''}评分最高：${best.title || best.title_en || '未命名'} · ${best.rating.toFixed(1)} 分`
})

const option = computed(() => ({
  backgroundColor: 'transparent',
  textStyle: { fontFamily: U.cn },
  grid: { left: 118, right: 58, top: 8, bottom: 22 },
  tooltip: {
    trigger: 'item',
    backgroundColor: '#FFFDF6',
    borderColor: 'rgba(107,78,46,0.4)',
    textStyle: { color: U.text, fontSize: 11 },
    formatter: (p) => {
      const m = p.data?.movie
      if (!m) return ''
      return `<b>${m.title || m.title_en || '未命名'}</b><br/>评分：${m.rating} 分<br/>年份：${m.year || m.release_year || '—'}<br/>类型：${(m.genres_zh || []).join(' / ') || '—'}`
    },
  },
  xAxis: {
    type: 'value',
    min: 0,
    max: 10,
    splitLine: { lineStyle: { color: 'rgba(107,78,46,0.09)' } },
    axisLabel: { fontSize: 9, color: U.text2 },
  },
  yAxis: {
    type: 'category',
    data: list.value.map((m) => String(m.title || m.title_en || '未命名').slice(0, 10)),
    axisTick: { show: false },
    axisLine: { show: false },
    axisLabel: { fontSize: 9.5, color: U.text2 },
  },
  series: [{
    type: 'bar',
    barWidth: '58%',
    data: list.value.map((m) => ({
      value: m.rating,
      movie: m,
      itemStyle: { color: '#A63030', borderRadius: [0, 3, 3, 0] },
    })),
    label: {
      show: true,
      position: 'right',
      fontSize: 9.5,
      color: U.text2,
      formatter: (p) => `${Number(p.value).toFixed(1)} 分`,
    },
  }],
}))

const { el, set } = useChart(() => option.value, {
  onUpdate(chart) {
    chart.off('click')
    chart.on('click', (p) => {
      const m = p.data?.movie
      if (m?.movie_id) window.location.hash = `#/movie/${encodeURIComponent(m.movie_id)}`
    })
  },
})
watch(option, (o) => set(o))
</script>

<style scoped>
.esc { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.esc__head { margin: 0 0 6px; font-family: 'Orbitron', sans-serif; font-size: 8.5px; letter-spacing: 2px; color: #9A8264; }
.esc__chart { flex: 1 1 auto; min-height: 0; }
.esc__note { margin: 6px 0 0; font-size: 9.5px; color: #9A8264; }
</style>

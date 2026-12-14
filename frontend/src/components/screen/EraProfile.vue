<template>
  <!--
    年代流向展厅 · 年代剖面（跟随河流点选联动）
    ------------------------------------------------------------
    单屏大屏的右侧窄栏版本：年代数字 + 真实构成玫瑰图 + 三张真片海报纵向排布。
    数字来自 /insights/matrix，作品来自父组件的热门真片；海报可点进详情。
  -->
  <div class="erp">
    <div class="erp__yearrow">
      <div class="erp__year"><b>{{ decade }}</b><span>s</span></div>
      <div class="erp__summary">
        <p class="erp__stat">这一年代收录 <b>{{ total }}</b> 部影片</p>
        <p class="erp__lead">{{ lead }}</p>
      </div>
    </div>

    <div class="erp__chart-wrap">
      <div ref="el" class="erp__chart" />
      <p v-if="!rows.length" class="erp__empty">年代数据加载中…</p>
    </div>

    <div class="erp__posters">
      <p class="erp__poster-title">{{ genre ? `${genre} · 代表作` : '这一年代 · 代表作' }}</p>
      <div class="erp__posters-row">
        <RouterLink
          v-for="m in picks"
          :key="m.movie_id"
          class="erp__poster"
          :to="`/movie/${m.movie_id}`"
          :title="`${m.title} · ${m.rating}`"
        >
          <img v-if="m.poster_url" :src="m.poster_url" :alt="m.title" />
          <span>{{ m.title }}</span>
        </RouterLink>
      </div>
      <p v-if="!picks.length" class="erp__none">这一格暂无带海报的真片</p>
    </div>
  </div>
</template>

<script setup>
import { computed, watch } from 'vue'
import { useChart, U } from './useChart'

const props = defineProps({
  matrix: { type: Object, default: null },
  movies: { type: Array, default: () => [] },
  pick: { type: Object, default: null },
})

const COLORS = ['#A0522D', '#5B7A70', '#9C7A47', '#6C839B', '#85749A', '#8B6B47', '#7E8B6C', '#7E8B6C']
const allRows = computed(() => props.matrix?.rows || [])
const countOf = (r, d) => (r?.cells || []).find((c) => c.decade === d)?.movies || 0
const totalOf = (d) => allRows.value.reduce((s, r) => s + countOf(r, d), 0)

const peakDecade = computed(() => {
  const ds = props.matrix?.decades || []
  return ds.length ? ds.reduce((a, b) => (totalOf(b) > totalOf(a) ? b : a)) : null
})
const decade = computed(() => props.pick?.decade || peakDecade.value)
const genre = computed(() => props.pick?.genre || null)

const rows = computed(() => [...allRows.value]
  .map((r, i) => ({ name: r.genre, value: countOf(r, decade.value), color: COLORS[i % COLORS.length] }))
  .filter((r) => r.value > 0)
  .sort((a, b) => b.value - a.value)
  .slice(0, 8))
const total = computed(() => totalOf(decade.value))
const lead = computed(() => {
  const top = rows.value[0]
  if (!top || !total.value) return '还没有这一年代的真实数据'
  return `${top.name}最多，${top.value} 部，占这一年代 ${Math.round((top.value / total.value) * 100)}%`
})

const picks = computed(() => {
  const d = decade.value
  const pool = (props.movies || []).filter((m) => {
    const y = Number(m.year)
    return y && Math.floor(y / 10) * 10 === d
  })
  const matched = genre.value
    ? pool.filter((m) => (m.genres_zh || []).includes(genre.value) || (m.genres || []).includes(genre.value))
    : pool
  const list = matched.length ? matched : pool
  return [...list]
    .sort((a, b) =>
      (Number(b.rating) * Math.log10(Number(b.votes || 0) + 10)) -
      (Number(a.rating) * Math.log10(Number(a.votes || 0) + 10)))
    .slice(0, 3)
})

const option = computed(() => ({
  backgroundColor: 'transparent',
  animationDuration: 1200,
  animationEasing: 'cubicOut',
  color: rows.value.map((r) => r.color),
  textStyle: { fontFamily: U.cn },
  tooltip: {
    trigger: 'item',
    backgroundColor: 'rgba(253,250,244,.97)',
    borderColor: 'rgba(139,69,19,.35)',
    textStyle: { color: U.text, fontSize: 14 },
    formatter: (p) => `${p.name} ${p.value} 部 · ${p.percent}%`,
  },
  series: [{
    type: 'pie',
    roseType: 'radius',
    radius: ['16%', '68%'],
    center: ['50%', '50%'],
    minAngle: 4,
    label: { show: true, color: '#4A3A28', fontSize: 10.5, formatter: (p) => String(p.name).slice(0, 3) },
    labelLine: { length: 3, length2: 3, lineStyle: { color: 'rgba(107,78,46,.4)' } },
    itemStyle: { borderColor: '#FFFDF7', borderWidth: 2 },
    emphasis: { scaleSize: 5, label: { fontSize: 14, fontWeight: 800 } },
    data: rows.value.map((r) => ({ name: r.name, value: r.value })),
  }],
}))

const { el, set } = useChart(() => option.value)
watch(option, (o) => set(o))
</script>

<style scoped>
.erp { display: flex; flex-direction: column; height: 100%; min-height: 0; }

/* ⭐ 年代数字 + 一句真解读：窄栏里左右排放不下，改为上下两行，杜绝文字竖排 */
.erp__yearrow {
  flex: none; display: flex; align-items: center; gap: 11px;
  padding-bottom: 7px; border-bottom: 1px solid rgba(107, 78, 46, .16);
}
.erp__year { font-family: Georgia, serif; color: #A0522D; line-height: .9; white-space: nowrap; flex: none; }
.erp__year b { font-size: clamp(34px, 3.2vw, 46px); font-weight: 700; }
.erp__year span { font-size: .45em; margin-left: 1px; }
.erp__summary { min-width: 0; flex: 1 1 auto; }
/* 窄栏里文字允许折成两行完整显示（之前竖排是被 flex 压成 1 字宽，不是换行本身的问题） */
.erp__stat, .erp__lead {
  margin: 0; overflow-wrap: break-word; word-break: break-all;
}
.erp__stat { font-size: 12.5px; color: #5B4730; line-height: 1.45; }
.erp__stat b { font-family: Georgia, serif; font-size: 16px; color: #8B4513; }
.erp__lead { margin-top: 2px; font-size: 12px; line-height: 1.4; color: #6B5238; }

/* 玫瑰图 */
/* 字号调大后年代数字与海报行会吃掉高度，这里给玫瑰图留硬底线，避免被压成 0 */
.erp__chart-wrap { position: relative; flex: 1 1 62px; min-height: 62px; }
.erp__chart { position: absolute; inset: 0; }
.erp__empty { position: absolute; inset: 0; display: grid; place-items: center; font-size: 14px; color: #8B7355; }

/* 三张真片海报：2:3 完整显示 */
.erp__posters {
  flex: none; padding-top: 5px;
  border-top: 1px solid rgba(107, 78, 46, .16);
}
.erp__poster-title { margin: 0 0 4px; font-size: 13.5px; font-weight: 700; color: #6B5238; letter-spacing: .5px; }
.erp__posters-row { display: flex; gap: 8px; }
.erp__poster {
  flex: 1 1 0; min-width: 0; text-decoration: none; color: #4A3A28;
}
.erp__poster img {
  display: block; width: 100%; max-height: 74px; aspect-ratio: 2 / 3;
  object-fit: cover; object-position: center top;
  border: 1px solid rgba(107, 78, 46, .3); border-radius: 2px;
}
.erp__poster span {
  display: block; margin-top: 4px; font-size: 12.5px; line-height: 1.3;
  overflow: hidden; white-space: nowrap; text-overflow: ellipsis;
}
.erp__poster:hover span { color: #9A3412; text-decoration: underline; }
.erp__none { margin: 4px 0 0; font-size: 13px; color: #8B7355; }
</style>

<template>
  <!--
    年代卷 · 右页：八个年代用八种不同图形讲同一批真实影片，
    不再清一色横向长条。散点 / 环图 / 棒棒糖 / 气泡 / 关系网 /
    柱线双轴 / 热力 / 片名词云，全部由该年代检索结果现算。
  -->
  <MagPageShell side="right" :page-no="pageNo" :running="`${chapter.zh} · ${chapter.en}`">
    <div class="erc">
      <div class="erc__head">
        <span class="erc__kicker">{{ kicker }}</span>
        <h3>{{ heading }}</h3>
      </div>
      <div ref="el" class="erc__chart" />
      <p class="erc__note">{{ conclusion }}</p>
    </div>
  </MagPageShell>
</template>

<script setup>
import { computed, inject, watch } from 'vue'
import MagPageShell from './MagPageShell.vue'
import { useChart, U } from '../screen/useChart'

const props = defineProps({
  chapter: { type: Object, required: true },
  data: { type: Object, required: true },
  pageNo: { type: Number, default: 0 },
})
const data = inject('mag-data')
const ui = inject('mag-ui')

const VARIANTS = { era1: 1, era2: 2, era3: 3, era4: 4, era5: 5, era6: 6, era7: 7, era8: 8 }
const variant = computed(() => VARIANTS[props.chapter.key] || 1)

const era = computed(() => data?.eras?.[props.chapter.key] || null)
const movies = computed(() => era.value?.movies || [])
const rated = computed(() => movies.value.filter((m) => Number(m.rating) > 0))
const genres = computed(() => era.value?.genres || [])
const top = computed(() => [...rated.value].sort((a, b) => b.rating - a.rating || (b.votes || 0) - (a.votes || 0)).slice(0, 8))

const HEADINGS = {
  1: ['YEAR × RATING', '老片都藏在哪一年'],
  2: ['GENRE MIX', '九十年代的类型拼图'],
  3: ['HIGH SCORES', '新世纪的高分代表'],
  4: ['VOICES × SCORES', '人气与口碑，未必同行'],
  5: ['GENRE CONSTELLATION', '类型之间的亲疏'],
  6: ['QUANTITY × QUALITY', '谁的产量高，谁的口碑好'],
  7: ['THREE YEARS', '三年的类型潮汐'],
  8: ['RIGHT NOW', '此刻被记住的片名'],
}
const kicker = computed(() => HEADINGS[variant.value][0])
const heading = computed(() => HEADINGS[variant.value][1])

const yearCounts = computed(() => {
  const m = new Map()
  for (const mv of rated.value) {
    const y = Number(mv.year || mv.release_year)
    if (y >= 1900 && y <= 2030) m.set(y, (m.get(y) || 0) + 1)
  }
  return [...m.entries()].sort((a, b) => a[0] - b[0])
})
const yearAverages = computed(() => {
  const m = new Map()
  for (const mv of rated.value) {
    const y = Number(mv.year || mv.release_year)
    if (y < 1900 || y > 2030) continue
    const g = m.get(y) || { sum: 0, n: 0 }
    g.sum += Number(mv.rating); g.n += 1; m.set(y, g)
  }
  return [...m.entries()].map(([y, g]) => [y, Number((g.sum / g.n).toFixed(2))])
})
const genreAverages = computed(() => {
  const m = new Map()
  for (const mv of rated.value) {
    for (const g of mv.genres_zh || []) {
      const x = m.get(g) || { sum: 0, n: 0 }
      x.sum += Number(mv.rating); x.n += 1; m.set(g, x)
    }
  }
  return m
})
const coOccurrences = computed(() => {
  const names = genres.value.slice(0, 8).map((g) => g.genre)
  const pairs = new Map()
  for (const mv of movies.value) {
    const gs = (mv.genres_zh || []).filter((g) => names.includes(g))
    for (let i = 0; i < gs.length; i++) for (let j = i + 1; j < gs.length; j++) {
      const key = [gs[i], gs[j]].sort().join('|')
      pairs.set(key, (pairs.get(key) || 0) + 1)
    }
  }
  return [...pairs.entries()].map(([key, value]) => {
    const [source, target] = key.split('|')
    return { source, target, value }
  }).sort((a, b) => b.value - a.value).slice(0, 18)
})

const conclusion = computed(() => {
  const g = genres.value
  if (!rated.value.length) return '这一段的影片还在整理中。'
  switch (variant.value) {
    case 1: {
      const y = yearCounts.value.reduce((a, b) => (b[1] > (a?.[1] || 0) ? b : a), null)
      return y ? `${y[0]} 年收录最多（${y[1]} 部）· 点开任一光点看影片` : '点开任一光点看影片'
    }
    case 2:
      return g.length ? `${g[0].genre}最多（${g[0].count} 部）· 环越大，这一类越常见` : '点开扇区看类型'
    case 3: {
      const b = top.value[0]
      return b ? `榜首《${titleOf(b)}》${Number(b.rating).toFixed(1)} 分 · 点条目进档案` : '高分影片正在整理'
    }
    case 4: {
      const b = [...rated.value].sort((a, c) => (c.votes || 0) - (a.votes || 0))[0]
      return b ? `最具人气：《${titleOf(b)}》${(b.votes || 0).toLocaleString()} 票 · ${Number(b.rating).toFixed(1)} 分` : '点气泡看影片'
    }
    case 5: {
      const p = coOccurrences.value[0]
      return p ? `最常一起出现：${p.source} × ${p.target}（${p.value} 部）· 可拖拽` : '类型之间还没有足够线索'
    }
    case 6: {
      const byCount = g[0]
      const byRating = g.slice(0, 8).map((x) => ({ ...x, avg: genreAverages.value.get(x.genre)?.sum / (genreAverages.value.get(x.genre)?.n || 1) || 0 }))
        .sort((a, b) => b.avg - a.avg)[0]
      return byCount && byRating ? `产量最高：${byCount.genre}（${byCount.count} 部）· 口碑最高：${byRating.genre}（${byRating.avg.toFixed(1)} 分）` : '类型数据正在整理'
    }
    case 7: {
      const y = yearCounts.value.reduce((a, b) => (b[1] > (a?.[1] || 0) ? b : a), null)
      return y ? `${y[0]} 年最热闹（${y[1]} 部）· 颜色越深，那一格越多` : '年份数据正在整理'
    }
    case 8: {
      const b = [...rated.value].sort((a, c) => (c.votes || 0) - (a.votes || 0))[0]
      return b ? `被提起最多：《${titleOf(b)}》· ${b.votes?.toLocaleString?.() || '—'} 票` : '词云正在整理'
    }
    default: return ''
  }
})

function titleOf(m) { return m?.title || m?.title_zh || m?.title_en || '未命名' }
function short(m) { return String(titleOf(m)).slice(0, 10) }
function go(m) { if (m?.movie_id) window.location.hash = `#/movie/${encodeURIComponent(m.movie_id)}` }
const byName = computed(() => {
  const m = new Map()
  for (const mv of rated.value) m.set(titleOf(mv), mv)
  return m
})

const option = computed(() => {
  const g = genres.value
  switch (variant.value) {
    // 01 年份 × 评分：点越大，看过的人越多
    case 1: return {
      backgroundColor: 'transparent',
      textStyle: { fontFamily: U.cn },
      grid: { left: 44, right: 18, top: 24, bottom: 34 },
      tooltip: {
        trigger: 'item', backgroundColor: '#FFFDF6', borderColor: 'rgba(107,78,46,0.4)',
        textStyle: { color: U.text, fontSize: 11 },
        formatter: (p) => p.data?.item
          ? `<b>《${titleOf(p.data.item)}》</b><br/>${p.data.item.year || '—'} 年 · ${p.data.item.rating} 分<br/>${(p.data.item.votes || 0).toLocaleString()} 人看过`
          : `${p.data?.[0] || ''} 年均分 ${p.data?.[1] || ''}`,
      },
      xAxis: {
        type: 'value', name: '年份', nameTextStyle: { fontSize: 9, color: U.text2 },
        min: (yearCounts.value[0]?.[0] || 1930) - 2, max: (yearCounts.value.at(-1)?.[0] || 1990) + 2,
        axisLabel: { fontSize: 9, color: U.text2 }, splitLine: { show: false },
        axisLine: { lineStyle: { color: U.grid } },
      },
      yAxis: {
        type: 'value', min: 0, max: 10, name: '评分', nameTextStyle: { fontSize: 9, color: U.text2 },
        axisLabel: { fontSize: 9, color: U.text2 }, splitLine: { lineStyle: { color: 'rgba(107,78,46,0.09)' } },
      },
      series: [
        { type: 'line', data: yearAverages.value, smooth: true, symbol: 'none', lineStyle: { color: 'rgba(166,124,46,0.55)', width: 1.5, type: 'dashed' }, silent: true },
        {
          type: 'scatter',
          data: rated.value.map((m) => ({
            value: [Number(m.year || m.release_year), Number(m.rating)], item: m,
            symbolSize: Math.max(7, Math.min(26, Math.sqrt(Number(m.votes) || 1) / 2.3)),
            itemStyle: { color: 'rgba(166,48,48,0.72)', borderColor: '#FFFDF6', borderWidth: 1 },
          })),
        },
      ],
    }

    // 02 类型环图
    case 2: return {
      backgroundColor: 'transparent',
      textStyle: { fontFamily: U.cn },
      color: ['#A63030', '#C4A460', '#8B7355', '#0F766E', '#4A7FB5', '#B45309', '#7D6B52', '#6D28D9', '#9A8264', '#C2410C'],
      tooltip: {
        trigger: 'item', backgroundColor: '#FFFDF6', borderColor: 'rgba(107,78,46,0.4)',
        textStyle: { color: U.text, fontSize: 11 }, formatter: (p) => `${p.name}：${p.value} 部`,
      },
      legend: { type: 'scroll', bottom: 0, textStyle: { fontSize: 9, color: U.text2 }, itemWidth: 9, itemHeight: 9 },
      series: [{
        type: 'pie', radius: ['38%', '68%'], center: ['50%', '46%'],
        avoidLabelOverlap: true, minAngle: 3,
        itemStyle: { borderColor: '#FBF6E9', borderWidth: 2 },
        label: { show: true, fontSize: 9, color: U.text, formatter: (p) => `${p.name} ${p.value}` },
        labelLine: { length: 7, length2: 6 },
        data: g.slice(0, 9).map((x) => ({ name: x.genre, value: x.count })),
      }],
      graphic: [{ type: 'text', left: 'center', top: '38%', style: { text: `${g.reduce((s, x) => s + x.count, 0)}`, font: `700 24px Georgia`, fill: '#8B4513' } },
        { type: 'text', left: 'center', top: '49%', style: { text: '类型次数', font: `10px ${U.cn}`, fill: U.text2 } }],
    }

    // 03 棒棒糖高分榜
    case 3: {
      const list = [...top.value].slice(0, 7).reverse()
      return {
        backgroundColor: 'transparent', textStyle: { fontFamily: U.cn },
        grid: { left: 112, right: 46, top: 14, bottom: 28 },
        tooltip: {
          trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: '#FFFDF6',
          borderColor: 'rgba(107,78,46,0.4)', textStyle: { color: U.text, fontSize: 11 },
          formatter: (ps) => {
            const m = ps[0]?.data?.item
            return m ? `<b>《${titleOf(m)}》</b><br/>${m.year || '—'} · ${m.director || '—'}<br/>${m.rating} 分` : ''
          },
        },
        xAxis: { type: 'value', min: 0, max: 10, axisLabel: { fontSize: 9, color: U.text2 }, splitLine: { lineStyle: { color: 'rgba(107,78,46,0.09)' } } },
        yAxis: { type: 'category', data: list.map(short), axisTick: { show: false }, axisLine: { show: false }, axisLabel: { fontSize: 9.5, color: U.text2 } },
        series: [
          { type: 'bar', barWidth: 5, silent: true, showBackground: true, backgroundStyle: { color: 'rgba(166,124,46,0.12)', borderRadius: 4 }, itemStyle: { color: 'rgba(166,124,46,0.55)', borderRadius: 4 }, data: list.map((m) => Number(m.rating)) },
          {
            type: 'scatter', symbolSize: 13,
            itemStyle: { color: '#A63030', borderColor: '#FFFDF6', borderWidth: 1.5 },
            label: { show: true, position: 'right', formatter: (p) => Number(p.value[0]).toFixed(1), fontSize: 9.5, color: U.text2 },
            data: list.map((m) => ({ value: [Number(m.rating), short(m)], item: m })),
          },
        ],
      }
    }

    // 04 人气 × 评分气泡
    case 4: {
      const palette = ['#A63030', '#C4A460', '#0F766E', '#4A7FB5', '#8B7355', '#B45309']
      const mainGenre = new Map(g.slice(0, 6).map((x, i) => [x.genre, palette[i % palette.length]]))
      const votes = rated.value.filter((m) => Number(m.votes) > 0)
      return {
        backgroundColor: 'transparent', textStyle: { fontFamily: U.cn },
        grid: { left: 44, right: 20, top: 20, bottom: 36 },
        tooltip: {
          trigger: 'item', backgroundColor: '#FFFDF6', borderColor: 'rgba(107,78,46,0.4)',
          textStyle: { color: U.text, fontSize: 11 },
          formatter: (p) => p.data?.item
            ? `<b>《${titleOf(p.data.item)}》</b><br/>${p.data.item.rating} 分 · ${(p.data.item.votes || 0).toLocaleString()} 票<br/>${(p.data.item.genres_zh || []).slice(0, 2).join(' / ')}`
            : '',
        },
        xAxis: {
          type: 'log', name: '看过的人', nameLocation: 'middle', nameGap: 24,
          nameTextStyle: { fontSize: 9, color: U.text2 },
          axisLabel: { fontSize: 9, color: U.text2, formatter: (v) => v >= 10000 ? `${v / 10000}万` : v },
          splitLine: { lineStyle: { color: 'rgba(107,78,46,0.08)' } },
        },
        yAxis: { type: 'value', min: 0, max: 10, name: '评分', nameTextStyle: { fontSize: 9, color: U.text2 }, axisLabel: { fontSize: 9, color: U.text2 }, splitLine: { lineStyle: { color: 'rgba(107,78,46,0.09)' } } },
        series: [{
          type: 'scatter',
          data: votes.slice(0, 80).map((m) => ({
            value: [Number(m.votes), Number(m.rating)], item: m,
            symbolSize: Math.max(8, Math.min(28, 7 + Number(m.rating) * 1.4)),
            itemStyle: {
              color: mainGenre.get((m.genres_zh || [])[0]) || 'rgba(139,115,85,0.7)',
              opacity: 0.82, borderColor: '#FFFDF6', borderWidth: 1,
            },
          })),
          markLine: {
            silent: true, symbol: 'none', lineStyle: { color: 'rgba(107,78,46,0.3)', type: 'dashed' },
            label: { fontSize: 9, color: U.text2 },
            data: [{ yAxis: 8, name: '8 分' }],
          },
        }],
      }
    }

    // 05 类型共现关系网
    case 5: {
      const nodes = g.slice(0, 8).map((x) => ({ name: x.genre, value: x.count, symbolSize: 20 + Math.sqrt(x.count) * 4, itemStyle: { color: x.genre === ui?.eraGenre ? '#A63030' : '#C4A460' } }))
      return {
        backgroundColor: 'transparent', textStyle: { fontFamily: U.cn },
        tooltip: {
          trigger: 'item', backgroundColor: '#FFFDF6', borderColor: 'rgba(107,78,46,0.4)',
          textStyle: { color: U.text, fontSize: 11 },
          formatter: (p) => p.dataType === 'edge' ? `${p.data.source} × ${p.data.target}<br/>同片出现 ${p.data.value} 部` : `${p.name}：${p.value} 部`,
        },
        legend: [{ data: nodes.map((n) => n.name), bottom: 0, textStyle: { fontSize: 9, color: U.text2 }, itemWidth: 8, itemHeight: 8, type: 'scroll' }],
        series: [{
          type: 'graph', layout: 'circular', roam: true, draggable: true,
          center: ['50%', '50%'], radius: '70%',
          edgeSymbol: ['none', 'none'], label: { show: true, fontSize: 10, color: U.text },
          lineStyle: { color: 'source', opacity: 0.4, curveness: 0.18, width: 1.4 },
          emphasis: { focus: 'adjacency', lineStyle: { width: 3, opacity: 0.9 } },
          data: nodes, links: coOccurrences.value,
        }],
      }
    }

    // 06 数量 × 口碑双轴
    case 6: {
      const list = g.slice(0, 8)
      const avgs = list.map((x) => {
        const a = genreAverages.value.get(x.genre)
        return a ? Number((a.sum / a.n).toFixed(2)) : 0
      })
      return {
        backgroundColor: 'transparent', textStyle: { fontFamily: U.cn },
        grid: { left: 38, right: 38, top: 26, bottom: 44 },
        tooltip: {
          trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: '#FFFDF6',
          borderColor: 'rgba(107,78,46,0.4)', textStyle: { color: U.text, fontSize: 11 },
        },
        legend: { top: 0, textStyle: { fontSize: 9, color: U.text2 }, itemWidth: 10, itemHeight: 8 },
        xAxis: { type: 'category', data: list.map((x) => x.genre), axisLabel: { fontSize: 9, color: U.text2, interval: 0, rotate: list.length > 6 ? 22 : 0 }, axisTick: { show: false } },
        yAxis: [
          { type: 'value', name: '部数', nameTextStyle: { fontSize: 9, color: U.text2 }, axisLabel: { fontSize: 9, color: U.text2 }, splitLine: { lineStyle: { color: 'rgba(107,78,46,0.08)' } } },
          { type: 'value', min: 0, max: 10, name: '均分', nameTextStyle: { fontSize: 9, color: U.text2 }, axisLabel: { fontSize: 9, color: U.text2 }, splitLine: { show: false } },
        ],
        series: [
          { name: '收录影片', type: 'bar', barWidth: '46%', itemStyle: { color: 'rgba(166,124,46,0.8)', borderRadius: [3, 3, 0, 0] }, data: list.map((x) => x.count) },
          { name: '真实均分', type: 'line', yAxisIndex: 1, smooth: true, symbol: 'circle', symbolSize: 7, lineStyle: { color: '#A63030', width: 2 }, itemStyle: { color: '#A63030' }, data: avgs },
        ],
      }
    }

    // 07 年份 × 类型热力
    case 7: {
      const years = yearCounts.value.map((x) => String(x[0]))
      const gs = g.slice(0, 7).map((x) => x.genre)
      const counts = new Map()
      for (const mv of rated.value) {
        const y = String(mv.year || mv.release_year)
        for (const gn of mv.genres_zh || []) {
          if (!gs.includes(gn)) continue
          const k = `${y}|${gn}`
          counts.set(k, (counts.get(k) || 0) + 1)
        }
      }
      const data = []
      years.forEach((y, yi) => gs.forEach((gn, gi) => {
        const v = counts.get(`${y}|${gn}`) || 0
        if (v) data.push([yi, gi, v])
      }))
      return {
        backgroundColor: 'transparent', textStyle: { fontFamily: U.cn },
        grid: { left: 62, right: 18, top: 16, bottom: 42 },
        tooltip: {
          position: 'top', backgroundColor: '#FFFDF6', borderColor: 'rgba(107,78,46,0.4)',
          textStyle: { color: U.text, fontSize: 11 },
          formatter: (p) => `${years[p.data[0]]} 年 · ${gs[p.data[1]]}<br/>${p.data[2]} 部`,
        },
        xAxis: { type: 'category', data: years, axisLabel: { fontSize: 9, color: U.text2 }, axisTick: { show: false }, splitArea: { show: true } },
        yAxis: { type: 'category', data: gs, axisLabel: { fontSize: 9, color: U.text2 }, axisTick: { show: false }, splitArea: { show: true } },
        visualMap: {
          min: 0, max: Math.max(3, ...data.map((d) => d[2])), calculable: true, orient: 'horizontal',
          left: 'center', bottom: 0, itemWidth: 9, itemHeight: 74, textStyle: { fontSize: 9, color: U.text2 },
          inRange: { color: ['#FBF6E9', '#E6C887', '#C4A460', '#A63030'] },
        },
        series: [{ type: 'heatmap', data, label: { show: true, fontSize: 9, color: '#FFFDF6' }, itemStyle: { borderColor: '#FBF6E9', borderWidth: 1 } }],
      }
    }

    // 08 片名词云
    case 8: {
      const colors = ['#A63030', '#C4A460', '#8B7355', '#0F766E', '#4A7FB5', '#B45309']
      const list = [...rated.value].sort((a, b) => (b.votes || 0) - (a.votes || 0)).slice(0, 28)
      return {
        backgroundColor: 'transparent', textStyle: { fontFamily: U.cn },
        tooltip: {
          backgroundColor: '#FFFDF6', borderColor: 'rgba(107,78,46,0.4)', textStyle: { color: U.text, fontSize: 11 },
          formatter: (p) => {
            const m = byName.value.get(p.name)
            return m ? `<b>《${p.name}》</b><br/>${m.rating} 分 · ${(m.votes || 0).toLocaleString()} 票` : p.name
          },
        },
        series: [{
          type: 'wordCloud', shape: 'circle', gridSize: 6, sizeRange: [14, 42],
          rotationRange: [0, 0], rotationStep: 0, left: 'center', top: 'center', width: '96%', height: '96%',
          drawOutOfBound: false,
          textStyle: { fontFamily: U.cn, fontWeight: 'bold', color: () => colors[Math.floor(Math.random() * colors.length)] },
          emphasis: { textStyle: { color: '#8B4513' } },
          data: list.map((m) => ({
            name: titleOf(m), value: Number(Math.max(1, (m.votes || 1) / 1000 * Number(m.rating || 6)).toFixed(1)),
          })),
        }],
      }
    }
    default: return { backgroundColor: 'transparent' }
  }
})

const { el, set } = useChart(() => option.value, {
  onUpdate(chart) {
    chart.off('click')
    chart.on('click', (p) => {
      if (p.data?.item?.movie_id) return go(p.data.item)
      const name = p.data?.item ? titleOf(p.data.item) : p.name
      const m = name && byName.value.get(name)
      if (m) return go(m)
      if (variant.value === 2 && name && ui) {
        ui.eraGenre = ui.eraGenre === name ? null : name
      }
    })
  },
})
watch(option, (o) => set(o))
</script>

<style scoped>
.erc { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.erc__head { flex: 0 0 auto; margin-bottom: 8px; }
.erc__kicker { font-family: 'Orbitron', sans-serif; font-size: 8px; letter-spacing: 2.4px; color: #9A8264; }
.erc__head h3 { margin: 4px 0 0; font-family: Georgia, 'Songti SC', serif; font-size: 21px; color: #2A1F14; }
.erc__chart { flex: 1 1 auto; min-height: 0; }
.erc__note { flex: 0 0 auto; margin: 8px 0 0; padding-top: 7px; border-top: 1px solid rgba(107, 78, 46, 0.2); font-size: 9.5px; line-height: 1.6; color: #8A7355; }
</style>

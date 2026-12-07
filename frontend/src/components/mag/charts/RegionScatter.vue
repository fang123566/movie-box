<template>
  <!-- 地区篇 · 右页主屏：产量 × 口碑散点（气泡=平均票数），点击定位 -->
  <div class="rs">
    <div ref="el" class="rs__chart" />
    <div v-if="picked" class="rs__card">
      <b>{{ picked.country }}</b>
      <span>{{ picked.movies }} 部作品 · 均分 {{ picked.avg_rating?.toFixed(2) || '—' }} · 平均票数 {{ picked.avg_votes?.toLocaleString() || '—' }}</span>
    </div>
    <p v-else class="rs__hint">点击气泡 · 查看地区档案（左页榜单同步定位）</p>
  </div>
</template>

<script setup>
import { computed, inject, watch } from 'vue'
import { useChart, U } from '../../screen/useChart'

const data = inject('mag-data')
const ui = inject('mag-ui')

const items = computed(() => (data.regions?.items || []).filter((r) => r.avg_rating != null))

const option = computed(() => {
  const maxVotes = Math.max(1, ...items.value.map((r) => r.avg_votes || 0))
  return {
    backgroundColor: 'transparent',
    textStyle: { fontFamily: U.cn },
    grid: { left: 46, right: 24, top: 30, bottom: 34 },
    tooltip: {
      backgroundColor: '#FFFDF6',
      borderColor: 'rgba(107,78,46,0.4)',
      textStyle: { color: U.text, fontSize: 11 },
      formatter(p) {
        const d = p.data.meta
        return `<b>${d.country}</b><br/>影片：${d.movies} 部<br/>均分：${d.avg_rating.toFixed(2)}`
      },
    },
    xAxis: {
      type: 'value', name: '影片数', nameTextStyle: { fontSize: 9, color: U.text2 },
      axisLabel: { fontSize: 9.5, color: U.text2 },
      splitLine: { lineStyle: { color: U.grid } },
    },
    yAxis: {
      type: 'value', name: '均分', min: (v) => Math.max(0, Math.floor(v.min - 0.5)),
      nameTextStyle: { fontSize: 9, color: U.text2 },
      axisLabel: { fontSize: 9.5, color: U.text2 },
      splitLine: { lineStyle: { color: U.grid } },
    },
    series: [{
      type: 'scatter',
      data: items.value.map((d) => ({
        value: [d.movies, d.avg_rating],
        meta: d,
        symbolSize: 12 + ((d.avg_votes || 0) / maxVotes) * 26,
        itemStyle: {
          color: 'rgba(166, 48, 48, 0.65)',
          borderColor: ui.region === d.country ? '#2A1F14' : 'rgba(166,48,48,0.9)',
          borderWidth: ui.region === d.country ? 2.5 : 1,
          opacity: ui.region && ui.region !== d.country ? 0.25 : 0.85,
        },
      })),
      emphasis: { itemStyle: { opacity: 1 } },
    }],
  }
})

function onClick(p) {
  const c = p.data?.meta?.country
  if (c) ui.region = ui.region === c ? null : c
}
const { el, set } = useChart(() => option.value, { onUpdate: (c) => c.on('click', onClick) })
watch(option, (o) => set(o))

const picked = computed(() => items.value.find((r) => r.country === ui.region) || null)
</script>

<style scoped>
.rs { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.rs__chart { flex: 1 1 auto; min-height: 0; }
.rs__card {
  flex: 0 0 auto;
  margin-top: 8px;
  padding: 10px 14px;
  border: 1px solid rgba(107, 78, 46, 0.35);
  border-left: 3px solid #A63030;
  border-radius: 2px;
  background: #FFFDF6;
  display: flex;
  flex-direction: column;
  gap: 3px;
  animation: rs-in 0.28s ease;
}
@keyframes rs-in { from { opacity: 0; transform: translateY(6px); } }
.rs__card b { font-family: Georgia, 'Songti SC', serif; font-size: 15px; color: #2A1F14; }
.rs__card span { font-size: 12px; color: #9A8264; }
.rs__hint { margin: 8px 0 0; font-size: 12px; color: #9A8264; letter-spacing: 1px; text-align: center; }
</style>

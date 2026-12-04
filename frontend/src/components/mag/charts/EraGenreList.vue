<template>
  <!-- 年代卷 · 左页：这一段的真实类型分布（按影片数排序，点类型联动右页） -->
  <div class="egl">
    <p class="egl__head">{{ chapter.zh }} · 类型分布</p>
    <div ref="el" class="egl__chart" />
    <p class="egl__note">{{ conclusion }}</p>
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
const rows = computed(() => era.value?.genres || [])

const conclusion = computed(() => {
  if (!era.value || !rows.value.length) return '这一段的影片还在整理中。'
  const top = rows.value[0]
  return `${top.genre}最多（${top.count} 部）· 共 ${era.value.total} 部真实影片`
})

const option = computed(() => ({
  backgroundColor: 'transparent',
  textStyle: { fontFamily: U.cn },
  grid: { left: 46, right: 42, top: 6, bottom: 14 },
  tooltip: {
    trigger: 'item',
    backgroundColor: '#FFFDF6',
    borderColor: 'rgba(107,78,46,0.4)',
    textStyle: { color: U.text, fontSize: 11 },
    formatter: (p) => `${p.name}：${p.value} 部`,
  },
  xAxis: {
    type: 'value',
    splitLine: { lineStyle: { color: 'rgba(107,78,46,0.09)' } },
    axisLabel: { show: false },
    axisTick: { show: false },
    axisLine: { show: false },
  },
  yAxis: {
    type: 'category',
    inverse: true,
    data: rows.value.map((r) => r.genre),
    axisTick: { show: false },
    axisLine: { show: false },
    axisLabel: { fontSize: 10, color: U.text2 },
  },
  series: [{
    type: 'bar',
    barWidth: '58%',
    data: rows.value.map((r) => ({
      value: r.count,
      name: r.genre,
      itemStyle: {
        color: r.genre === ui?.eraGenre ? '#A63030' : '#C4A460',
        borderRadius: [0, 3, 3, 0],
      },
    })),
    label: {
      show: true,
      position: 'right',
      fontSize: 9.5,
      color: U.text2,
      formatter: (p) => `${p.value} 部`,
    },
  }],
}))

const { el, set } = useChart(() => option.value, {
  onUpdate(chart) {
    chart.off('click')
    chart.on('click', (p) => {
      if (!ui || !p.name) return
      ui.eraGenre = ui.eraGenre === p.name ? null : p.name
    })
  },
})
watch(option, (o) => set(o))
</script>

<style scoped>
.egl { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.egl__head { margin: 0 0 6px; font-family: 'Orbitron', sans-serif; font-size: 8.5px; letter-spacing: 2px; color: #9A8264; }
.egl__chart { flex: 1 1 auto; min-height: 0; }
.egl__note { margin: 6px 0 0; font-size: 9.5px; color: #9A8264; }
</style>

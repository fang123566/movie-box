<template>
  <!--
    口碑页 · 影评心情玫瑰（Apache ECharts 官方南丁格尔玫瑰 roseType）
    ------------------------------------------------------------
    用户贴的堆叠柱状是柱状图（本项目已禁）。改用南丁格尔玫瑰：
    数据 = /insights/sentiment 的 buckets[]（真实情感分面 doc_count）。
    花瓣面积 = 该情绪的影评篇数；悬浮看真实篇数与占比。无 mock、无卡片外框。
  -->
  <div class="rmr">
    <div class="rmr__head">
      <div class="rmr__head-l">
        <i class="rmr__head-bar" />
        <span class="rmr__zh">五万条影评的心情</span>
        <span class="rmr__en">MOOD DISTRIBUTION</span>
      </div>
      <span class="rmr__total">{{ total.toLocaleString() }} 条影评</span>
    </div>
    <div ref="el" class="rmr__chart" />
    <p v-if="!slices.length" class="rmr__empty">情感分布加载中…</p>
  </div>
</template>

<script setup>
import { computed, watch } from 'vue'
import { useChart, U } from './useChart'

const props = defineProps({
  // sentiment: { total, buckets:[{ key, count }], positive_ratio }
  sentiment: { type: Object, default: null },
})

const LABEL = { positive: '好评', negative: '差评', neutral: '中性', unknown: '未判定' }
const COLOR = { positive: U.orange, negative: U.cyan, neutral: U.gold, unknown: '#A69072' }

const total = computed(() => props.sentiment?.total || 0)
const slices = computed(() => (props.sentiment?.buckets || [])
  .filter((b) => b.count > 0)
  .map((b) => ({
    name: LABEL[b.key] || b.key,
    value: b.count,
    itemStyle: { color: COLOR[b.key] || U.gold },
  })))

const option = computed(() => ({
  backgroundColor: 'transparent',
  textStyle: { fontFamily: U.cn },
  tooltip: {
    trigger: 'item',
    backgroundColor: 'rgba(253,250,244,.97)', borderColor: 'rgba(139,69,19,.35)',
    textStyle: { color: U.text, fontSize: 13, fontFamily: U.cn },
    formatter: (p) => `${p.name}<br/>${p.value.toLocaleString()} 篇 · 占 ${p.percent}%`,
  },
  legend: {
    bottom: 0, left: 'center', itemWidth: 10, itemHeight: 8,
    textStyle: { fontSize: 12, color: U.text2 },
  },
  series: [{
    type: 'pie', roseType: 'area', radius: ['10%', '62%'], center: ['50%', '44%'],
    itemStyle: { borderColor: '#FBF6E9', borderWidth: 1.4 },
    label: { fontSize: 11, color: U.text, formatter: (p) => `${p.name} ${p.percent}%` },
    labelLine: { length: 4, length2: 4 },
    data: slices.value,
  }],
}))

const { el, set } = useChart(() => option.value)
watch(option, (o) => set(o))
</script>

<style scoped>
.rmr { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.rmr__head { flex: none; display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.rmr__head-l { display: flex; align-items: center; gap: 8px; }
.rmr__head-bar { width: 3px; height: 13px; border-radius: 2px; background: linear-gradient(180deg, #A0522D, #9C7A47); }
.rmr__zh { font-size: 15px; font-weight: 800; color: #6B4E2E; letter-spacing: 1px; }
.rmr__en { font-family: var(--u-font-tech, 'Orbitron'), sans-serif; font-size: 11px; letter-spacing: 1.6px; color: #A69072; }
.rmr__total { font-family: Georgia, serif; font-size: 18px; font-weight: 700; color: #7C2D12; }
.rmr__chart { flex: 1 1 auto; min-height: 0; width: 100%; }
.rmr__empty { margin: auto; font-size: 13px; color: #8B7355; }
</style>

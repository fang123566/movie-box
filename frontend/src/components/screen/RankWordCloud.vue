<template>
  <!--
    口碑页 · 观众用词云（Apache ECharts wordCloud 官方插件，GitHub 开源）
    ------------------------------------------------------------
    数据：/insights/topics 真实主题词（df=出现的影评篇数，side=好评/差评）。
    词大小 = 该词出现的影评篇数；颜色 = 语义倾向（项目固定暖橙=好评/青=差评）。
    纯真数据，无 mock；点词向外 emit，供上层筛选。无卡片外框，直接铺纸面。
  -->
  <div class="rwc">
    <div class="rwc__head">
      <div class="rwc__head-l">
        <i class="rwc__head-bar" />
        <span class="rwc__zh">观众都在用什么词</span>
        <span class="rwc__en">AUDIENCE WORDS</span>
      </div>
      <span class="rwc__hint">字越大，提到它的影评越多 · 点词筛选</span>
    </div>
    <div ref="el" class="rwc__chart" />
    <p v-if="!words.length" class="rwc__empty">主题词统计加载中…</p>
  </div>
</template>

<script setup>
import { computed, watch } from 'vue'
import { useChart, U } from './useChart'

const props = defineProps({
  // topics.keywords: [{ word, df, df_positive, df_negative, side, ... }]
  words: { type: Array, default: () => [] },
})
const emit = defineEmits(['pick'])

const list = computed(() => (props.words || []).slice(0, 40))

const option = computed(() => ({
  backgroundColor: 'transparent',
  color: [U.orange, U.cyan, U.gold],
  tooltip: {
    trigger: 'item',
    backgroundColor: 'rgba(253,250,244,.97)', borderColor: 'rgba(139,69,19,.35)',
    textStyle: { color: U.text, fontSize: 13, fontFamily: U.cn },
    formatter: (p) => {
      const w = list.value.find((x) => x.word === p.name)
      if (!w) return p.name
      return `<b>${w.word}</b><br/>出现在 ${w.df.toLocaleString()} 篇影评里<br/>好评 ${w.df_positive.toLocaleString()} · 差评 ${w.df_negative.toLocaleString()}`
    },
  },
  series: [{
    type: 'wordCloud', shape: 'circle', gridSize: 6,
    sizeRange: [13, 40], rotationRange: [0, 0], rotationStep: 0,
    left: 'center', top: 'center', width: '98%', height: '98%', drawOutOfBound: false,
    textStyle: {
      fontFamily: U.cn, fontWeight: 'bold',
      color: (p) => (p.data?.side === 'negative' ? U.cyan : U.orange),
    },
    emphasis: { textStyle: { textShadowBlur: 6, textShadowColor: 'rgba(139,69,19,.35)' } },
    data: list.value.map((w) => ({
      name: w.word, value: w.df, side: w.side,
    })),
  }],
}))

const { el, set, chart } = useChart(() => option.value, {
  onUpdate(c) {
    c.off('click')
    c.on('click', (p) => {
      const w = list.value.find((x) => x.word === p.name)
      if (w) emit('pick', w)
    })
  },
})
watch(option, (o) => set(o))
</script>

<style scoped>
.rwc { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.rwc__head { flex: none; display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.rwc__head-l { display: flex; align-items: center; gap: 8px; }
.rwc__head-bar { width: 3px; height: 13px; border-radius: 2px; background: linear-gradient(180deg, #A0522D, #9C7A47); }
.rwc__zh { font-size: 15px; font-weight: 800; color: #6B4E2E; letter-spacing: 1px; }
.rwc__en { font-family: var(--u-font-tech, 'Orbitron'), sans-serif; font-size: 11px; letter-spacing: 1.6px; color: #A69072; }
.rwc__hint { font-size: 12px; color: #8B7355; }
.rwc__chart { flex: 1 1 auto; min-height: 0; width: 100%; }
.rwc__empty { margin: auto; font-size: 13px; color: #8B7355; }
@media (max-width: 900px) { .rwc__hint { display: none; } }
</style>

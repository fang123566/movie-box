<template>
  <!-- 读者之声篇 · 右页主屏：情感环图 + 口碑分化榜（真实好评/差评引文） -->
  <div class="vr">
    <div class="vr__top">
      <div ref="el" class="vr__donut" />
      <div class="vr__side">
        <p class="vr__side-head">观众分歧榜 <span>评分标准差 · 引文真实</span></p>
        <div class="vr__polar">
          <button
            v-for="p in polarizing"
            :key="p.movie_id"
            type="button"
            class="vr__polar-row"
            :class="{ 'is-on': ui.voicePick === p.movie_id }"
            @click="ui.voicePick = ui.voicePick === p.movie_id ? null : p.movie_id"
          >
            <span
              class="vr__polar-poster"
              :style="p.poster_url ? { backgroundImage: `url(${p.poster_url})` } : {}"
            />
            <span class="vr__polar-title">{{ p.title }}</span>
            <span class="vr__polar-bar"><u :style="{ width: `${(p.std_dev / maxSd) * 100}%` }" /></span>
            <span class="vr__polar-sd">σ {{ p.std_dev.toFixed(2) }}</span>
          </button>
        </div>
      </div>
    </div>
    <div v-if="voice" class="vr__quotes">
      <p class="vr__quotes-title">《{{ voice.title }}》· 好评与差评并存 <span>{{ voice.review_count }} 条评分影评</span></p>
      <blockquote v-if="voice.pos_quote" class="vr__quote is-pos">
        <b>★{{ voice.pos_quote.rating ?? '?' }} · 好评</b>{{ voice.pos_quote.text }}
      </blockquote>
      <blockquote v-if="voice.neg_quote" class="vr__quote is-neg">
        <b>★{{ voice.neg_quote.rating ?? '?' }} · 差评</b>{{ voice.neg_quote.text }}
      </blockquote>
    </div>
    <p v-else class="vr__hint">点击上方影片 · 展开同一部片的好评与差评引文</p>
  </div>
</template>

<script setup>
import { computed, inject, watch } from 'vue'
import { useChart, U } from '../../screen/useChart'

const data = inject('mag-data')
const ui = inject('mag-ui')

const buckets = computed(() => data.sentiment?.buckets || [])
const COLORS = { positive: '#C2410C', neutral: '#A67C2E', negative: '#0F766E', unknown: '#9A8264' }
const LABELS = { positive: '好评', neutral: '中性', negative: '差评', unknown: '未标注' }

const option = computed(() => ({
  backgroundColor: 'transparent',
  textStyle: { fontFamily: U.cn },
  tooltip: {
    backgroundColor: '#FFFDF6',
    borderColor: 'rgba(107,78,46,0.4)',
    textStyle: { color: U.text, fontSize: 11 },
    formatter(p) {
      return `${p.name}：${p.value.toLocaleString()} 条（${p.percent}%）`
    },
  },
  legend: {
    bottom: 0, itemWidth: 10, itemHeight: 8,
    textStyle: { fontSize: 10, color: U.text2 },
  },
  series: [{
    type: 'pie',
    radius: ['52%', '74%'],
    center: ['50%', '44%'],
    label: {
      position: 'center',
      formatter: `{a|${data.sentiment?.positive_ratio ? Math.round(data.sentiment.positive_ratio * 100) : 0}%}\n{b|好评占比}`,
      rich: {
        a: { fontSize: 26, fontWeight: 700, color: '#A63030', fontFamily: 'Georgia, serif' },
        b: { fontSize: 9, color: U.text2, padding: [4, 0, 0, 0] },
      },
    },
    data: buckets.value.map((b) => ({
      name: LABELS[b.key] || b.key,
      value: b.count,
      itemStyle: { color: COLORS[b.key] || '#999' },
    })),
    emphasis: { scaleSize: 6 },
  }],
}))

const { el, set } = useChart(() => option.value)
watch(option, (o) => set(o))

const polarizing = computed(() => (data.polarizing?.items || []).slice(0, 6))
const maxSd = computed(() => Math.max(0.01, ...polarizing.value.map((p) => p.std_dev || 0)))
const voice = computed(() => polarizing.value.find((p) => p.movie_id === ui.voicePick) || null)
</script>

<style scoped>
.vr { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.vr__top { flex: 1 1 auto; min-height: 0; display: grid; grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr); gap: 14px; }
.vr__donut { min-height: 0; }
.vr__side { display: flex; flex-direction: column; min-height: 0; }
.vr__side-head { margin: 0 0 8px; font-family: Georgia, serif; font-size: 14.5px; font-weight: 700; color: #2A1F14; }
.vr__side-head span { font-family: 'Orbitron', sans-serif; font-size: 9.5px; letter-spacing: 1.5px; color: #9A8264; font-weight: 400; margin-left: 6px; }
.vr__polar { flex: 1 1 auto; min-height: 0; overflow: hidden; display: flex; flex-direction: column; }
.vr__polar-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 4px;
  border: none;
  border-bottom: 1px solid rgba(107, 78, 46, 0.14);
  background: transparent;
  cursor: pointer;
  color: inherit;
  transition: background 0.18s ease;
}
.vr__polar-row:hover, .vr__polar-row.is-on { background: rgba(166, 48, 48, 0.07); }
.vr__polar-poster {
  width: 26px;
  height: 26px;
  flex: 0 0 auto;
  border-radius: 50%;
  background: #E4D6BC center/cover no-repeat;
  border: 1.5px solid rgba(107, 78, 46, 0.35);
  filter: sepia(0.2);
}
.vr__polar-title { width: 96px; min-width: 0; font-size: 12.5px; font-weight: 600; color: #2A1F14; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.vr__polar-bar { flex: 1; height: 8px; background: rgba(107, 78, 46, 0.1); border-radius: 4px; overflow: hidden; }
.vr__polar-bar u { display: block; height: 100%; background: linear-gradient(90deg, #A67C2E, #A63030); border-radius: 4px; }
.vr__polar-sd { width: 56px; font-family: Georgia, serif; font-size: 12.5px; color: #8B4513; text-align: right; }

.vr__quotes {
  flex: 0 0 auto;
  margin-top: 10px;
  padding: 10px 14px;
  border: 1px solid rgba(107, 78, 46, 0.35);
  border-radius: 2px;
  background: #FFFDF6;
  animation: vr-in 0.28s ease;
}
@keyframes vr-in { from { opacity: 0; transform: translateY(6px); } }
.vr__quotes-title { margin: 0 0 6px; font-size: 13px; font-weight: 700; color: #A63030; }
.vr__quotes-title span { font-weight: 400; font-size: 11px; color: #9A8264; margin-left: 6px; }
.vr__quote {
  margin: 6px 0 0;
  padding: 7px 10px;
  font-size: 12.5px;
  line-height: 1.7;
  color: #6B5A43;
  border-left: 3px solid;
  background: rgba(107, 78, 46, 0.05);
}
.vr__quote b { display: block; font-size: 11px; margin-bottom: 2px; }
.vr__quote.is-pos { border-color: #C2410C; }
.vr__quote.is-pos b { color: #C2410C; }
.vr__quote.is-neg { border-color: #0F766E; }
.vr__quote.is-neg b { color: #0F766E; }
.vr__hint { margin: 10px 0 0; font-size: 12px; color: #9A8264; letter-spacing: 1px; text-align: center; }
</style>

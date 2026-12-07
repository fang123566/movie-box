<template>
  <!-- 读者之声篇 · 左页：情感分布概览 + 语料说明 -->
  <div class="vl">
    <p class="vl__head">情感分布 · 归纳式情感词典判定</p>
    <div class="vl__buckets">
      <div v-for="b in buckets" :key="b.key" class="vl__bucket" :class="`is-${b.key}`">
        <b>{{ b.count.toLocaleString() }}</b>
        <span>{{ label(b.key) }}</span>
        <u>{{ pct(b.count) }}%</u>
        <i class="vl__bucket-bar"><em :style="{ width: `${pct(b.count)}%` }" /></i>
      </div>
    </div>
    <div class="vl__fact">
      <p>语料规模 <b>{{ (data.sentiment?.total || 0).toLocaleString() }}</b> 条 · 好评占比 <b>{{ data.sentiment?.positive_ratio ? `${Math.round(data.sentiment.positive_ratio * 100)}%` : '—' }}</b></p>
      <p>词典由分析管线从语料中归纳生成，非人工词表；中文短评另以分词子串兜底，否定词遇标点截止。</p>
    </div>
    <p class="vl__note">右页：情感环图 + 观众分歧榜——同一部片好评与差评并存的真实引文。</p>
  </div>
</template>

<script setup>
import { computed, inject } from 'vue'

const data = inject('mag-data')

const buckets = computed(() => {
  const bs = data.sentiment?.buckets || []
  const order = { positive: 0, neutral: 1, negative: 2 }
  return [...bs].sort((a, b) => (order[a.key] ?? 9) - (order[b.key] ?? 9))
})
const total = computed(() => data.sentiment?.total || 0)
const pct = (n) => (total.value ? Math.round((n / total.value) * 1000) / 10 : 0)
const label = (k) => ({ positive: '好评', neutral: '中性', negative: '差评', unknown: '未标注' }[k] || k)
</script>

<style scoped>
.vl { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.vl__head { margin: 0 0 10px; font-family: 'Orbitron', sans-serif; font-size: 10px; letter-spacing: 2px; color: #9A8264; }
.vl__buckets { display: flex; flex-direction: column; gap: 10px; }
.vl__bucket {
  position: relative;
  display: grid;
  grid-template-columns: 90px 44px 60px 1fr;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid rgba(107, 78, 46, 0.28);
  border-radius: 3px;
  background: #FFFDF6;
}
.vl__bucket b { font-family: Georgia, serif; font-size: 19px; color: #2A1F14; }
.vl__bucket span { font-size: 12.5px; color: #6B5A43; }
.vl__bucket u { text-decoration: none; font-family: Georgia, serif; font-size: 14.5px; }
.vl__bucket.is-positive u { color: #C2410C; }
.vl__bucket.is-neutral u { color: #A67C2E; }
.vl__bucket.is-negative u { color: #0F766E; }
.vl__bucket-bar { height: 8px; background: rgba(107, 78, 46, 0.1); border-radius: 4px; overflow: hidden; }
.vl__bucket-bar em { display: block; height: 100%; border-radius: 4px; transition: width 0.6s ease; }
.is-positive .vl__bucket-bar em { background: #C2410C; }
.is-neutral .vl__bucket-bar em { background: #A67C2E; }
.is-negative .vl__bucket-bar em { background: #0F766E; }
.vl__fact { margin-top: 16px; padding: 12px 14px; border-left: 3px solid #A63030; background: rgba(166, 48, 48, 0.05); }
.vl__fact p { margin: 0; font-size: 12.5px; line-height: 1.85; color: #6B5A43; }
.vl__fact b { color: #A63030; font-family: Georgia, serif; }
.vl__note { margin: auto 0 0; padding-top: 12px; font-size: 12px; color: #9A8264; letter-spacing: 0.5px; }
</style>

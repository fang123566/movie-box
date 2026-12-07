<template>
  <!-- 票房篇 · 左页：全球票房 TOP 榜（点击行联动右页选中年份思路一致：本页内出档案卡） -->
  <div class="btl">
    <p class="btl__head">全球票房 TOP · 点击看档案</p>
    <button
      v-for="(m, i) in top"
      :key="m.movie_id"
      type="button"
      class="btl__row"
      :class="{ 'is-on': ui.boxPick === m.movie_id }"
      @click="ui.boxPick = ui.boxPick === m.movie_id ? null : m.movie_id"
    >
      <span class="btl__rank">{{ i + 1 }}</span>
      <span
        class="btl__poster"
        :style="m.poster_url ? { backgroundImage: `url(${m.poster_url})` } : {}"
      />
      <span class="btl__main">
        <b>{{ m.title || m.title_en || '未命名' }}</b>
        <i>{{ m.year || '年份不详' }}</i>
      </span>
      <span class="btl__bar"><u :style="{ width: `${(m.revenue / max) * 100}%` }" /></span>
      <span class="btl__rev">{{ yi(m.revenue) }}</span>
    </button>

    <div v-if="picked" class="btl__card">
      <p class="btl__card-title">{{ picked.title || picked.title_en }}</p>
      <div class="btl__card-grid">
        <span><b>{{ yi(picked.revenue) }}</b><i>全球票房</i></span>
        <span><b>{{ picked.budget ? yi(picked.budget) : '缺数据' }}</b><i>预算</i></span>
        <span><b>{{ picked.roi != null ? `${picked.roi.toFixed(2)}×` : '缺数据' }}</b><i>ROI</i></span>
        <span><b>{{ picked.rating ? picked.rating.toFixed(1) : '—' }}</b><i>口碑评分</i></span>
      </div>
    </div>
    <p v-else class="btl__empty">点选上方影片，展开票房档案</p>
  </div>
</template>

<script setup>
import { computed, inject } from 'vue'

const data = inject('mag-data')
const ui = inject('mag-ui')

const top = computed(() => (data.boxOffice?.gallery || []).slice(0, 6))
const max = computed(() => top.value[0]?.revenue || 1)
const picked = computed(() => top.value.find((m) => m.movie_id === ui.boxPick) || null)
const yi = (usd) => (usd ? `$${(usd / 1e8).toFixed(2)}亿` : '—')
</script>

<style scoped>
.btl { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.btl__head { margin: 0 0 8px; font-family: 'Orbitron', sans-serif; font-size: 10px; letter-spacing: 2px; color: #9A8264; }
.btl__row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 6px;
  border: none;
  border-bottom: 1px solid rgba(107, 78, 46, 0.14);
  background: transparent;
  text-align: left;
  cursor: pointer;
  color: inherit;
  transition: background 0.18s ease;
}
.btl__row:hover, .btl__row.is-on { background: rgba(166, 48, 48, 0.07); }
.btl__rank { font-family: Georgia, serif; font-size: 16px; font-weight: 700; color: #A63030; width: 18px; }
.btl__poster {
  width: 30px;
  height: 42px;
  flex: 0 0 auto;
  background: #E4D6BC center/cover no-repeat;
  border: 1px solid rgba(107, 78, 46, 0.3);
  filter: sepia(0.25);
}
.btl__main { display: flex; flex-direction: column; gap: 1px; width: 168px; min-width: 0; }
.btl__main b { font-size: 14px; color: #2A1F14; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.btl__main i { font-style: normal; font-size: 11px; color: #9A8264; }
.btl__bar { flex: 1; height: 8px; background: rgba(107, 78, 46, 0.12); border-radius: 4px; overflow: hidden; }
.btl__bar u {
  display: block;
  height: 100%;
  background: linear-gradient(90deg, #C4A460, #A63030);
  border-radius: 4px;
  transition: width 0.5s cubic-bezier(0.2, 0.8, 0.2, 1);
}
.btl__rev { font-family: Georgia, serif; font-size: 14px; color: #8B4513; width: 76px; text-align: right; }

.btl__card {
  margin-top: 12px;
  padding: 12px 14px;
  border: 1px solid rgba(107, 78, 46, 0.35);
  border-left: 3px solid #A63030;
  border-radius: 2px;
  background: #FFFDF6;
  animation: btl-in 0.28s ease;
}
@keyframes btl-in { from { opacity: 0; transform: translateY(6px); } }
.btl__card-title { margin: 0 0 8px; font-family: Georgia, 'Songti SC', serif; font-size: 15px; font-weight: 700; color: #2A1F14; }
.btl__card-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
.btl__card-grid span { display: flex; flex-direction: column; gap: 2px; }
.btl__card-grid b { font-family: Georgia, serif; font-size: 15px; color: #A63030; }
.btl__card-grid i { font-style: normal; font-size: 10.5px; color: #8A7355; }
.btl__empty { margin: 12px 0 0; font-size: 12px; color: #9A8264; letter-spacing: 1px; }
</style>

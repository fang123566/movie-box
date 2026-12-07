<template>
  <!-- 扉页（第 01 页，右）：刊名 + 海报扇主视觉 + 本期数字 + 目录（点击条目连续翻页直达） -->
  <MagPageShell side="right" :page-no="1" running="CONTENTS">
    <div class="front">
      <div class="front__main">
        <!-- 左栏：刊名 + 目录 -->
        <div class="front__col front__col--toc">
          <p class="front__kicker">THE CINEMA DATA ANNUAL · 数据年鉴</p>
          <h1 class="front__title">影评洞察<em>Data Review</em></h1>

          <div class="front__toc">
            <p class="front__toc-head">本期目录 <i>CONTENTS</i></p>
            <button
              v-for="c in toc"
              :key="c.key"
              type="button"
              class="front__toc-row"
              @click="$emit('jump', c.flips)"
            >
              <span class="front__toc-no">{{ c.no }}</span>
              <span class="front__toc-zh">{{ c.zh }}</span>
              <span class="front__toc-en">{{ c.en }}</span>
              <i class="front__toc-dots" aria-hidden="true" />
              <span class="front__toc-icon">{{ c.icon }}</span>
              <b class="front__toc-page">{{ String(c.page).padStart(2, '0') }}</b>
            </button>
          </div>
        </div>

        <!-- 右栏：3D 海报画廊（开源 Swiper Coverflow，可拖拽/滚轮/点封面）+ 本期数字 -->
        <div class="front__col front__col--viz">
          <PosterCoverflow :items="fan" />
          <div class="front__kpis">
            <div v-for="k in kpis" :key="k.label" class="front__kpi">
              <b>{{ k.value }}</b>
              <span>{{ k.label }}</span>
            </div>
          </div>
          <p class="front__caption">COVER STORY · 封面票房冠军《{{ coverTitle }}》等真实海报</p>
        </div>
      </div>

      <!-- 底部胶片条 -->
      <PosterRail :items="rail" tight />
      <p class="front__hint">点击目录条目 · 连续翻页直达对应篇章 →</p>
    </div>
  </MagPageShell>
</template>

<script setup>
import { computed, inject } from 'vue'
import MagPageShell from '../MagPageShell.vue'
import PosterCoverflow from '../charts/PosterCoverflow.vue'
import PosterRail from '../charts/PosterRail.vue'

defineEmits(['jump'])
defineProps({
  data: { type: Object, default: () => ({}) },
  pageNo: { type: Number, default: 1 },
  chapter: { type: Object, default: null },
})

const data = inject('mag-data')

const CH = [
  { key: 'era1', no: '01', zh: '1930—1989', en: 'Early Years', icon: '◆', page: 2, flips: 1 },
  { key: 'era2', no: '02', zh: '1990—1999', en: 'The Nineties', icon: '◆', page: 4, flips: 2 },
  { key: 'era3', no: '03', zh: '2000—2004', en: 'New Century', icon: '◆', page: 6, flips: 3 },
  { key: 'era4', no: '04', zh: '2005—2009', en: 'Mid 2000s', icon: '◆', page: 8, flips: 4 },
  { key: 'era5', no: '05', zh: '2010—2014', en: 'Early 2010s', icon: '◆', page: 10, flips: 5 },
  { key: 'era6', no: '06', zh: '2015—2019', en: 'Late 2010s', icon: '◆', page: 12, flips: 6 },
  { key: 'era7', no: '07', zh: '2020—2022', en: 'Pandemic Years', icon: '◆', page: 14, flips: 7 },
  { key: 'era8', no: '08', zh: '2023—2026', en: 'Right Now', icon: '◆', page: 16, flips: 8 },
]
const toc = CH

const kpis = computed(() => {
  const rev = data.boxOffice?.total_revenue || 0
  return [
    { label: '真实影评', value: (data.sentiment?.total || 0).toLocaleString() },
    { label: '收录影片', value: (data.trends?.total_movies || 0).toLocaleString() },
    { label: '全球总票房', value: rev ? `$${(rev / 1e9).toFixed(2)}B` : '—' },
    { label: '好评占比', value: data.sentiment?.positive_ratio ? `${Math.round(data.sentiment.positive_ratio * 100)}%` : '—' },
  ]
})

const fan = computed(() =>
  (data.boxOffice?.gallery || [])
    .filter((g) => g.poster_url)
    .slice(0, 8)
    .map((g) => ({ key: g.movie_id, movieId: g.movie_id, poster: g.poster_url, caption: g.title || g.title_en || '' })),
)
const coverTitle = computed(() => fan.value[0]?.caption || '—')
const rail = computed(() =>
  (data.movies || [])
    .filter((m) => m.poster_url)
    .sort((a, b) => (b.popularity || 0) - (a.popularity || 0))
    .slice(0, 5)
    .map((m) => ({ key: m.movie_id, poster: m.poster_url, caption: m.title || '' })),
)
</script>

<style scoped>
.front { display: flex; flex-direction: column; height: 100%; gap: 12px; }
.front__main {
  flex: 1 1 auto;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1.08fr) minmax(0, 0.92fr);
  gap: 20px;
}
.front__col { display: flex; flex-direction: column; min-width: 0; }
.front__col--viz { gap: 10px; align-items: stretch; }

.front__kicker {
  margin: 2px 0 10px;
  font-family: 'Orbitron', sans-serif;
  font-size: 10.5px;
  letter-spacing: 3px;
  color: #A63030;
}
.front__title {
  margin: 0;
  font-family: Georgia, 'Songti SC', serif;
  font-size: 54px;
  line-height: 1;
  letter-spacing: 2px;
  color: #2A1F14;
}
.front__title em {
  display: block;
  font-style: italic;
  font-size: 26px;
  color: #A63030;
  letter-spacing: 0;
  margin-top: 8px;
}

.front__toc { margin-top: 26px; }
.front__toc-head {
  display: flex;
  align-items: baseline;
  gap: 10px;
  margin: 0 0 8px;
  font-family: Georgia, serif;
  font-size: 15px;
  font-weight: 700;
  color: #2A1F14;
}
.front__toc-head i { font-family: 'Orbitron', sans-serif; font-style: normal; font-size: 10px; letter-spacing: 2.5px; color: #9A8264; }
.front__toc-row {
  display: flex;
  align-items: baseline;
  gap: 10px;
  width: 100%;
  padding: 10px 6px;
  border: none;
  border-bottom: 1px solid rgba(107, 78, 46, 0.18);
  background: transparent;
  text-align: left;
  cursor: pointer;
  color: inherit;
  transition: background 0.2s ease, padding-left 0.2s ease;
}
.front__toc-row:hover { background: rgba(166, 48, 48, 0.07); padding-left: 12px; }
.front__toc-no { font-family: Georgia, serif; font-size: 15px; font-weight: 700; color: #A63030; width: 26px; }
.front__toc-zh { font-family: Georgia, 'Songti SC', serif; font-size: 15.5px; font-weight: 700; color: #2A1F14; }
.front__toc-en { font-family: 'Orbitron', sans-serif; font-size: 9.5px; letter-spacing: 1.6px; color: #9A8264; }
.front__toc-dots { flex: 1; border-bottom: 1px dotted rgba(107, 78, 46, 0.45); transform: translateY(-3px); }
.front__toc-icon { font-size: 14.5px; }
.front__toc-page { font-family: Georgia, serif; font-size: 14.5px; color: #8B4513; }

.front__kpis {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.front__kpi {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 10px 12px;
  border: 1px solid rgba(107, 78, 46, 0.3);
  border-radius: 3px;
  background: #FFFDF6;
}
.front__kpi b { font-family: Georgia, serif; font-size: 19px; color: #A63030; }
.front__kpi span { font-size: 11.5px; color: #8A7355; letter-spacing: 1px; }
.front__caption {
  margin: 0;
  font-family: 'Orbitron', sans-serif;
  font-size: 7.5px;
  letter-spacing: 1.6px;
  color: #9A8264;
  text-align: center;
}

.front__hint { margin: 0; font-size: 12px; letter-spacing: 1.5px; color: #9A8264; text-align: right; }
</style>

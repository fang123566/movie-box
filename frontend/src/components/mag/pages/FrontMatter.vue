<template>
  <!-- 扉页左页（第 00 页）：卷首 + 本期数据全景 + 阅读指南，填补左衬板空白 -->
  <MagPageShell side="left" :page-no="0" running="卷首 · Preface">
    <div class="fm">
      <header class="fm__head">
        <p class="fm__kicker">EDITOR'S NOTE · 卷首</p>
        <h2 class="fm__title">关于这本<br /><em>数据年鉴</em></h2>
        <span class="fm__rule" aria-hidden="true" />
      </header>

      <p class="fm__lead">
        这是一本按年代翻阅的电影年鉴。从最早的收藏到刚刚过去的两年，
        每一跨页只讲一个时间段：当时收了哪些片、观众更爱什么类型、哪些作品至今仍被记住。
      </p>

      <!-- 本期数据全景：全部真实数字 -->
      <div class="fm__facts">
        <div v-for="f in facts" :key="f.label" class="fm__fact">
          <b>{{ f.value }}</b>
          <span>{{ f.label }}</span>
        </div>
      </div>

      <div class="fm__block">
        <p class="fm__block-head">怎么读这本书 <i>HOW TO READ</i></p>
        <ul class="fm__guide">
          <li><b>点目录</b>直达任一章——书会翻到对应跨页。</li>
          <li><b>悬停图表</b>查看影片、分数与年份，点高分影片打开真实档案。</li>
          <li><b>翻页</b>用左右箭头或书角；底部影评流恒速滚动，是真实原声。</li>
        </ul>
      </div>

      <div class="fm__block">
        <p class="fm__block-head">数据从哪来 <i>SOURCES</i></p>
        <p class="fm__sources">
          公开数据源 TMDB / IMDb / Wikidata / Wikipedia，配合本地中文片名映射。
          全部数值由检索库实时统计得出，不预置结论、不硬编码。
        </p>
      </div>

      <footer class="fm__sign">
        <span>电影盒子 · 编辑部</span>
        <span>VOL. 2026</span>
      </footer>
    </div>
  </MagPageShell>
</template>

<script setup>
import { computed, inject } from 'vue'
import MagPageShell from '../MagPageShell.vue'

const data = inject('mag-data')

const facts = computed(() => {
  const decades = data.matrix?.decades || data.trends?.buckets?.map((b) => b.decade) || []
  const genres = (data.matrix?.rows || []).length || (data.sentiment?.by_genre || []).length
  const countries = (data.regions?.items || []).length
  const withRevenue = data.boxOffice?.total_movies || 0
  const span = decades.length >= 2 ? `${decades[0]}–${decades[decades.length - 1]}` : '—'
  return [
    { label: '收录影片', value: (data.trends?.total_movies || 0).toLocaleString() },
    { label: '真实影评', value: (data.sentiment?.total || 0).toLocaleString() },
    { label: '年代跨度', value: span },
    { label: '类型维度', value: genres ? String(genres) : '—' },
    { label: '出品地区', value: countries ? String(countries) : '—' },
    { label: '有票房数据', value: withRevenue ? withRevenue.toLocaleString() : '—' },
  ]
})
</script>

<style scoped>
.fm { display: flex; flex-direction: column; height: 100%; min-height: 0; gap: 12px; }
.fm__head { flex: 0 0 auto; }
.fm__kicker {
  margin: 0 0 8px;
  font-family: 'Orbitron', sans-serif;
  font-size: 10.5px;
  letter-spacing: 3px;
  color: #A63030;
}
.fm__title {
  margin: 0;
  font-family: Georgia, 'Songti SC', serif;
  font-size: 38px;
  line-height: 1.1;
  color: #2A1F14;
}
.fm__title em {
  display: inline;
  font-style: italic;
  color: #A63030;
}
.fm__rule {
  display: block;
  width: 64px;
  height: 3px;
  margin-top: 14px;
  background: #A63030;
}
.fm__lead {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.9;
  color: #6B5A43;
}

.fm__facts {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
}
.fm__fact {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 9px 10px;
  border: 1px solid rgba(107, 78, 46, 0.28);
  border-top: 2px solid #A63030;
  background: #FFFDF6;
}
.fm__fact b {
  font-family: Georgia, serif;
  font-size: 17px;
  color: #2A1F14;
  white-space: nowrap;
}
.fm__fact span { font-size: 10.5px; color: #8A7355; letter-spacing: 0.5px; }

.fm__block { flex: 0 0 auto; }
.fm__block-head {
  display: flex;
  align-items: baseline;
  gap: 9px;
  margin: 0 0 6px;
  font-family: Georgia, 'Songti SC', serif;
  font-size: 14.5px;
  font-weight: 700;
  color: #2A1F14;
}
.fm__block-head i {
  font-family: 'Orbitron', sans-serif;
  font-style: normal;
  font-size: 9.5px;
  letter-spacing: 2px;
  color: #9A8264;
}
.fm__guide {
  margin: 0;
  padding: 0 0 0 16px;
  font-size: 12px;
  line-height: 1.85;
  color: #6B5A43;
}
.fm__guide li { margin-bottom: 2px; }
.fm__guide b { color: #A63030; }
.fm__sources {
  margin: 0;
  font-size: 12px;
  line-height: 1.85;
  color: #6B5A43;
}
.fm__sign {
  margin-top: auto;
  display: flex;
  justify-content: space-between;
  padding-top: 8px;
  border-top: 1px solid rgba(107, 78, 46, 0.25);
  font-family: Georgia, 'Songti SC', serif;
  font-size: 11.5px;
  letter-spacing: 1px;
  color: #8A7355;
}
</style>

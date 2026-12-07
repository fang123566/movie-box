<template>
  <!-- 版权页（第 20 页，左）：数据来源、刊物信息 -->
  <MagPageShell side="left" :page-no="pageNo" running="COLOPHON">
    <div class="colo">
      <p class="colo__kicker">COLOPHON · 版权页</p>
      <h2 class="colo__title">关于本年鉴</h2>
      <p class="colo__lede">
        本刊所有图表都由电影盒子数据平台实时计算生成：影评情感来自五万条真实语料，
        票房与预算来自 TMDB，中文译名与拍摄地来自 Wikidata，摘要来自 Wikipedia，
        在映影片与口碑对照来自豆瓣。
      </p>

      <div class="colo__grid">
        <div class="colo__cell">
          <b>{{ (data.sentiment?.total || 0).toLocaleString() }}</b>
          <span>真实影评语料</span>
        </div>
        <div class="colo__cell">
          <b>{{ (data.trends?.total_movies || 0).toLocaleString() }}</b>
          <span>收录影片</span>
        </div>
        <div class="colo__cell">
          <b>{{ (data.boxOffice?.total_movies || 0).toLocaleString() }}</b>
          <span>有票房记录影片</span>
        </div>
        <div class="colo__cell">
          <b>{{ (data.douban?.rating_divergence?.length || 0).toLocaleString() }}</b>
          <span>双平台对照影片</span>
        </div>
      </div>

      <div class="colo__sources">
        <p class="colo__src-head">数据来源 DATA SOURCES</p>
        <p v-for="s in sources" :key="s.name" class="colo__src">
          <b>{{ s.name }}</b><span>{{ s.use }}</span>
        </p>
      </div>

      <p class="colo__note">
        票房和预算只有部分影片有记录，缺失就留空，不做估算。
        每一页的数字都来自检索库里真实存在的影片。
      </p>

      <PosterRail :items="rail" tight />

      <p class="colo__copy">© 电影盒子 — Designed by FY!</p>
    </div>
  </MagPageShell>
</template>

<script setup>
import { computed, inject } from 'vue'
import MagPageShell from '../MagPageShell.vue'
import PosterRail from '../charts/PosterRail.vue'

defineProps({
  data: { type: Object, default: () => ({}) },
  pageNo: { type: Number, default: 20 },
  chapter: { type: Object, default: null },
})

const data = inject('mag-data')

const rail = computed(() =>
  (data.movies || [])
    .filter((m) => m.poster_url)
    .sort((a, b) => (b.popularity || 0) - (a.popularity || 0))
    .slice(0, 5)
    .map((m) => ({ key: m.movie_id, poster: m.poster_url, caption: m.title || '' })),
)

const sources = [
  { name: 'TMDB', use: '海报 / 主演 / 票房 / 预算 / 预告片' },
  { name: 'IMDb', use: '评分与票数（加权口碑）' },
  { name: 'Wikidata', use: '中文片名 / 导演 / 拍摄地坐标' },
  { name: 'Wikipedia', use: '影片摘要' },
  { name: '豆瓣', use: '在映热映 / 中西口碑分歧对照' },
  { name: 'Kaggle', use: '五万条影评语料' },
]
</script>

<style scoped>
.colo { display: flex; flex-direction: column; height: 100%; }
.colo__kicker { margin: 2px 0 8px; font-family: 'Orbitron', sans-serif; font-size: 10.5px; letter-spacing: 3px; color: #A63030; }
.colo__title { margin: 0 0 10px; font-family: Georgia, 'Songti SC', serif; font-size: 32px; color: #2A1F14; }
.colo__lede { margin: 0; font-size: 13.5px; line-height: 1.9; color: #6B5A43; }

.colo__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin-top: 20px;
}
.colo__cell {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 12px 14px;
  border: 1px solid rgba(107, 78, 46, 0.3);
  border-radius: 3px;
  background: #FFFDF6;
}
.colo__cell b { font-family: Georgia, serif; font-size: 22px; color: #A63030; }
.colo__cell span { font-size: 11.5px; color: #8A7355; letter-spacing: 1px; }

.colo__sources { margin-top: 22px; }
.colo__src-head { margin: 0 0 6px; font-family: 'Orbitron', sans-serif; font-size: 10px; letter-spacing: 2.5px; color: #9A8264; }
.colo__src {
  display: flex;
  gap: 12px;
  margin: 0;
  padding: 6px 0;
  border-bottom: 1px solid rgba(107, 78, 46, 0.15);
  font-size: 13px;
}
.colo__src b { width: 76px; color: #2A1F14; font-family: Georgia, serif; }
.colo__src span { color: #6B5A43; }

.colo__note { margin: 18px 0 0; font-size: 12px; line-height: 1.8; color: #9A8264; }
.colo__copy {
  margin: auto 0 0;
  padding-top: 14px;
  font-family: Georgia, serif;
  font-size: 13.5px;
  letter-spacing: 2px;
  color: #8B4513;
}
</style>

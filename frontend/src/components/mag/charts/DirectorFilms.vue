<template>
  <!-- 导演篇 · 右页主屏：所选导演的作品谱系（真实海报卡，按评分排序） -->
  <div class="df">
    <p class="df__head">
      {{ current ? `「${current.name}」作品谱系` : '导演作品谱系' }}
      <span>{{ current ? `均分 ${current.avg.toFixed(2)} · ${current.count} 部有评分` : '在左页选择一位导演' }}</span>
    </p>
    <div v-if="films.length" class="df__grid">
      <div v-for="m in films" :key="m.movie_id" class="df__card">
        <span
          class="df__poster"
          :style="m.poster_url ? { backgroundImage: `url(${m.poster_url})` } : {}"
        />
        <b>{{ m.title }}</b>
        <span class="df__meta">
          <u class="df__stars">{{ stars(m.rating) }}</u>
          <i>{{ m.rating ? m.rating.toFixed(1) : '—' }}</i>
        </span>
      </div>
    </div>
    <p v-else class="df__empty">{{ current ? '该导演的影片暂无海报或评分数据' : '← 从左页导演榜中选择' }}</p>
  </div>
</template>

<script setup>
import { computed, inject } from 'vue'
import { groupDirectors } from '../chapterStats'

const data = inject('mag-data')
const ui = inject('mag-ui')

const groups = computed(() => groupDirectors(data.movies).filter((g) => g.count >= 2))
const current = computed(() => groups.value.find((g) => g.name === ui.director) || groups.value[0] || null)

const films = computed(() => {
  if (!current.value) return []
  return (data.movies || [])
    .filter((m) => (m.director || '').trim() === current.value.name && Number(m.rating) > 0)
    .sort((a, b) => Number(b.rating) - Number(a.rating))
    .slice(0, 6)
})

const stars = (r) => '★'.repeat(Math.round(Number(r) / 2)) || '—'
</script>

<style scoped>
.df { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.df__head {
  margin: 0 0 10px;
  font-family: Georgia, 'Songti SC', serif;
  font-size: 16px;
  font-weight: 700;
  color: #2A1F14;
  display: flex;
  align-items: baseline;
  gap: 10px;
}
.df__head span { font-family: 'Orbitron', sans-serif; font-size: 10px; letter-spacing: 1.5px; color: #9A8264; font-weight: 400; }
.df__grid {
  flex: 1 1 auto;
  min-height: 0;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  align-content: start;
}
.df__card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px;
  border: 1px solid rgba(107, 78, 46, 0.3);
  border-radius: 3px;
  background: #FFFDF6;
  transition: transform 0.22s cubic-bezier(0.2, 0.8, 0.2, 1), box-shadow 0.22s ease;
}
.df__card:hover { transform: translateY(-4px); box-shadow: 0 10px 22px rgba(58, 42, 26, 0.18); }
.df__poster {
  height: 150px;
  background: #E4D6BC center/cover no-repeat;
  border: 1px solid rgba(107, 78, 46, 0.25);
  filter: sepia(0.2);
}
.df__card b { font-size: 13.5px; color: #2A1F14; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.df__meta { display: flex; align-items: center; justify-content: space-between; }
.df__stars { text-decoration: none; color: #C2410C; font-size: 12.5px; letter-spacing: 1px; }
.df__meta i { font-style: normal; font-family: Georgia, serif; font-size: 13.5px; color: #8B4513; }
.df__empty { margin: 30px 0 0; text-align: center; font-size: 13px; color: #9A8264; letter-spacing: 1px; }
</style>

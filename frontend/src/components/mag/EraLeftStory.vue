<template>
  <!--
    年代卷 · 左页：八个年代各用一种编辑版式，不再每页都是同一张榜单。
    所有片名 / 海报 / 评分 / 导演 / 年份都来自该年代真实检索结果，
    点击海报或片名直接进影片档案；版式只是“包装”，数字没有硬编码。
  -->
  <MagPageShell side="left" :page-no="pageNo" :running="`${chapter.zh} · ${chapter.en}`">
    <div class="era" :class="`era--v${variant}`">
      <!-- 01 旧胶片档案 -->
      <template v-if="variant === 1">
        <div class="arc">
          <button type="button" class="arc__poster" :style="posterStyle(featured)" @click="go(featured)">
            <span class="arc__seal">档案封面</span>
          </button>
          <div class="arc__side">
            <span class="arc__kicker">THE EARLY YEARS</span>
            <h3 class="arc__title">{{ titleOf(featured) }}</h3>
            <p class="arc__meta">{{ yearOf(featured) }} · {{ featured?.director || '导演未收录' }}</p>
            <blockquote class="arc__quote">“{{ quote }}”</blockquote>
            <div class="arc__stats">
              <div v-for="s in stats" :key="s.k"><b>{{ s.v }}</b><span>{{ s.k }}</span></div>
            </div>
          </div>
        </div>
        <PosterRail :items="posters" tight class="era__rail" />
      </template>

      <!-- 02 中段年代：主海报 + 候选小卡 -->
      <template v-else-if="variant === 2">
        <div class="hero">
          <button type="button" class="hero__main" :style="posterStyle(featured)" @click="go(featured)">
            <span class="hero__plate">
              <small>这一段的高分封面</small>
              <b>{{ titleOf(featured) }}</b>
              <em>{{ ratingOf(featured) }} 分</em>
            </span>
          </button>
          <div class="hero__side">
            <p class="hero__kicker">ALSO WORTH A LOOK</p>
            <h3 class="hero__title">也值得再看</h3>
            <button v-for="m in runners.slice(0, 4)" :key="m.movie_id" type="button" class="hero__row" @click="go(m)">
              <span class="hero__thumb" :style="posterStyle(m)" />
              <span class="hero__meta"><b>{{ titleOf(m) }}</b><small>{{ yearOf(m) }} · {{ m.director || '—' }}</small></span>
              <em>{{ ratingOf(m) }}</em>
            </button>
          </div>
        </div>
        <p class="era__footnote">“{{ quote }}” —— {{ titleOf(featured) }}</p>
      </template>

      <!-- 03 新世纪：编号榜单 -->
      <template v-else-if="variant === 3">
        <div class="rank">
          <div class="rank__head"><span>这一段，评分为先</span><b>{{ era?.total ?? '—' }} 部真实影片</b></div>
          <button v-for="(m, i) in top(5)" :key="m.movie_id" type="button" class="rank__row" @click="go(m)">
            <i>{{ String(i + 1).padStart(2, '0') }}</i>
            <span class="rank__poster" :style="posterStyle(m)" />
            <span class="rank__meta"><b>{{ titleOf(m) }}</b><small>{{ yearOf(m) }} · {{ m.director || '导演未收录' }}</small></span>
            <em>{{ ratingOf(m) }}</em>
          </button>
          <p class="rank__quote">“{{ quote }}”</p>
        </div>
      </template>

      <!-- 04 中段年代：整幅海报 + 贴页引文 + 数据侧栏 -->
      <template v-else-if="variant === 4">
        <div class="spot">
          <div class="spot__left">
            <button type="button" class="spot__poster" :style="posterStyle(featured)" @click="go(featured)">
              <span>{{ ratingOf(featured) }} 分</span>
            </button>
            <div class="spot__quote">
              <span>这一段的话</span>
              <blockquote>“{{ quote }}”</blockquote>
              <small>—— {{ titleOf(featured) }}</small>
            </div>
          </div>
          <div class="spot__side">
            <div v-for="s in stats" :key="s.k" class="spot__stat"><b>{{ s.v }}</b><span>{{ s.k }}</span></div>
            <p class="spot__people">常客导演<br /><b>{{ topDirectors.join(' · ') || '—' }}</b></p>
          </div>
        </div>
      </template>

      <!-- 05 四格剧照墙 -->
      <template v-else-if="variant === 5">
        <div class="quad">
          <div class="quad__head"><span>四张脸，四个故事</span><b>{{ chapter.zh }}</b></div>
          <div class="quad__grid">
            <button v-for="m in top(4)" :key="m.movie_id" type="button" class="quad__tile" :style="posterStyle(m)" @click="go(m)">
              <span class="quad__cap"><b>{{ titleOf(m) }}</b><em>{{ ratingOf(m) }}</em></span>
            </button>
          </div>
          <div class="quad__stats">
            <div v-for="s in stats" :key="s.k"><b>{{ s.v }}</b><span>{{ s.k }}</span></div>
          </div>
          <p class="quad__note">“{{ quote }}”</p>
        </div>
      </template>

      <!-- 06 类型账本 -->
      <template v-else-if="variant === 6">
        <div class="led">
          <div class="led__intro"><span>这一段的账本</span><b>{{ chapter.zh }}</b></div>
          <div class="led__rows">
            <div v-for="g in (era?.genres || []).slice(0, 6)" :key="g.genre" class="led__row">
              <span>{{ g.genre }}</span>
              <i><b :style="{ width: `${(g.count / ((era?.genres || [])[0]?.count || 1)) * 100}%` }" /></i>
              <em>{{ g.count }} 部</em>
            </div>
          </div>
          <div class="led__pull"><span>翻开这一页的人记住了</span><blockquote>“{{ quote }}”</blockquote><small>{{ titleOf(featured) }}</small></div>
          <div class="led__stats"><span v-for="s in stats" :key="s.k"><b>{{ s.v }}</b>{{ s.k }}</span></div>
        </div>
      </template>

      <!-- 07 三张海报并置 -->
      <template v-else-if="variant === 7">
        <div class="trip">
          <div class="trip__head"><span>三种底色</span><b>{{ chapter.zh }}</b></div>
          <div class="trip__cols">
            <button v-for="m in top(3)" :key="m.movie_id" type="button" class="trip__cell" @click="go(m)">
              <span class="trip__poster" :style="posterStyle(m)" />
              <b>{{ titleOf(m) }}</b>
              <small>{{ yearOf(m) }} · {{ ratingOf(m) }} 分</small>
            </button>
          </div>
          <div class="trip__stats"><span v-for="s in stats" :key="s.k"><b>{{ s.v }}</b>{{ s.k }}</span></div>
          <p class="trip__note">“{{ quote }}”</p>
        </div>
      </template>

      <!-- 08 此刻银幕：海报 + 关键词 -->
      <template v-else>
        <div class="now">
          <button type="button" class="now__poster" :style="posterStyle(featured)" @click="go(featured)">
            <span><small>此刻的封面</small><b>{{ titleOf(featured) }}</b><em>{{ ratingOf(featured) }} 分</em></span>
          </button>
          <div class="now__side">
            <p class="now__kicker">RIGHT NOW</p>
            <h3 class="now__title">此刻的关键词</h3>
            <div class="now__chips"><span v-for="g in (era?.genres || []).slice(0, 6)" :key="g.genre">{{ g.genre }}</span></div>
            <div class="now__rows">
              <button v-for="m in runners.slice(0, 3)" :key="m.movie_id" type="button" @click="go(m)">
                <span :style="posterStyle(m)" /><b>{{ titleOf(m) }}</b><em>{{ ratingOf(m) }}</em>
              </button>
            </div>
            <p class="now__quote">“{{ quote }}”</p>
          </div>
        </div>
      </template>
    </div>
  </MagPageShell>
</template>

<script setup>
import { computed, inject } from 'vue'
import MagPageShell from './MagPageShell.vue'
import PosterRail from './charts/PosterRail.vue'
import { chapterStats } from './chapterStats'

const props = defineProps({
  chapter: { type: Object, required: true },
  data: { type: Object, required: true },
  pageNo: { type: Number, default: 0 },
})
const data = inject('mag-data')

const VARIANTS = { era1: 1, era2: 2, era3: 3, era4: 4, era5: 5, era6: 6, era7: 7, era8: 8 }
const variant = computed(() => VARIANTS[props.chapter.key] || 1)

const era = computed(() => data?.eras?.[props.chapter.key] || null)
const rated = computed(() => (era.value?.movies || []).filter((m) => Number(m.rating) > 0))
/* 榜单仍按评分排；封面改用「评分 × 人气」综合，避免冷门高分小片当门面 */
function coverScore(m) {
  return (Number(m?.rating) || 0) * Math.log10((Number(m?.votes) || 0) + 10)
}
const sorted = computed(() => [...rated.value].sort((a, b) => b.rating - a.rating || (b.votes || 0) - (a.votes || 0)))
const covers = computed(() => [...rated.value].sort((a, b) => coverScore(b) - coverScore(a)))
const featured = computed(() => covers.value[0] || null)
const runners = computed(() => sorted.value.filter((m) => m.movie_id !== featured.value?.movie_id))
const stats = computed(() => chapterStats(props.chapter, data?.value || data))
const posters = computed(() => sorted.value.slice(0, 5).map((m) => ({
  key: m.movie_id, poster: m.poster_url, caption: titleOf(m),
})))
const quote = computed(() => {
  const t = featured.value?.tagline || featured.value?.overview || ''
  return t.length ? (t.length > 46 ? `${t.slice(0, 46)}…` : t) : '这一段的银幕，还在慢慢显影。'
})
const topDirectors = computed(() => {
  const m = new Map()
  for (const mv of rated.value.slice(0, 60)) {
    const n = (mv.director || '').trim()
    if (n) m.set(n, (m.get(n) || 0) + 1)
  }
  return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n]) => n)
})

function top(n) { return sorted.value.slice(0, n) }
function titleOf(m) { return m?.title || m?.title_zh || m?.title_en || '未命名' }
function yearOf(m) { return m?.year || m?.release_year || '—' }
function ratingOf(m) { return Number(m?.rating) ? Number(m.rating).toFixed(1) : '—' }
function posterStyle(m) {
  return m?.poster_url ? { backgroundImage: `url(${m.poster_url})` } : {}
}
function go(m) {
  if (m?.movie_id) window.location.hash = `#/movie/${encodeURIComponent(m.movie_id)}`
}
</script>

<style scoped>
.era { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.era__rail { margin-top: auto; }
.era__footnote { margin: 14px 0 0; font-family: Georgia, 'Songti SC', serif; font-style: italic; font-size: 13.5px; line-height: 1.7; color: #8A7355; text-align: center; }
button { border: 0; background: none; padding: 0; cursor: pointer; font: inherit; color: inherit; }

/* 01 旧胶片档案 */
.arc { flex: 1 1 auto; min-height: 0; display: grid; grid-template-columns: 0.88fr 1fr; grid-template-rows: 1fr; gap: 18px; }
.arc__poster { position: relative; overflow: hidden; background: #3B2E20 center/cover no-repeat; border: 7px solid #F4EAD3; outline: 1px solid rgba(107, 78, 46, 0.5); box-shadow: 8px 10px 26px rgba(50, 34, 18, 0.28); transform: rotate(-1.6deg); }
.arc__poster:hover { transform: rotate(0deg) scale(1.02); }
.arc__seal { position: absolute; left: 10px; top: 10px; padding: 4px 8px; font-size: 10.5px; letter-spacing: 2px; color: #F7E9C9; background: rgba(42, 31, 20, 0.78); }
.arc__side { display: flex; flex-direction: column; justify-content: center; gap: 10px; min-width: 0; }
.arc__kicker { font-family: Georgia, serif; font-size: 11.5px; letter-spacing: 4px; color: #A63030; }
.arc__title { margin: 0; font-family: Georgia, 'Songti SC', serif; font-size: 30px; line-height: 1.2; color: #2A1F14; }
.arc__meta { margin: 0; font-size: 11.5px; color: #9A8264; letter-spacing: 1px; }
.arc__quote { margin: 12px 0 0; padding-left: 12px; border-left: 2px solid #C4A460; font-family: Georgia, 'Songti SC', serif; font-style: italic; font-size: 14.5px; line-height: 1.8; color: #6B5A43; }
.arc__stats { display: flex; flex-direction: column; gap: 6px; margin-top: 12px; }
.arc__stats > div { display: flex; align-items: baseline; gap: 10px; padding-bottom: 5px; border-bottom: 1px solid rgba(107, 78, 46, 0.2); }
.arc__stats b { font-family: Georgia, serif; font-size: 20px; color: #8B4513; min-width: 74px; }
.arc__stats span { font-size: 11.5px; color: #8A7355; letter-spacing: 1px; }

/* 02 九十年代 */
.hero { flex: 1 1 auto; min-height: 0; display: grid; grid-template-columns: 1.12fr 0.88fr; gap: 18px; }
.hero__main { position: relative; background: #3B2E20 center/cover no-repeat; box-shadow: 6px 8px 24px rgba(50, 34, 18, 0.25); overflow: hidden; }
.hero__main:hover .hero__plate { transform: translateY(-4px); }
.hero__plate { position: absolute; left: 0; right: 0; bottom: 0; display: flex; flex-direction: column; gap: 3px; padding: 26px 14px 12px; background: linear-gradient(180deg, transparent, rgba(28, 20, 12, 0.92)); color: #F7E9C9; text-align: left; transition: transform 0.25s ease; }
.hero__plate small { font-size: 10px; letter-spacing: 2px; opacity: 0.75; }
.hero__plate b { font-family: Georgia, 'Songti SC', serif; font-size: 20px; }
.hero__plate em { font-family: Georgia, serif; font-style: normal; font-size: 14.5px; color: #E6B871; }
.hero__side { display: flex; flex-direction: column; min-width: 0; }
.hero__kicker { margin: 0; font-family: 'Orbitron', sans-serif; font-size: 9.5px; letter-spacing: 2px; color: #0F766E; }
.hero__title { margin: 4px 0 14px; font-family: Georgia, 'Songti SC', serif; font-size: 23px; color: #2A1F14; }
.hero__row { display: flex; align-items: center; gap: 9px; padding: 8px 0; border-top: 1px solid rgba(107, 78, 46, 0.2); text-align: left; }
.hero__row:hover .hero__meta b { color: #A63030; }
.hero__thumb { flex: 0 0 44px; height: 62px; background: #3B2E20 center/cover no-repeat; }
.hero__meta { display: flex; flex-direction: column; gap: 3px; min-width: 0; flex: 1; }
.hero__meta b { font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.hero__meta small { font-size: 10px; color: #9A8264; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.hero__row em { font-family: Georgia, serif; font-style: normal; font-size: 15.5px; color: #A63030; }

/* 03 新世纪编号榜 */
.rank { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.rank__head { display: flex; align-items: baseline; justify-content: space-between; padding-bottom: 10px; border-bottom: 2px solid #2A1F14; }
.rank__head span { font-family: Georgia, 'Songti SC', serif; font-size: 18px; }
.rank__head b { font-size: 10.5px; color: #9A8264; letter-spacing: 1px; }
.rank__row { display: grid; grid-template-columns: 30px 40px 1fr 34px; gap: 10px; align-items: center; padding: 8px 4px; border-bottom: 1px dashed rgba(107, 78, 46, 0.28); text-align: left; }
.rank__row:hover { background: rgba(166, 124, 46, 0.09); }
.rank__row i { font-family: Georgia, serif; font-style: normal; font-size: 19px; color: #C4A460; }
.rank__poster { display: block; width: 40px; height: 56px; background: #3B2E20 center/cover no-repeat; }
.rank__meta { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.rank__meta b { font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.rank__meta small { font-size: 10px; color: #9A8264; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.rank__row em { font-family: Georgia, serif; font-style: normal; font-size: 16px; color: #A63030; text-align: right; }
.rank__quote { margin: auto 0 0; font-family: Georgia, 'Songti SC', serif; font-style: italic; font-size: 12.5px; color: #8A7355; text-align: center; }

/* 04 聚光灯：两栏，海报按 2:3 原比例放大且完整呈现，不用 cover 裁掉画面 */
.spot { flex: 1 1 auto; min-height: 0; display: grid; grid-template-columns: 1.12fr 0.88fr; gap: 16px; }
.spot__left { display: flex; flex-direction: column; min-height: 0; gap: 10px; }
.spot__poster {
  position: relative; flex: 0 1 72%; align-self: center; min-height: 0;
  width: auto; aspect-ratio: 2 / 3;
  background: #3B2E20 center/cover no-repeat;
  border: 6px solid #F4EAD3; outline: 1px solid rgba(107, 78, 46, 0.5);
  box-shadow: 7px 9px 22px rgba(50, 34, 18, 0.3);
}
.spot__poster span { position: absolute; right: -8px; top: -8px; padding: 6px 9px; font-family: Georgia, serif; font-size: 15.5px; color: #FFF6E9; background: #A63030; box-shadow: 2px 2px 0 rgba(42, 31, 20, 0.25); }
.spot__quote { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; justify-content: flex-start; }
.spot__quote > span { font-size: 10.5px; letter-spacing: 3px; color: #A63030; }
.spot__quote blockquote { margin: 8px 0; font-family: Georgia, 'Songti SC', serif; font-style: italic; font-size: 15.5px; line-height: 1.7; color: #4A3A28; }
.spot__quote small { font-size: 10.5px; color: #9A8264; }
.spot__side { display: flex; flex-direction: column; justify-content: center; gap: 12px; }
.spot__stat { display: flex; flex-direction: column; padding: 9px 10px; background: #FFFDF6; border: 1px solid rgba(107, 78, 46, 0.25); border-left: 3px solid #C4A460; }
.spot__stat b { font-family: Georgia, serif; font-size: 17px; }
.spot__stat span { font-size: 10.5px; color: #8A7355; }
.spot__people { margin: 4px 0 0; font-size: 10.5px; color: #9A8264; line-height: 1.7; }
.spot__people b { color: #4A3A28; font-size: 12px; }

/* 05 四格剧照墙 */
.quad { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.quad__head { display: flex; justify-content: space-between; align-items: baseline; padding-bottom: 10px; border-bottom: 2px solid #2A1F14; }
.quad__head span { font-family: Georgia, 'Songti SC', serif; font-size: 18px; }
.quad__head b { font-size: 10.5px; color: #A63030; letter-spacing: 2px; }
.quad__grid { flex: 1 1 auto; min-height: 0; display: grid; grid-template-columns: 1fr 1fr; grid-template-rows: 1fr 1fr; gap: 8px; margin-top: 10px; }
.quad__tile { position: relative; background: #3B2E20 center/cover no-repeat; overflow: hidden; }
.quad__tile:hover { filter: saturate(1.15); }
.quad__cap { position: absolute; inset: auto 0 0; display: flex; align-items: baseline; justify-content: space-between; gap: 4px; padding: 20px 7px 6px; background: linear-gradient(180deg, transparent, rgba(28, 20, 12, 0.9)); color: #F7E9C9; text-align: left; }
.quad__cap b { font-size: 11.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.quad__cap em { font-family: Georgia, serif; font-style: normal; font-size: 13.5px; color: #E6B871; }
.quad__stats { display: flex; gap: 8px; margin-top: 10px; }
.quad__stats > div { flex: 1; display: flex; flex-direction: column; border-top: 2px solid #A63030; padding-top: 5px; }
.quad__stats b { font-family: Georgia, serif; font-size: 15px; }
.quad__stats span { font-size: 10px; color: #8A7355; }
.quad__note { margin: 8px 0 0; font-family: Georgia, serif; font-style: italic; font-size: 11.5px; color: #8A7355; text-align: center; }

/* 06 类型账本 */
.led { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.led__intro { display: flex; align-items: baseline; justify-content: space-between; padding-bottom: 10px; border-bottom: 2px solid #2A1F14; }
.led__intro span { font-family: Georgia, 'Songti SC', serif; font-size: 18px; }
.led__intro b { font-family: Georgia, serif; font-size: 13.5px; color: #A63030; }
.led__rows { margin-top: 14px; }
.led__row { display: grid; grid-template-columns: 52px 1fr 40px; gap: 8px; align-items: center; padding: 7px 0; border-bottom: 1px dashed rgba(107, 78, 46, 0.25); }
.led__row > span { font-size: 12px; }
.led__row i { display: block; height: 9px; background: rgba(166, 124, 46, 0.13); }
.led__row i b { display: block; height: 100%; background: linear-gradient(90deg, #C4A460, #A63030); }
.led__row em { font-family: Georgia, serif; font-style: normal; font-size: 11.5px; color: #8A7355; text-align: right; }
.led__pull { margin-top: auto; padding: 12px 14px; background: #F3E9D3; border-left: 3px solid #A63030; }
.led__pull > span { font-size: 10px; letter-spacing: 2px; color: #9A8264; }
.led__pull blockquote { margin: 6px 0; font-family: Georgia, 'Songti SC', serif; font-style: italic; font-size: 13.5px; line-height: 1.6; }
.led__pull small { font-size: 10px; color: #9A8264; }
.led__stats { display: flex; gap: 12px; margin-top: 10px; }
.led__stats span { display: flex; flex-direction: column; font-size: 10px; color: #8A7355; }
.led__stats b { font-family: Georgia, serif; font-size: 15px; color: #2A1F14; }

/* 07 三张海报 */
.trip { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.trip__head { display: flex; align-items: baseline; justify-content: space-between; padding-bottom: 10px; border-bottom: 2px solid #2A1F14; }
.trip__head span { font-family: Georgia, 'Songti SC', serif; font-size: 18px; }
.trip__head b { font-size: 10.5px; color: #A63030; letter-spacing: 2px; }
.trip__cols { flex: 1 1 auto; min-height: 0; display: grid; grid-template-columns: repeat(3, 1fr); gap: 9px; margin-top: 12px; }
.trip__cell { display: flex; flex-direction: column; gap: 4px; text-align: left; min-width: 0; }
.trip__poster { flex: 1 1 auto; min-height: 0; background: #3B2E20 center/cover no-repeat; box-shadow: 4px 5px 14px rgba(50, 34, 18, 0.25); }
.trip__cell:hover .trip__poster { transform: translateY(-3px); }
.trip__cell b { font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.trip__cell small { font-size: 10px; color: #9A8264; }
.trip__stats { display: flex; gap: 14px; margin-top: 12px; }
.trip__stats span { display: flex; flex-direction: column; font-size: 10px; color: #8A7355; }
.trip__stats b { font-family: Georgia, serif; font-size: 16px; color: #2A1F14; }
.trip__note { margin: 8px 0 0; font-family: Georgia, serif; font-style: italic; font-size: 11.5px; color: #8A7355; }

/* 08 此刻银幕 */
.now { flex: 1 1 auto; min-height: 0; display: grid; grid-template-columns: 0.95fr 1fr; gap: 16px; }
.now__poster { position: relative; background: #3B2E20 center/cover no-repeat; box-shadow: 6px 8px 22px rgba(50, 34, 18, 0.25); }
.now__poster > span { position: absolute; inset: auto 0 0; display: flex; flex-direction: column; padding: 26px 12px 10px; background: linear-gradient(180deg, transparent, rgba(28, 20, 12, 0.92)); color: #F7E9C9; text-align: left; }
.now__poster small { font-size: 9.5px; letter-spacing: 2px; opacity: 0.7; }
.now__poster b { font-family: Georgia, 'Songti SC', serif; font-size: 19px; }
.now__poster em { font-family: Georgia, serif; font-style: normal; font-size: 13.5px; color: #E6B871; }
.now__side { display: flex; flex-direction: column; min-width: 0; }
.now__kicker { margin: 0; font-family: 'Orbitron', sans-serif; font-size: 9.5px; letter-spacing: 2px; color: #A63030; }
.now__title { margin: 4px 0 10px; font-family: Georgia, 'Songti SC', serif; font-size: 21px; }
.now__chips { display: flex; flex-wrap: wrap; gap: 5px; }
.now__chips span { padding: 4px 9px; border-radius: 14px; background: #F1E4C9; border: 1px solid rgba(107, 78, 46, 0.24); font-size: 11px; color: #6B5A43; }
.now__rows { margin-top: 12px; }
.now__rows button { display: flex; align-items: center; gap: 8px; width: 100%; padding: 6px 0; border-bottom: 1px dashed rgba(107, 78, 46, 0.25); text-align: left; }
.now__rows button > span { width: 28px; height: 38px; background: #3B2E20 center/cover no-repeat; }
.now__rows button b { flex: 1; font-size: 12px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.now__rows button em { font-family: Georgia, serif; font-style: normal; font-size: 13.5px; color: #A63030; }
.now__quote { margin: auto 0 0; font-family: Georgia, 'Songti SC', serif; font-style: italic; font-size: 12px; color: #8A7355; }
</style>

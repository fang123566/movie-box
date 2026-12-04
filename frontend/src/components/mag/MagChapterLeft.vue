<template>
  <!-- 篇章左页：章节号 + 标题 + 导言 + KPI 大数字 + 可点选列表/小图 -->
  <MagPageShell side="left" :page-no="pageNo" :running="`${chapter.zh} · ${chapter.en}`">
    <div class="ch">
      <header class="ch__head">
        <span class="ch__no">{{ chapter.no }}</span>
        <div class="ch__titles">
          <h2 class="ch__zh">{{ chapter.zh }}</h2>
          <span class="ch__en">{{ chapter.en }}</span>
        </div>
        <span class="ch__icon" aria-hidden="true">{{ chapter.icon }}</span>
      </header>

      <p class="ch__lead">{{ chapter.lead }}</p>

      <div class="ch__stats">
        <div v-for="s in stats" :key="s.k" class="ch__stat">
          <b :title="s.v">{{ s.v }}</b>
          <span>{{ s.k }}</span>
        </div>
      </div>

      <div class="ch__list">
        <component :is="listComp" v-if="listComp" :chapter="chapter" />
      </div>

      <PosterRail class="ch__rail" :items="posters" tight />
    </div>
  </MagPageShell>
</template>

<script setup>
import { computed, inject } from 'vue'
import MagPageShell from './MagPageShell.vue'
import { chapterStats, chapterPosters } from './chapterStats'
import PosterRail from './charts/PosterRail.vue'
import BoxTopList from './charts/BoxTopList.vue'
import GenreRankBars from './charts/GenreRankBars.vue'
import DecadeList from './charts/DecadeList.vue'
import GapList from './charts/GapList.vue'
import DirectorRank from './charts/DirectorRank.vue'
import RegionBars from './charts/RegionBars.vue'
import RoiSummary from './charts/RoiSummary.vue'
import VoicesLeft from './charts/VoicesLeft.vue'
import EraGenreList from './charts/EraGenreList.vue'

const props = defineProps({
  chapter: { type: Object, required: true },
  data: { type: Object, required: true },
  pageNo: { type: Number, default: 0 },
})

const LIST_MAP = {
  box: BoxTopList,
  rank: GenreRankBars,
  flow: DecadeList,
  diverge: GapList,
  director: DirectorRank,
  regions: RegionBars,
  roi: RoiSummary,
  voices: VoicesLeft,
}
const listComp = computed(() =>
  props.chapter.key.startsWith('era') ? EraGenreList : LIST_MAP[props.chapter.key] || null)
const stats = computed(() => chapterStats(props.chapter, props.data))
const posters = computed(() => chapterPosters(props.chapter, props.data))
</script>

<style scoped>
.ch { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.ch__head {
  flex: 0 0 auto;
  display: flex;
  align-items: flex-start;
  gap: 14px;
  padding-bottom: 12px;
  border-bottom: 2px solid #2A1F14;
}
.ch__no {
  font-family: Georgia, serif;
  font-size: 56px;
  font-weight: 700;
  line-height: 0.9;
  color: transparent;
  -webkit-text-stroke: 1.4px #A63030;
}
.ch__titles { display: flex; flex-direction: column; gap: 3px; padding-top: 4px; }
.ch__zh { margin: 0; font-family: Georgia, 'Songti SC', serif; font-size: 34px; line-height: 1.05; color: #2A1F14; }
.ch__en { font-family: 'Orbitron', sans-serif; font-size: 9px; letter-spacing: 3px; color: #9A8264; }
.ch__icon { margin-left: auto; font-size: 30px; filter: sepia(0.3); }

.ch__lead { margin: 12px 0 0; font-size: 12.5px; line-height: 1.85; color: #6B5A43; }

.ch__stats {
  flex: 0 0 auto;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin-top: 14px;
}
.ch__stat {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 10px 12px;
  border: 1px solid rgba(107, 78, 46, 0.3);
  border-top: 2.5px solid #A63030;
  border-radius: 2px;
  background: #FFFDF6;
  min-width: 0;
}
.ch__stat b {
  font-family: Georgia, serif;
  font-size: 19px;
  color: #2A1F14;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ch__stat span { font-size: 9.5px; color: #8A7355; letter-spacing: 0.5px; }

.ch__list { flex: 1 1 auto; min-height: 0; margin-top: 12px; overflow: hidden; }
.ch__rail { margin-top: 10px; }
</style>

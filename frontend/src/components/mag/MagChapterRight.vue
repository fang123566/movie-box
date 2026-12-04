<template>
  <!-- 篇章右页：主数据大屏（echarts 真数据 + 悬停/点击交互） -->
  <MagPageShell side="right" :page-no="pageNo" :running="`${chapter.zh} · ${chapter.en}`">
    <div class="viz">
      <component :is="chartComp" v-if="chartComp" :chapter="chapter" />
    </div>
  </MagPageShell>
</template>

<script setup>
import { computed } from 'vue'
import MagPageShell from './MagPageShell.vue'
import BoxYearChart from './charts/BoxYearChart.vue'
import GenreBumpChart from './charts/GenreBumpChart.vue'
import GenreDecadeHeatmap from './charts/GenreDecadeHeatmap.vue'
import DivergenceScatter from './charts/DivergenceScatter.vue'
import DirectorFilms from './charts/DirectorFilms.vue'
import RegionScatter from './charts/RegionScatter.vue'
import BudgetRevenueScatter from './charts/BudgetRevenueScatter.vue'
import VoicesRight from './charts/VoicesRight.vue'
import EraStoryChart from './charts/EraStoryChart.vue'

const props = defineProps({
  chapter: { type: Object, required: true },
  data: { type: Object, required: true },
  pageNo: { type: Number, default: 0 },
})

const CHART_MAP = {
  box: BoxYearChart,
  rank: GenreBumpChart,
  flow: GenreDecadeHeatmap,
  diverge: DivergenceScatter,
  director: DirectorFilms,
  regions: RegionScatter,
  roi: BudgetRevenueScatter,
  voices: VoicesRight,
}
const chartComp = computed(() =>
  props.chapter.key.startsWith('era') ? EraStoryChart : CHART_MAP[props.chapter.key] || null)
</script>

<style scoped>
.viz { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; }
</style>

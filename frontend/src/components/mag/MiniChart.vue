<template>
  <!--
    年鉴小图卡：Apache ECharts 官方 gallery 的 small multiples 思路落地。
    每张卡一个独立实例，option 由父级按真实数据 computed 好后传进来；
    useChart 负责 init/resize/dispose，父级只需处理点击。
  -->
  <section class="mini" :class="{ 'mini--wide': wide }">
    <header class="mini__head">
      <span class="mini__kicker">{{ kicker }}</span>
      <b>{{ title }}</b>
    </header>
    <div ref="el" class="mini__chart" />
  </section>
</template>

<script setup>
import { watch } from 'vue'
import { useChart } from '../screen/useChart'

const props = defineProps({
  option: { type: Object, required: true },
  kicker: { type: String, default: '' },
  title: { type: String, default: '' },
  wide: { type: Boolean, default: false },
})
const emit = defineEmits(['pick'])

const { el, set } = useChart(() => props.option, {
  onUpdate(chart) {
    chart.off('click')
    chart.on('click', (p) => emit('pick', p))
  },
})
// 数据是异步到达的：option 对象是 computed，必须补一次 setOption
watch(() => props.option, (o) => set(o))
</script>

<style scoped>
.mini {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  padding: 8px 10px 6px;
  background: rgba(255, 253, 246, 0.72);
  border: 1px solid rgba(139, 115, 85, 0.2);
  border-radius: 3px;
}
.mini--wide { grid-column: 1 / -1; }
.mini__head { flex: 0 0 auto; display: flex; align-items: baseline; gap: 8px; margin-bottom: 2px; }
.mini__kicker { font-family: 'Orbitron', sans-serif; font-size: 8.5px; letter-spacing: 1.4px; color: #A69072; }
.mini__head b { font-family: Georgia, 'Songti SC', serif; font-size: 13.5px; font-weight: 600; color: #5C4A36; }
.mini__chart { flex: 1 1 auto; min-height: 0; width: 100%; }
</style>

<template>
  <!--
    书内互动折页：原先浮在右上角的五个按钮全部收进这一跨。
    左页两张、右页三张“纸票”，点票才打开对应浮层；
    翻书时不再有任何按钮挡住书页，也不新增独立页面。
  -->
  <MagPageShell :side="side" :page-no="pageNo" running="互动折页 · DATA PLAYGROUND">
    <div class="lab" :class="`lab--${side}`">
      <header class="lab__head">
        <span>{{ side === 'left' ? 'INTERACTIVE FOLIO' : 'GO DEEPER' }}</span>
        <h2>{{ side === 'left' ? '折页里，还藏着几件事' : '再看深一点' }}</h2>
        <p>{{ side === 'left' ? '合上书之前，挑一张票，让数据动起来。' : '每张票都取自检索库里的真实影片与影评。' }}</p>
      </header>

      <div class="lab__tickets">
        <button
          v-for="t in items"
          :key="t.key"
          type="button"
          class="lab__ticket"
          :class="`lab__ticket--${t.key}`"
          :aria-label="t.title"
          @click="open(t.key)"
        >
          <span class="lab__no">{{ t.no }}</span>
          <span class="lab__icon" aria-hidden="true">
            <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <template v-if="t.key === 'race'"><path d="M9 39h30M13 34V20M24 34V11M35 34V25" /><circle cx="13" cy="16" r="2.5" fill="currentColor" stroke="none" /><circle cx="24" cy="7" r="2.5" fill="currentColor" stroke="none" /><circle cx="35" cy="21" r="2.5" fill="currentColor" stroke="none" /></template>
              <template v-else-if="t.key === 'chat'"><path d="M8 12h32v22H22l-8 7v-7H8z" /><path d="M16 20h16M16 26h10" /></template>
              <template v-else-if="t.key === 'network'"><circle cx="24" cy="10" r="4" /><circle cx="10" cy="34" r="4" /><circle cx="38" cy="34" r="4" /><path d="M21 14 13 30M27 14l8 16M14 34h20" /></template>
              <template v-else-if="t.key === 'stream'"><path d="M6 14c12 0 12 8 24 8s12-8 12-8M6 34c12 0 12-8 24-8s12 8 12 8" /><path d="M6 14v20M42 14v20" /></template>
              <template v-else><path d="M24 5 41 15v18L24 43 7 33V15z" /><path d="M24 5v38M7 15l34 18M41 15 7 33" /></template>
            </svg>
          </span>
          <span class="lab__text"><b>{{ t.title }}</b><small>{{ t.desc }}</small></span>
          <span class="lab__arrow">→</span>
        </button>
      </div>
      <p class="lab__foot">← → 翻页 · 点票打开 · Esc 收起</p>
    </div>
  </MagPageShell>
</template>

<script setup>
import { computed, inject } from 'vue'
import MagPageShell from '../MagPageShell.vue'

const props = defineProps({
  side: { type: String, default: 'left' },
  pageNo: { type: Number, default: 0 },
})
const lab = inject('mag-lab', { open: () => {} })

const LEFT = [
  { key: 'race', no: 'I', title: '类型竞赛', desc: '看类型排名随年代起落' },
  { key: 'chat', no: 'II', title: '角色同行', desc: '找片中人聊这一年的电影' },
]
const RIGHT = [
  { key: 'network', no: 'III', title: '关系网络', desc: '类型、导演与演员的连接' },
  { key: 'stream', no: 'IV', title: '类型流图', desc: '哪类片在哪个年代此消彼长' },
  { key: 'radar', no: 'V', title: '多维雷达', desc: '同一批类型，换几个角度再看' },
]
const items = computed(() => props.side === 'left' ? LEFT : RIGHT)
function open(kind) { lab.open?.(kind) }
</script>

<style scoped>
.lab { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.lab__head { flex: 0 0 auto; padding-bottom: 16px; border-bottom: 2px solid #2A1F14; }
.lab__head span { font-family: 'Orbitron', sans-serif; font-size: 8.5px; letter-spacing: 3px; color: #A63030; }
.lab__head h2 { margin: 8px 0 6px; font-family: Georgia, 'Songti SC', serif; font-size: 28px; line-height: 1.2; color: #2A1F14; }
.lab__head p { margin: 0; font-size: 11px; color: #8A7355; }
.lab__tickets { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; justify-content: center; gap: 13px; }
.lab__ticket {
  position: relative;
  display: grid; grid-template-columns: 26px 50px 1fr 20px; gap: 10px; align-items: center;
  padding: 16px 14px; text-align: left; cursor: pointer;
  background: #FFFDF6; border: 1px solid rgba(107, 78, 46, 0.32); border-left: 4px solid #A63030;
  box-shadow: 3px 4px 0 rgba(107, 78, 46, 0.12);
  transition: transform 0.2s ease, box-shadow 0.2s ease, background 0.2s ease;
}
/* 纸票齿孔 */
.lab__ticket::before, .lab__ticket::after {
  content: ''; position: absolute; top: 50%; width: 9px; height: 9px; border-radius: 50%;
  background: #FBF6E9; border: 1px solid rgba(107, 78, 46, 0.32); transform: translateY(-50%);
}
.lab__ticket::before { left: -6px; }
.lab__ticket::after { right: -6px; }
.lab__ticket:hover { transform: translate(-2px, -2px); box-shadow: 6px 7px 0 rgba(107, 78, 46, 0.16); background: #FFF9EA; }
.lab__no { font-family: Georgia, serif; font-style: italic; font-size: 15px; color: #C4A460; }
.lab__icon { width: 46px; height: 46px; color: #8B4513; }
.lab__icon svg { width: 100%; height: 100%; }
.lab__text { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
.lab__text b { font-family: Georgia, 'Songti SC', serif; font-size: 17px; color: #2A1F14; }
.lab__text small { font-size: 9.5px; color: #8A7355; line-height: 1.5; }
.lab__arrow { font-family: Georgia, serif; font-size: 18px; color: #A63030; }
.lab__ticket--chat { border-left-color: #8B4513; }
.lab__ticket--network { border-left-color: #0F766E; }
.lab__ticket--stream { border-left-color: #4A7FB5; }
.lab__ticket--radar { border-left-color: #6D28D9; }
.lab__ticket--chat .lab__icon, .lab__ticket--chat .lab__arrow { color: #8B4513; }
.lab__ticket--network .lab__icon, .lab__ticket--network .lab__arrow { color: #0F766E; }
.lab__ticket--stream .lab__icon, .lab__ticket--stream .lab__arrow { color: #4A7FB5; }
.lab__ticket--radar .lab__icon, .lab__ticket--radar .lab__arrow { color: #6D28D9; }
.lab__foot { flex: 0 0 auto; margin: 14px 0 0; text-align: center; font-size: 9px; letter-spacing: 1px; color: #9A8264; }
</style>

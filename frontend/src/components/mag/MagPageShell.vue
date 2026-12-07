<template>
  <!--
    杂志半页壳：页眉（刊名 + 篇章名）、竖排页码、纸纹。
    所有书页（扉页/篇章左/右/版权页）都套这层，保证整本书版式一致。
  -->
  <div class="shell" :class="`shell--${side}`">
    <header class="shell__head">
      <span class="shell__head-en">MOVIE BOX · DATA ANNUAL</span>
      <span v-if="running" class="shell__head-run">{{ running }}</span>
      <span class="shell__head-en">VOL. 2026</span>
    </header>
    <div class="shell__body">
      <slot />
    </div>
    <footer class="shell__foot">
      <span class="shell__foot-brand">电影盒子 · 数据年鉴</span>
      <b class="shell__foot-no">{{ pageNo }}</b>
    </footer>
  </div>
</template>

<script setup>
defineProps({
  side: { type: String, default: 'right' }, // left = 书的左页 / right = 右页
  pageNo: { type: Number, default: 0 },
  running: { type: String, default: '' },
})
</script>

<style scoped>
.shell {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  padding: 26px 38px 22px;
  background:
    repeating-linear-gradient(0deg, transparent 0 31px, rgba(139, 107, 71, 0.028) 31px 32px),
    #FBF6E9;
}
.shell--left { padding-right: 46px; }
.shell--right { padding-left: 46px; }

.shell__head {
  flex: 0 0 auto;
  display: flex;
  justify-content: space-between;
  gap: 12px;
  font-family: 'Orbitron', sans-serif;
  font-size: 10px;
  letter-spacing: 2px;
  color: #8A7355;
  border-bottom: 1px solid rgba(107, 78, 46, 0.35);
  padding-bottom: 9px;
  margin-bottom: 18px;
}
.shell__head-run { color: #A63030; letter-spacing: 1.5px; font-weight: 700; }

.shell__body {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.shell__foot {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 14px;
  padding-top: 9px;
  border-top: 1px solid rgba(139, 107, 71, 0.25);
  font-size: 10.5px;
  letter-spacing: 0.14em;
  color: rgba(125, 107, 82, 0.75);
}
.shell__foot-no {
  font-family: Georgia, serif;
  font-size: 14.5px;
  color: #8B4513;
}
.shell--left .shell__foot-no { order: -1; margin-right: 10px; }
.shell--right .shell__foot-no { order: 1; margin-left: 10px; }
</style>

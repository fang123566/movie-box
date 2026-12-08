<script setup>
/**
 * 数据流水线 · 真实状态页。
 *
 * 旧版是纯前端 setTimeout 假动画（写死的 10 部电影、假计数器、假 ES 写入日志），
 * 与真实采集无关。新版所有数字都来自 /api/v1/pipeline/status 对 ES 的实时统计，
 * 采集动作在宿主机用 ingest.run_collect 执行，页面只如实展示入库结果。
 */
import { onMounted, ref } from 'vue'
import { api } from '../api'

const status = ref(null)
const loading = ref(true)
const error = ref('')

async function load() {
  loading.value = true
  error.value = ''
  try {
    status.value = await api.pipelineStatus()
  } catch (e) {
    error.value = e?.message || '无法读取真实数据状态'
  } finally {
    loading.value = false
  }
}

onMounted(load)

const fmt = (n) => (n ?? 0).toLocaleString('zh-CN')

const stageIcon = { collect: '📡', transform: '🧹', index: '🗄️', serve: '🔎' }
</script>

<template>
  <div class="crawl-demo">
    <header class="crawl-demo__header">
      <div>
        <p class="crawl-demo__eyebrow">MOVIE BOX · DATA PIPELINE</p>
        <h1>📡 数据流水线 · 真实状态</h1>
        <p class="crawl-demo__note">下列数字直接读取运行中的 Elasticsearch，非演示数据。</p>
      </div>
      <div class="crawl-demo__actions">
        <button class="crawl-demo__button crawl-demo__button--primary" :disabled="loading" @click="load">
          {{ loading ? '读取中…' : '刷新真实数据' }}
        </button>
      </div>
    </header>

    <div v-if="error" class="crawl-error">{{ error }} —— 请确认后端与 ES 已启动。</div>

    <template v-if="status">
      <section class="crawl-metrics" aria-label="真实索引文档数">
        <article>
          <span>电影文档</span>
          <strong>{{ fmt(status.counts.movies) }}</strong>
          <small>movies index</small>
        </article>
        <article>
          <span>影评文档</span>
          <strong>{{ fmt(status.counts.reviews) }}</strong>
          <small>reviews index</small>
        </article>
        <article>
          <span>多源融合电影</span>
          <strong>{{ fmt(status.movies.multi_source) }}</strong>
          <small>2+ sources</small>
        </article>
        <article>
          <span>年份跨度</span>
          <strong>{{ status.movies.year_min }}–{{ status.movies.year_max }}</strong>
          <small>release year</small>
        </article>
      </section>

      <section class="pipeline-panel" aria-label="采集链路">
        <div class="pipeline-track">
          <template v-for="(node, index) in status.stages" :key="node.key">
            <article class="pipeline-node is-complete">
              <span class="pipeline-node__icon">{{ stageIcon[node.key] }}</span>
              <strong>{{ node.name }}</strong>
              <small>{{ node.detail }}</small>
            </article>
            <div v-if="index < status.stages.length - 1" class="pipeline-link">
              <span class="pipeline-link__arrow">›</span>
            </div>
          </template>
        </div>
      </section>

      <section class="source-panel" aria-label="真实来源分布">
        <header>来源融合分布（ES 聚合实数）</header>
        <div class="source-grid">
          <div v-for="s in status.movies.sources" :key="s.name" class="source-item">
            <span>{{ s.name }}</span>
            <strong>{{ fmt(s.count) }} 部</strong>
          </div>
        </div>
        <footer v-if="status.movies.latest_collected_at">
          最近入库时间：{{ status.movies.latest_collected_at.slice(0, 19).replace('T', ' ') }} UTC
        </footer>
      </section>

      <section class="terminal-panel" aria-label="采集命令说明">
        <header>
          <div class="terminal-dots"><i></i><i></i><i></i></div>
          <span>collect-pipeline.sh · 真实采集命令</span>
          <b>REFERENCE</b>
        </header>
        <div class="terminal-body">
          <div class="terminal-line"><time>1</time><b>[SRC]</b><span>python -m ingest.run_collect tmdb --pages 5 --limit 100</span></div>
          <div class="terminal-line"><time>2</time><b>[SRC]</b><span>python -m ingest.run_collect imdb --download --min-votes 5000 --limit 3000</span></div>
          <div class="terminal-line"><time>3</time><b>[SRC]</b><span>python -m ingest.run_collect wiki / kaggle / douban</span></div>
          <div class="terminal-line"><time>4</time><b>[ETL]</b><span>python -m transform.run_transform movies &amp;&amp; python -m transform.run_transform reviews</span></div>
          <div class="terminal-line"><time>5</time><b>[ES]</b><span>python -m index.run_index build --recreate</span></div>
          <div class="terminal-line"><time>6</time><b>[API]</b><span>点击上方「刷新真实数据」核对入库结果</span></div>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.crawl-demo {
  min-height: calc(100vh - 72px);
  padding: 28px 34px 36px;
  color: #4a3527;
  background:
    radial-gradient(circle at 12% 12%, rgba(205, 176, 124, 0.12), transparent 25%),
    linear-gradient(135deg, #f6f0e6 0%, #eee4d4 100%);
}
.crawl-demo__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  margin-bottom: 20px;
}
.crawl-demo__eyebrow { margin: 0 0 5px; color: #9a7c55; font-size: 11px; letter-spacing: 0.16em; font-weight: 800; }
.crawl-demo h1 { margin: 0; font-size: clamp(24px, 3vw, 38px); }
.crawl-demo__note { margin: 6px 0 0; font-size: 13px; color: #80684e; }
.crawl-demo__actions { display: flex; gap: 10px; }
.crawl-demo__button {
  min-height: 44px;
  padding: 0 18px;
  border: 1px solid #b88a45;
  border-radius: 12px;
  background: linear-gradient(135deg, #d8b56f, #b78a4a);
  color: #fffaf0;
  font-weight: 800;
  cursor: pointer;
}
.crawl-demo__button:disabled { cursor: not-allowed; opacity: 0.58; }
.crawl-error { margin-bottom: 16px; padding: 12px 16px; border-radius: 10px; background: #f6e2d8; color: #8a3b2a; }

.crawl-metrics { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-bottom: 16px; }
.crawl-metrics article {
  position: relative; min-height: 102px; padding: 16px 18px;
  border: 1px solid rgba(157, 126, 82, 0.24); border-radius: 14px;
  background: rgba(255, 252, 246, 0.78);
  box-shadow: 0 10px 30px rgba(96, 72, 48, 0.07);
}
.crawl-metrics span { display: block; color: #80684e; font-size: 13px; font-weight: 700; }
.crawl-metrics strong {
  display: block; margin-top: 4px; color: #9a6b32;
  font-family: Georgia, serif; font-size: 32px; line-height: 1; font-variant-numeric: tabular-nums;
}
.crawl-metrics small { position: absolute; right: 14px; bottom: 12px; color: #b4a693; }

.pipeline-panel {
  height: 200px; display: flex; align-items: center; overflow-x: auto; margin-bottom: 16px;
  border: 1px solid rgba(157, 126, 82, 0.22); border-radius: 16px;
  background: rgba(255, 252, 246, 0.62);
}
.pipeline-track {
  width: 100%; min-width: 900px; display: grid;
  grid-template-columns: 150px minmax(48px, 1fr) 150px minmax(48px, 1fr) 150px minmax(48px, 1fr) 150px;
  align-items: center; padding: 22px 28px;
}
.pipeline-node {
  height: 140px; display: flex; flex-direction: column; align-items: center; justify-content: center;
  text-align: center; border: 1px solid #c3a875; border-radius: 16px;
  background: #f5eddf; color: #71583e;
}
.pipeline-node__icon { font-size: 30px; margin-bottom: 8px; }
.pipeline-node strong { font-size: 15px; }
.pipeline-node small { max-width: 128px; margin-top: 7px; line-height: 1.35; font-size: 11px; }
.pipeline-link { position: relative; height: 2px; margin: 0 4px; background: #d1c5b4; }
.pipeline-link__arrow { position: absolute; right: -2px; top: -10px; color: #baa889; font-size: 18px; }

.source-panel {
  margin-bottom: 16px; padding: 16px 20px;
  border: 1px solid rgba(157, 126, 82, 0.22); border-radius: 14px;
  background: rgba(255, 252, 246, 0.62);
}
.source-panel header { font-size: 14px; font-weight: 800; color: #6b5236; margin-bottom: 12px; }
.source-grid { display: flex; flex-wrap: wrap; gap: 10px; }
.source-item {
  display: flex; align-items: baseline; gap: 10px; padding: 8px 14px;
  border: 1px solid #d8c7aa; border-radius: 10px; background: #faf4e8;
}
.source-item span { font-size: 12px; color: #80684e; }
.source-item strong { font-size: 16px; color: #9a6b32; font-family: Georgia, serif; }
.source-panel footer { margin-top: 12px; font-size: 12px; color: #9a8a72; }

.terminal-panel { height: 260px; overflow: hidden; border: 1px solid #332d25; border-radius: 14px; background: #171715; }
.terminal-panel header {
  height: 42px; display: flex; align-items: center; gap: 10px; padding: 0 14px;
  border-bottom: 1px solid #35342f; color: #aaa99f;
  font-family: Consolas, "Courier New", monospace; font-size: 12px;
}
.terminal-panel header b { margin-left: auto; color: #79c89a; font-size: 10px; letter-spacing: 0.12em; }
.terminal-dots { display: flex; gap: 5px; }
.terminal-dots i { width: 8px; height: 8px; border-radius: 50%; background: #b56555; }
.terminal-dots i:nth-child(2) { background: #c39b55; }
.terminal-dots i:nth-child(3) { background: #6c9f76; }
.terminal-body { height: 216px; overflow-y: auto; padding: 14px 16px 18px; color: #cfe7d3; font: 13px/1.8 Consolas, "Courier New", monospace; }
.terminal-line { display: grid; grid-template-columns: 40px 62px 1fr; gap: 8px; }
.terminal-line time { color: #777d74; }
.terminal-line b { color: #82a58b; }

@media (max-width: 900px) {
  .crawl-demo { padding: 20px 16px 28px; }
  .crawl-demo__header { align-items: flex-start; }
  .crawl-metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>

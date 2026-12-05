/* ============================================================
   大屏 ECharts 按需注册中心（原 components/insights/echarts.js）
   ------------------------------------------------------------
   职责：
     1. 副作用：用 echarts/core 的 use() 按需注册「渲染器 + 图表 + 组件
        + 过渡特性」。注册表是模块级全局单例 —— 只要在任意 chart
        init 之前 import 过本模块一次即可，全应用共享。
     2. 默认导出 VChart —— vue-echarts 组件（大屏面板用它画饼/柱/散点，
        模板里直接 <v-chart>）。
     3. 命名导出大屏通用字/色：FONT、CHART_COLORS（情感三色）。
   2026-10-19 浅色版：情感三色随整体暖白纸化加深一档，与 universe.css
   令牌 / 词云 PALETTE 同源（ECharts 不吃 CSS 变量，必须硬编码）。
   ============================================================ */
import { use } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'

import {
  BarChart,
  LineChart,
  PieChart,
  ScatterChart,
  SankeyChart,
  // 2026-11-04 深度分析：知识图谱（graph）、相关矩阵/类型热力（heatmap）、
  // 类型画像（radar）、ROI 四分位（boxplot）都用得上。注册表是全局单例，
  // 不注册就写 type:'graph' 会报 "Series graph is not imported"。
  GraphChart,
  HeatmapChart,
  RadarChart,
  BoxplotChart,
  // 2026-12-05 年鉴辅图去柱状化：复用 Apache ECharts 官方图表（GitHub 开源）。
  // 矩形树图/旭日图/漏斗/仪表盘/南丁格尔玫瑰(PieChart 的 roseType)替掉重复柱条。
  TreemapChart,
  SunburstChart,
  FunnelChart,
  GaugeChart,
  // 2026-12-05 口碑页「年代流向」：Apache ECharts 官方主题河流图，
  // 用真实类型×年代矩阵画分叉河流（替代旧堆叠面积图），零新增依赖。
  ThemeRiverChart,
} from 'echarts/charts'

import {
  GridComponent,
  TooltipComponent,
  LegendComponent,
  TitleComponent,
  AxisPointerComponent,
  VisualMapComponent,
  ToolboxComponent,
  MarkLineComponent,
  RadarComponent,
  DatasetComponent,
  DataZoomComponent,
  GraphicComponent, // 年鉴类型环图中心的卷号文字
  // themeRiver 必须配 singleAxis 坐标系，否则报 "Coordinate system singleAxis not exists"
  SingleAxisComponent,
} from 'echarts/components'

import { LabelLayout, UniversalTransition } from 'echarts/features'

// 词云（独立插件，注册为图表类型 'wordCloud'）。
// 作为副作用 import：把 wordCloud 系列挂到全局 echarts 注册表。
import 'echarts-wordcloud'

// vue-echarts 组件（内部复用同一个 echarts/core 全局注册表）
import VChart from 'vue-echarts'

/* ★ 一次性按需注册（全应用全局生效，顺序无关） */
use([
  CanvasRenderer,
  BarChart,
  LineChart,
  PieChart,
  ScatterChart,
  SankeyChart,
  GraphChart,
  HeatmapChart,
  RadarChart,
  BoxplotChart,
  TreemapChart,
  SunburstChart,
  FunnelChart,
  GaugeChart,
  ThemeRiverChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  TitleComponent,
  AxisPointerComponent,
  VisualMapComponent,
  ToolboxComponent,
  MarkLineComponent,
  RadarComponent,
  DatasetComponent,
  DataZoomComponent,
  GraphicComponent,
  SingleAxisComponent,
  LabelLayout,
  UniversalTransition,
])

/* 大屏通用字体（ECharts 不吃 CSS 变量，必须硬编码成字符串） */
export const FONT = '"PingFang SC", "Microsoft YaHei", "Bahnschrift", sans-serif'

/* 情感三色（与 universe.css 令牌 / 词云 PALETTE 同源；浅色版加深一档） */
export const CHART_COLORS = {
  positive: '#C2410C', // 正面 · 暖橙
  neutral: '#A67C2E', //  中性 · 金
  negative: '#0F766E', // 负面 · 青
}

export default VChart

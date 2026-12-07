import { pulsar } from '@orbcharts/theme-basic'
import { WordCloudPlot } from '@orbcharts/plugin-wordcloud'
import { OrbCharts } from '@orbcharts/core'
import type { ThemePreset } from '@orbcharts/core'
import {
  GridPlot,
  PartitionPlot,
  ScatterPlot,
  NetworkPlot,
  HierarchyPlot,
  RacingPlot,
  RankPlot,
  RangePlot,
  Legend,
  Tooltip,
  TimelinePlot,
  MatrixPlot,
  DistributionPlot,
  OrbitPlot,
  PolarPlot,
} from '@orbcharts/plugin-basic'
import { FlowPlot } from '@orbcharts/plugin-flow'
import { ScatterPlotWithHexbin } from '@orbcharts/plugin-density'
import { SetPlot } from '@orbcharts/plugin-set'
import type { ExampleData, ExampleSpec, PluginKey } from './types'
import { exampleDataMap } from './data'

/** Plugin 名稱 → 建構子（卡片與遊樂場共用；遊樂場沙盒也注入這份表） */
export const pluginConstructors: Record<PluginKey, new (params?: never) => unknown> = {
  GridPlot,
  PartitionPlot,
  ScatterPlot,
  NetworkPlot,
  HierarchyPlot,
  RacingPlot,
  RankPlot,
  RangePlot,
  Legend,
  Tooltip,
  WordCloudPlot,
  FlowPlot,
  TimelinePlot,
  MatrixPlot,
  DistributionPlot,
  SetPlot,
  PolarPlot,
  ScatterPlotWithHexbin,
  OrbitPlot,
} as never

export interface CreateChartOptions {
  /** 卡片縮小版：略過 Tooltip/Legend、racing 等互動工具 */
  preview?: boolean
  theme?: ThemePreset
  /** 覆寫資料（遊樂場編輯後使用；預設取 spec.dataKey 的共用資料） */
  data?: ExampleData
}

export interface CreatedChart {
  chart: OrbCharts
  /** 與 spec.chart.plugins 對應順序的實例（preview 模式會過濾工具類） */
  plugins: unknown[]
}

/**
 * spec → OrbCharts 實例的共用工廠。
 * 展示卡片與遊樂場都經由此函數建立圖表，保證兩邊呈現一致。
 */
export function createExampleChart(
  el: HTMLElement,
  spec: ExampleSpec,
  options: CreateChartOptions = {}
): CreatedChart {
  const pluginSpecs = options.preview
    ? spec.chart.plugins.filter((p) => p.type !== 'Tooltip' && p.type !== 'Legend')
    : spec.chart.plugins

  const plugins = pluginSpecs.map((p) => {
    const Ctor = pluginConstructors[p.type]
    // 留白由各 Plugin 依軸、標籤與 Legend 自動計算，預覽卡片不需另外覆寫 padding
    const params = options.preview ? { ...p.params, graphicRenderer: 'svg' } : p.params
    return new Ctor(params as never)
  })

  const chart = new OrbCharts(el, {
    data: (options.data ?? exampleDataMap[spec.dataKey]) as never,
    theme: options.theme ?? spec.chart.theme ?? pulsar,
    ...(spec.chart.encoding ? { encoding: spec.chart.encoding as never } : {}),
    plugins: plugins as never,
  })

  return { chart, plugins }
}

// 視覺回歸測試的圖表案例：固定資料、關閉動畫，讓每次繪製結果相同
// 由 app/visual/page.tsx 繪製（?case=<id>&renderer=<svg|canvas>），由 visual-tests/charts.spec.ts 截圖比對
import { categoryPieData, personIconPath } from '../../site/lib/examples/data/partition'
import { regionalHistory, regionalEncoding } from '../../site/lib/examples/data/scatterSequence'
import { densityData } from '../../site/lib/examples/data/density'
import { cashBridge, defectCounts, channelChange, trafficMix, surveyScores, channelRevenue } from '../../site/lib/examples/data/gridSpecial'
import { classic } from '@orbcharts/theme-basic'
import type { RawData, DeepPartial, Encoding, ThemePreset } from '@orbcharts/core'
import {
  DistributionPlot,
  GridPlot,
  PartitionPlot,
  ScatterPlot,
  NetworkPlot,
  HierarchyPlot,
  Legend,
  RacingPlot,
  RankPlot,
  RangePlot,
  MatrixPlot,
  TimelinePlot,
  OrbitPlot,
  PolarPlot,
  Tooltip
} from '@orbcharts/plugin-basic'
import { ScatterPlotWithHexbin } from '@orbcharts/plugin-density'
import { FlowPlot } from '@orbcharts/plugin-flow'
import { SetPlot } from '@orbcharts/plugin-set'
import { WordCloudPlot } from '@orbcharts/plugin-wordcloud'

export type Renderer = 'svg' | 'canvas'

export interface VisualCase {
  id: string
  data: RawData
  // 建立 plugin；renderer 為 null 表示該 Plugin 沒有 graphicRenderer 參數
  createPlugins: (renderer: Renderer | null) => any[]
  // 是否有 graphicRenderer（有的話 svg、canvas 各截一張）
  renderers: Renderer[] | null
  // 截圖前等待的毫秒數（力導向需要等模擬收斂）
  settleMs?: number
  encoding?: DeepPartial<Encoding>
  theme?: ThemePreset
  locale?: string
}

// 關閉動畫
const noAnimation = { styles: { transitionDuration: 0 } }

const withRenderer = (renderer: Renderer | null) => renderer ? { graphicRenderer: renderer } : {}

const BOTH: Renderer[] = ['svg', 'canvas']

// ---- 資料 ----

const channelObservations = [
  { category: 'North', series: 'Online', points: [[15, 25], [30, 48], [58, 65]] },
  { category: 'North', series: 'Retail', points: [[25, 18], [54, 38], [85, 58]] },
  { category: 'South', series: 'Online', points: [[20, 68], [46, 52]] },
  { category: 'South', series: 'Retail', points: [[35, 80], [75, 45]] }
].flatMap(({ category, series, points }) => points.map(([x, y], i) => ({
  category, series, x, y, size: 10 + 5 * i, year: 2022 + i, name: ['A', 'B', 'C'][i]
})))
const channelEncoding = {
  multivariate: ['x', 'y', 'size', 'year'].map(from => ({ from, name: from }))
}
const channelPanels = {
  separateBy: 'category' as const, container: { columns: 2, rows: 1 }, PanelLabel: {},
  XYAxes: { xAxis: { title: 'Advertising' }, yAxis: { title: 'Sales' } }
}

const series = ['A', 'B', 'C']
const categories = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6']

const gridData: RawData = series.flatMap((s, si) => categories.map((c, ci) => ({
  series: s,
  category: c,
  value: 20 + ((ci * 17 + si * 31) % 60)
})))

const gridData2: RawData = categories.map((c, ci) => ({ series: 'Orders', category: c, value: 100 + ci * 23 }))

const seriesData: RawData = ['Search', 'Direct', 'Ads', 'Social', 'Referral'].map((s, i) => ({
  series: s,
  name: s,
  value: [480, 320, 260, 210, 150][i]
}))

const distributionData: RawData = [
  [2, 3, 4, 4, 5, 5, 6, 6, 7, 15],
  [3, 4, 5, 6, 7, 7, 8, 8, 9, 12]
].flatMap((values, i) => values.map((seconds, j) => ({
  id: `line-${i}-${j}`, series: i ? 'Line B' : 'Line A', name: `Sample ${j + 1}`, seconds
})))

const funnelData: RawData = [
  { series: 'Visitors', name: 'Visitors', value: 1200 },
  { series: 'Orders', name: 'Orders', value: 240 },
  { series: 'Carts', name: 'Carts', value: 600 },
  { series: 'Checkouts', name: 'Checkouts', value: 420 },
]

const progressData: RawData = [
  { series: 'Completed', name: 'Completed', value: 72 },
]

const gaugeData: RawData = [
  { series: 'Low', name: 'Low', value: 35 },
  { series: 'Normal', name: 'Normal', value: 45 },
  { series: 'High', name: 'High', value: 20 },
]

const ringData: RawData = [
  seriesData,
  [
    { series: 'Mobile', name: 'Mobile', value: 910 },
    { series: 'Desktop', name: 'Desktop', value: 600 },
  ],
]

const categoricalData: RawData = series.flatMap((s, si) => categories.map((c, ci) => ({
  id: `${s}-${c}`,
  name: `${s}-${c}`,
  series: s,
  category: c,
  value: 10 + ((ci * 7 + si * 13) % 30)
})))

const multivariateData: RawData = Array.from({ length: 30 }, (_, i) => ({
  series: series[i % 3],
  name: `p${i}`,
  x: (i * 37) % 100,
  y: (i * 53) % 100,
  z: (i * 17) % 40 + 5
}))

const graphData: RawData = [
  ...Array.from({ length: 8 }, (_, i) => ({ id: `n${i}`, name: `Node ${i}`, value: 10 + i * 5, series: `g${i % 2}` })),
  ...[[0, 1], [0, 2], [1, 3], [2, 4], [3, 5], [4, 6], [5, 7], [6, 7], [0, 7]].map(([s, t], i) => ({
    id: `e${i}`, name: `e${i}`, source: `n${s}`, target: `n${t}`, value: 1 + (i % 3), series: 'edge'
  }))
]

const treeData: RawData = [
  { id: 'root', name: 'Root', value: 0 },
  { id: 'a', name: 'Group A', parent: 'root', value: 0 },
  { id: 'b', name: 'Group B', parent: 'root', value: 0 },
  { id: 'a1', name: 'A1', parent: 'a', value: 40 },
  { id: 'a2', name: 'A2', parent: 'a', value: 25 },
  { id: 'a3', name: 'A3', parent: 'a', value: 10 },
  { id: 'b1', name: 'B1', parent: 'b', value: 30 },
  { id: 'b2', name: 'B2', parent: 'b', value: 15 }
]

// ---- 案例 ----


// 時間類別（INF-4）：以當地時間的字串表示，避免時區影響
const pad2 = (n: number) => String(n).padStart(2, '0')
const toDateKey = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
// 交易日（週一到週五）的收盤價
const dailyTimeData: RawData = (() => {
  const rows: any[] = []
  const date = new Date(2025, 9, 1)
  let i = 0
  while (date < new Date(2026, 9, 1)) {
    if (date.getDay() !== 0 && date.getDay() !== 6) {
      rows.push({ series: 'Close', category: toDateKey(date), value: Math.round(500 + Math.sin(i / 9) * 60 + i * 0.8) })
      i++
    }
    date.setDate(date.getDate() + 1)
  }
  return rows
})()
const monthlyTimeData: RawData = ['Revenue', 'Cost'].flatMap((series, si) =>
  Array.from({ length: 18 }, (_, i) => ({
    series,
    category: toDateKey(new Date(2025, i, 1)).slice(0, 7),
    value: Math.round((si ? 60 : 100) + Math.sin(i / 2) * 20 + i * 3)
  }))
)
// 兩個交易日的 15 分鐘資料（09:00 ~ 13:30，跳過收盤後）
const intradayTimeData: RawData = [new Date(2026, 2, 5), new Date(2026, 2, 6)].flatMap((day, di) =>
  Array.from({ length: 19 }, (_, i) => {
    const minutes = 9 * 60 + i * 15
    return {
      series: 'Price',
      category: `${toDateKey(day)}T${pad2(Math.floor(minutes / 60))}:${pad2(minutes % 60)}`,
      value: Math.round(100 + Math.sin((di * 19 + i) / 4) * 8)
    }
  })
)
const timeEncoding = { category: { type: 'time' } } as DeepPartial<Encoding>

// RangePlot：每月的最低～最高氣溫（示意資料）
const rangeMonths = ['2025-01', '2025-02', '2025-03', '2025-04', '2025-05', '2025-06', '2025-07', '2025-08', '2025-09', '2025-10', '2025-11', '2025-12']
const rangeData: RawData = [
  { city: 'Taipei', low: [13, 14, 15, 19, 22, 25, 26, 26, 25, 21, 18, 14], high: [19, 20, 22, 26, 29, 32, 34, 34, 32, 28, 24, 21] },
  { city: 'Taichung', low: [12, 13, 15, 19, 22, 24, 25, 25, 24, 21, 17, 13], high: [22, 23, 25, 28, 30, 32, 33, 33, 32, 30, 27, 23] }
].flatMap(row => rangeMonths.map((month, i) => ({ series: row.city, category: month, low: row.low[i], high: row.high[i] })))
// 寬表格（INF-7）：一列有多個數值，以 encoding.value.fold 展開成 series
const wideMonths = ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06']
const wideData: RawData = wideMonths.map((month, i) => ({
  category: month,
  revenue: [120, 135, 128, 150, 162, 158][i],
  growthRate: [5.2, 12.5, -5.2, 17.2, 8, -2.5][i],
  low: [12, 14, 16, 19, 22, 25][i],
  high: [20, 22, 25, 28, 31, 33][i],
  mean: [16, 18, 20.5, 23.5, 26.5, 29][i]
}))
// 上下兩面板（INF-9）：價格範圍（multivariate）+ 成交量（fold），共用類別軸
const panelData: RawData = Array.from({ length: 30 }, (_, i) => {
  const mid = 100 + Math.round(Math.sin(i / 3) * 10)
  return {
    category: `2026-01-${String(i + 1).padStart(2, '0')}`,
    low: mid - 5,
    high: mid + 8,
    volume: 1000 + ((i * 137) % 700)
  }
})
const panelEncoding: DeepPartial<Encoding> = {
  category: { type: 'time' },
  multivariate: [{ from: 'low', name: 'low' }, { from: 'high', name: 'high' }],
  value: { fold: [{ from: 'volume', name: 'Volume' }] }
}

const wideFoldEncoding: DeepPartial<Encoding> = {
  value: {
    fold: [
      { from: 'revenue', name: 'Revenue' },
      { from: 'growthRate', name: 'Growth' }
    ]
  },
  color: { assign: { Growth: 2 } }
}

const rangeEncoding = {
  multivariate: [{ from: 'low', name: 'low' }, { from: 'high', name: 'high' }]
} as DeepPartial<Encoding>

const stockData: Record<string, string | number>[] = Array.from({ length: 30 }, (_, i) => {
  const day = new Date(2026, 2, 2 + Math.floor(i / 5) * 7 + i % 5)
  const center = 100 + Math.round(Math.sin(i / 3) * 10)
  const open = center - 2 + i % 4
  return { date: toDateKey(day), open, high: center + 6, low: center - 5,
    close: i % 9 === 0 ? open : i % 3 === 0 ? center - 4 : center + 4, volume: 1000 + i * 137 % 700 }
})
const stockEncoding: DeepPartial<Encoding> = {
  category: { from: 'date', type: 'time', sort: 'time' },
  multivariate: ['open', 'high', 'low', 'close'].map(from => ({ from, name: from }))
}
const temperatureScale = { scaleDomain: [0, 40] as [number, number], scaleRange: [0, 1] as [number, number] }
const weeklyOrders = [74, 83, 69, 105, 98, 117, 92].map((value, i) => ({ series: 'Orders', category: 'Day ' + (i + 1), value }))
const slopeData = ['Direct', 'Search', 'Referral', 'Social'].flatMap((series, i) => [
  { series, category: '2024', value: [38, 54, 63, 32][i] },
  { series, category: '2025', value: [56, 55, 42, 54][i] }
])
// 寬表欄位由 encoding 指定，target 在此代表數值目標。
type WideGridRow = Record<string, string | number | null>
const sprintData: WideGridRow[] = [40, 39, 32, 32, 24, 21, null, null, null].map((actual, i) => ({
  date: '2026-03-' + String(2 + i).padStart(2, '0'), actual, ideal: 40 - 5 * i
}))
const goalData: WideGridRow[] = ['Online', 'Retail', 'Wholesale', 'Partner'].map((item, i) => ({
  item, value: [83, 76, 65, 91][i], target: [90, 70, 80, 85][i]
}))

export const visualCases: VisualCase[] = [
  {
    id: 'grid-bar',
    data: gridData,
    renderers: BOTH,
    createPlugins: r => [new GridPlot({ ...noAnimation, ...withRenderer(r), Bar: {}, CategoryAxis: {}, ValueAxis: {} })]
  },
  {
    id: 'grid-line',
    data: gridData,
    renderers: BOTH,
    createPlugins: r => [new GridPlot({ ...noAnimation, ...withRenderer(r), Line: {}, Point: {}, CategoryAxis: {}, ValueAxis: {} }), new Tooltip()]
  },
  {
    id: 'grid-curved-line',
    data: gridData,
    renderers: BOTH,
    createPlugins: r => [new GridPlot({ ...noAnimation, ...withRenderer(r), Line: { lineCurve: 'curveMonotoneX' }, Point: {}, CategoryAxis: {}, ValueAxis: {} })]
  },
  {
    id: 'grid-area',
    data: gridData,
    renderers: BOTH,
    createPlugins: r => [new GridPlot({ ...noAnimation, ...withRenderer(r), Area: {}, Line: {}, CategoryAxis: {}, ValueAxis: {} })]
  },
  {
    id: 'grid-stacked-bar',
    data: gridData,
    renderers: BOTH,
    createPlugins: r => [new GridPlot({ ...noAnimation, ...withRenderer(r), StackedBar: {}, CategoryAxis: {}, StackedValueAxis: {} })]
  },
  {
    id: 'grid-triangle-bar',
    data: gridData,
    renderers: BOTH,
    createPlugins: r => [new GridPlot({ ...noAnimation, ...withRenderer(r), TriangleBar: {}, CategoryAxis: {}, ValueAxis: {} })]
  },
  {
    id: 'grid-horizontal-bar',
    data: gridData,
    renderers: BOTH,
    createPlugins: r => [new GridPlot({ ...noAnimation, ...withRenderer(r), direction: 'left-right', Bar: {}, CategoryAxis: {}, ValueAxis: {} })]
  },
  {
    id: 'grid-multiple-line',
    data: gridData,
    renderers: BOTH,
    createPlugins: r => [new GridPlot({
      ...noAnimation,
      ...withRenderer(r),
      separateBy: 'series', PanelLabel: {},
      container: { columns: 2, rows: 2 },
      Line: {},
      Point: {},
      CategoryAxis: {},
      ValueAxis: {}
    })]
  },
  {
    id: 'grid-legend-symbols',
    data: gridData,
    renderers: BOTH,
    theme: { ...classic, colorScheme: 'dark' },
    createPlugins: r => [
      new GridPlot({ ...noAnimation, ...withRenderer(r), Area: {}, Line: {}, Point: {}, CategoryAxis: {}, ValueAxis: {} }),
      new Legend({ Legend: { placement: 'top', items: [
        { label: 'Rect', colorType: 'data', symbol: 'rect' },
        { label: 'Circle', colorType: 'data', symbol: 'circle' },
        { label: 'Hollow', colorType: 'data', symbol: 'hollowCircle' },
        { label: 'Line', colorType: 'data', symbol: 'line' },
        { label: 'Solid', colorType: 'data', symbol: 'lineCircle' },
        { label: 'Ring', colorType: 'data', symbol: 'lineHollowCircle' },
        { label: 'Area', colorType: 'data', symbol: 'area' },
        { label: 'Triangle', colorType: 'data', symbol: 'triangle' }
      ] } })
    ]
  },
  {
    id: 'grid-bar-line',
    data: [gridData, gridData2],
    renderers: BOTH,
    createPlugins: r => [
      new GridPlot({ ...noAnimation, ...withRenderer(r), datasetIndex: 0, Bar: {}, CategoryAxis: {}, ValueAxis: {} }),
      new GridPlot({ ...noAnimation, ...withRenderer(r), datasetIndex: 1, Line: {}, Point: {}, ValueAxis: {} }), new Legend()
    ]
  },
  {
    id: 'partition-pie',
    data: seriesData,
    renderers: null,
    createPlugins: () => [new PartitionPlot({ ...noAnimation, Pie: {}, PieLabel: {} })]
  },
  {
    id: 'partition-grouped-pie',
    data: [
      { series: '2024', name: 'Web', value: 45 },
      { series: '2024', name: 'App', value: 25 },
      { series: '2024', name: 'Store', value: 30 },
      { series: '2025', name: 'Web', value: 35 },
      { series: '2025', name: 'App', value: 45 },
      { series: '2025', name: 'Store', value: 20 },
    ],
    renderers: null,
    createPlugins: () => [new PartitionPlot({ ...noAnimation, separateBy: 'series', Pie: {}, PieLabel: {} }), new Legend()]
  },
  {
    id: 'partition-category-pie',
    data: [
      { series: 'Web', category: 'North', name: 'Site A', value: 45 },
      { series: 'Store', category: 'North', name: 'Shop A', value: 55 },
      { series: 'Web', category: 'South', name: 'Site B', value: 65 },
      { series: 'Store', category: 'South', name: 'Shop B', value: 35 },
    ],
    renderers: null,
    createPlugins: () => [new PartitionPlot({ ...noAnimation, graphicRenderer: 'svg', separateBy: 'category', PanelLabel: {}, Pie: { outerRadius: 0.7, outerRadiusWhileHighlight: 0.75 }, PieLabel: { outerRadius: 0.7, outerRadiusWhileHighlight: 0.75 } }), new Legend()]
  },
  {
    id: 'partition-donut',
    data: seriesData,
    renderers: null,
    createPlugins: () => [new PartitionPlot({ ...noAnimation, Pie: { innerRadius: 0.5 }, PieLabel: {}, CenterText: {} })]
  },
  {
    id: 'partition-rose',
    data: seriesData,
    renderers: null,
    createPlugins: () => [new PartitionPlot({ ...noAnimation, Rose: {}, RoseLabel: {} })]
  },
  {
    id: 'partition-bubble',
    data: seriesData,
    renderers: null,
    settleMs: 6000,
    createPlugins: () => [new PartitionPlot({ ...noAnimation, Bubble: {} })]
  },
  {
    id: 'scatter-point',
    data: multivariateData,
    renderers: BOTH,
    createPlugins: r => [new ScatterPlot({ ...noAnimation, ...withRenderer(r), Point: {}, XYAxes: {} } as any)]
  },
  {
    id: 'scatter-cross-zero',
    data: Array.from({ length: 30 }, (_, i) => ({
      series: series[i % 3], name: `p${i}`, x: (i * 37) % 100 - 50, y: (i * 53) % 100 - 50
    })),
    renderers: BOTH,
    createPlugins: r => [new ScatterPlot({
      ...noAnimation, ...withRenderer(r), xScale: { scaleRange: [0.05, 0.95] }, yScale: { scaleRange: [0.05, 0.95] },
      Point: {}, XYAxes: {}, XZoom: {}
    })]
  },
  {
    id: 'scatter-bubble',
    data: multivariateData,
    renderers: BOTH,
    createPlugins: r => [new ScatterPlot({ ...noAnimation, ...withRenderer(r), Bubble: {}, XYAxes: {}, XYGuide: {}, XZoom: {} } as any)]
  },
  {
    id: 'network-force',
    data: graphData,
    renderers: BOTH,
    settleMs: 8000,
    createPlugins: r => [new NetworkPlot({ ...noAnimation, ...withRenderer(r), ForceDirected: {} } as any)]
  },
  {
    id: 'network-bubble',
    data: graphData,
    renderers: BOTH,
    settleMs: 8000,
    createPlugins: r => [new NetworkPlot({ ...noAnimation, ...withRenderer(r), ForceDirectedBubble: {} } as any)]
  },
  {
    id: 'hierarchy-treemap',
    data: treeData,
    renderers: BOTH,
    createPlugins: r => [new HierarchyPlot({ ...noAnimation, ...withRenderer(r), Treemap: {} } as any)]
  },
  {
    id: 'racing-line',
    data: gridData,
    renderers: BOTH,
    createPlugins: r => [new RacingPlot({ ...withRenderer(r), autoplay: false, frameInterval: 500,
      RacingLine: {}, RacingAxes: {}, FrameLabel: {} }), new Tooltip()]
  },
  {
    id: 'racing-bar',
    data: gridData,
    renderers: BOTH,
    createPlugins: r => [new RacingPlot({ ...noAnimation, ...withRenderer(r), autoplay: false, RacingBar: {}, ValueAxis: {}, ValueLabel: {}, SeriesLabel: {}, FrameLabel: {} } as any)]
  },
  {
    id: 'ranked-bubble',
    data: gridData,
    renderers: BOTH,
    createPlugins: r => [new RankPlot({ ...noAnimation, ...withRenderer(r), RankBubble: {}, CategoryAxis: {}, RankAxis: { gridLineVisible: true } } as any)]
  },
  {
    id: 'categorical-bubble',
    data: categoricalData,
    renderers: BOTH,
    createPlugins: r => [new GridPlot({ ...noAnimation, ...withRenderer(r), CategoryBubble: { showZeroValue: true }, CategoryZoom: {}, CategoryAxis: {}, ValueAxis: {} } as any), new Tooltip(), new Legend()]
  },
  // ---- 色彩系統（INF-3）----
  {
    id: 'color-value-treemap',
    data: treeData,
    renderers: BOTH,
    encoding: { color: { by: 'value' } },
    createPlugins: r => [
      new HierarchyPlot({ ...noAnimation, ...withRenderer(r), Treemap: {} } as any),
      new Legend({ Legend: { placement: 'right' } } as any)
    ]
  },
  {
    id: 'color-value-scatter-bubble',
    data: multivariateData,
    renderers: BOTH,
    encoding: { color: { by: 'value', dimension: 'z' } },
    createPlugins: r => [
      new ScatterPlot({ ...noAnimation, ...withRenderer(r), Bubble: {}, XYAxes: {} } as any),
      new Legend({ Legend: { placement: 'bottom' } } as any)
    ]
  },
  {
    id: 'color-diverging-bar',
    data: gridData.map((d: any, i) => ({ ...d, value: d.value - 50 + (i % 3) * 5 })),
    renderers: BOTH,
    encoding: { color: { by: 'value', scale: 'diverging' } },
    createPlugins: r => [
      new GridPlot({ ...noAnimation, ...withRenderer(r), Bar: {}, CategoryAxis: {}, ValueAxis: {} }),
      new Legend({ Legend: { placement: 'top' } } as any)
    ]
  },
  {
    id: 'color-dark-grid-bar',
    data: gridData,
    renderers: ['canvas'],
    theme: { ...classic, colorScheme: 'dark' },
    createPlugins: r => [
      new GridPlot({ ...noAnimation, ...withRenderer(r), Bar: {}, CategoryAxis: {}, ValueAxis: {} }),
      new Legend()
    ]
  },
  {
    id: 'color-dark-value-treemap',
    data: treeData,
    renderers: ['canvas'],
    theme: { ...classic, colorScheme: 'dark' },
    encoding: { color: { by: 'value' } },
    createPlugins: r => [
      new HierarchyPlot({ ...noAnimation, ...withRenderer(r), Treemap: {} } as any),
      new Legend({ Legend: { placement: 'right' } } as any)
    ]
  },
  // ---- 數字格式與語系（INF-8）----
  {
    id: 'format-compact-zh-tw',
    data: gridData.map((d: any) => ({ ...d, value: d.value * 123456 })),
    renderers: ['canvas'],
    locale: 'zh-TW',
    createPlugins: r => [new GridPlot({ ...noAnimation, ...withRenderer(r), Bar: {}, CategoryAxis: {}, ValueAxis: { tickFormat: 'compact' } })]
  },
  {
    id: 'format-percent',
    data: gridData.map((d: any) => ({ ...d, value: d.value / 100 })),
    renderers: ['canvas'],
    createPlugins: r => [new GridPlot({ ...noAnimation, ...withRenderer(r), Line: {}, Point: {}, CategoryAxis: {}, ValueAxis: { tickFormat: 'percent' } })]
  },
  {
    id: 'format-locale-de-de',
    data: gridData.map((d: any) => ({ ...d, value: d.value * 123.45 })),
    renderers: ['canvas'],
    locale: 'de-DE',
    createPlugins: r => [new GridPlot({ ...noAnimation, ...withRenderer(r), Bar: {}, CategoryAxis: {}, ValueAxis: {} })]
  },
  // ---- 時間軸（INF-4）----
  {
    id: 'time-daily-en-us',
    data: dailyTimeData,
    renderers: ['canvas'],
    encoding: timeEncoding,
    createPlugins: r => [new GridPlot({ ...noAnimation, ...withRenderer(r), Line: {}, CategoryAxis: { ticks: 'auto' }, ValueAxis: {} })]
  },
  {
    id: 'time-daily-zh-tw',
    data: dailyTimeData,
    renderers: ['canvas'],
    locale: 'zh-TW',
    encoding: timeEncoding,
    createPlugins: r => [new GridPlot({ ...noAnimation, ...withRenderer(r), Line: {}, CategoryAxis: { ticks: 'auto' }, ValueAxis: {} })]
  },
  {
    id: 'time-daily-zoomed',
    data: dailyTimeData,
    renderers: ['canvas'],
    encoding: timeEncoding,
    createPlugins: r => [new GridPlot({
      ...noAnimation,
      ...withRenderer(r),
      categoryScale: { scaleDomain: [100, 130] },
      Line: {},
      Point: {},
      CategoryAxis: { ticks: 'auto' },
      ValueAxis: {}
    } as any)]
  },
  {
    id: 'time-monthly-bar',
    data: monthlyTimeData,
    renderers: BOTH,
    locale: 'zh-TW',
    encoding: timeEncoding,
    createPlugins: r => [new GridPlot({ ...noAnimation, ...withRenderer(r), Bar: {}, CategoryAxis: { ticks: 'auto' }, ValueAxis: {} })]
  },
  {
    id: 'time-intraday',
    data: intradayTimeData,
    renderers: ['canvas'],
    encoding: timeEncoding,
    createPlugins: r => [new GridPlot({ ...noAnimation, ...withRenderer(r), Line: {}, CategoryAxis: { ticks: 'auto' }, ValueAxis: {} })]
  },
  // ---- 長條寬度與間距（barGroupPadding 'auto'）----
  {
    id: 'bar-many-categories',
    data: ['Revenue', 'Cost'].flatMap((series, si) =>
      Array.from({ length: 18 }, (_, i) => ({ series, category: `c${i + 1}`, value: Math.round((si ? 60 : 100) + Math.sin(i / 2) * 20 + i * 3) }))
    ),
    renderers: BOTH,
    createPlugins: r => [new GridPlot({ ...noAnimation, ...withRenderer(r), Bar: {}, CategoryAxis: { ticks: 'auto' }, ValueAxis: {} })]
  },
  {
    id: 'bar-daily-time',
    data: dailyTimeData,
    renderers: ['canvas'],
    encoding: timeEncoding,
    createPlugins: r => [new GridPlot({ ...noAnimation, ...withRenderer(r), Bar: {}, CategoryAxis: { ticks: 'auto' }, ValueAxis: {} })]
  },
  {
    id: 'stacked-bar-many-categories',
    data: ['A', 'B', 'C'].flatMap((series, si) =>
      Array.from({ length: 40 }, (_, i) => ({ series, category: `c${i + 1}`, value: 20 + ((i * 7 + si * 13) % 30) }))
    ),
    renderers: ['canvas'],
    createPlugins: r => [new GridPlot({ ...noAnimation, ...withRenderer(r), StackedBar: {}, CategoryAxis: { ticks: 'auto' }, StackedValueAxis: {} })]
  },
  // ---- RangePlot（INF-6）----
  {
    id: 'range-bar',
    data: rangeData,
    renderers: BOTH,
    encoding: rangeEncoding,
    createPlugins: r => [new RangePlot({ ...noAnimation, ...withRenderer(r), RangeBar: { rangeDimensions: ['low', 'high'] }, CategoryAxis: {}, ValueAxis: {} } as any)]
  },
  {
    id: 'range-panels',
    data: rangeData,
    renderers: BOTH,
    encoding: { ...rangeEncoding, category: { type: 'time' } },
    createPlugins: r => [
      new RangePlot({ ...noAnimation, ...withRenderer(r), separateBy: 'series', container: { columns: 2, rows: 1 },
        valueScale: temperatureScale, PanelLabel: {}, RangeBar: {}, CategoryAxis: { title: 'Month' },
        ValueAxis: { title: 'Temperature (°C)' }, CategoryGuide: {}, CategoryZoom: {} }),
      new Legend({ ...noAnimation }), new Tooltip()
    ]
  },
  {
    id: 'range-panels-area',
    data: rangeData.filter(d => d.series !== 'Taichung' || d.category !== '2025-03')
      .map(d => d.series === 'Taichung' && d.category === '2025-09' ? { ...d, high: null } : d),
    renderers: BOTH,
    encoding: rangeEncoding,
    createPlugins: r => [
      new RangePlot({ ...noAnimation, ...withRenderer(r), separateBy: 'series', container: { columns: 1, rows: 2 },
        valueScale: temperatureScale, PanelLabel: {}, RangeArea: {}, CategoryAxis: { title: 'Month' },
        ValueAxis: { title: 'Temperature (°C)' }, CategoryGuide: {}, CategoryZoom: {} }),
      new Tooltip()
    ]
  },
  {
    id: 'range-panels-candle',
    data: ['A', 'B'].flatMap((series, i) => stockData.slice(0, 12).map((row, j) =>
      ({ ...row, series, ...(i && j % 2 ? { open: row.close, close: row.open } : {}) }))),
    renderers: BOTH,
    encoding: stockEncoding,
    createPlugins: r => [
      new RangePlot({ ...noAnimation, ...withRenderer(r), separateBy: 'series', container: { columns: 2, rows: 1 },
        PanelLabel: {}, Candlestick: {}, CategoryAxis: { title: 'Date' }, ValueAxis: { title: 'Price' },
        CategoryGuide: {}, CategoryZoom: {} }),
      new Tooltip()
    ]
  },
  {
    id: 'range-bar-time-zh-tw',
    data: rangeData,
    renderers: ['canvas'],
    locale: 'zh-TW',
    encoding: { ...rangeEncoding, category: { type: 'time' } } as DeepPartial<Encoding>,
    createPlugins: r => [new RangePlot({ ...noAnimation, ...withRenderer(r), RangeBar: { rangeDimensions: ['low', 'high'], barRadius: true }, CategoryAxis: {}, ValueAxis: {} } as any)]
  },
  // ---- 寬表格 fold 與依名稱上色（INF-7）----
  // 同一份寬表格的雙軸圖：兩個 GridPlot 以 visibleSeries 各顯示一個數值；assign 指定 Growth 用第 3 個色票
  {
    id: 'grid-fold-dual-axis',
    data: wideData,
    renderers: BOTH,
    encoding: wideFoldEncoding,
    createPlugins: r => [
      new GridPlot({ ...noAnimation, ...withRenderer(r), visibleSeries: ['Revenue'], Bar: {}, CategoryAxis: {}, ValueAxis: {} }),
      new GridPlot({ ...noAnimation, ...withRenderer(r), visibleSeries: ['Growth'], Line: {}, Point: {}, ValueAxis: { opposite: true } }),
      new Legend({ ...noAnimation } as any)
    ]
  },
  // fold 與 multivariate 並存：範圍長條（multivariate）與平均線（fold）不撞色
  {
    id: 'fold-with-multivariate',
    data: wideData,
    renderers: ['canvas'],
    encoding: {
      multivariate: [{ from: 'low', name: 'low' }, { from: 'high', name: 'high' }],
      value: { fold: [{ from: 'mean', name: 'Mean' }] }
    },
    createPlugins: r => [
      new RangePlot({ ...noAnimation, ...withRenderer(r), RangeBar: { rangeDimensions: ['low', 'high'] }, CategoryAxis: {}, ValueAxis: {} } as any),
      // 數值軸與 RangePlot 各自計算（共用數值軸屬 INF-9），置於對側
      new GridPlot({ ...noAnimation, ...withRenderer(r), Line: {}, Point: {}, ValueAxis: { opposite: true } })
    ]
  },
  // ---- 共用類別軸與面板（INF-9）----
  // 百分比留白排成上下兩面板；兩個不同的 Plugin 繪圖區左右對齊
  {
    id: 'linked-panels',
    data: panelData,
    renderers: ['canvas'],
    encoding: panelEncoding,
    createPlugins: r => [
      new RangePlot({ ...withRenderer(r), styles: { transitionDuration: 0, padding: { top: 20, right: 20, bottom: '38%', left: 20 } }, RangeBar: { rangeDimensions: ['low', 'high'] }, ValueAxis: {}, CategoryGuide: {}, CategoryZoom: {} } as any),
      new GridPlot({ ...withRenderer(r), styles: { transitionDuration: 0, padding: { top: '66%', right: 20, bottom: 20, left: 20 } }, Bar: {}, CategoryAxis: { ticks: 'auto' }, ValueAxis: {}, CategoryGuide: {} } as any)
    ]
  },
  // 第一個 series 缺少部分類別時，類別軸仍依 categoryIndex 顯示所有類別
  {
    id: 'categorical-missing-category',
    data: categoricalData.filter((d: any) => !(d.series === 'A' && (d.category === 'c1' || d.category === 'c6'))),
    renderers: ['canvas'],
    createPlugins: r => [new GridPlot({ ...noAnimation, ...withRenderer(r), CategoryBubble: {}, CategoryAxis: {}, ValueAxis: {} })]
  },
  // ---- GridPlot 堆疊與長條變型（T-GRID-1）----
  // #22 正負值長條：DivergingBar 讓所有 series 畫在同一個位置
  {
    id: 'grid-bars-pn',
    data: profitLossData(),
    renderers: BOTH,
    createPlugins: r => [new GridPlot({ ...noAnimation, ...withRenderer(r), DivergingBar: {}, CategoryAxis: {}, ValueAxis: {} })]
  },
  // #23 橫向堆疊長條
  {
    id: 'grid-stacked-bar-horizontal',
    data: gridData,
    renderers: BOTH,
    createPlugins: r => [new GridPlot({ ...noAnimation, ...withRenderer(r), StackedBar: {}, CategoryAxis: {}, StackedValueAxis: {}, direction: 'left-right' })]
  },
  // #24 百分比堆疊長條：每個類別加總 100%，StackedValueAxis 顯示百分比
  {
    id: 'grid-stacked-bar-normalize',
    data: gridData,
    renderers: BOTH,
    createPlugins: r => [new GridPlot({ ...noAnimation, ...withRenderer(r), StackedBar: {}, CategoryAxis: {}, StackedValueAxis: {}, stackNormalize: true, valueScale: { scaleDomain: ['auto', 'auto'], scaleRange: [0, 1] } })]
  },
  // #25 分組堆疊長條：stackGroups 分成兩根並排
  {
    id: 'grid-stacked-bar-groups',
    data: groupedStackData(),
    renderers: BOTH,
    createPlugins: r => [new GridPlot({ ...noAnimation, ...withRenderer(r), StackedBar: {}, CategoryAxis: {}, StackedValueAxis: {}, stackGroups: [['North-Online', 'North-Retail'], ['South-Online', 'South-Retail']] })]
  },
  // #26 人口金字塔：DivergingBar + mirrorSeries，數值軸以 0 對稱、刻度顯示絕對值
  {
    id: 'grid-population-pyramid',
    data: populationData(),
    renderers: BOTH,
    createPlugins: r => [new GridPlot({ ...noAnimation, ...withRenderer(r), DivergingBar: {}, CategoryAxis: {}, ValueAxis: {}, direction: 'left-right', mirrorSeries: ['Male'] })]
  },
  // #27 堆疊區域
  {
    id: 'grid-stacked-line-area',
    data: gridData,
    renderers: BOTH,
    createPlugins: r => [new GridPlot({ ...noAnimation, ...withRenderer(r), StackedArea: {}, CategoryAxis: {}, StackedValueAxis: {} })]
  },
  // 串流圖（stackOffset: 'wiggle'），確認堆疊基準線
  {
    id: 'grid-stacked-line-area-wiggle',
    data: gridData,
    renderers: BOTH,
    createPlugins: r => [new GridPlot({ ...noAnimation, ...withRenderer(r), StackedArea: {}, CategoryAxis: {}, StackedValueAxis: {}, stackOffset: 'wiggle' })]
  },
  // 正負值混合的堆疊長條：正值往上、負值往下分開累加
  {
    id: 'grid-stacked-bar-negative',
    data: mixedSignData(),
    renderers: BOTH,
    createPlugins: r => [new GridPlot({ ...noAnimation, ...withRenderer(r), StackedBar: {}, CategoryAxis: {}, StackedValueAxis: {} })]
  },
  // #28 階梯折線
  {
    id: 'grid-step-line',
    data: gridData,
    renderers: BOTH,
    createPlugins: r => [new GridPlot({ ...noAnimation, ...withRenderer(r), Line: { lineCurve: 'curveStepAfter' }, Point: {}, CategoryAxis: {}, ValueAxis: {} })]
  },
  {
    id: 'wordcloud-words',
    data: [
      { series: 'Design', name: 'Typography', value: 68 },
      { series: 'Data', name: 'Analysis', value: 54 },
      { series: 'Design', name: '色彩', value: 41 },
      { series: 'Code', name: 'TypeScript', value: 36 },
      { series: 'Data', name: 'Samples', value: 27 },
      { series: 'Code', name: 'Canvas', value: 23 },
      { series: 'Design', name: 'Layout', value: 18 },
      { series: 'Data', name: 'Scale', value: 14 },
      { series: 'Code', name: 'SVG', value: 10 },
      { series: 'Code', name: 'Ignored', value: 0 },
    ],
    renderers: BOTH,
    createPlugins: r => [
      new WordCloudPlot({ ...noAnimation, ...withRenderer(r), Words: { rotationAngles: [0, 0, 0, 90] } }),
      new Tooltip()
    ]
  },
  // ---- FlowPlot（@orbcharts/plugin-flow，T-EX-FLOW）----
  {
    id: 'flow-sankey',
    data: graphData,
    renderers: BOTH,
    createPlugins: r => [new FlowPlot({ ...noAnimation, ...withRenderer(r), Sankey: {} } as any)]
  },
  {
    id: 'flow-alluvial',
    data: graphData,
    renderers: BOTH,
    createPlugins: r => [new FlowPlot({ ...noAnimation, ...withRenderer(r), Alluvial: {} } as any)]
  },
  {
    id: 'range-candlestick',
    data: stockData,
    renderers: BOTH,
    encoding: stockEncoding,
    createPlugins: r => [new RangePlot({ ...noAnimation, ...withRenderer(r), Candlestick: {}, CategoryAxis: { ticks: 'auto' }, ValueAxis: {}, CategoryGuide: {}, CategoryZoom: {} }), new Tooltip()]
  },
  {
    id: 'range-candlestick-volume',
    data: stockData,
    renderers: BOTH,
    encoding: { ...stockEncoding, value: { fold: [{ from: 'volume', name: 'Volume' }] } },
    createPlugins: r => [
      new RangePlot({ ...withRenderer(r), styles: { transitionDuration: 0, padding: { top: 20, right: 20, bottom: '36%', left: 20 } },
        Candlestick: {}, ValueAxis: {}, CategoryGuide: {}, CategoryZoom: {} }),
      new GridPlot({ ...withRenderer(r), styles: { transitionDuration: 0, padding: { top: '68%', right: 20, bottom: 20, left: 20 } },
        Bar: {}, CategoryAxis: { ticks: 'auto' }, ValueAxis: {}, CategoryGuide: {} }),
      new Tooltip()
    ]
  },
  // ---- RankPlot 凹凸圖（T-RANK-1）----
  {
    id: 'ranked-bump',
    data: gridData,
    renderers: BOTH,
    createPlugins: r => [new RankPlot({ ...noAnimation, ...withRenderer(r), RankLine: {}, RankBubble: { sizeFactor: 0.65, opacityRange: [1, 1] }, CategoryAxis: {}, RankAxis: {} } as any)]
  },
  {
    id: 'ranked-bump-point',
    data: gridData,
    renderers: BOTH,
    createPlugins: r => [new RankPlot({ ...noAnimation, ...withRenderer(r), RankLine: {}, RankPoint: {}, CategoryAxis: {}, RankAxis: {} } as any)]
  },
  {
    id: 'grid-value-label', data: weeklyOrders, renderers: BOTH,
    createPlugins: r => [
      new GridPlot({
        ...noAnimation,
        ...withRenderer(r),
        Bar: {},
        ValueLabel: { valueFormat: 'integer' },
        CategoryAxis: {},
        ValueAxis: {},
      }),
    ]
  },
  {
    id: 'matrix-heatmap',
    data: gridData,
    renderers: BOTH,
    theme: { ...classic, colorScheme: 'dark' },
    encoding: { color: { by: 'value' } },
    createPlugins: r => [
      new MatrixPlot({ ...noAnimation, ...withRenderer(r), HeatCell: {}, SeriesAxis: {}, CategoryAxis: {} }),
      new Tooltip(), new Legend()
    ]
  },
  {
    id: 'matrix-punch-card',
    data: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].flatMap((series, d) =>
      Array.from({ length: 12 }, (_, i) => ({ series, category: pad2(i * 2) + ':00', value: (i * 5 + d * 13) % 37 }))),
    renderers: BOTH,
    encoding: { color: { by: 'value' } },
    createPlugins: r => [
      new MatrixPlot({ ...noAnimation, ...withRenderer(r), MatrixBubble: {}, SeriesAxis: {}, CategoryAxis: {} }),
      new Tooltip(), new Legend()
    ]
  },
  {
    id: 'matrix-calendar',
    data: dailyTimeData.slice(0, 85),
    renderers: BOTH,
    encoding: { color: { by: 'value' }, category: { type: 'time' } },
    createPlugins: r => [
      new MatrixPlot({ ...noAnimation, ...withRenderer(r), layout: 'calendar', HeatCell: {}, SeriesAxis: {}, CategoryAxis: {} }),
      new Tooltip(), new Legend()
    ]
  },
  // ---- NetworkPlot 版面（T-NET-1）----
  {
    id: 'network-chord',
    data: graphData,
    renderers: BOTH,
    createPlugins: r => [new NetworkPlot({ ...noAnimation, ...withRenderer(r), Chord: {} } as any)]
  },
  {
    id: 'network-radial',
    data: graphData,
    renderers: BOTH,
    settleMs: 8000,
    createPlugins: r => [new NetworkPlot({ ...noAnimation, ...withRenderer(r), ForceDirected: { layout: 'radial' } } as any)]
  },
  {
    id: 'network-ego',
    data: graphData,
    renderers: BOTH,
    settleMs: 8000,
    createPlugins: r => [new NetworkPlot({ ...noAnimation, ...withRenderer(r), ForceDirectedBubble: { focusNode: 'n0' } } as any)]
  },
  {
    id: 'network-circular',
    data: graphData,
    renderers: BOTH,
    settleMs: 8000,
    createPlugins: r => [new NetworkPlot({ ...noAnimation, ...withRenderer(r), ForceDirected: { layout: 'circular' } } as any)]
  },
  {
    id: 'network-arc-diagram',
    data: graphData,
    renderers: BOTH,
    createPlugins: r => [new NetworkPlot({ ...noAnimation, ...withRenderer(r), ArcDiagram: {} } as any)]
  },
  {
    id: 'distribution-histogram',
    data: distributionData,
    encoding: { multivariate: [{ from: 'seconds', name: 'Seconds' }] },
    renderers: BOTH,
    createPlugins: r => [new DistributionPlot({ ...noAnimation, ...withRenderer(r), Histogram: {}, ValueAxis: {} }), new Tooltip()]
  },
  {
    id: 'distribution-box-plot',
    data: distributionData,
    encoding: { multivariate: [{ from: 'seconds', name: 'Seconds' }] },
    renderers: BOTH,
    createPlugins: r => [new DistributionPlot({ ...noAnimation, ...withRenderer(r), BoxPlot: {}, ValueAxis: {} }), new Tooltip()]
  },
  {
    id: 'distribution-strip',
    data: distributionData,
    encoding: { multivariate: [{ from: 'seconds', name: 'Seconds' }] },
    renderers: BOTH,
    createPlugins: r => [new DistributionPlot({ ...noAnimation, ...withRenderer(r), Strip: {}, ValueAxis: {} }), new Tooltip()]
  },
  {
    id: 'scatter-quadrant',
    data: multivariateData,
    renderers: BOTH,
    createPlugins: r => [
      new ScatterPlot({ ...noAnimation, ...withRenderer(r), Point: {}, QuadrantGuide: {}, PointLabel: {}, XYAxes: {}, XZoom: {} }),
      new Tooltip()
    ]
  },
  // ---- HierarchyPlot 版面（T-HIER-1）----
  {
    id: 'hierarchy-sunburst',
    data: [
      { id: 'root', name: 'Acme', value: null, series: '' },
      { id: 'sw', name: 'Software', parent: 'root', value: null, series: 'Software' },
      { id: 'hw', name: 'Hardware', parent: 'root', value: null, series: 'Hardware' },
      { id: 'sv', name: 'Services', parent: 'root', value: null, series: 'Services' },
      { id: 'crm', name: 'CRM', parent: 'sw', value: 48, series: 'Software' },
      { id: 'bi', name: 'Analytics', parent: 'sw', value: 35, series: 'Software' },
      { id: 'sdk', name: 'SDK', parent: 'sw', value: 18, series: 'Software' },
      { id: 'srv', name: 'Server', parent: 'hw', value: 41, series: 'Hardware' },
      { id: 'iot', name: 'Sensor', parent: 'hw', value: 26, series: 'Hardware' },
      { id: 'con', name: 'Consult', parent: 'sv', value: 30, series: 'Services' },
      { id: 'sup', name: 'Support', parent: 'sv', value: 22, series: 'Services' }
    ],
    renderers: BOTH,
    createPlugins: r => [new HierarchyPlot({ ...noAnimation, ...withRenderer(r), Sunburst: {} } as any)]
  },
  {
    id: 'hierarchy-icicle',
    data: [
      { id: 'root', name: 'Acme', value: null, series: '' },
      { id: 'sw', name: 'Software', parent: 'root', value: null, series: 'Software' },
      { id: 'hw', name: 'Hardware', parent: 'root', value: null, series: 'Hardware' },
      { id: 'sv', name: 'Services', parent: 'root', value: null, series: 'Services' },
      { id: 'crm', name: 'CRM', parent: 'sw', value: 48, series: 'Software' },
      { id: 'bi', name: 'Analytics', parent: 'sw', value: 35, series: 'Software' },
      { id: 'sdk', name: 'SDK', parent: 'sw', value: 18, series: 'Software' },
      { id: 'srv', name: 'Server', parent: 'hw', value: 41, series: 'Hardware' },
      { id: 'iot', name: 'Sensor', parent: 'hw', value: 26, series: 'Hardware' },
      { id: 'con', name: 'Consult', parent: 'sv', value: 30, series: 'Services' },
      { id: 'sup', name: 'Support', parent: 'sv', value: 22, series: 'Services' }
    ],
    renderers: BOTH,
    createPlugins: r => [new HierarchyPlot({ ...noAnimation, ...withRenderer(r), Icicle: {} } as any)]
  },
  {
    id: 'hierarchy-tree',
    data: [
      { id: 'root', name: 'Acme', value: null, series: '' },
      { id: 'sw', name: 'Software', parent: 'root', value: null, series: 'Software' },
      { id: 'hw', name: 'Hardware', parent: 'root', value: null, series: 'Hardware' },
      { id: 'sv', name: 'Services', parent: 'root', value: null, series: 'Services' },
      { id: 'crm', name: 'CRM', parent: 'sw', value: 48, series: 'Software' },
      { id: 'bi', name: 'Analytics', parent: 'sw', value: 35, series: 'Software' },
      { id: 'sdk', name: 'SDK', parent: 'sw', value: 18, series: 'Software' },
      { id: 'srv', name: 'Server', parent: 'hw', value: 41, series: 'Hardware' },
      { id: 'iot', name: 'Sensor', parent: 'hw', value: 26, series: 'Hardware' },
      { id: 'con', name: 'Consult', parent: 'sv', value: 30, series: 'Services' },
      { id: 'sup', name: 'Support', parent: 'sv', value: 22, series: 'Services' }
    ],
    renderers: BOTH,
    createPlugins: r => [new HierarchyPlot({ ...noAnimation, ...withRenderer(r), Tree: {} } as any)]
  },
  {
    id: 'hierarchy-radial-tree',
    data: [
      { id: 'root', name: 'Acme', value: null, series: '' },
      { id: 'sw', name: 'Software', parent: 'root', value: null, series: 'Software' },
      { id: 'hw', name: 'Hardware', parent: 'root', value: null, series: 'Hardware' },
      { id: 'sv', name: 'Services', parent: 'root', value: null, series: 'Services' },
      { id: 'crm', name: 'CRM', parent: 'sw', value: 48, series: 'Software' },
      { id: 'bi', name: 'Analytics', parent: 'sw', value: 35, series: 'Software' },
      { id: 'sdk', name: 'SDK', parent: 'sw', value: 18, series: 'Software' },
      { id: 'srv', name: 'Server', parent: 'hw', value: 41, series: 'Hardware' },
      { id: 'iot', name: 'Sensor', parent: 'hw', value: 26, series: 'Hardware' },
      { id: 'con', name: 'Consult', parent: 'sv', value: 30, series: 'Services' },
      { id: 'sup', name: 'Support', parent: 'sv', value: 22, series: 'Services' }
    ],
    renderers: BOTH,
    createPlugins: r => [new HierarchyPlot({ ...noAnimation, ...withRenderer(r), Tree: { layout: 'radial' } } as any)]
  },
  {
    id: 'hierarchy-treemap-drilldown',
    data: [
      { id: 'root', name: 'Acme', value: null, series: '' },
      { id: 'sw', name: 'Software', parent: 'root', value: null, series: 'Software' },
      { id: 'hw', name: 'Hardware', parent: 'root', value: null, series: 'Hardware' },
      { id: 'sv', name: 'Services', parent: 'root', value: null, series: 'Services' },
      { id: 'crm', name: 'CRM', parent: 'sw', value: 48, series: 'Software' },
      { id: 'bi', name: 'Analytics', parent: 'sw', value: 35, series: 'Software' },
      { id: 'sdk', name: 'SDK', parent: 'sw', value: 18, series: 'Software' },
      { id: 'srv', name: 'Server', parent: 'hw', value: 41, series: 'Hardware' },
      { id: 'iot', name: 'Sensor', parent: 'hw', value: 26, series: 'Hardware' },
      { id: 'con', name: 'Consult', parent: 'sv', value: 30, series: 'Services' },
      { id: 'sup', name: 'Support', parent: 'sv', value: 22, series: 'Services' }
    ],
    renderers: BOTH,
    createPlugins: r => [new HierarchyPlot({ ...noAnimation, ...withRenderer(r), Treemap: { drilldown: true } } as any)]
  },
  {
    id: 'hierarchy-circle-pack',
    data: [
      { id: 'root', name: 'Acme', value: null, series: '' },
      { id: 'sw', name: 'Software', parent: 'root', value: null, series: 'Software' },
      { id: 'hw', name: 'Hardware', parent: 'root', value: null, series: 'Hardware' },
      { id: 'sv', name: 'Services', parent: 'root', value: null, series: 'Services' },
      { id: 'crm', name: 'CRM', parent: 'sw', value: 48, series: 'Software' },
      { id: 'bi', name: 'Analytics', parent: 'sw', value: 35, series: 'Software' },
      { id: 'sdk', name: 'SDK', parent: 'sw', value: 18, series: 'Software' },
      { id: 'srv', name: 'Server', parent: 'hw', value: 41, series: 'Hardware' },
      { id: 'iot', name: 'Sensor', parent: 'hw', value: 26, series: 'Hardware' },
      { id: 'con', name: 'Consult', parent: 'sv', value: 30, series: 'Services' },
      { id: 'sup', name: 'Support', parent: 'sv', value: 22, series: 'Services' }
    ],
    renderers: BOTH,
    createPlugins: r => [new HierarchyPlot({ ...noAnimation, ...withRenderer(r), CirclePack: { zoomable: false } } as any)]
  },
  {
    id: 'hierarchy-circle-pack-zoomable',
    data: [
      { id: 'root', name: 'Acme', value: null, series: '' },
      { id: 'sw', name: 'Software', parent: 'root', value: null, series: 'Software' },
      { id: 'hw', name: 'Hardware', parent: 'root', value: null, series: 'Hardware' },
      { id: 'sv', name: 'Services', parent: 'root', value: null, series: 'Services' },
      { id: 'crm', name: 'CRM', parent: 'sw', value: 48, series: 'Software' },
      { id: 'bi', name: 'Analytics', parent: 'sw', value: 35, series: 'Software' },
      { id: 'sdk', name: 'SDK', parent: 'sw', value: 18, series: 'Software' },
      { id: 'srv', name: 'Server', parent: 'hw', value: 41, series: 'Hardware' },
      { id: 'iot', name: 'Sensor', parent: 'hw', value: 26, series: 'Hardware' },
      { id: 'con', name: 'Consult', parent: 'sv', value: 30, series: 'Services' },
      { id: 'sup', name: 'Support', parent: 'sv', value: 22, series: 'Services' }
    ],
    renderers: BOTH,
    createPlugins: r => [new HierarchyPlot({ ...noAnimation, ...withRenderer(r), CirclePack: {} } as any)]
  },
  {
    id: 'partition-waffle-count',
    data: [
      { series: 'A', category: 'North', name: 'One', value: 3 },
      { series: 'B', category: 'South', name: 'Two', value: 7 }
    ],
    renderers: BOTH,
    createPlugins: r => [
      new PartitionPlot({ ...noAnimation, ...withRenderer(r), separateBy: 'series',
        Waffle: { gridColumns: 5, gridRows: 4, valueMode: 'count', fillDirection: 'vertical' }, PanelLabel: {} }),
      new Tooltip()
    ]
  },
  {
    id: 'partition-grouped-waffle',
    data: categoryPieData,
    encoding: { color: { by: 'category' } },
    renderers: BOTH,
    createPlugins: r => [
      new PartitionPlot({ ...noAnimation, ...withRenderer(r), separateBy: 'series', PanelLabel: {}, Waffle: { fillDirection: 'vertical' } }),
      new Tooltip(), new Legend()
    ]
  },
  {
    id: 'partition-waffle',
    data: seriesData,
    renderers: BOTH,
    createPlugins: r => [
      new PartitionPlot({ ...noAnimation, ...withRenderer(r), Waffle: {} }),
      new Tooltip()
    ]
  },
  {
    id: 'grid-target-line', data: weeklyOrders, renderers: BOTH,
    createPlugins: r => [
      new GridPlot({
        ...noAnimation,
        ...withRenderer(r),
        Bar: {},
        ReferenceLine: { value: 90, label: 'Target 90' },
        CategoryAxis: {},
        ValueAxis: {},
      }),
      new Tooltip()
    ]
  },
  {
    id: 'partition-funnel',
    data: funnelData,
    renderers: BOTH,
    createPlugins: r => [
      new PartitionPlot({ ...noAnimation, ...withRenderer(r), Funnel: {} }),
      new Tooltip()
    ]
  },
  {
    id: 'grid-sparkline', data: weeklyOrders, renderers: BOTH,
    createPlugins: r => [
      new GridPlot({
        ...noAnimation,
        ...withRenderer(r),
        styles: { transitionDuration: 0, padding: { top: 0, right: 0, bottom: 0, left: 0 } },
        categoryScale: { scalePadding: 0 },
        valueScale: { scaleDomain: ['min', 'max'], scaleRange: [0.05, 0.95] },
        Line: {},
      }),
      new Tooltip()
    ]
  },
  {
    id: 'scatter-trend-line',
    data: multivariateData,
    renderers: BOTH,
    createPlugins: r => [
      new ScatterPlot({ ...noAnimation, ...withRenderer(r), Point: {}, TrendLine: {}, XYAxes: {}, XZoom: {} }),
      new Tooltip()
    ]
  },
  {
    id: 'partition-progress-ring',
    data: progressData,
    renderers: BOTH,
    createPlugins: r => [
      new PartitionPlot({ ...noAnimation, ...withRenderer(r), ProgressRing: { targetValue: 100 } }),
      new Tooltip()
    ]
  },
  {
    id: 'grid-slope', data: slopeData, renderers: BOTH,
    createPlugins: r => [
      new GridPlot({
        ...noAnimation,
        ...withRenderer(r),
        Line: {},
        Point: {},
        EndLabel: {},
        CategoryAxis: {},
        valueScale: { scaleDomain: [25, 70] },
        categoryScale: { scalePadding: 0.1 },
      }),
      new Tooltip()
    ]
  },
  {
    id: 'range-area',
    data: wideData,
    renderers: BOTH,
    encoding: { ...rangeEncoding, category: { type: 'time' }, value: { fold: [{ from: 'mean', name: 'Mean' }] } },
    createPlugins: r => [
      new RangePlot({ ...noAnimation, ...withRenderer(r), RangeArea: { rangeDimensions: ['low', 'high'] }, valueScale: temperatureScale,
        CategoryAxis: { ticks: 'auto' }, ValueAxis: {}, CategoryGuide: {}, CategoryZoom: {} }),
      new GridPlot({ ...noAnimation, ...withRenderer(r), Line: {}, valueScale: temperatureScale }),
      new Tooltip()
    ]
  },
  {
    id: 'scatter-point-label',
    data: multivariateData,
    renderers: BOTH,
    createPlugins: r => [
      new ScatterPlot({ ...noAnimation, ...withRenderer(r), Point: {}, PointLabel: {}, XYAxes: {}, XZoom: {} }),
      new Tooltip()
    ]
  },
  {
    id: 'partition-half-donut',
    data: seriesData,
    renderers: null,
    createPlugins: () => [
      new PartitionPlot({ ...noAnimation, Pie: { innerRadius: 0.55, startAngle: -Math.PI / 2, endAngle: Math.PI / 2 }, PieLabel: { startAngle: -Math.PI / 2, endAngle: Math.PI / 2 } }),
      new Tooltip(), new Legend()
    ]
  },
  {
    id: 'grid-burndown', data: sprintData, renderers: BOTH,
    encoding: { category: { from: 'date', type: 'time' }, value: { fold: [{ from: 'actual', name: 'Actual' }, { from: 'ideal', name: 'Ideal' }] } },
    createPlugins: r => [
      new GridPlot({
        ...noAnimation,
        ...withRenderer(r),
        valueScale: { scaleDomain: [0, 40], scaleRange: [0, 0.92] },
        visibleSeries: ['Actual'], visibleFilter: (d: { value: number | null }) => d.value != null,
        Line: {},
        Point: {},
        CategoryAxis: {},
        ValueAxis: {},
        CategoryZoom: {},
        ReferenceLine: { axis: 'category', category: '2026-03-07', label: 'Today' },
      }),
      new GridPlot({
        ...noAnimation,
        ...withRenderer(r),
        valueScale: { scaleDomain: [0, 40], scaleRange: [0, 0.92] },
        visibleSeries: ['Ideal'],
        Line: { lineDashArray: '6, 4' },
      }),
      new Tooltip(), new Legend()
    ]
  },
  {
    id: 'grid-bullet', data: goalData, renderers: BOTH,
    encoding: { category: { from: 'item' }, value: { fold: [{ from: 'value', name: 'Value' }, { from: 'target', name: 'Target' }] } },
    createPlugins: r => [
      new GridPlot({
        ...noAnimation,
        ...withRenderer(r),
        direction: 'left-right',
        valueScale: { scaleDomain: [0, 100], scaleRange: [0, 1] },
        visibleSeries: ['Value'],
        Bar: { barWidth: 20 },
        ReferenceArea: { from: 70, to: 90 },
        CategoryAxis: {},
        ValueAxis: {},
      }),
      new GridPlot({
        ...noAnimation,
        ...withRenderer(r),
        direction: 'left-right',
        valueScale: { scaleDomain: [0, 100], scaleRange: [0, 1] },
        visibleSeries: ['Target'],
        ReferenceLine: { value: 'data', lineWidth: 3, lineDashArray: 'none' },
      }),
      new Tooltip()
    ]
  },
  {
    id: 'partition-gauge',
    data: gaugeData,
    renderers: BOTH,
    createPlugins: r => [
      new PartitionPlot({ ...noAnimation, ...withRenderer(r), Pie: { innerRadius: 0.7, startAngle: -Math.PI / 2, endAngle: Math.PI / 2 }, PieLabel: { startAngle: -Math.PI / 2, endAngle: Math.PI / 2 }, GaugeNeedle: { value: 72, radius: 0.82 }, CenterText: { renderFn: () => '72', textAttrs: [{ transform: 'translate(0, 40)' }] } }),
      new Tooltip(), new Legend()
    ]
  },
  {
    id: 'partition-nested-donut',
    data: ringData,
    renderers: BOTH,
    createPlugins: r => [
      new PartitionPlot({ ...noAnimation, ...withRenderer(r), datasetIndex: 0, Pie: { innerRadius: 0.64, outerRadius: 0.88, outerRadiusWhileHighlight: 0.9 }, PieLabel: { outerRadius: 0.88, outerRadiusWhileHighlight: 0.9, labelCentroidFactor: 1.7 } }),
      new PartitionPlot({ ...noAnimation, ...withRenderer(r), datasetIndex: 1, Pie: { innerRadius: 0.28, outerRadius: 0.6, outerRadiusWhileHighlight: 0.62 }, PieLabel: { outerRadius: 0.6, outerRadiusWhileHighlight: 0.62, labelCentroidFactor: 1.4 } }),
      new Tooltip(), new Legend()
    ]
  },
  {
    id: 'partition-pictogram',
    data: seriesData,
    renderers: BOTH,
    createPlugins: r => [
      new PartitionPlot({ ...noAnimation, ...withRenderer(r), Waffle: { iconPath: personIconPath } }),
      new Tooltip()
    ]
  },
  // ---- SetPlot 文氏圖（@orbcharts/plugin-set，T-EX-SET）----
  {
    id: 'set-venn',
    data: [
      { id: 'web', name: 'Web', series: 'Web', value: 120 },
      { id: 'mobile', name: 'Mobile', series: 'Mobile', value: 95 },
      { id: 'desktop', name: 'Desktop', series: 'Desktop', value: 70 },
      { id: 'web-mobile', name: 'Web & Mobile', series: 'Web & Mobile', value: 42 },
      { id: 'web-desktop', name: 'Web & Desktop', series: 'Web & Desktop', value: 28 },
      { id: 'mobile-desktop', name: 'Mobile & Desktop', series: 'Mobile & Desktop', value: 18 },
      { id: 'all', name: 'Web & Mobile & Desktop', series: 'Web & Mobile & Desktop', value: 12 }
    ],
    renderers: BOTH,
    createPlugins: r => [new SetPlot({ ...noAnimation, ...withRenderer(r), Venn: {} } as any)]
  },
  // ---- PolarPlot（T-POLAR-1）----
  // #68 雷達圖
  {
    id: 'polar-radar',
    data: gridData,
    renderers: BOTH,
    createPlugins: r => [new PolarPlot({ ...noAnimation, ...withRenderer(r), Radar: {}, PolarAxis: {} })]
  },
  // #69 放射長條圖
  {
    id: 'polar-radial-bar',
    data: gridData,
    renderers: BOTH,
    createPlugins: r => [new PolarPlot({ ...noAnimation, ...withRenderer(r), RadialBar: {}, PolarAxis: {} })]
  },
  // #95 放射堆疊長條圖
  {
    id: 'polar-radial-stacked-bar',
    data: gridData,
    renderers: BOTH,
    createPlugins: r => [new PolarPlot({ ...noAnimation, ...withRenderer(r), RadialStackedBar: {}, PolarAxis: {} })]
  },
  // ---- PartitionPlot 的 Orb 特色（T-ORB-PART）----
  // #72 分群泡泡：groupBy 依 series 分群（Bubble 只有 svg 版）
  {
    id: 'partition-bubble-group',
    data: bubbleGroupData(),
    renderers: null,
    settleMs: 6000,
    createPlugins: () => [new PartitionPlot({ ...noAnimation, Bubble: { groupBy: 'series' } })]
  },
  {
    id: 'partition-ranked-bubble',
    data: bubbleGroupData(),
    renderers: null,
    createPlugins: () => [new PartitionPlot({ ...noAnimation, Bubble: { groupBy: 'datum', groupLayout: 'grid', gridColumns: 5 } }), new Legend()]
  },
  {
    id: 'partition-grouped-ranked-bubble',
    data: bubbleGroupData(),
    renderers: null,
    createPlugins: () => [new PartitionPlot({
      ...noAnimation, Bubble: { groupBy: 'series', groupLayout: 'grid', gridRows: 1, gridColumns: 'auto' }
    }), new Legend()]
  },
  // #82 水球：關閉波浪動畫（waveDuration: 0）讓畫面固定；水面穿過文字時上下兩色
  {
    id: 'partition-liquid-fill',
    data: [{ series: 'Done', name: 'Done', value: 52 }],
    renderers: BOTH,
    createPlugins: r => [new PartitionPlot({ ...noAnimation, ...withRenderer(r), LiquidFill: { waveDuration: 0 } })]
  },
  // #89 泡泡標籤雲：labelOnly 只顯示文字
  {
    id: 'partition-tag-cloud',
    data: tagCloudData(),
    renderers: null,
    settleMs: 6000,
    encoding: { color: { by: 'category' } },
    createPlugins: () => [new PartitionPlot({ ...noAnimation, Bubble: { labelOnly: true } })]
  },
  {
    id: 'scatter-hexbin',
    data: Array.from({ length: 420 }, (_, i) => {
      const cluster = i % 3
      const x = (i * 19 % 31) - 15
      const y = (i * 13 % 23) - 11
      return { name: String(i), series: String(cluster), x: 28 + 18 * cluster + x, y: 32 + 12 * cluster + x / 2 + y }
    }),
    renderers: BOTH,
    createPlugins: r => [
      new ScatterPlotWithHexbin({ ...noAnimation, ...withRenderer(r), Hexbin: { radius: 14 }, XYAxes: {}, XZoom: {} }),
      new Tooltip(), new Legend()
    ]
  },
  // ---- DistributionPlot 進階分布與力導向蜂群（T-ORB-DIST）----
  // #73 數值軸泡泡
  {
    id: 'distribution-swarm-bubble',
    data: distributionData,
    encoding: { multivariate: [{ from: 'seconds', name: 'Seconds' }] },
    renderers: BOTH,
    createPlugins: r => [new DistributionPlot({ ...noAnimation, ...withRenderer(r), SwarmBubble: {}, ValueAxis: {} }), new Tooltip()]
  },
  // #74 蜂群圖
  {
    id: 'distribution-beeswarm',
    data: distributionData,
    encoding: { multivariate: [{ from: 'seconds', name: 'Seconds' }] },
    renderers: BOTH,
    createPlugins: r => [new DistributionPlot({ ...noAnimation, ...withRenderer(r), Beeswarm: {}, ValueAxis: {} }), new Tooltip()]
  },
  // #91 小提琴圖（與 BoxPlot 疊合）
  {
    id: 'distribution-violin',
    data: distributionData,
    encoding: { multivariate: [{ from: 'seconds', name: 'Seconds' }] },
    renderers: BOTH,
    createPlugins: r => [new DistributionPlot({ ...noAnimation, ...withRenderer(r), Violin: {}, BoxPlot: {}, ValueAxis: {} }), new Tooltip()]
  },
  // #92 山脊圖
  {
    id: 'distribution-ridgeline',
    data: distributionData,
    encoding: { multivariate: [{ from: 'seconds', name: 'Seconds' }] },
    renderers: BOTH,
    createPlugins: r => [new DistributionPlot({ ...noAnimation, ...withRenderer(r), Ridgeline: {}, ValueAxis: {} }), new Tooltip()]
  },
  // ---- OrbitPlot（T-ORB-ORBIT）----
  // #78 軌道泡泡：每個 series 一個軌道
  {
    id: 'orbit-series',
    data: orbitCaseData(),
    renderers: BOTH,
    settleMs: 6000,
    createPlugins: r => [new OrbitPlot({ ...noAnimation, ...withRenderer(r), OrbitRing: {}, OrbitBubble: {}, radiusBy: 'series' })]
  },
  // #79 中心輻射泡泡：數值越大越靠近中心
  {
    id: 'orbit-value',
    data: orbitCaseData(),
    renderers: BOTH,
    settleMs: 6000,
    createPlugins: r => [new OrbitPlot({ ...noAnimation, ...withRenderer(r), OrbitRing: {}, OrbitBubble: {}, radiusBy: 'value' })]
  },
  // ---- HierarchyPlot 力導向樹（T-ORB-HIER）----
  // #77 全部展開
  {
    id: 'hierarchy-force-tree',
    data: treeData,
    renderers: BOTH,
    settleMs: 6000,
    createPlugins: r => [new HierarchyPlot({ ...noAnimation, ...withRenderer(r), ForceTree: {} } as any)]
  },
  // expandDepth: 1：第一層之下的父節點收合（空心圈）
  {
    id: 'hierarchy-force-tree-collapsed',
    data: treeData,
    renderers: BOTH,
    settleMs: 6000,
    createPlugins: r => [new HierarchyPlot({ ...noAnimation, ...withRenderer(r), ForceTree: { expandDepth: 1 } } as any)]
  },
  // ---- NetworkPlot 群組外框力導向（T-ORB-NET）----
  // #83 分群力導向（群組外框）
  {
    id: 'network-group-hull',
    data: graphData,
    renderers: BOTH,
    settleMs: 8000,
    createPlugins: r => [new NetworkPlot({ ...noAnimation, ...withRenderer(r), ForceDirectedBubble: {}, GroupHull: {} } as any)]
  },
  // ---- RacingPlot 競賽泡泡（T-ORB-RACE）----
  // #80 停在第一幀（autoplay: false）
  {
    id: 'racing-bubble',
    data: gridData,
    renderers: BOTH,
    settleMs: 6000,
    createPlugins: r => [new RacingPlot({ ...noAnimation, ...withRenderer(r), autoplay: false, RacingBubble: {}, FrameLabel: {} } as any)]
  },
  {
    // #31 瀑布圖
    id: 'grid-waterfall', data: cashBridge, renderers: BOTH,
    createPlugins: r => [
      new GridPlot({ ...noAnimation, ...withRenderer(r), WaterfallBar: { subtotalCategories: ['Closing'] }, CategoryAxis: {}, ValueAxis: {} }),
      new Tooltip()
    ]
  },
  {
    // #32 柏拉圖
    id: 'grid-pareto', data: defectCounts, renderers: BOTH,
    encoding: { value: { fold: [{ from: 'value', name: 'Cases' }, { from: 'value', name: 'Cumulative' }] } },
    createPlugins: r => [
      new GridPlot({ ...noAnimation, ...withRenderer(r), visibleSeries: ['Cases'], Bar: {}, CategoryAxis: {}, ValueAxis: {} }),
      new GridPlot({ ...noAnimation, ...withRenderer(r), visibleSeries: ['Cumulative'], Line: { accumulate: 'percent', lineWidth: 3 }, valueScale: { scaleDomain: [0, 1], scaleRange: [0, 1] }, ValueAxis: { opposite: true, tickFormat: 'percent', zeroLineVisible: false } }),
      new Tooltip()
    ]
  },
  {
    // #33 棒棒糖圖
    id: 'grid-lollipop', data: defectCounts, renderers: BOTH,
    createPlugins: r => [
      new GridPlot({ ...noAnimation, ...withRenderer(r), Lollipop: { radius: 6 }, direction: 'left-right', CategoryAxis: {}, ValueAxis: {} }),
      new Tooltip()
    ]
  },
  {
    // #48 啞鈴圖
    id: 'grid-dumbbell', data: channelChange, renderers: BOTH,
    createPlugins: r => [
      new GridPlot({ ...noAnimation, ...withRenderer(r), Dumbbell: { radius: 6 }, direction: 'left-right', CategoryAxis: {}, ValueAxis: {} }),
      new Tooltip(), new Legend()
    ]
  },
  {
    // #50 百分比堆疊區域圖
    id: 'grid-percent-area', data: trafficMix, renderers: BOTH,
    createPlugins: r => [
      new GridPlot({ ...noAnimation, ...withRenderer(r), StackedArea: {}, stackNormalize: true, valueScale: { scaleRange: [0, 1] }, CategoryAxis: {}, StackedValueAxis: {} }),
      new Tooltip(), new Legend()
    ]
  },
  {
    // #51 串流圖
    id: 'grid-streamgraph', data: trafficMix, renderers: BOTH,
    createPlugins: r => [
      new GridPlot({ ...noAnimation, ...withRenderer(r), StackedArea: { lineCurve: 'curveBasis' }, stackOffset: 'wiggle', CategoryAxis: {} }),
      new Tooltip(), new Legend()
    ]
  },
  {
    // #52 李克特量表雙向橫條圖
    id: 'grid-likert', data: surveyScores, renderers: BOTH,
    encoding: { color: { assign: { 'Strongly disagree': '#a63e42', Disagree: '#d97c69', Neutral: '#bcbdc1', Agree: '#68a5a0', 'Strongly agree': '#277a76' } } },
    createPlugins: r => [
      new GridPlot({ ...noAnimation, ...withRenderer(r), StackedBar: {}, direction: 'left-right', mirrorSeries: ['Disagree', 'Strongly disagree'], stackCenterSeries: 'Neutral', CategoryAxis: {}, StackedValueAxis: {} }),
      new Tooltip(), new Legend()
    ]
  },
  {
    // #96 馬賽克圖
    id: 'grid-marimekko', data: channelRevenue, renderers: BOTH,
    createPlugins: r => [
      new GridPlot({ ...noAnimation, ...withRenderer(r), Marimekko: { cellGap: 2 } }),
      new Tooltip(), new Legend()
    ]
  },
  {
    id: 'scatter-frame-player', data: regionalHistory, encoding: regionalEncoding, renderers: BOTH,
    createPlugins: r => [
      new ScatterPlot({ ...noAnimation, ...withRenderer(r), autoplay: false, frameDimension: 'year', FramePlayer: {}, Bubble: {}, XYAxes: {} }),
      new Tooltip()
    ]
  },
  {
    id: 'scatter-density-contour', data: densityData, encoding: { multivariate: [{ from: 'x', name: 'x' }, { from: 'y', name: 'y' }] }, renderers: BOTH,
    createPlugins: r => [
      new ScatterPlot({ ...noAnimation, ...withRenderer(r), DensityContour: {}, Point: { radius: 2 }, XYAxes: {}, XZoom: {} }),
      new Tooltip()
    ]
  },
  {
    id: 'scatter-category-panels', renderers: BOTH, encoding: channelEncoding,
    data: [...channelObservations, { category: 'South', series: 'Online', name: 'C', x: null, y: 10 }],
    createPlugins: r => [
      new ScatterPlot({
        ...noAnimation, ...withRenderer(r), ...channelPanels, Point: { radius: 5 },
        ConnectedLine: { orderDimension: 'year' }, TrendLine: {}, PointLabel: {}, XYGuide: {}, XZoom: {}
      }),
      new Tooltip(), new Legend()
    ]
  },
  {
    id: 'scatter-category-frames', data: channelObservations, renderers: BOTH, encoding: channelEncoding,
    createPlugins: r => [
      new ScatterPlot({
        ...noAnimation, ...withRenderer(r), ...channelPanels,
        autoplay: false, frameDimension: 'year', FramePlayer: {}, Bubble: {}
      }),
      new Tooltip(), new Legend()
    ]
  },
  {
    id: 'scatter-category-hexbin', renderers: BOTH, encoding: channelEncoding,
    data: channelObservations.flatMap((d, i) => Array.from({ length: i % 3 + 1 }, () => ({ ...d }))),
    createPlugins: r => [
      new ScatterPlotWithHexbin({ ...noAnimation, ...withRenderer(r), ...channelPanels, Hexbin: { radius: 16 } }),
      new Tooltip(), new Legend()
    ]
  },
  {
    id: 'scatter-panels', data: regionalHistory, encoding: regionalEncoding, renderers: BOTH,
    createPlugins: r => [
      new ScatterPlot({
        ...noAnimation, ...withRenderer(r), separateBy: 'series', container: { columns: 2, rows: 2 },
        PanelLabel: {}, ConnectedLine: { orderDimension: 'year' }, Point: {}, XYGuide: {}, XZoom: {},
        XYAxes: { xAxis: { title: 'Income' }, yAxis: { title: 'Health' } }
      }),
      new Tooltip(), new Legend()
    ]
  },
  {
    id: 'scatter-connected-line', data: regionalHistory, encoding: regionalEncoding, renderers: BOTH,
    createPlugins: r => [
      new ScatterPlot({ ...noAnimation, ...withRenderer(r), ConnectedLine: { orderDimension: 'year' }, Point: {}, XYAxes: {}, XZoom: {} }),
      new Tooltip()
    ]
  },
  {
    id: 'matrix-adjacency',
    data: graphData,
    renderers: BOTH,
    encoding: { color: { by: 'value', domain: [0, 3] } },
    createPlugins: r => [
      new MatrixPlot({ ...noAnimation, ...withRenderer(r), layout: 'adjacency', HeatCell: {}, SeriesAxis: {}, CategoryAxis: {} }),
      new Tooltip(), new Legend()
    ]
  },
  {
    id: 'timeline-gantt', data: timelineCaseData(), renderers: BOTH, encoding: timelineEncoding(),
    createPlugins: r => [new TimelinePlot({ ...noAnimation, ...withRenderer(r), TaskBar: { intervalDimensions: ['start', 'end'] },
      TimeAxis: {}, ReferenceLine: { value: new Date(2026, 10, 12).getTime(), label: 'Today' } }), new Tooltip()]
  },
  {
    id: 'timeline-milestones', data: timelineCaseData(), renderers: BOTH, encoding: timelineEncoding(),
    createPlugins: r => [new TimelinePlot({ ...noAnimation, ...withRenderer(r), Milestone: { timeDimension: 'end' }, TimeAxis: { gridLineVisible: true, gridLineDashArray: '3 3' } }), new Tooltip()]
  },
  {
    // #90 泡泡大小表示使用人數，同一天的事件沿垂直方向避讓。
    id: 'timeline-time-bubble', data: releaseEventData(), renderers: BOTH,
    encoding: { multivariate: [{ from: 'date', name: 'date', type: 'time' }, { from: 'users', name: 'users' }] },
    createPlugins: r => [new TimelinePlot({ ...noAnimation, ...withRenderer(r), TimeBubble: { radiusRange: [6, 24] }, TimeAxis: {} }), new Tooltip()]
  },
  {
    id: 'grid-continuous-time',
    data: [
      { category: '2026-03-05T10:00', value: 19 },
      { category: '2026-03-05T09:00', value: 11 },
      { category: '2026-03-05T09:05', value: 16 }
    ],
    renderers: BOTH, encoding: timeEncoding,
    createPlugins: r => [new GridPlot({
      ...noAnimation, ...withRenderer(r), categoryScale: { scaleType: 'time' },
      Area: {}, Line: {}, Point: {}, CategoryAxis: { ticks: { every: 'minute', step: 15 } },
      ValueAxis: {}, CategoryGuide: {}, CategoryZoom: {}
    }), new Tooltip()]
  },
  {
    id: 'grid-multiple-bar',
    data: gridData,
    renderers: BOTH,
    createPlugins: r => [
      new GridPlot({
        ...noAnimation, ...withRenderer(r),
        separateBy: 'series', PanelLabel: {}, container: { columns: 2, rows: 2 },
        Bar: {}, CategoryAxis: {}, ValueAxis: {}
      }),
      new Tooltip(), new Legend()
    ]
  }
]

// ---- T-GRID-1 的資料（function 宣告會提升，放在檔案尾端以符合尾端追加的規則）----

function profitLossData (): RawData {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun']
  return [
    ...[420, 380, 460, 510, 490, 560].map((value, i) => ({ series: 'Income', category: months[i], value })),
    ...[-310, -350, -330, -380, -420, -400].map((value, i) => ({ series: 'Expense', category: months[i], value }))
  ]
}

function groupedStackData (): RawData {
  const quarters = ['Q1', 'Q2', 'Q3', 'Q4']
  return [
    ...[620, 680, 720, 790].map((value, i) => ({ series: 'North-Online', category: quarters[i], value })),
    ...[410, 400, 430, 470].map((value, i) => ({ series: 'North-Retail', category: quarters[i], value })),
    ...[480, 520, 560, 610].map((value, i) => ({ series: 'South-Online', category: quarters[i], value })),
    ...[520, 500, 490, 530].map((value, i) => ({ series: 'South-Retail', category: quarters[i], value }))
  ]
}

function populationData (): RawData {
  const ageGroups = ['60+', '40-59', '20-39', '0-19']
  return [
    ...[1480, 1920, 1790, 1210].map((value, i) => ({ series: 'Male', category: ageGroups[i], value })),
    ...[1560, 1930, 1760, 1130].map((value, i) => ({ series: 'Female', category: ageGroups[i], value }))
  ]
}

function mixedSignData (): RawData {
  return [
    ...[300, 200, -150, 250].map((value, i) => ({ series: 'A', category: categories[i], value })),
    ...[-120, 180, 220, -200].map((value, i) => ({ series: 'B', category: categories[i], value })),
    ...[150, null, 180, 160].map((value, i) => ({ series: 'C', category: categories[i], value }))
  ] as RawData
}

// ---- T-ORB-PART 的資料（function 宣告會提升，放在檔案尾端）----

function bubbleGroupData (): RawData {
  return [
    ...([['Web', 320], ['App', 540], ['CRM', 260], ['Pay', 180]] as const).map(([name, value]) => ({ series: 'Eng', name, value })),
    ...([['Ads', 380], ['Social', 160], ['Events', 120]] as const).map(([name, value]) => ({ series: 'Mkt', name, value })),
    ...([['Support', 240], ['Office', 150], ['Legal', 110], ['Audit', 70]] as const).map(([name, value]) => ({ series: 'Ops', name, value }))
  ]
}

function tagCloudData (): RawData {
  return ([['Chart', 120], ['D3', 88], ['RxJS', 55], ['Canvas', 46], ['SVG', 52], ['Plugin', 64], ['Layer', 40], ['Zoom', 24], ['Color', 30], ['Legend', 26]] as const)
    .map(([name, value]) => ({ series: 'Tags', category: name, name, value }))
}

// ---- T-ORB-ORBIT 的資料（function 宣告會提升，放在檔案尾端）----

function orbitCaseData (): RawData {
  return [
    ...([['Core', 12], ['Arch', 8], ['UI', 6]] as const).map(([name, value]) => ({ series: 'Inner', name, value })),
    ...([['Web', 9], ['App', 14], ['Admin', 7], ['Data', 10]] as const).map(([name, value]) => ({ series: 'Middle', name, value })),
    ...([['Ads', 4], ['Talks', 3], ['Media', 2], ['Vendors', 8], ['Labs', 5]] as const).map(([name, value]) => ({ series: 'Outer', name, value }))
  ]
}

function timelineEncoding (): DeepPartial<Encoding> {
  return { multivariate: ['start', 'end'].map(from => ({ from, name: from, type: 'time' })) }
}

function timelineCaseData () {
  const day = (offset: number) => new Date(2026, 10, 12 + offset).getTime()
  return [
    { series: 'Planning', category: 'Discovery', name: 'Brief approved', start: day(-8), end: day(-5) },
    { series: 'Design', category: 'Prototype', name: 'Prototype review', start: day(-6), end: day(1) },
    { series: 'Engineering', category: 'Implementation', name: 'Feature freeze', start: day(-2), end: day(6) },
    { series: 'Engineering', category: 'Validation', name: 'Sign-off', start: day(4), end: day(8) },
    { series: 'Delivery', category: 'Launch', name: 'Release', start: day(8), end: day(10) },
  ]
}

function releaseEventData () {
  return [
    { series: 'Web', category: 'Web', name: 'Search', date: '2026-11-02', users: 420 },
    { series: 'Web', category: 'Web', name: 'Export', date: '2026-11-08', users: 180 },
    { series: 'Web', category: 'Web', name: 'Sharing', date: '2026-11-08', users: 760 },
    { series: 'Web', category: 'Web', name: 'Dashboard', date: '2026-11-16', users: 940 },
    { series: 'Mobile', category: 'Mobile', name: 'Offline mode', date: '2026-11-04', users: 650 },
    { series: 'Mobile', category: 'Mobile', name: 'Widgets', date: '2026-11-11', users: 320 },
    { series: 'Mobile', category: 'Mobile', name: 'Shortcuts', date: '2026-11-11', users: 120 },
    { series: 'Mobile', category: 'Mobile', name: 'Notifications', date: '2026-11-15', users: 830 },
  ]
}

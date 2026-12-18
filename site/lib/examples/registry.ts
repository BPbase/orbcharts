import { getExampleDataFormat, type ChartPluginKey, type ExampleSpec } from './types'

import { personIconPath } from './data/partition'
import { regionalEncoding } from './data/scatterSequence'

const stockEncoding = {
  category: { from: 'date', type: 'time', sort: 'time' },
  multivariate: ['open', 'high', 'low', 'close'].map(from => ({ from, name: from })),
}

const temperatureScale = { scaleDomain: [0, 40], scaleRange: [0, 1] }

const timelineEncoding = {
  multivariate: ['start', 'end'].map(from => ({ from, name: from, type: 'time' })),
}

/**
 * 範例總表 — 展示頁卡片與遊樂場的單一事實來源。
 * 規則提醒：Plugin 建構子參數的 key 同時決定初始顯示的 Layer
 * （傳 { Bar: {} } 只顯示 Bar；傳空物件則顯示系統預設層）。
 */
export const exampleRegistry: ExampleSpec[] = [
  // ---- GridPlot（grid）----
  {
    id: 'grid-plot-bar',
    plugin: 'GridPlot',
    titleKey: 'gridBar',
    dataKey: 'gridData',
    chart: {
      plugins: [
        { type: 'GridPlot', params: { Bar: {}, CategoryAxis: { title: 'Quarter' }, ValueAxis: { title: 'Revenue (USD thousands)' }, CategoryZoom: {} } },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
    },
  },
  {
    id: 'grid-plot-bar-by-industry',
    plugin: 'GridPlot',
    titleKey: 'gridBarByIndustry',
    dataKey: 'companyRevenue',
    chart: {
      plugins: [
        {
          type: 'GridPlot',
          params: { Bar: { groupLayout: 'compact' }, CategoryAxis: { title: 'Company' }, ValueAxis: { title: 'Annual revenue (USD millions)' } },
        },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
    },
  },
  {
    id: 'grid-plot-line',
    plugin: 'GridPlot',
    titleKey: 'gridLine',
    dataKey: 'gridData',
    chart: {
      plugins: [
        {
          type: 'GridPlot',
          params: { Line: {}, Point: {}, CategoryAxis: {}, ValueAxis: {}, CategoryGuide: {}, CategoryZoom: {} },
        },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
    },
  },
  {
    id: 'grid-plot-curved-line',
    plugin: 'GridPlot',
    titleKey: 'gridCurvedLine',
    dataKey: 'gridData',
    chart: {
      plugins: [
        {
          type: 'GridPlot',
          params: { Line: { lineCurve: 'curveMonotoneX' }, Point: {}, CategoryAxis: {}, ValueAxis: {}, CategoryGuide: {}, CategoryZoom: {} },
        },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
    },
  },
  {
    id: 'categorical-plot-bubble',
    plugin: 'GridPlot',
    titleKey: 'categoricalBubble',
    dataKey: 'categoricalData',
    chart: {
      plugins: [
        {
          type: 'GridPlot',
          params: { CategoryBubble: {}, CategoryAxis: {}, ValueAxis: {}, CategoryZoom: {} },
        },
        { type: 'Tooltip' }, { type: 'Legend' },
      ],
    },
  },
  {
    id: 'grid-plot-area',
    plugin: 'GridPlot',
    titleKey: 'gridArea',
    dataKey: 'gridData',
    chart: {
      plugins: [
        {
          type: 'GridPlot',
          params: { Area: {}, Line: {}, CategoryAxis: {}, ValueAxis: {}, CategoryZoom: {} },
        },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
    },
  },
  {
    id: 'grid-plot-stacked-bar',
    plugin: 'GridPlot',
    titleKey: 'gridStackedBar',
    dataKey: 'gridData',
    chart: {
      plugins: [
        {
          type: 'GridPlot',
          params: { StackedBar: {}, CategoryAxis: {}, StackedValueAxis: { title: 'Total revenue (USD thousands)', titlePosition: 'center' }, CategoryZoom: {} },
        },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
    },
  },
  {
    id: 'grid-plot-triangle-bar',
    plugin: 'GridPlot',
    titleKey: 'gridTriangleBar',
    dataKey: 'gridData',
    chart: {
      plugins: [
        {
          type: 'GridPlot',
          params: { TriangleBar: {}, CategoryAxis: {}, ValueAxis: {}, CategoryZoom: {} },
        },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
    },
  },
  {
    // 長條+折線組合：兩個 GridPlot 實例 + 二維資料 + datasetIndex
    id: 'grid-plot-bar-line',
    plugin: 'GridPlot',
    titleKey: 'gridBarLine',
    dataKey: 'gridData',
    chart: {
      plugins: [
        {
          type: 'GridPlot',
          params: { Bar: {}, CategoryAxis: {}, ValueAxis: {}, CategoryZoom: {}, datasetIndex: 0 },
        },
        // ValueAxis 的 opposite 預設 'auto'：datasetIndex 較大者的數值軸自動置於對側
        { type: 'GridPlot', params: { Line: {}, Point: {}, ValueAxis: {}, datasetIndex: 1 } },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
    },
  },

  {
    // 寬表格雙軸圖：encoding.value.fold 把 revenue、growthRate 展開成 series，
    // 兩個 GridPlot 以 visibleFilter 各畫一個數值；color.assign 指定成長率的顏色
    id: 'grid-plot-fold-dual-axis',
    plugin: 'GridPlot',
    titleKey: 'gridFoldDualAxis',
    dataKey: 'wideData',
    chart: {
      plugins: [
        {
          type: 'GridPlot',
          params: {
            visibleFilter: (d: { series: string }) => d.series === 'Revenue',
            Bar: {},
            CategoryAxis: {},
            ValueAxis: {},
            CategoryZoom: {},
          },
        },
        {
          type: 'GridPlot',
          params: {
            visibleFilter: (d: { series: string }) => d.series === 'Growth rate',
            Line: {},
            Point: {},
            ValueAxis: { opposite: true },
          },
        },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
      encoding: {
        category: { type: 'time' },
        value: {
          fold: [
            { from: 'revenue', name: 'Revenue' },
            { from: 'growthRate', name: 'Growth rate' },
          ],
        },
        color: { assign: { 'Growth rate': 2 } },
      },
    },
  },
  {
    // 橫向長條圖：direction 'left-right' 讓類別軸改為縱向、數值軸改為橫向
    id: 'grid-plot-horizontal-bar',
    plugin: 'GridPlot',
    titleKey: 'gridHorizontalBar',
    dataKey: 'gridData',
    chart: {
      plugins: [
        {
          type: 'GridPlot',
          params: { Bar: {}, CategoryAxis: { title: 'Quarter' }, ValueAxis: { title: 'Revenue (USD thousands)' }, CategoryZoom: {}, direction: 'left-right' },
        },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
    },
  },
  {
    // 多組長條圖：separateBy 讓每個系列各自一張圖，container 排成 2 × 2
    id: 'grid-plot-multiple-bar',
    plugin: 'GridPlot',
    titleKey: 'gridMultipleBar',
    dataKey: 'gridData',
    chart: {
      plugins: [
        {
          type: 'GridPlot',
          params: {
            Bar: {},
            CategoryAxis: {},
            ValueAxis: {},
            separateBy: 'series',
            PanelLabel: {},
            container: { columns: 2, rows: 2 },
          },
        },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
    },
  },
  {
    // 多組折線圖：同上，以折線呈現
    id: 'grid-plot-multiple-line',
    plugin: 'GridPlot',
    titleKey: 'gridMultipleLine',
    dataKey: 'gridData',
    chart: {
      plugins: [
        {
          type: 'GridPlot',
          params: {
            Line: {},
            Point: {},
            CategoryAxis: {},
            ValueAxis: {},
            CategoryGuide: {},
            separateBy: 'series',
            PanelLabel: {},
            container: { columns: 2, rows: 2 },
          },
        },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
    },
  },
  {
    // #22 正負值長條圖：DivergingBar 讓所有 series 畫在類別的同一個位置（收入往上、支出往下）
    id: 'grid-plot-positive-negative-bar',
    plugin: 'GridPlot',
    titleKey: 'gridPositiveNegativeBar',
    dataKey: 'profitLossData',
    chart: {
      plugins: [
        { type: 'GridPlot', params: { DivergingBar: {}, CategoryAxis: {}, ValueAxis: {}, CategoryZoom: {} } },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
    },
  },
  {
    // #23 橫向堆疊長條圖
    id: 'grid-plot-horizontal-stacked-bar',
    plugin: 'GridPlot',
    titleKey: 'gridHorizontalStackedBar',
    dataKey: 'gridData',
    chart: {
      plugins: [
        {
          type: 'GridPlot',
          params: { StackedBar: {}, CategoryAxis: {}, StackedValueAxis: {}, CategoryZoom: {}, direction: 'left-right' },
        },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
    },
  },
  {
    // #24 百分比堆疊長條圖：stackNormalize 讓每個類別加總 100%，StackedValueAxis 自動顯示百分比；
    // valueScale.scaleRange 設為 [0, 1] 讓數值軸剛好到 100%（預設上方保留 10% 留白）
    id: 'grid-plot-percent-stacked-bar',
    plugin: 'GridPlot',
    titleKey: 'gridPercentStackedBar',
    dataKey: 'gridData',
    chart: {
      plugins: [
        {
          type: 'GridPlot',
          params: {
            StackedBar: {},
            CategoryAxis: {},
            StackedValueAxis: {},
            CategoryZoom: {},
            stackNormalize: true,
            valueScale: { scaleDomain: ['auto', 'auto'], scaleRange: [0, 1] },
          },
        },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
    },
  },
  {
    // #25 分組堆疊長條圖：stackGroups 指定哪些 series 堆在同一根
    id: 'grid-plot-grouped-stacked-bar',
    plugin: 'GridPlot',
    titleKey: 'gridGroupedStackedBar',
    dataKey: 'groupedStackData',
    chart: {
      plugins: [
        {
          type: 'GridPlot',
          params: {
            StackedBar: {},
            CategoryAxis: {},
            StackedValueAxis: {},
            CategoryZoom: {},
            stackGroups: [['North-Online', 'North-Retail'], ['South-Online', 'South-Retail']],
          },
        },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
    },
  },
  {
    // #26 人口金字塔：DivergingBar + mirrorSeries（男性往反方向繪製），數值軸以 0 對稱、刻度顯示絕對值
    id: 'grid-plot-population-pyramid',
    plugin: 'GridPlot',
    titleKey: 'gridPopulationPyramid',
    dataKey: 'populationData',
    chart: {
      plugins: [
        {
          type: 'GridPlot',
          params: {
            DivergingBar: {},
            CategoryAxis: {},
            ValueAxis: {},
            direction: 'left-right',
            mirrorSeries: ['Male'],
          },
        },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
    },
  },
  {
    // #27 堆疊區域圖：StackedArea 與 StackedBar 共用堆疊計算
    id: 'grid-plot-stacked-area',
    plugin: 'GridPlot',
    titleKey: 'gridStackedArea',
    dataKey: 'gridData',
    chart: {
      plugins: [
        {
          type: 'GridPlot',
          params: { StackedArea: {}, CategoryAxis: {}, StackedValueAxis: {}, CategoryGuide: {}, CategoryZoom: {} },
        },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
    },
  },
  {
    // #28 階梯折線圖：Line 的 lineCurve 使用 d3 的 curveStepAfter
    id: 'grid-plot-step-line',
    plugin: 'GridPlot',
    titleKey: 'gridStepLine',
    dataKey: 'gridData',
    chart: {
      plugins: [
        {
          type: 'GridPlot',
          params: {
            Line: { lineCurve: 'curveStepAfter' },
            Point: {},
            CategoryAxis: {},
            ValueAxis: {},
            CategoryGuide: {},
            CategoryZoom: {},
          },
        },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
    },
  },

  {
    id: 'grid-plot-value-label',
    plugin: 'GridPlot',
    titleKey: 'gridValueLabel',
    dataKey: 'weeklyOrders',
    chart: {
      plugins: [
        {
          type: 'GridPlot',
          params: {
            Bar: {},
            ValueLabel: { valueFormat: 'integer' },
            CategoryAxis: {},
            ValueAxis: {},
          },
        },
        { type: 'Tooltip' },
      ],
    },
  },
  {
    id: 'grid-plot-target-line',
    plugin: 'GridPlot',
    titleKey: 'gridTargetLine',
    dataKey: 'weeklyOrders',
    chart: {
      plugins: [
        {
          type: 'GridPlot',
          params: {
            Bar: {},
            ReferenceLine: { value: 90, label: 'Target 90' },
            CategoryAxis: {},
            ValueAxis: {},
          },
        },
        { type: 'Tooltip' }, { type: 'Legend' },
      ],
    },
  },
  {
    id: 'grid-plot-sparkline',
    plugin: 'GridPlot',
    titleKey: 'gridSparkline',
    dataKey: 'weeklyOrders',
    chart: {
      plugins: [
        {
          type: 'GridPlot',
          params: {
            styles: { padding: { top: 0, right: 0, bottom: 0, left: 0 } },
            categoryScale: { scalePadding: 0 },
            valueScale: { scaleDomain: ['min', 'max'], scaleRange: [0.05, 0.95] },
            Line: {},
          },
        },
        { type: 'Tooltip' },
      ],
    },
  },
  {
    id: 'grid-plot-slope',
    plugin: 'GridPlot',
    titleKey: 'gridSlope',
    dataKey: 'slopeData',
    chart: {
      plugins: [
        {
          type: 'GridPlot',
          params: {
            Line: {},
            Point: {},
            EndLabel: {},
            CategoryAxis: {},
            valueScale: { scaleDomain: [25, 70] },
            categoryScale: { scalePadding: 0.1 },
          },
        },
        { type: 'Tooltip' }, { type: 'Legend' },
      ],
    },
  },
  {
    id: 'grid-plot-burndown',
    plugin: 'GridPlot',
    titleKey: 'gridBurndown',
    dataKey: 'sprintData',
    chart: {
      encoding: { category: { from: 'date', type: 'time' }, value: { fold: [{ from: 'actual', name: 'Actual' }, { from: 'ideal', name: 'Ideal' }] } },
      plugins: [
        {
          type: 'GridPlot',
          params: {
            valueScale: { scaleDomain: [0, 40], scaleRange: [0, 0.92] },
            visibleFilter: (d: { series: string, value: number | null }) => d.series === 'Actual' && d.value != null,
            Line: {},
            Point: {},
            CategoryAxis: {},
            ValueAxis: {},
            CategoryZoom: {},
            ReferenceLine: { axis: 'category', category: '2026-03-07', label: 'Today' },
          },
        },
        {
          type: 'GridPlot',
          params: {
            valueScale: { scaleDomain: [0, 40], scaleRange: [0, 0.92] },
            visibleFilter: (d: { series: string }) => d.series === 'Ideal',
            Line: { lineDashArray: '6, 4' },
          },
        },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
    },
  },
  {
    id: 'grid-plot-bullet',
    plugin: 'GridPlot',
    titleKey: 'gridBullet',
    dataKey: 'goalData',
    chart: {
      encoding: { category: { from: 'item' }, value: { fold: [{ from: 'value', name: 'Value' }, { from: 'target', name: 'Target' }] } },
      plugins: [
        {
          type: 'GridPlot',
          params: {
            direction: 'left-right',
            valueScale: { scaleDomain: [0, 100], scaleRange: [0, 1] },
            visibleFilter: (d: { series: string }) => d.series === 'Value',
            Bar: { barWidth: 20 },
            ReferenceArea: { from: 70, to: 90 },
            CategoryAxis: {},
            ValueAxis: {},
          },
        },
        {
          type: 'GridPlot',
          params: {
            direction: 'left-right',
            valueScale: { scaleDomain: [0, 100], scaleRange: [0, 1] },
            visibleFilter: (d: { series: string }) => d.series === 'Target',
            ReferenceLine: { value: 'data', lineWidth: 3, lineDashArray: 'none' },
          },
        },
        { type: 'Tooltip' }, { type: 'Legend' },
      ],
    },
  },
  {
    // #31 瀑布圖
    id: 'grid-plot-waterfall', plugin: 'GridPlot', titleKey: 'gridWaterfall', dataKey: 'cashBridge',
    chart: { plugins: [
      { type: 'GridPlot', params: { WaterfallBar: { subtotalCategories: ['Closing'] }, CategoryAxis: {}, ValueAxis: {} } },
      { type: 'Tooltip' }, { type: 'Legend', params: { Legend: { items: [{ label: 'Increase', colorType: 'positive' }, { label: 'Decrease', colorType: 'negative' }, { label: 'Subtotal', colorType: 'data' }] } } },
    ] }
  },
  {
    // #32 柏拉圖
    id: 'grid-plot-pareto', plugin: 'GridPlot', titleKey: 'gridPareto', dataKey: 'defectCounts',
    chart: { encoding: { value: { fold: [{ from: 'value', name: 'Cases' }, { from: 'value', name: 'Cumulative' }] } }, plugins: [
      { type: 'GridPlot', params: { visibleFilter: (d: { series: string }) => d.series === 'Cases', Bar: {}, CategoryAxis: {}, ValueAxis: {} } },
      { type: 'GridPlot', params: { visibleFilter: (d: { series: string }) => d.series === 'Cumulative', Line: { accumulate: 'percent', lineWidth: 3 }, valueScale: { scaleDomain: [0, 1], scaleRange: [0, 1] }, ValueAxis: { opposite: true, tickFormat: 'percent', zeroLineVisible: false } } },
      { type: 'Tooltip' }, { type: 'Legend' },
    ] }
  },
  {
    // #33 棒棒糖圖
    id: 'grid-plot-lollipop', plugin: 'GridPlot', titleKey: 'gridLollipop', dataKey: 'defectCounts',
    chart: { plugins: [
      { type: 'GridPlot', params: { Lollipop: { radius: 6 }, direction: 'left-right', CategoryAxis: {}, ValueAxis: {} } },
      { type: 'Tooltip' },
    ] }
  },
  {
    // #48 啞鈴圖
    id: 'grid-plot-dumbbell', plugin: 'GridPlot', titleKey: 'gridDumbbell', dataKey: 'channelChange',
    chart: { plugins: [
      { type: 'GridPlot', params: { Dumbbell: { radius: 6 }, direction: 'left-right', CategoryAxis: {}, ValueAxis: {} } },
      { type: 'Tooltip' }, { type: 'Legend' },
    ] }
  },
  {
    // #50 百分比堆疊區域圖
    id: 'grid-plot-percent-area', plugin: 'GridPlot', titleKey: 'gridPercentArea', dataKey: 'trafficMix',
    chart: { plugins: [
      { type: 'GridPlot', params: { StackedArea: {}, stackNormalize: true, valueScale: { scaleRange: [0, 1] }, CategoryAxis: {}, StackedValueAxis: {} } },
      { type: 'Tooltip' }, { type: 'Legend' },
    ] }
  },
  {
    // #51 串流圖
    id: 'grid-plot-streamgraph', plugin: 'GridPlot', titleKey: 'gridStreamgraph', dataKey: 'trafficMix',
    chart: { plugins: [
      { type: 'GridPlot', params: { StackedArea: { lineCurve: 'curveBasis' }, stackOffset: 'wiggle', CategoryAxis: {} } },
      { type: 'Tooltip' }, { type: 'Legend' },
    ] }
  },
  {
    // #52 李克特量表雙向橫條圖
    id: 'grid-plot-likert', plugin: 'GridPlot', titleKey: 'gridLikert', dataKey: 'surveyScores',
    chart: { encoding: { color: { assign: { 'Strongly disagree': '#a63e42', Disagree: '#d97c69', Neutral: '#bcbdc1', Agree: '#68a5a0', 'Strongly agree': '#277a76' } } }, plugins: [
      { type: 'GridPlot', params: { StackedBar: {}, direction: 'left-right', mirrorSeries: ['Disagree', 'Strongly disagree'], stackCenterSeries: 'Neutral', CategoryAxis: {}, StackedValueAxis: {} } },
      { type: 'Tooltip' }, { type: 'Legend' },
    ] }
  },
  {
    // #96 馬賽克圖
    id: 'grid-plot-marimekko', plugin: 'GridPlot', titleKey: 'gridMarimekko', dataKey: 'channelRevenue',
    chart: { plugins: [
      { type: 'GridPlot', params: { Marimekko: { cellGap: 2 } } },
      { type: 'Tooltip' }, { type: 'Legend' },
    ] }
  },
  {
    id: 'grid-plot-continuous-time', plugin: 'GridPlot', titleKey: 'gridContinuousTime', dataKey: 'panelData',
    chart: {
      encoding: { category: { type: 'time' }, value: { from: 'volume' } },
      plugins: [
        { type: 'GridPlot', params: { categoryScale: { scaleType: 'time' }, Line: {}, Point: {},
          CategoryAxis: { ticks: 'auto' }, ValueAxis: {}, CategoryGuide: {}, CategoryZoom: {} } },
        { type: 'Tooltip' },
      ],
    },
  },

  // ---- PartitionPlot（series）----
  {
    id: 'partition-plot-pie',
    plugin: 'PartitionPlot',
    titleKey: 'partitionPie',
    dataKey: 'partitionData',
    chart: {
      plugins: [
        { type: 'PartitionPlot', params: { Pie: {}, PieLabel: {} } },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
    },
  },
  {
    id: 'partition-plot-grouped-pie',
    plugin: 'PartitionPlot',
    titleKey: 'partitionGroupedPie',
    dataKey: 'groupedPieData',
    chart: {
      plugins: [
        { type: 'PartitionPlot', params: { separateBy: 'series', Pie: {}, PieLabel: {} } },
        { type: 'Tooltip' }, { type: 'Legend' },
      ],
    },
  },
  {
    id: 'partition-plot-category-pie',
    plugin: 'PartitionPlot',
    titleKey: 'partitionCategoryPie',
    dataKey: 'categoryPieData',
    chart: {
      plugins: [
        { type: 'PartitionPlot', params: { separateBy: 'category', PanelLabel: {}, Pie: { outerRadius: 0.7, outerRadiusWhileHighlight: 0.75 }, PieLabel: { outerRadius: 0.7, outerRadiusWhileHighlight: 0.75 } } },
        { type: 'Tooltip' }, { type: 'Legend' },
      ],
    },
  },
  {
    id: 'partition-plot-rose',
    plugin: 'PartitionPlot',
    titleKey: 'partitionRose',
    dataKey: 'partitionData',
    chart: {
      plugins: [
        { type: 'PartitionPlot', params: { Rose: {}, RoseLabel: {} } },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
    },
  },
  {
    // 甜甜圈圖：與圓餅圖相同，Pie 的 innerRadius 大於 0 即為環圈，中央以 CenterText 顯示 hover 的數值
    id: 'partition-plot-donut',
    plugin: 'PartitionPlot',
    titleKey: 'partitionDonut',
    dataKey: 'partitionData',
    chart: {
      plugins: [
        { type: 'PartitionPlot', params: { Pie: { innerRadius: 0.5 }, PieLabel: {}, CenterText: {} } },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
    },
  },
  {
    id: 'partition-plot-nested-donut',
    plugin: 'PartitionPlot',
    titleKey: 'partitionNestedDonut',
    dataKey: 'ringData',
    chart: {
      plugins: [
        { type: 'PartitionPlot', params: { datasetIndex: 0, Pie: { innerRadius: 0.64, outerRadius: 0.88, outerRadiusWhileHighlight: 0.9 }, PieLabel: { outerRadius: 0.88, outerRadiusWhileHighlight: 0.9, labelCentroidFactor: 1.7 } } },
        { type: 'PartitionPlot', params: { datasetIndex: 1, Pie: { innerRadius: 0.28, outerRadius: 0.6, outerRadiusWhileHighlight: 0.62 }, PieLabel: { outerRadius: 0.6, outerRadiusWhileHighlight: 0.62, labelCentroidFactor: 1.4 } } },
        { type: 'Tooltip' }, { type: 'Legend' },
      ],
    },
  },
  {
    id: 'partition-plot-half-donut',
    plugin: 'PartitionPlot',
    titleKey: 'partitionHalfDonut',
    dataKey: 'partitionData',
    chart: {
      plugins: [
        { type: 'PartitionPlot', params: { Pie: { innerRadius: 0.55, startAngle: -Math.PI / 2, endAngle: Math.PI / 2 }, PieLabel: { startAngle: -Math.PI / 2, endAngle: Math.PI / 2 } } },
        { type: 'Tooltip' }, { type: 'Legend' },
      ],
    },
  },
  {
    id: 'partition-plot-gauge',
    plugin: 'PartitionPlot',
    titleKey: 'partitionGauge',
    dataKey: 'gaugeData',
    chart: {
      plugins: [
        { type: 'PartitionPlot', params: { Pie: { innerRadius: 0.7, startAngle: -Math.PI / 2, endAngle: Math.PI / 2 }, PieLabel: { startAngle: -Math.PI / 2, endAngle: Math.PI / 2 }, GaugeNeedle: { value: 72, radius: 0.82 }, CenterText: { renderFn: () => '72', textAttrs: [{ transform: 'translate(0, 40)' }] } } },
        { type: 'Tooltip' }, { type: 'Legend' },
      ],
    },
  },
  {
    id: 'partition-plot-progress-ring',
    plugin: 'PartitionPlot',
    titleKey: 'partitionProgressRing',
    dataKey: 'progressData',
    chart: {
      plugins: [
        { type: 'PartitionPlot', params: { ProgressRing: { targetValue: 100 } } },
        { type: 'Tooltip' },
      ],
    },
  },
  {
    // #82 水球圖：LiquidFill 的水位為數值 / targetValue
    id: 'partition-plot-liquid-fill',
    plugin: 'PartitionPlot',
    titleKey: 'partitionLiquidFill',
    dataKey: 'progressData',
    chart: {
      plugins: [
        { type: 'PartitionPlot', params: { LiquidFill: { targetValue: 100 } } },
        { type: 'Tooltip' },
      ],
    },
  },
  {
    id: 'partition-plot-bubble',
    plugin: 'PartitionPlot',
    titleKey: 'partitionBubble',
    dataKey: 'partitionData',
    chart: {
      plugins: [
        { type: 'PartitionPlot', params: { Bubble: {} } },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
    },
  },
  {
    // #72 分群泡泡圖：Bubble 的 groupBy 依 series 分群（在遊樂場把 groupBy 改為 'none' 可看到重新排列的動畫）
    id: 'partition-plot-grouped-bubble',
    plugin: 'PartitionPlot',
    titleKey: 'partitionGroupedBubble',
    dataKey: 'bubbleGroupData',
    chart: {
      plugins: [
        // 英文名稱只在空白處斷行（wordBreakAll: false）
        { type: 'PartitionPlot', params: { Bubble: { groupBy: 'series', bubbleLabel: { wordBreakAll: false } } } },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
    },
  },
  {
    id: 'partition-plot-ranked-bubble',
    plugin: 'PartitionPlot',
    titleKey: 'partitionRankBubble',
    dataKey: 'bubbleGroupData',
    chart: {
      plugins: [
        { type: 'PartitionPlot', params: { Bubble: { groupBy: 'datum', groupLayout: 'grid', gridColumns: 5, bubbleLabel: { wordBreakAll: false } } } },
        { type: 'Tooltip' }, { type: 'Legend' },
      ],
    },
  },
  {
    id: 'partition-plot-grouped-ranked-bubble',
    plugin: 'PartitionPlot',
    titleKey: 'partitionGroupedRankBubble',
    dataKey: 'bubbleGroupData',
    chart: {
      plugins: [
        { type: 'PartitionPlot', params: { Bubble: { groupBy: 'series', groupLayout: 'grid', gridRows: 1, gridColumns: 'auto', bubbleLabel: { wordBreakAll: false } } } },
        { type: 'Tooltip' }, { type: 'Legend' },
      ],
    },
  },
  {
    // #89 泡泡標籤雲：Bubble 的 labelOnly 只顯示文字，以力導向排列、不重疊；依 category 上色讓每個關鍵字不同色
    id: 'partition-plot-tag-cloud',
    plugin: 'PartitionPlot',
    titleKey: 'partitionTagCloud',
    dataKey: 'tagCloudData',
    chart: {
      plugins: [
        { type: 'PartitionPlot', params: { Bubble: { labelOnly: true } } },
        { type: 'Tooltip' }, { type: 'Legend' },
      ],
      encoding: { color: { by: 'category' } },
    },
  },
  {
    id: 'partition-plot-waffle',
    plugin: 'PartitionPlot',
    titleKey: 'partitionWaffle',
    dataKey: 'categoryPieData',
    chart: {
      plugins: [
        { type: 'PartitionPlot', params: { PanelLabel: {}, Waffle: { gridColumns: 10, gridRows: 10, valueMode: 'percentage', fillDirection: 'horizontal' } } },
        { type: 'Tooltip' }, { type: 'Legend' },
      ],
    },
  },
  {
    id: 'partition-plot-grouped-waffle',
    plugin: 'PartitionPlot',
    titleKey: 'partitionGroupedWaffle',
    dataKey: 'categoryPieData',
    chart: {
      encoding: { color: { by: 'category' } },
      plugins: [
        { type: 'PartitionPlot', params: { separateBy: 'series', PanelLabel: {}, Waffle: { fillDirection: 'vertical' } } },
        { type: 'Tooltip' }, { type: 'Legend' },
      ],
    },
  },
  {
    id: 'partition-plot-pictogram',
    plugin: 'PartitionPlot',
    titleKey: 'partitionPictogram',
    dataKey: 'categoryPieData',
    chart: {
      plugins: [
        { type: 'PartitionPlot', params: { PanelLabel: {}, Waffle: { iconPath: personIconPath } } },
        { type: 'Tooltip' }, { type: 'Legend' },
      ],
    },
  },
  {
    id: 'partition-plot-funnel',
    plugin: 'PartitionPlot',
    titleKey: 'partitionFunnel',
    dataKey: 'funnelData',
    chart: {
      plugins: [
        { type: 'PartitionPlot', params: { Funnel: {} } },
        { type: 'Tooltip' }, { type: 'Legend' },
      ],
    },
  },

  // ---- ScatterPlot（multivariate）----
  {
    id: 'scatter-plot-scatter',
    plugin: 'ScatterPlot',
    titleKey: 'scatterPoint',
    dataKey: 'scatterData',
    chart: {
      plugins: [
        { type: 'ScatterPlot', params: { PanelLabel: {}, Point: {}, XYAxes: {}, XYGuide: {}, XZoom: {} } },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
    },
  },
  {
    id: 'scatter-plot-bubble',
    plugin: 'ScatterPlot',
    titleKey: 'scatterBubble',
    dataKey: 'scatterData',
    chart: {
      plugins: [
        { type: 'ScatterPlot', params: { Bubble: {}, XYAxes: { xAxis: { title: 'Unit price (USD)' }, yAxis: { title: 'Monthly sales (units)' } }, XYGuide: {}, XZoom: {} } },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
    },
  },
  {
    id: 'scatter-plot-quadrant',
    plugin: 'ScatterPlot',
    titleKey: 'scatterQuadrant',
    dataKey: 'scatterData',
    chart: {
      plugins: [
        { type: 'ScatterPlot', params: { Point: {}, QuadrantGuide: {}, PointLabel: {}, XYAxes: {}, XZoom: {} } },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
    },
  },
  {
    id: 'scatter-plot-trend-line',
    plugin: 'ScatterPlot',
    titleKey: 'scatterTrendLine',
    dataKey: 'scatterData',
    chart: {
      plugins: [
        { type: 'ScatterPlot', params: { Point: {}, TrendLine: {}, XYAxes: {}, XZoom: {} } },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
    },
  },
  {
    id: 'scatter-plot-point-label',
    plugin: 'ScatterPlot',
    titleKey: 'scatterPointLabel',
    dataKey: 'scatterData',
    chart: {
      plugins: [
        { type: 'ScatterPlot', params: { Point: {}, PointLabel: {}, XYAxes: {}, XZoom: {} } },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
    },
  },

  {
    id: 'scatter-plot-hexbin',
    plugin: 'ScatterPlot',
    titleKey: 'scatterHexbin',
    dataKey: 'densityData',
    chart: {
      plugins: [
        { type: 'ScatterPlotWithHexbin', params: { Hexbin: { radius: 12 }, XYAxes: { xAxis: { title: 'X measurement' }, yAxis: { title: 'Y measurement', titlePosition: 'center' } }, XZoom: {} } },
        { type: 'Tooltip' }, { type: 'Legend' },
      ],
    },
  },

  {
    id: 'scatter-plot-frame-player',
    plugin: 'ScatterPlot',
    titleKey: 'scatterFramePlayer',
    dataKey: 'regionalHistory',
    chart: {
      encoding: regionalEncoding,
      plugins: [
        { type: 'ScatterPlot', params: { frameDimension: 'year', autoplay: true, loop: true, FramePlayer: {}, Bubble: {}, XYAxes: {} } },
        { type: 'Tooltip' }, { type: 'Legend' },
      ],
    },
  },
  {
    id: 'scatter-plot-density-contour',
    plugin: 'ScatterPlot',
    titleKey: 'scatterDensityContour',
    dataKey: 'densityData',
    chart: {
      encoding: { multivariate: [{ from: 'x', name: 'x' }, { from: 'y', name: 'y' }] },
      plugins: [
        { type: 'ScatterPlot', params: { DensityContour: {}, Point: { radius: 2 }, XYAxes: {}, XZoom: {} } },
        { type: 'Tooltip' }, { type: 'Legend' },
      ],
    },
  },
  {
    id: 'scatter-plot-connected-line',
    plugin: 'ScatterPlot',
    titleKey: 'scatterConnectedLine',
    dataKey: 'regionalHistory',
    chart: {
      encoding: regionalEncoding,
      plugins: [
        { type: 'ScatterPlot', params: { ConnectedLine: { orderDimension: 'year' }, Point: {}, XYAxes: {}, XZoom: {} } },
        { type: 'Tooltip' }, { type: 'Legend' },
      ],
    },
  },

  // ---- NetworkPlot（graph）----
  {
    id: 'network-plot-force',
    plugin: 'NetworkPlot',
    titleKey: 'networkForce',
    dataKey: 'networkData',
    chart: {
      plugins: [{ type: 'NetworkPlot', params: { ForceDirected: {} } }, { type: 'Tooltip' }, { type: 'Legend' }],
    },
  },
  {
    id: 'network-plot-bubble',
    plugin: 'NetworkPlot',
    titleKey: 'networkBubble',
    dataKey: 'networkData',
    chart: {
      plugins: [{ type: 'NetworkPlot', params: { ForceDirectedBubble: {} } }, { type: 'Tooltip' }, { type: 'Legend' }],
    },
  },
  {
    id: 'network-plot-chord',
    plugin: 'NetworkPlot',
    titleKey: 'networkChord',
    dataKey: 'networkData',
    chart: {
      plugins: [{ type: 'NetworkPlot', params: { Chord: { outerRadius: 0.62, innerRadius: 0.56 } } }, { type: 'Tooltip' }, { type: 'Legend' }],
    },
  },
  {
    id: 'network-plot-radial',
    plugin: 'NetworkPlot',
    titleKey: 'networkRadial',
    dataKey: 'networkData',
    chart: {
      plugins: [{ type: 'NetworkPlot', params: { ForceDirected: { layout: 'radial' } } }, { type: 'Tooltip' }, { type: 'Legend' }],
    },
  },
  {
    id: 'network-plot-ego',
    plugin: 'NetworkPlot',
    titleKey: 'networkEgo',
    dataKey: 'networkData',
    chart: {
      plugins: [{ type: 'NetworkPlot', params: { ForceDirectedBubble: { focusNode: 'gateway' } } }, { type: 'Tooltip' }, { type: 'Legend' }],
    },
  },
  {
    id: 'network-plot-circular',
    plugin: 'NetworkPlot',
    titleKey: 'networkCircular',
    dataKey: 'networkData',
    chart: {
      plugins: [{ type: 'NetworkPlot', params: { ForceDirected: { layout: 'circular' } } }, { type: 'Tooltip' }, { type: 'Legend' }],
    },
  },
  {
    id: 'network-plot-arc-diagram',
    plugin: 'NetworkPlot',
    titleKey: 'networkArcDiagram',
    dataKey: 'networkData',
    chart: {
      plugins: [{ type: 'NetworkPlot', params: { ArcDiagram: {} } }, { type: 'Tooltip' }, { type: 'Legend' }],
    },
  },

  // ---- HierarchyPlot（tree）----
  {
    id: 'hierarchy-plot-treemap',
    plugin: 'HierarchyPlot',
    titleKey: 'hierarchyTreemap',
    dataKey: 'treeData',
    chart: {
      plugins: [{ type: 'HierarchyPlot', params: { Treemap: {} } }, { type: 'Tooltip' }, { type: 'Legend' }],
    },
  },
  {
    id: 'hierarchy-plot-sunburst',
    plugin: 'HierarchyPlot',
    titleKey: 'hierarchySunburst',
    dataKey: 'treeData',
    chart: {
      plugins: [{ type: 'HierarchyPlot', params: { Sunburst: {} } }, { type: 'Tooltip' }, { type: 'Legend' }],
    },
  },
  {
    id: 'hierarchy-plot-icicle',
    plugin: 'HierarchyPlot',
    titleKey: 'hierarchyIcicle',
    dataKey: 'treeData',
    chart: {
      plugins: [{ type: 'HierarchyPlot', params: { Icicle: {} } }, { type: 'Tooltip' }, { type: 'Legend' }],
    },
  },
  {
    id: 'hierarchy-plot-tree',
    plugin: 'HierarchyPlot',
    titleKey: 'hierarchyTree',
    dataKey: 'treeData',
    chart: {
      plugins: [{ type: 'HierarchyPlot', params: { Tree: {} } }, { type: 'Tooltip' }, { type: 'Legend' }],
    },
  },
  {
    id: 'hierarchy-plot-radial-tree',
    plugin: 'HierarchyPlot',
    titleKey: 'hierarchyRadialTree',
    dataKey: 'treeData',
    chart: {
      plugins: [{ type: 'HierarchyPlot', params: { Tree: { layout: 'radial' } } }, { type: 'Tooltip' }, { type: 'Legend' }],
    },
  },
  {
    id: 'hierarchy-plot-treemap-drilldown',
    plugin: 'HierarchyPlot',
    titleKey: 'hierarchyTreemapDrilldown',
    dataKey: 'treeData',
    chart: {
      plugins: [{ type: 'HierarchyPlot', params: { Treemap: { drilldown: true } } }, { type: 'Tooltip' }, { type: 'Legend' }],
    },
  },
  {
    id: 'hierarchy-plot-circle-pack',
    plugin: 'HierarchyPlot',
    titleKey: 'hierarchyCirclePack',
    dataKey: 'treeData',
    chart: {
      plugins: [{ type: 'HierarchyPlot', params: { CirclePack: { zoomable: false } } }, { type: 'Tooltip' }, { type: 'Legend' }],
    },
  },
  {
    id: 'hierarchy-plot-circle-pack-zoomable',
    plugin: 'HierarchyPlot',
    titleKey: 'hierarchyCirclePackZoomable',
    dataKey: 'treeData',
    chart: {
      plugins: [{ type: 'HierarchyPlot', params: { CirclePack: {} } }, { type: 'Tooltip' }, { type: 'Legend' }],
    },
  },
  {
    // #77 力導向樹：點擊有子節點的節點收合或展開；expandDepth 改為 1 可讓產品線一開始收合
    id: 'hierarchy-plot-force-tree',
    plugin: 'HierarchyPlot',
    titleKey: 'hierarchyForceTree',
    dataKey: 'treeData',
    chart: {
      plugins: [{ type: 'HierarchyPlot', params: { ForceTree: { expandDepth: 'all' } } }, { type: 'Tooltip' }, { type: 'Legend' }],
    },
  },

  // ---- RacingPlot（grid，category = 時間幀）----
  {
    id: 'racing-plot-bar',
    plugin: 'RacingPlot',
    titleKey: 'racingBar',
    dataKey: 'racingData',
    chart: {
      plugins: [
        {
          type: 'RacingPlot',
          params: {
            RacingBar: { barRadius: 4 },
            ValueLabel: {},
            SeriesLabel: { title: 'Language' },
            FrameLabel: {},
            ValueAxis: { title: 'Popularity index' },
            autoplay: true,
            loop: true,
            frameInterval: 600,
          },
        },
        { type: 'Tooltip' }, { type: 'Legend' },
      ],
    },
  },
  {
    // #80 競賽泡泡圖：每個 series 一個泡泡，逐幀變大並以力導向重新聚集
    id: 'racing-plot-bubble',
    plugin: 'RacingPlot',
    titleKey: 'racingBubble',
    dataKey: 'racingData',
    chart: {
      plugins: [
        {
          type: 'RacingPlot',
          params: {
            RacingBubble: {},
            FrameLabel: {},
            autoplay: true,
            loop: true,
            frameInterval: 600,
          },
        },
        { type: 'Tooltip' }, { type: 'Legend' },
      ],
    },
  },

  {
    id: 'racing-plot-line',
    plugin: 'RacingPlot',
    titleKey: 'racingLine',
    dataKey: 'racingData',
    chart: {
      plugins: [
        { type: 'RacingPlot', params: { RacingLine: {}, RacingAxes: { xAxis: { title: 'Quarter' }, yAxis: { title: 'Popularity index' } }, FrameLabel: {}, loop: true, frameInterval: 600 } },
        { type: 'Tooltip' }, { type: 'Legend' },
      ],
    },
  },

  // ---- RankPlot（grid）----
  {
    id: 'ranked-plot-bubble',
    plugin: 'RankPlot',
    titleKey: 'rankBubble',
    dataKey: 'rankedData',
    chart: {
      // 明確指定 Layer，確保圖軸顯示（與其他範例一致）
      plugins: [
        {
          type: 'RankPlot',
          params: {
            RankBubble: {},
            RankAxis: { title: 'Destination rank', gridLineVisible: true },
            CategoryAxis: { title: 'Month' },
            CategoryZoom: {},
          },
        },
        { type: 'Tooltip' }, { type: 'Legend' },
      ],
    },
  },

  {
    id: 'range-plot-bar',
    plugin: 'RangePlot',
    titleKey: 'rangeBar',
    dataKey: 'rangeData',
    chart: {
      plugins: [
        {
          type: 'RangePlot',
          params: {
            PanelLabel: {},
            RangeBar: { rangeDimensions: ['low', 'high'], barRadius: true },
            CategoryAxis: { title: 'Month' },
            ValueAxis: { title: 'Temperature (°C)' },
            CategoryGuide: {},
            CategoryZoom: {},
          },
        },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
      encoding: {
        category: { type: 'time' },
        multivariate: [
          { from: 'low', name: 'low' },
          { from: 'high', name: 'high' },
        ],
      },
    },
  },
  {
    // 多面板：百分比留白把 RangePlot（價格範圍）與 GridPlot（成交量）排成上下兩塊，
    // categoryLink 預設 'auto'：兩者共用類別軸（縮放、輔助線、繪圖區對齊）；在任一面板滾輪都能縮放
    id: 'range-plot-linked-panels',
    plugin: 'RangePlot',
    titleKey: 'rangeLinkedPanels',
    dataKey: 'panelData',
    chart: {
      plugins: [
        {
          type: 'RangePlot',
          params: {
            styles: { padding: { top: 20, right: 20, bottom: '36%', left: 20 } },
            RangeBar: { rangeDimensions: ['low', 'high'] },
            ValueAxis: {},
            CategoryGuide: {},
            CategoryZoom: {},
          },
        },
        {
          type: 'GridPlot',
          params: {
            styles: { padding: { top: '68%', right: 20, bottom: 20, left: 20 } },
            Bar: {},
            CategoryAxis: { ticks: 'auto' },
            ValueAxis: {},
            CategoryGuide: {},
          },
        },
        { type: 'Tooltip' }, { type: 'Legend' },
      ],
      encoding: {
        category: { type: 'time' },
        multivariate: [
          { from: 'low', name: 'low' },
          { from: 'high', name: 'high' },
        ],
        value: { fold: [{ from: 'volume', name: 'Volume' }] },
      },
    },
  },
  {
    id: 'word-cloud-plot-words',
    plugin: 'WordCloudPlot',
    titleKey: 'wordCloud',
    dataKey: 'wordCloudData',
    chart: {
      plugins: [
        { type: 'WordCloudPlot', params: { Words: { rotationAngles: [0, 0, 0, 90] } } },
        { type: 'Tooltip' }, { type: 'Legend' },
      ],
    },
  },
  // ---- FlowPlot（@orbcharts/plugin-flow，graph，T-EX-FLOW）----
  {
    id: 'flow-plot-sankey',
    plugin: 'FlowPlot',
    titleKey: 'flowSankey',
    dataKey: 'networkData',
    chart: {
      plugins: [
        { type: 'FlowPlot', params: { Sankey: {} } },
        { type: 'Tooltip' }, { type: 'Legend' },
      ],
    },
  },
  {
    id: 'range-plot-candlestick',
    plugin: 'RangePlot',
    titleKey: 'rangeCandlestick',
    dataKey: 'stockData',
    chart: {
      encoding: stockEncoding,
      plugins: [
        { type: 'RangePlot', params: { Candlestick: {}, CategoryAxis: { ticks: 'auto' }, ValueAxis: {}, CategoryGuide: {}, CategoryZoom: {} } },
        { type: 'Tooltip' }, { type: 'Legend', params: { Legend: { items: [{ label: 'Up', colorType: 'positive' }, { label: 'Down', colorType: 'negative' }, { label: 'Flat', colorType: 'primary' }] } } },
      ],
    },
  },
  {
    id: 'flow-plot-alluvial',
    plugin: 'FlowPlot',
    titleKey: 'flowAlluvial',
    dataKey: 'networkData',
    chart: {
      plugins: [
        { type: 'FlowPlot', params: { Alluvial: {} } },
        { type: 'Tooltip' }, { type: 'Legend' },
      ],
    },
  },
  {
    id: 'range-plot-candlestick-volume',
    plugin: 'RangePlot',
    titleKey: 'rangeCandlestickVolume',
    dataKey: 'stockData',
    chart: {
      encoding: { ...stockEncoding, value: { fold: [{ from: 'volume', name: 'Volume' }] } },
      plugins: [
        { type: 'RangePlot', params: {
          styles: { padding: { top: 20, right: 20, bottom: '36%', left: 20 } },
          Candlestick: {}, ValueAxis: {}, CategoryGuide: {}, CategoryZoom: {},
        } },
        { type: 'GridPlot', params: {
          styles: { padding: { top: '68%', right: 20, bottom: 20, left: 20 } },
          Bar: {}, CategoryAxis: { ticks: 'auto' }, ValueAxis: {}, CategoryGuide: {},
        } },
        { type: 'Tooltip' }, { type: 'Legend', params: { Legend: { items: [{ label: 'Up', colorType: 'positive' }, { label: 'Down', colorType: 'negative' }, { label: 'Flat', colorType: 'primary' }, { label: 'Volume', colorType: 'data' }] } } },
      ],
    },
  },
  {
    id: 'range-plot-area',
    plugin: 'RangePlot',
    titleKey: 'rangeArea',
    dataKey: 'temperatureData',
    chart: {
      encoding: {
        category: { type: 'time' },
        multivariate: [{ from: 'low', name: 'low' }, { from: 'high', name: 'high' }],
        value: { fold: [{ from: 'mean', name: 'Mean' }] },
      },
      plugins: [
        { type: 'RangePlot', params: {
          RangeArea: { rangeDimensions: ['low', 'high'] }, valueScale: temperatureScale,
          CategoryAxis: { ticks: 'auto' }, ValueAxis: {}, CategoryGuide: {}, CategoryZoom: {},
        } },
        { type: 'GridPlot', params: { Line: {}, valueScale: temperatureScale } },
        { type: 'Tooltip' }, { type: 'Legend' },
      ],
    },
  },
  // ---- RankPlot 凹凸圖（T-RANK-1）----
  {
    id: 'ranked-plot-bump',
    plugin: 'RankPlot',
    titleKey: 'rankedBubbleBump',
    dataKey: 'rankedData',
    chart: {
      plugins: [
        {
          type: 'RankPlot',
          params: {
            styles: { highlightTarget: 'series' },
            RankLine: {},
            RankBubble: { sizeFactor: 0.65, opacityRange: [1, 1] },
            RankAxis: {},
            CategoryAxis: {},
            CategoryGuide: {},
            CategoryZoom: {},
          },
        },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
    },
  },
  {
    id: 'ranked-plot-bump-point',
    plugin: 'RankPlot',
    titleKey: 'rankedBump',
    dataKey: 'rankedData',
    chart: {
      plugins: [
        {
          type: 'RankPlot',
          params: {
            styles: { highlightTarget: 'series' },
            RankLine: {},
            RankPoint: {},
            RankAxis: {},
            CategoryAxis: {},
            CategoryGuide: {},
            CategoryZoom: {},
          },
        },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
    },
  },
  {
    id: 'matrix-plot-heatmap',
    plugin: 'MatrixPlot',
    titleKey: 'matrixHeatmap',
    dataKey: 'gridData',
    chart: {
      encoding: { color: { by: 'value' } },
      plugins: [
        { type: 'MatrixPlot', params: { HeatCell: {}, SeriesAxis: { title: 'Sales channel' }, CategoryAxis: { title: 'Quarter' } } },
        { type: 'Tooltip' }, { type: 'Legend' },
      ],
    },
  },
  {
    id: 'matrix-plot-punch-card',
    plugin: 'MatrixPlot',
    titleKey: 'matrixPunchCard',
    dataKey: 'punchCardData',
    chart: {
      encoding: { color: { by: 'value' } },
      plugins: [
        { type: 'MatrixPlot', params: { MatrixBubble: {}, SeriesAxis: {}, CategoryAxis: {} } },
        { type: 'Tooltip' }, { type: 'Legend' },
      ],
    },
  },
  {
    id: 'matrix-plot-calendar',
    plugin: 'MatrixPlot',
    titleKey: 'matrixCalendar',
    dataKey: 'calendarData',
    chart: {
      encoding: { color: { by: 'value' }, category: { type: 'time' } },
      plugins: [
        { type: 'MatrixPlot', params: { layout: 'calendar', HeatCell: {}, SeriesAxis: {}, CategoryAxis: {} } },
        { type: 'Tooltip' }, { type: 'Legend' },
      ],
    },
  },
  {
    id: 'matrix-plot-adjacency',
    plugin: 'MatrixPlot',
    titleKey: 'matrixAdjacency',
    dataFormat: 'graph',
    dataKey: 'networkData',
    chart: {
      encoding: { color: { by: 'value', domain: [0, 80] } },
      plugins: [
        { type: 'MatrixPlot', params: { layout: 'adjacency', HeatCell: {}, SeriesAxis: {}, CategoryAxis: {} } },
        { type: 'Tooltip' }, { type: 'Legend' },
      ],
    },
  },
  {
    id: 'distribution-plot-histogram',
    plugin: 'DistributionPlot',
    titleKey: 'distributionHistogram',
    dataKey: 'distributionData',
    chart: {
      encoding: { multivariate: [{ from: 'seconds', name: 'Seconds' }] },
      plugins: [
        { type: 'DistributionPlot', params: { Histogram: {}, ValueAxis: { title: 'Inspection time (s)' } } },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
    },
  },
  {
    id: 'distribution-plot-box-plot',
    plugin: 'DistributionPlot',
    titleKey: 'distributionBoxPlot',
    dataKey: 'distributionData',
    chart: {
      encoding: { multivariate: [{ from: 'seconds', name: 'Seconds' }] },
      plugins: [
        { type: 'DistributionPlot', params: { BoxPlot: {}, ValueAxis: {} } },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
    },
  },
  {
    id: 'distribution-plot-strip',
    plugin: 'DistributionPlot',
    titleKey: 'distributionStrip',
    dataKey: 'distributionData',
    chart: {
      encoding: { multivariate: [{ from: 'seconds', name: 'Seconds' }] },
      plugins: [
        { type: 'DistributionPlot', params: { Strip: {}, ValueAxis: {} } },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
    },
  },
  // ---- SetPlot（@orbcharts/plugin-set，series，T-EX-SET）----
  {
    id: 'set-plot-venn',
    plugin: 'SetPlot',
    titleKey: 'setVenn',
    dataKey: 'setData',
    chart: {
      plugins: [
        { type: 'SetPlot', params: { Venn: {} } },
        { type: 'Tooltip' }, { type: 'Legend' },
      ],
    },
  },
  // ---- DistributionPlot 進階分布與力導向蜂群（T-ORB-DIST）----
  {
    id: 'distribution-plot-swarm-bubble',
    plugin: 'DistributionPlot',
    titleKey: 'distributionSwarmBubble',
    dataKey: 'distributionData',
    chart: {
      encoding: { multivariate: [{ from: 'seconds', name: 'Seconds' }] },
      plugins: [
        { type: 'DistributionPlot', params: { SwarmBubble: {}, ValueAxis: {} } },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
    },
  },
  // ---- OrbitPlot（series，T-ORB-ORBIT）----
  {
    // #78 軌道泡泡圖：每個 series 一個同心軌道（radiusBy: 'series'）
    id: 'orbit-plot-orbit-bubble',
    plugin: 'OrbitPlot',
    titleKey: 'orbitBubble',
    dataKey: 'orbitData',
    chart: {
      plugins: [
        { type: 'OrbitPlot', params: { OrbitRing: {}, OrbitBubble: {}, radiusBy: 'series' } },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
    },
  },
  {
    id: 'distribution-plot-beeswarm',
    plugin: 'DistributionPlot',
    titleKey: 'distributionBeeswarm',
    dataKey: 'distributionData',
    chart: {
      encoding: { multivariate: [{ from: 'seconds', name: 'Seconds' }] },
      plugins: [
        { type: 'DistributionPlot', params: { Beeswarm: {}, ValueAxis: {} } },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
    },
  },
  // ---- PolarPlot（grid，T-POLAR-1）----
  {
    id: 'polar-plot-radar',
    plugin: 'PolarPlot',
    titleKey: 'polarRadar',
    dataKey: 'gridData',
    chart: {
      plugins: [
        { type: 'PolarPlot', params: { Radar: {}, PolarAxis: { title: 'Revenue (USD thousands)' } } },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
    },
  },
  {
    id: 'distribution-plot-violin',
    plugin: 'DistributionPlot',
    titleKey: 'distributionViolin',
    dataKey: 'distributionData',
    chart: {
      encoding: { multivariate: [{ from: 'seconds', name: 'Seconds' }] },
      plugins: [
        { type: 'DistributionPlot', params: { Violin: {}, BoxPlot: {}, ValueAxis: {} } },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
    },
  },
  {
    // #79 中心輻射泡泡圖：數值越大越靠近中心（radiusBy: 'value'），軌道標示數值
    id: 'orbit-plot-radial-bubble',
    plugin: 'OrbitPlot',
    titleKey: 'orbitRadialBubble',
    dataKey: 'radialData',
    chart: {
      plugins: [
        { type: 'OrbitPlot', params: { OrbitRing: {}, OrbitBubble: {}, radiusBy: 'value' } },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
    },
  },
  {
    id: 'distribution-plot-ridgeline',
    plugin: 'DistributionPlot',
    titleKey: 'distributionRidgeline',
    dataKey: 'distributionData',
    chart: {
      encoding: { multivariate: [{ from: 'seconds', name: 'Seconds' }] },
      plugins: [
        { type: 'DistributionPlot', params: { Ridgeline: {}, ValueAxis: {} } },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
    },
  },
  {
    id: 'polar-plot-radial-bar',
    plugin: 'PolarPlot',
    titleKey: 'polarRadialBar',
    dataKey: 'gridData',
    chart: {
      plugins: [
        { type: 'PolarPlot', params: { RadialBar: {}, PolarAxis: {} } },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
    },
  },
  {
    id: 'polar-plot-radial-stacked-bar',
    plugin: 'PolarPlot',
    titleKey: 'polarRadialStackedBar',
    dataKey: 'gridData',
    chart: {
      plugins: [
        { type: 'PolarPlot', params: { RadialStackedBar: {}, PolarAxis: {} } },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
    },
  },
  // ---- NetworkPlot 群組外框力導向（T-ORB-NET）----
  {
    id: 'network-plot-group-hull',
    plugin: 'NetworkPlot',
    titleKey: 'networkGroupHull',
    dataKey: 'networkData',
    chart: {
      plugins: [
        { type: 'NetworkPlot', params: { ForceDirectedBubble: {}, GroupHull: {} } },
        { type: 'Tooltip' },
        { type: 'Legend' },
      ],
    },
  },
  {
    id: 'timeline-plot-gantt', plugin: 'TimelinePlot', titleKey: 'timelineGantt', dataKey: 'timelineData',
    chart: {
      encoding: timelineEncoding,
      plugins: [
        { type: 'TimelinePlot', params: { TaskBar: { intervalDimensions: ['start', 'end'] }, TimeAxis: { title: 'Project date' }, ReferenceLine: { label: 'Today' } } },
        { type: 'Tooltip' }, { type: 'Legend' },
      ],
    },
  },
  {
    id: 'timeline-plot-milestones', plugin: 'TimelinePlot', titleKey: 'timelineMilestones', dataKey: 'timelineData',
    chart: {
      encoding: timelineEncoding,
      plugins: [
        { type: 'TimelinePlot', params: { Milestone: { timeDimension: 'end' }, TimeAxis: { gridLineVisible: true, gridLineDashArray: '3 3' } } },
        { type: 'Tooltip' }, { type: 'Legend' },
      ],
    },
  },
  {
    id: 'timeline-plot-time-bubble', plugin: 'TimelinePlot', titleKey: 'timelineTimeBubble', dataKey: 'releaseEvents',
    chart: {
      encoding: { multivariate: [
        { from: 'date', name: 'date', type: 'time' }, { from: 'users', name: 'users' },
      ] },
      plugins: [
        { type: 'TimelinePlot', params: { TimeBubble: { radiusRange: [6, 24] }, TimeAxis: {} } },
        { type: 'Tooltip' }, { type: 'Legend' },
      ],
    },
  },
]

/** 以 id 取得範例（找不到回傳 undefined） */
export function getExampleById(id: string): ExampleSpec | undefined {
  return exampleRegistry.find((spec) => spec.id === id)
}

/** 預設範例（遊樂場無 URL 參數時使用） */
export const defaultExample = exampleRegistry[0]

/** 依 Plugin 分組（展示頁 section 與切換選單用），保持 registry 順序 */
export function groupExamplesByPlugin() {
  const groups: { plugin: ChartPluginKey; examples: ExampleSpec[] }[] = []
  for (const spec of exampleRegistry) {
    const group = groups.find((g) => g.plugin === spec.plugin)
    if (group) group.examples.push(spec)
    else groups.push({ plugin: spec.plugin, examples: [spec] })
  }
  return groups.map(group => ({ ...group, dataFormats: [...new Set(group.examples.map(getExampleDataFormat))] }))
}

export function groupExamplesByModule() {
  const groups = groupExamplesByPlugin()

  const special: Record<string, string> = { ScatterPlotWithHexbin: 'density', FlowPlot: 'flow', SetPlot: 'set', WordCloudPlot: 'wordcloud' }
  return Array.from(new Set(groups.map(g => special[g.plugin] ?? 'basic'))).map(key => ({
    name: 'plugin-' + key, groups: groups.filter(g => (special[g.plugin] ?? 'basic') === key)
  }))
}

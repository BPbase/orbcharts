import type { ExampleDatum } from '../types'

/**
 * PartitionPlot 共用資料 — 網站流量來源（單位：千次造訪）
 * → Pie / Donut / Rose / Bubble
 * name 為每筆資料的名稱（Bubble 等標籤預設顯示 name）
 */
export const partitionData: ExampleDatum[] = [
  { series: 'Organic Search', name: 'Organic Search', value: 480 },
  { series: 'Direct', name: 'Direct', value: 320 },
  { series: 'Paid Ads', name: 'Paid Ads', value: 260 },
  { series: 'Social', name: 'Social', value: 210 },
  { series: 'Referral', name: 'Referral', value: 150 },
  { series: 'Email', name: 'Email', value: 90 },
]

export const groupedPieData: ExampleDatum[] = [
  { series: '2024', name: 'Web', value: 45 },
  { series: '2024', name: 'App', value: 25 },
  { series: '2024', name: 'Store', value: 30 },
  { series: '2025', name: 'Web', value: 35 },
  { series: '2025', name: 'App', value: 45 },
  { series: '2025', name: 'Store', value: 20 },
]

export const categoryPieData: ExampleDatum[] = [
  { series: 'Web', category: 'North', name: 'Site A', value: 45 },
  { series: 'Store', category: 'North', name: 'Shop A', value: 55 },
  { series: 'Web', category: 'South', name: 'Site B', value: 65 },
  { series: 'Store', category: 'South', name: 'Shop B', value: 35 },
]

// Normalized silhouette for each cell of the pictogram example.
export const personIconPath = [
  'M.5,.02a.13,.13 0 1 1 0,.26a.13,.13 0 1 1 0,-.26Z',
  'M.37,.32H.63Q.74,.32 .76,.45L.8,.64H.71L.65,.46V.96H.53L.5,.69L.47,.96H.35V.46L.29,.64H.2L.24,.45Q.26,.32 .37,.32Z',
].join(' ')

export const funnelData: ExampleDatum[] = [
  { series: 'Visitors', name: 'Visitors', value: 1200 },
  { series: 'Orders', name: 'Orders', value: 240 },
  { series: 'Carts', name: 'Carts', value: 600 },
  { series: 'Checkouts', name: 'Checkouts', value: 420 },
]

export const progressData: ExampleDatum[] = [
  { series: 'Completed', name: 'Completed', value: 72 },
]

export const gaugeData: ExampleDatum[] = [
  { series: 'Low', name: 'Low', value: 35 },
  { series: 'Normal', name: 'Normal', value: 45 },
  { series: 'High', name: 'High', value: 20 },
]

export const ringData: ExampleDatum[][] = [
  partitionData,
  [
    { series: 'Mobile', name: 'Mobile', value: 910 },
    { series: 'Desktop', name: 'Desktop', value: 600 },
  ],
]

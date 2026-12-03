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

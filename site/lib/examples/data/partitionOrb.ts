import type { ExampleDatum } from '../types'

/**
 * PartitionPlot 的 Orb 特色範例資料（T-ORB-PART）
 */

/** 分群泡泡圖：三個部門的專案預算（單位：千美元），以 series 分群 */
export const bubbleGroupData: ExampleDatum[] = [
  ...([['Website', 320], ['MobileApp', 540], ['Membership', 260], ['Payments', 180], ['DataPlatform', 420]] as const)
    .map(([name, value]) => ({ series: 'Engineering', name, value })),
  ...([['Campaigns', 280], ['Social', 160], ['Ads', 380], ['Events', 120]] as const)
    .map(([name, value]) => ({ series: 'Marketing', name, value })),
  ...([['Support', 240], ['Training', 90], ['Equipment', 300], ['Office', 150], ['Legal', 110], ['Audit', 70]] as const)
    .map(([name, value]) => ({ series: 'Operations', name, value })),
]

/** 泡泡標籤雲：關鍵字出現次數；每個關鍵字為一個 category（依 category 上色） */
export const tagCloudData: ExampleDatum[] = ([
  ['Visualization', 120], ['Dashboard', 96], ['Force', 72], ['Bubble', 68], ['RxJS', 55], ['D3', 88],
  ['TypeScript', 80], ['Canvas', 46], ['SVG', 52], ['Plugin', 64], ['Layer', 40], ['Animation', 34],
  ['Tooltip', 28], ['Legend', 26], ['Color', 30], ['Locale', 18], ['Timeline', 22], ['Zoom', 24],
] as const).map(([name, value]) => ({ series: 'Keywords', category: name, name, value }))

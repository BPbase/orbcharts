import type { ExampleDatum } from '../types'

/**
 * SetPlot 共用資料 — 多平台活躍用戶交集（單位：千人）
 * 標準 series 資料格式：單一集合以平台名稱表示，交集以 '&' 組合表示
 */
export const setData: ExampleDatum[] = [
  { id: 'web', name: 'Web', series: 'Web', value: 120 },
  { id: 'mobile', name: 'Mobile', series: 'Mobile', value: 95 },
  { id: 'desktop', name: 'Desktop', series: 'Desktop', value: 70 },
  { id: 'web-mobile', name: 'Web & Mobile', series: 'Web & Mobile', value: 42 },
  { id: 'web-desktop', name: 'Web & Desktop', series: 'Web & Desktop', value: 28 },
  { id: 'mobile-desktop', name: 'Mobile & Desktop', series: 'Mobile & Desktop', value: 18 },
  { id: 'all', name: 'Web & Mobile & Desktop', series: 'Web & Mobile & Desktop', value: 12 },
]

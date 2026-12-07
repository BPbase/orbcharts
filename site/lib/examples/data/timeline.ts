import type { ExampleDatum } from '../types'

function day(offset: number) {
  const date = new Date()
  date.setHours(0, 0, 0, 0)
  date.setDate(date.getDate() + offset)
  return date.getTime()
}

// 以今天為檢視日，讓甘特圖開啟時可直接讀出已完成與進行中的工作。
export const timelineData: ExampleDatum[] = [
  { series: 'Planning', category: 'Discovery', name: 'Brief approved', start: day(-8), end: day(-5) },
  { series: 'Design', category: 'Prototype', name: 'Prototype review', start: day(-6), end: day(1) },
  { series: 'Engineering', category: 'Implementation', name: 'Feature freeze', start: day(-2), end: day(6) },
  { series: 'Engineering', category: 'Validation', name: 'Sign-off', start: day(4), end: day(8) },
  { series: 'Delivery', category: 'Launch', name: 'Release', start: day(8), end: day(10) },
]

// 各功能上線當天的使用人數，同日發布的功能共用時間座標。
export const releaseEvents: ExampleDatum[] = [
  { series: 'Web', category: 'Web', name: 'Search', date: '2026-11-02', users: 420 },
  { series: 'Web', category: 'Web', name: 'Export', date: '2026-11-08', users: 180 },
  { series: 'Web', category: 'Web', name: 'Sharing', date: '2026-11-08', users: 760 },
  { series: 'Web', category: 'Web', name: 'Dashboard', date: '2026-11-16', users: 940 },
  { series: 'Mobile', category: 'Mobile', name: 'Offline mode', date: '2026-11-04', users: 650 },
  { series: 'Mobile', category: 'Mobile', name: 'Widgets', date: '2026-11-11', users: 320 },
  { series: 'Mobile', category: 'Mobile', name: 'Shortcuts', date: '2026-11-11', users: 120 },
  { series: 'Mobile', category: 'Mobile', name: 'Notifications', date: '2026-11-15', users: 830 },
]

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

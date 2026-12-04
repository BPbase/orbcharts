import type { ExampleDatum } from '../types'

// 客服中心每兩小時的來電量，週末的高峰較晚。
export const punchCardData: ExampleDatum[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].flatMap((series, day) =>
  Array.from({ length: 12 }, (_, i) => {
    const hour = i * 2
    const peak = day < 5 ? 10 : 14
    return { series, category: String(hour).padStart(2, '0') + ':00',
      value: Math.round((day < 5 ? 80 : 45) * Math.exp(-((hour - peak) ** 2) / 28)) }
  })
)

// 每日來訪人次，缺少觀測的日期保留空格。
export const calendarData: ExampleDatum[] = Array.from({ length: 120 }, (_, i) => ({
  series: 'Visits', category: new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10),
  value: 20 + Math.round(12 * Math.sin(i / 7) + (i * 13) % 25)
})).filter((_, i) => i % 23 !== 13)

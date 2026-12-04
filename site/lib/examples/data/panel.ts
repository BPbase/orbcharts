import type { ExampleDatum } from '../types'

/**
 * 多面板共用資料 — 每個交易日（週一至週五）的價格範圍（最低～最高）與成交量（示意資料，非實際行情）
 * 價格以 multivariate（low、high）給 RangePlot，成交量以 encoding.value.fold 給 GridPlot
 */
const pad = (n: number) => String(n).padStart(2, '0')

function tradingDays (start: Date, count: number): string[] {
  const days: string[] = []
  const date = new Date(start.getTime())
  while (days.length < count) {
    const weekday = date.getDay()
    if (weekday !== 0 && weekday !== 6) {
      days.push(`${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`)
    }
    date.setDate(date.getDate() + 1)
  }
  return days
}

export const panelData: ExampleDatum[] = tradingDays(new Date(2025, 2, 3), 40).map((day, i) => {
  const mid = 100 + Math.round(Math.sin(i / 4) * 10 + i * 0.3)
  return {
    category: day,
    low: mid - 4 - (i % 3),
    high: mid + 5 + (i % 4),
    volume: 1200 + ((i * 173) % 900),
  }
})

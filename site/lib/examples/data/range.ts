import type { ExampleDatum } from '../types'

/**
 * RangePlot 共用資料 — 每月的最低～最高氣溫（示意資料，非實測值）
 * 2 城市 × 12 個月 = 24 筆
 */
const months = ['2025-01', '2025-02', '2025-03', '2025-04', '2025-05', '2025-06', '2025-07', '2025-08', '2025-09', '2025-10', '2025-11', '2025-12']

const cities: { name: string; low: number[]; high: number[] }[] = [
  { name: 'Taipei', low: [13, 14, 15, 19, 22, 25, 26, 26, 25, 21, 18, 14], high: [19, 20, 22, 26, 29, 32, 34, 34, 32, 28, 24, 21] },
  { name: 'Taichung', low: [12, 13, 15, 19, 22, 24, 25, 25, 24, 21, 17, 13], high: [22, 23, 25, 28, 30, 32, 33, 33, 32, 30, 27, 23] },
]

export const rangeData: ExampleDatum[] = cities.flatMap(city =>
  months.map((month, i) => ({
    series: city.name,
    category: month,
    low: city.low[i],
    high: city.high[i],
  }))
)

import type { ExampleDatum } from '../types'

/**
 * 寬表格共用資料 — 一列有多個數值（示意資料，非實際數字）
 * 每月營收（萬元）與年增率（%），以 encoding.value.fold 展開成 series
 */
const months = ['2025-01', '2025-02', '2025-03', '2025-04', '2025-05', '2025-06', '2025-07', '2025-08', '2025-09', '2025-10', '2025-11', '2025-12']
const revenue = [120, 135, 128, 150, 162, 158, 171, 185, 176, 190, 204, 236]
const growthRate = [5.2, 12.5, -5.2, 17.2, 8, -2.5, 8.2, 8.2, -4.9, 8, 7.4, 15.7]

export const wideData: ExampleDatum[] = months.map((month, i) => ({
  category: month,
  revenue: revenue[i],
  growthRate: growthRate[i],
}))

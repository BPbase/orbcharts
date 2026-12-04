import type { ExampleDatum } from '../types'

/**
 * OrbitPlot 範例資料（T-ORB-ORBIT）
 */

/** 軌道泡泡圖：三個圈層（內、中、外）的專案人數，每個 series 一個軌道 */
export const orbitData: ExampleDatum[] = [
  ...([['CoreTeam', 12], ['Architecture', 8], ['DesignSystem', 6]] as const)
    .map(([name, value]) => ({ series: 'Core', name, value })),
  ...([['Website', 9], ['App', 14], ['Admin', 7], ['Data', 10], ['Support', 5]] as const)
    .map(([name, value]) => ({ series: 'Product', name, value })),
  ...([['Partners', 4], ['Community', 6], ['Talks', 3], ['OpenSource', 5], ['Media', 2], ['Advisors', 3], ['Vendors', 8]] as const)
    .map(([name, value]) => ({ series: 'External', name, value })),
]

/** 中心輻射泡泡圖：使用者對各面向的關注度，越高越靠近中心 */
export const radialData: ExampleDatum[] = ([
  ['Performance', 92, 'Tech'], ['Usability', 85, 'Service'], ['Docs', 70, 'Service'], ['Pricing', 64, 'Service'],
  ['Integration', 58, 'Tech'], ['Support', 45, 'Service'], ['Stability', 88, 'Tech'], ['Security', 76, 'Tech'],
  ['Extensibility', 52, 'Tech'], ['Community', 38, 'Service'], ['License', 30, 'Service'], ['i18n', 24, 'Tech'],
] as const).map(([name, value, series]) => ({ series, name, value }))

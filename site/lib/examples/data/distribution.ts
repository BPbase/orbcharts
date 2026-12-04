import type { ExampleDatum } from '../types'

// 三條產線的檢測時間（秒），各列為一個樣本。
export const distributionData: ExampleDatum[] = [
  [16, 17, 18, 19, 19, 20, 20, 20, 21, 21, 22, 23, 24, 35],
  [18, 19, 20, 21, 22, 22, 23, 24, 24, 24, 25, 26, 27, 30],
  [14, 14, 15, 16, 16, 17, 17, 18, 18, 18, 19, 20, 21, 28],
].flatMap((values, i) => values.map((seconds, j) => ({
  id: `line-${i}-${j}`, series: `Line ${String.fromCharCode(65 + i)}`, name: `Sample ${j + 1}`, seconds
})))

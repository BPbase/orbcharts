import type { Theme } from '@orbcharts/core'
import type { ComputedDatumMultivariate } from '../../types/ComputedData'
import { calcRangeBarLayout } from '../../baseLayers/BaseRangeBar'
import { getDimensionValues } from '../../utils/dimensions'
import { getColor } from '../../utils/orbchartsUtils'
import { DEFAULT_RANGE_PLOT_RANGE_BAR_PARAMS } from './defaults'

type Point = [number, number]
export interface RangeMark {
  datum: ComputedDatumMultivariate
  band?: ComputedDatumMultivariate[]
  points: Point[]
  color: string
  opacity: number
}
export interface Projection {
  rows: ComputedDatumMultivariate[][]
  indexes: number[]
  x: (index: number) => number
  y: (value: number) => number
  theme: Theme
}

/** 開收同價仍保留一個像素的實體。上下影線和實體使用同一輪廓，繪製與命中區域一致。 */
export function candleOutline(x: number, width: number, open: number, high: number, low: number, close: number): Point[] {
  const center = (open + close) / 2
  const halfHeight = Math.max(0.5, Math.abs(open - close) / 2)
  const top = center - halfHeight
  const bottom = center + halfHeight
  const wickTop = Math.min(high, low, top)
  const wickBottom = Math.max(high, low, bottom)
  const left = x - width / 2
  const right = x + width / 2
  const wick = Math.min(1, width) / 2
  return [
    [x - wick, wickTop], [x + wick, wickTop], [x + wick, top], [right, top],
    [right, bottom], [x + wick, bottom], [x + wick, wickBottom], [x - wick, wickBottom],
    [x - wick, bottom], [left, bottom], [left, top], [x - wick, top]
  ]
}

export function candleMarks({ rows, indexes, x, y, theme }: Projection): RangeMark[] {
  const { barWidth, offsets } = calcRangeBarLayout({ categoryWidth: Math.abs(x(1) - x(0)),
    seriesAmount: rows.length, params: DEFAULT_RANGE_PLOT_RANGE_BAR_PARAMS })
  const up = getColor('positive', theme)
  const down = getColor('negative', theme)
  const flat = getColor('primary', theme)
  return rows.flatMap((series, i) => series.flatMap(datum => {
    const [open, high, low, close] = getDimensionValues(datum, indexes)
    if (open == null || high == null || low == null || close == null || ![open, high, low, close].every(Number.isFinite)
      || low > Math.min(open, close) || high < Math.max(open, close)) return []
    return [{ datum, color: close === open ? flat : close > open ? up : down, opacity: 1,
      points: candleOutline(x(datum.categoryIndex) + offsets[i] + barWidth / 2, barWidth, y(open), y(high), y(low), y(close)) }]
  }))
}

interface BandPoint { datum: ComputedDatumMultivariate, x: number, top: number, bottom: number }

/** 以相鄰觀測的中點分割線性區間，讓 Tooltip 與反白能定位到最近的資料點。 */
export function bandMarks({ rows, indexes, x, y }: Projection, opacity: number): RangeMark[] {
  return rows.flatMap(series => {
    const samples: BandPoint[] = []
    for (const datum of series) {
      const [a, b] = getDimensionValues(datum, indexes)
      if (a == null || b == null || !Number.isFinite(a) || !Number.isFinite(b)) continue
      samples.push({ datum, x: x(datum.categoryIndex), top: y(Math.max(a, b)), bottom: y(Math.min(a, b)) })
    }
    samples.sort((a, b) => a.datum.categoryIndex - b.datum.categoryIndex)
    // 每個連續區帶共用一份成員清單，仍保留每筆觀測自己的命中範圍。
    let band: ComputedDatumMultivariate[] = []
    return samples.map((sample, i) => {
      const prev = samples[i - 1], next = samples[i + 1]
      const left = prev?.datum.categoryIndex === sample.datum.categoryIndex - 1 ? prev : sample
      if (left === sample) band = []
      band.push(sample.datum)
      const right = next?.datum.categoryIndex === sample.datum.categoryIndex + 1 ? next : sample
      // 孤立觀測畫一條窄帶，並保留跨缺值或缺類別的空隙。
      const half = left === sample && right === sample ? 0.5 : 0
      const x1 = (left.x + sample.x) / 2 - half, x2 = (right.x + sample.x) / 2 + half
      const points: Point[] = [[x1, (left.top + sample.top) / 2], [sample.x, sample.top], [x2, (right.top + sample.top) / 2],
        [x2, (right.bottom + sample.bottom) / 2], [sample.x, sample.bottom], [x1, (left.bottom + sample.bottom) / 2]]
      return { datum: sample.datum, band, points, color: sample.datum.color, opacity }
    })
  })
}

import { scaleTime } from 'd3'
import type { ModelDatumMultivariate } from '@orbcharts/core'
import type { Layout } from '../../types/PluginParams'
import { getDimensionNames, getDimensionValues, resolveDimensionIndexes } from '../../utils/dimensions'
import type { TimelinePlotTaskBarParams, TimelinePlotMilestoneParams, TimelinePlotTimeBubbleParams } from './types'

export interface TimelineDimensions {
  bubble?: Pick<TimelinePlotTimeBubbleParams, 'bubbleDimensions' | 'radiusRange'>
  interval?: TimelinePlotTaskBarParams['intervalDimensions']
  point?: TimelinePlotMilestoneParams['timeDimension']
}
interface Entry {
  datum: ModelDatumMultivariate
  row: number
  start: number
  end: number
}
export interface TimelineData {
  bubbles: (Entry & { magnitude: number })[]
  bubbleInset: number
  bars: Entry[]
  points: Entry[]
  categories: string[]
  domain: [number, number] | undefined
}

function validTime(value: number | null): value is number {
  return value !== null && Number.isFinite(new Date(value).getTime())
}

export function timelineData(series: ModelDatumMultivariate[][], dimensions: TimelineDimensions,
  visible: (datum: ModelDatumMultivariate) => boolean): TimelineData {
  const names = getDimensionNames(series)
  const intervals = resolveDimensionIndexes(dimensions.interval ?? 'auto', names, 2)
  const points = resolveDimensionIndexes(dimensions.point === 'auto' ? 'auto' : [dimensions.point ?? 0], names, 1)
  const bubbleIndexes = resolveDimensionIndexes(dimensions.bubble?.bubbleDimensions ?? 'auto', names, 2)
  const result: TimelineData = { bubbles: [], bubbleInset: 0, bars: [], points: [], categories: [], domain: undefined }
  const rows = new Map<string, number>()
  let low = Infinity
  let high = -Infinity
  function entry(datum: ModelDatumMultivariate, start: number, end: number): Entry {
    rows.set(datum.category, datum.categoryIndex)
    low = Math.min(low, start)
    high = Math.max(high, end)
    return { datum, row: datum.categoryIndex, start, end }
  }
  for (const group of series) {
    for (const datum of group) {
      if (!visible(datum)) continue
      if (dimensions.interval !== undefined) {
        const [start, end] = getDimensionValues(datum, intervals)
        if (validTime(start) && validTime(end) && start <= end) result.bars.push(entry(datum, start, end))
      }
      if (dimensions.bubble) {
        const [time, size] = getDimensionValues(datum, bubbleIndexes)
        if (validTime(time) && size !== null && Number.isFinite(size)) {
          result.bubbles.push({ ...entry(datum, time, time), magnitude: Math.abs(size) })
        }
      }
      if (dimensions.point !== undefined) {
        const [point] = getDimensionValues(datum, points)
        if (validTime(point)) result.points.push(entry(datum, point, point))
      }
    }
  }
  result.categories = Array.from(rows.keys()).sort((a, b) => rows.get(a)! - rows.get(b)!)
  result.categories.forEach((category, row) => rows.set(category, row))
  if (result.bubbles.length && dimensions.bubble) result.bubbleInset = Math.max(...dimensions.bubble.radiusRange)
  for (const entries of [result.bars, result.points, result.bubbles]) {
    for (const entry of entries) entry.row = rows.get(entry.datum.category)!
  }
  if (low <= high) result.domain = low === high
    ? [Math.max(-8.64e15, low - 43200000), Math.min(8.64e15, high + 43200000)] : [low, high]
  return result
}

export function timelineBounds(data: TimelineData, layout: Layout) {
  const width = Math.max(0, layout.width)
  const rowHeight = Math.max(0, layout.height) / Math.max(1, data.categories.length)
  const bubbleInset = Math.min(data.bubbleInset, width / 4, rowHeight / 2)
  const x = scaleTime().domain(data.domain ?? [0, 1]).range([layout.left + bubbleInset, layout.left + width - bubbleInset])
  return { x, rowHeight, bubbleInset, y: (row: number) => layout.top + (row + 0.5) * rowHeight }
}

/** 將文字靠在繪圖區內，與上一個可見標籤保留固定間距。 */
export function placeLabels(points: { id: string, x: number, width: number, row: number }[], left: number, right: number) {
  const positions = new Map<string, number>()
  const lastEnds = new Map<number, number>()
  for (const point of [...points].sort((a, b) => a.x - b.x)) {
    const start = Math.max(left, Math.min(point.x - point.width / 2, right - point.width))
    if (point.width > right - left || start < (lastEnds.get(point.row) ?? -Infinity) + 4) continue
    positions.set(point.id, start + point.width / 2)
    lastEnds.set(point.row, start + point.width)
  }
  return positions
}

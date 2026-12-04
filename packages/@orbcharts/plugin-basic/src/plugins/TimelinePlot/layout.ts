import { scaleTime } from 'd3'
import type { ModelDatumMultivariate } from '@orbcharts/core'
import type { Layout } from '../../types/PluginParams'
import { getDimensionNames, getDimensionValues, resolveDimensionIndexes } from '../../utils/dimensions'
import type { TimelinePlotTaskBarParams, TimelinePlotMilestoneParams } from './types'

export interface TimelineDimensions {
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
  const result: TimelineData = { bars: [], points: [], categories: [], domain: undefined }
  const rows = new Map<string, number>()
  let low = Infinity
  let high = -Infinity
  function add(list: Entry[], datum: ModelDatumMultivariate, start: number, end: number) {
    rows.set(datum.category, datum.categoryIndex)
    list.push({ datum, row: datum.categoryIndex, start, end })
    low = Math.min(low, start)
    high = Math.max(high, end)
  }
  for (const group of series) {
    for (const datum of group) {
      if (!visible(datum)) continue
      if (dimensions.interval !== undefined) {
        const [start, end] = getDimensionValues(datum, intervals)
        if (validTime(start) && validTime(end) && start <= end) add(result.bars, datum, start, end)
      }
      if (dimensions.point !== undefined) {
        const [point] = getDimensionValues(datum, points)
        if (validTime(point)) add(result.points, datum, point, point)
      }
    }
  }
  result.categories = Array.from(rows.keys()).sort((a, b) => rows.get(a)! - rows.get(b)!)
  result.categories.forEach((category, row) => rows.set(category, row))
  for (const entries of [result.bars, result.points]) {
    for (const entry of entries) entry.row = rows.get(entry.datum.category)!
  }
  if (low <= high) result.domain = low === high
    ? [Math.max(-8.64e15, low - 43200000), Math.min(8.64e15, high + 43200000)] : [low, high]
  return result
}

export function timelineBounds(data: TimelineData, layout: Layout) {
  const x = scaleTime().domain(data.domain ?? [0, 1]).range([layout.left, layout.left + Math.max(0, layout.width)])
  const rowHeight = Math.max(0, layout.height) / Math.max(1, data.categories.length)
  return { x, rowHeight, y: (row: number) => layout.top + (row + 0.5) * rowHeight }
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

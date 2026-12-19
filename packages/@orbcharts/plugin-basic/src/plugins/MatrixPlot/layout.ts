import { seriesFilter } from '../../../../../shared/visibleSeries'
import { extent, timeMonday, timeMonth } from 'd3'
import type { ModelDataGraph, ModelDatumGraphEdge, ModelDatumGrid } from '@orbcharts/core'
import type { Layout } from '../../types/PluginParams'
import { createCategoryList } from '../../utils/categoryList'
import { createDateFormatter } from '../../utils/format'
import type { MatrixPlotPluginParams } from './types'

export interface MatrixCell {
  datum: ModelDatumGrid | ModelDatumGraphEdge
  column: number
  row: number
  fraction: number
}
export interface MatrixTick { index: number, label: string }
export interface MatrixLayout {
  columns: number
  rows: number
  cells: MatrixCell[]
  xTicks: MatrixTick[]
  yTicks: MatrixTick[]
  calendar: boolean
  categoryTimes: (number | null)[]
}

// 同格的觀測或連線並排，保留各自的事件。
function appendCells(cells: MatrixCell[], groups: Map<number, MatrixCell['datum'][]>, columns: number) {
  for (const [position, members] of groups) {
    const column = position % columns
    const row = Math.floor(position / columns)
    const fraction = 1 / members.length
    members.forEach((datum, i) => cells.push({ datum, column: column + i * fraction, row, fraction }))
  }
}

export function matrixLayout(data: ModelDatumGrid[][], params: MatrixPlotPluginParams, locale: string,
  domain: [number, number] | null = null): MatrixLayout {
  const calendar = params.layout === 'calendar'
  const matrix: MatrixLayout = { cells: [], columns: 0, rows: 0, xTicks: [], yTicks: [], calendar, categoryTimes: [] }
  const categories = createCategoryList(data)
  const first = Math.max(0, Math.floor(domain?.[0] ?? 0))
  const last = Math.min(categories.length - 1, Math.ceil(domain?.[1] ?? categories.length - 1))
  let startWeek: Date | undefined
  const weekday = createDateFormatter({ weekday: 'short' }, locale)
  if (calendar) {
    const [low, high] = extent(categories, c => c.time ?? undefined)
    if (low === undefined || high === undefined) return matrix
    startWeek = timeMonday.floor(new Date(low))
    matrix.columns = timeMonday.count(startWeek, new Date(high)) + 1
    const monthFormat = createDateFormatter({ month: 'short', ...(new Date(low).getFullYear() !== new Date(high).getFullYear() ? { year: 'numeric' } : {}) }, locale)
    for (let month = timeMonth.floor(new Date(low)); +month <= high; month = timeMonth.offset(month, 1)) {
      matrix.xTicks.push({ index: Math.max(0, timeMonday.count(startWeek, month)), label: monthFormat(month) })
    }
  } else {
    matrix.columns = Math.max(0, last - first + 1)
    const visible = categories.slice(first, first + matrix.columns)
    matrix.xTicks = visible.map((c, index) => ({ index, label: c.label }))
    if (visible.some(c => c.time != null)) matrix.categoryTimes = visible.map(c => c.time)
  }
  const visible = seriesFilter(params)
  const series = data.map(items => items.filter(d => d.value != null && Number.isFinite(d.value) && visible(d)
    && (calendar ? d.categoryTime != null && Number.isFinite(d.categoryTime) : d.categoryIndex >= first && d.categoryIndex <= last)))
    .filter(items => items.length > 0)
  for (const items of series) {
    const groups = new Map<number, ModelDatumGrid[]>()
    const row = matrix.rows
    if (startWeek) {
      for (let day = 0; day < 7; day++) {
        const label = weekday(new Date(2024, 0, 1 + day))
        matrix.yTicks.push({ index: row + day, label: series.length > 1 ? items[0].series + ' · ' + label : label })
      }
    } else matrix.yTicks.push({ index: row, label: items[0].series })
    matrix.rows += calendar ? 7 : 1
    for (const d of items) {
      let position = row * matrix.columns + d.categoryIndex - first
      if (startWeek) {
        const date = new Date(d.categoryTime!)
        const day = (date.getDay() + 6) % 7
        position = (row + day) * matrix.columns + timeMonday.count(startWeek, date)
      }
      const members = groups.get(position)
      if (members) members.push(d)
      else groups.set(position, [d])
    }
    appendCells(matrix.cells, groups, matrix.columns)
  }
  return matrix
}

/** graph 模型的節點順序決定兩軸。只配置有連線的格子，孤立節點仍保留刻度。 */
export function adjacencyLayout(graph: ModelDataGraph | undefined, visibleFilter: MatrixPlotPluginParams['visibleFilter']): MatrixLayout {
  const nodes = graph?.nodes ?? []
  const ticks = nodes.map((node, index) => ({ index, label: node.name || node.id }))
  const cells: MatrixCell[] = []
  const positions = new Map(nodes.map((node, index) => [node.index, index]))
  const ids = new Map(nodes.map((node, index) => [node.id, index]))
  const groups = new Map<number, ModelDatumGraphEdge[]>()
  for (const edge of graph?.edges ?? []) {
    if (!visibleFilter(edge)) continue
    // 優先依 id 定位同名節點。以名稱連接時，使用 core 解析的節點索引。
    const row = ids.get(edge.source) ?? positions.get(edge.sourceIndex)
    const column = ids.get(edge.target) ?? positions.get(edge.targetIndex)
    if (row === undefined || column === undefined) continue
    const position = row * nodes.length + column
    const edges = groups.get(position)
    if (edges) edges.push(edge)
    else groups.set(position, [edge])
  }
  appendCells(cells, groups, nodes.length)
  return { columns: nodes.length, rows: nodes.length, xTicks: ticks, yTicks: ticks,
    cells, categoryTimes: [], calendar: false }
}

// 日曆維持正方形，以繪圖區中央對齊。軸與兩種繪製器共用相同座標。
export function matrixBounds(matrix: MatrixLayout, layout: Layout) {
  let width = Math.max(0, layout.width) / Math.max(1, matrix.columns)
  let height = Math.max(0, layout.height) / Math.max(1, matrix.rows)
  if (matrix.calendar) width = height = Math.min(width, height)
  const left = layout.left + (layout.width - width * matrix.columns) / 2
  const top = layout.top + (layout.height - height * matrix.rows) / 2
  return { left, top, width, height }
}

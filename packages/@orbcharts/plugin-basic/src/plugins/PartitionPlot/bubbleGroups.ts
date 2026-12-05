import * as d3 from 'd3'
import type { PartitionPlotBubbleParams } from './types'

// Bubble 的 groupBy: 'series'：計算每個 series 的群中心（力導向的 forceX / forceY 把泡泡拉向群中心）

export interface BubbleGroupInput {
  /** series 名稱 */
  series: string
  /** 該 series 所有泡泡的面積總和（決定群的大小） */
  area: number
}

export interface BubbleGroupBox {
  startX: number
  startY: number
  width: number
  height: number
}

export interface BubbleGroupCenter {
  x: number
  y: number
  /** 群的半徑（依面積比例排列後的大小） */
  r: number
}

/**
 * 以 d3.pack 把各 series 的群排進容器（群的面積比例依泡泡面積總和），回傳每個 series 的群中心
 * - 只有一個 series 時為容器中心
 * - 面積為 0 的 series 仍給一個中心（避免找不到位置），以最小的面積排列
 * - padding 為群之間的間距（像素）
 */
export function calcBubbleGroupCenters (groups: BubbleGroupInput[], box: BubbleGroupBox, padding = 0): Map<string, BubbleGroupCenter> {
  const result = new Map<string, BubbleGroupCenter>()
  const centerX = box.startX + box.width / 2
  const centerY = box.startY + box.height / 2
  const size = Math.max(0, Math.min(box.width, box.height))
  if (!groups.length) {
    return result
  }
  if (groups.length === 1 || size === 0) {
    groups.forEach(group => result.set(group.series, { x: centerX, y: centerY, r: size / 2 }))
    return result
  }
  const positiveAreas = groups.map(group => group.area).filter(area => area > 0)
  const minArea = positiveAreas.length ? Math.min(...positiveAreas) : 1
  const root = d3.hierarchy<{ series?: string, area?: number, children?: BubbleGroupInput[] }>({ children: groups })
    .sum(d => d.series !== undefined ? Math.max(d.area ?? 0, minArea * 0.1) : 0)
  // 以正方形排列後置中於容器（群為圓形，正方形可讓整體保持圓形的外觀）
  const packed = d3.pack<{ series?: string }>()
    .size([size, size])
    .padding(padding)(root as d3.HierarchyNode<{ series?: string }>)
  const offsetX = centerX - size / 2
  const offsetY = centerY - size / 2
  packed.children?.forEach(node => {
    if (node.data.series !== undefined) {
      result.set(node.data.series, { x: offsetX + node.x, y: offsetY + node.y, r: node.r })
    }
  })
  return result
}

/** 圓形泡泡以力導向聚集時的排列密度（泡泡面積總和 / 聚集後外圍圓的面積）的估計值 */
export const BUBBLE_PACKING_DENSITY = 0.7

/**
 * 分群時泡泡半徑的縮放比例（0–1）：泡泡在群內無法完全密合，實際占的範圍比群的圓大，
 * 依每群「泡泡面積總和 / 排列密度」換算需要的半徑，取各群中最小的比例，讓每群都放得進自己的圓。
 * spacing 為泡泡之間的間距（collisionSpacing）
 */
export function calcBubbleGroupRadiusScale (
  groups: { radii: number[], groupRadius: number }[],
  spacing = 0,
  density = BUBBLE_PACKING_DENSITY
): number {
  let scale = 1
  groups.forEach(({ radii, groupRadius }) => {
    const area = radii.reduce((sum, r) => sum + (r + spacing) ** 2, 0)
    if (area <= 0 || groupRadius <= 0) return
    const neededRadius = Math.sqrt(area / density)
    scale = Math.min(scale, groupRadius / neededRadius)
  })
  return Math.max(0, scale)
}

/** Place groups in value order, preserving input order for ties. */
export function calcBubbleGridCenters (
  groups: { key: string, value: number }[],
  box: BubbleGroupBox,
  { gridRows, gridColumns, sortOrder }: Pick<PartitionPlotBubbleParams, 'gridRows' | 'gridColumns' | 'sortOrder'>,
  gap: number
): Map<string, BubbleGroupCenter> {
  const centers = new Map<string, BubbleGroupCenter>()
  if (!groups.length) return centers
  const width = Math.max(0, box.width)
  const height = Math.max(0, box.height)
  const requestedRows = gridRows === 'auto' ? 0 : Math.max(1, Math.floor(gridRows) || 1)
  let columns: number
  if (gridColumns !== 'auto') {
    columns = Math.max(1, Math.floor(gridColumns) || 1)
  } else if (requestedRows) {
    columns = Math.ceil(groups.length / requestedRows)
  } else {
    columns = Math.max(1, Math.min(groups.length, Math.ceil(Math.sqrt(groups.length * width / Math.max(1, height)))))
  }
  const rows = Math.max(requestedRows, Math.ceil(groups.length / columns))
  const cellWidth = width / columns
  const cellHeight = height / rows
  const cellSize = Math.min(cellWidth, cellHeight)
  const r = (cellSize - Math.min(gap, cellSize / 2)) / 2
  const ordered = [...groups].sort((a, b) => sortOrder === 'asc' ? a.value - b.value : b.value - a.value)
  ordered.forEach(({ key }, i) => centers.set(key, {
    x: box.startX + (i % columns + 0.5) * cellWidth,
    y: box.startY + (Math.floor(i / columns) + 0.5) * cellHeight,
    r
  }))
  return centers
}

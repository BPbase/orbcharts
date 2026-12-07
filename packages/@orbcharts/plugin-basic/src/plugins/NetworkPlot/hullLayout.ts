import * as d3 from 'd3'
import type { ComputedDatumGraphNode } from '../../types/ComputedData'
import type { Layout } from '../../types/PluginParams'
import type { ForceNodeSnapshot } from './types'

export interface GroupHullItem {
  series: string
  color: string
  /** 凸包外框頂點（已含節點半徑與留白擴張） */
  polygon: [number, number][]
  /** 平滑封閉 SVG 路徑字串 */
  path: string
  /** 標籤錨點（位於凸包上方中央） */
  labelX: number
  labelY: number
  nodeIds: string[]
}

const CIRCLE_SAMPLES = 12
const HULL_CURVE = d3.curveCatmullRomClosed.alpha(0.5)

/**
 * 計算每個 series 分群的力導向聚集中心：
 * 1 群置中；2 群左右分布；3 群以上沿橢圓均勻分布，讓各群外框清晰分離。
 */
export function computeSeriesClusterCenters (
  nodes: readonly Pick<ComputedDatumGraphNode, 'series'>[],
  layout: Pick<Layout, 'width' | 'height'>
): Map<string, { x: number; y: number }> {
  const cx = layout.width / 2
  const cy = layout.height / 2
  const seriesOrder: string[] = []
  const seen = new Set<string>()
  for (const n of nodes) {
    if (!seen.has(n.series)) {
      seen.add(n.series)
      seriesOrder.push(n.series)
    }
  }

  const centers = new Map<string, { x: number; y: number }>()
  const count = seriesOrder.length
  if (count === 0) return centers
  if (count === 1) {
    centers.set(seriesOrder[0], { x: cx, y: cy })
    return centers
  }

  const rx = Math.max(40, layout.width * 0.27)
  const ry = Math.max(40, layout.height * 0.25)

  if (count === 2) {
    centers.set(seriesOrder[0], { x: cx - rx * 0.75, y: cy })
    centers.set(seriesOrder[1], { x: cx + rx * 0.75, y: cy })
    return centers
  }

  seriesOrder.forEach((series, i) => {
    const angle = -Math.PI / 2 + (i / count) * Math.PI * 2
    centers.set(series, {
      x: cx + Math.cos(angle) * rx,
      y: cy + Math.sin(angle) * ry
    })
  })
  return centers
}

/** 將凸包頂點轉換為平滑封閉 SVG 路徑 */
export function buildHullPath (polygon: readonly [number, number][]): string {
  if (polygon.length < 3) return ''
  const lineGen = d3.line<[number, number]>()
    .x(d => d[0])
    .y(d => d[1])
    .curve(HULL_CURVE)
  return lineGen(polygon as [number, number][]) ?? ''
}

/**
 * 依節點即時座標與半徑計算每個 series 的擴張平滑凸包：
 * 對每個節點以 (radius + padding) 在圓周取樣 12 點後執行 d3.polygonHull，
 * 使 1 個節點成為圓形外框、2 個節點成為膠囊外框、3 個以上成為完整包覆氣泡半徑的平滑凸包。
 */
export function computeGroupHulls (
  nodes: readonly ForceNodeSnapshot[],
  padding: number
): GroupHullItem[] {
  const pad = Math.max(0, padding)
  const grouped = new Map<string, ForceNodeSnapshot[]>()
  for (const n of nodes) {
    if (!Number.isFinite(n.x) || !Number.isFinite(n.y)) continue
    let list = grouped.get(n.series)
    if (!list) {
      list = []
      grouped.set(n.series, list)
    }
    list.push(n)
  }

  const items: GroupHullItem[] = []
  grouped.forEach((groupNodes, series) => {
    const sampled: [number, number][] = []
    for (const n of groupNodes) {
      const r = Math.max(2, n.radius) + pad
      for (let k = 0; k < CIRCLE_SAMPLES; k++) {
        const a = (k / CIRCLE_SAMPLES) * Math.PI * 2
        sampled.push([n.x + Math.cos(a) * r, n.y + Math.sin(a) * r])
      }
    }
    const hull = d3.polygonHull(sampled)
    if (!hull || hull.length < 3) return

    let minX = Infinity
    let maxX = -Infinity
    let minY = Infinity
    for (const [px, py] of hull) {
      if (px < minX) minX = px
      if (px > maxX) maxX = px
      if (py < minY) minY = py
    }

    items.push({
      series,
      color: groupNodes[0].color,
      polygon: hull,
      path: buildHullPath(hull),
      labelX: (minX + maxX) / 2,
      labelY: minY - 6,
      nodeIds: groupNodes.map(n => n.id)
    })
  })

  return items
}

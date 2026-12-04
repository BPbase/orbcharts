import { extent, forceCollide, forceY, group, scaleSqrt } from 'd3'
import { bubbleSimulation } from '../../utils/createForceBubbles'
import type { Mark } from './graphics'
import type { timelineBounds, TimelineData } from './layout'
import type { TimelinePlotTimeBubbleParams } from './types'

interface BubbleNode {
  datum: Mark['datum']
  x: number
  fx: number
  y: number
  radius: number
}

/** 固定時間座標，只沿垂直方向收斂。同一列的密集事件再補足最後的碰撞間距。 */
function settleRow(nodes: BubbleNode[], spacing: number) {
  const paddedRadius = (i: number) => nodes[i].radius + spacing / 2
  const simulation = bubbleSimulation(0.4, {
    center: forceY(0).strength(0.08),
    collision: forceCollide(node => paddedRadius(node.index!)).iterations(2)
  })
  simulation.stop().nodes(nodes).tick(60)

  // 依收斂結果從上到下放置；只需比對水平距離在一個最大直徑內的泡泡。
  const largestRadius = nodes.reduce((r, n) => Math.max(r, n.radius), 0)
  const bucketWidth = Math.max(1, 2 * largestRadius + spacing)
  const buckets = new Map<number, BubbleNode[]>()
  for (const node of [...nodes].sort((a, b) => a.y - b.y)) {
    const bucket = Math.floor(node.x / bucketWidth)
    for (let i = bucket - 1; i <= bucket + 1; i++) {
      for (const other of buckets.get(i) ?? []) {
        const distance = node.radius + other.radius + spacing
        const dx = Math.abs(node.x - other.x)
        if (dx < distance) {
          node.y = Math.max(node.y, other.y + Math.sqrt((distance - dx) * (distance + dx)))
        }
      }
    }
    if (!buckets.has(bucket)) buckets.set(bucket, [])
    buckets.get(bucket)!.push(node)
  }
}

export function timeBubbleMarks(data: TimelineData, bounds: ReturnType<typeof timelineBounds>,
  params: TimelinePlotTimeBubbleParams): Mark[] {
  if (!data.bubbles.length || bounds.bubbleInset <= 0) return []
  const [min, max] = extent(data.bubbles, d => d.magnitude)
  const radiusFit = bounds.bubbleInset / params.radiusRange[1]
  const radius = scaleSqrt().domain([min!, max!]).range(params.radiusRange.map(r => r * radiusFit))
  const rows = group(data.bubbles, d => d.row)
  const settled: { nodes: BubbleNode[], row: number, middle: number }[] = []
  let fit = 1
  for (const [row, entries] of rows) {
    const nodes = entries.map(({ datum, start, magnitude }, i) => {
      const x = bounds.x(start)
      // 微小的初始偏移讓相同時間的事件穩定地沿垂直方向分開。
      return { datum, x, fx: x, y: i / entries.length * 0.01, radius: radius(magnitude) }
    })
    if (nodes.length > 1) settleRow(nodes, Math.min(params.collisionSpacing, bounds.rowHeight))
    let top = Infinity
    let bottom = -Infinity
    for (const node of nodes) {
      top = Math.min(top, node.y - node.radius)
      bottom = Math.max(bottom, node.y + node.radius)
    }
    fit = Math.min(fit, bounds.rowHeight / (bottom - top))
    settled.push({ nodes, row, middle: (top + bottom) / 2 })
  }
  // 所有列共用縮放係數，讓同樣大小的數值在擁擠的列仍可跨列比較。
  return settled.flatMap(({ nodes, row, middle }) => nodes.map(node => {
    const diameter = 2 * node.radius * fit
    return { datum: node.datum, x: node.x, y: bounds.y(row) + (node.y - middle) * fit,
      width: diameter, height: diameter, opacity: 1 }
  }))
}

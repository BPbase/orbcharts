import { forceCollide, forceSimulation, forceX, forceY } from 'd3'

export interface LabelAnchor {
  id: string
  text: string
  width: number
  px: number
  py: number
  color: string
}

/** 先以力導向微調，再在鄰近列中放置文字框。空間不足時略過標籤。 */
export function layoutPointLabels(anchors: LabelAnchor[], width: number, height: number, fontSize: number) {
  const row = fontSize + 4
  const nodes = anchors.filter(a => a.width + 4 <= width && row <= height).map(anchor => {
    const half = anchor.width / 2 + 2
    const preferred = anchor.px + anchor.width + 8 <= width ? anchor.px + half + 5 : anchor.px - half - 5
    const tx = Math.min(width - half, Math.max(half, preferred))
    return { ...anchor, tx, x: tx, y: anchor.py }
  })
  forceSimulation(nodes).stop()
    .force('x', forceX<typeof nodes[number]>(d => d.tx).strength(0.35))
    .force('y', forceY<typeof nodes[number]>(d => d.py).strength(0.15))
    .force('collision', forceCollide(row / 2)).tick(24)

  const placed: typeof nodes = []
  for (const node of nodes) {
    const half = node.width / 2 + 2
    node.x = Math.min(width - half, Math.max(half, node.x))
    const nearestY = Math.min(height - row / 2, Math.max(row / 2, node.y))
    for (const offset of [0, -1, 1, -2, 2, -3, 3]) {
      const y = nearestY + offset * row
      if (y < row / 2 || y > height - row / 2) continue
      if (placed.some(p => Math.abs(p.y - y) < row && Math.abs(p.x - node.x) < (p.width + node.width) / 2 + 4)) continue
      node.y = y
      placed.push(node)
      break
    }
  }
  return placed
}

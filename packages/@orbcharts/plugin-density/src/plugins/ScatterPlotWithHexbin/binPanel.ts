import { hexbin } from 'd3-hexbin'

interface Projected<T> {
  x: number
  y: number
  datum: T
}

/** d3-hexbin 的 extent 不會裁切資料；先選出視窗內的有效點，避免外部資料影響密度與 Tooltip。 */
export function binPanel<T> (
  points: Projected<T>[], width: number, height: number, radius: number
) {
  const layout = hexbin<Projected<T>>().x(p => p.x).y(p => p.y).radius(radius)
  const visible = points.filter(p => Number.isFinite(p.x) && Number.isFinite(p.y)
    && p.x >= 0 && p.x <= width && p.y >= 0 && p.y <= height)
  const bins = width > 0 && height > 0 ? layout(visible) : []
  return {
    path: layout.hexagon(),
    cells: bins.map(bin => ({ x: bin.x, y: bin.y, members: bin.map(p => p.datum) }))
  }
}

/** 尖頂正六角形的命中範圍（座標相對於箱中心）。 */
export function containsHexagon (x: number, y: number, radius: number): boolean {
  const dx = Math.abs(x)
  return dx <= Math.sqrt(3) * radius / 2 && Math.abs(y) + dx / Math.sqrt(3) <= radius
}

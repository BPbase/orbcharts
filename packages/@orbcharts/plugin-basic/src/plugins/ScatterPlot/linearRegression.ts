/** 以中心化的最小平方法擬合 Y，回傳位於觀測 X 範圍兩端的點。 */
export function linearRegression(points: ReadonlyArray<{ x: number, y: number }>) {
  const valid = points.filter(p => Number.isFinite(p.x) && Number.isFinite(p.y))
  if (valid.length < 2) return null
  // 先平移原點，避免時間戳記等大數值在計算斜率時相消。
  const origin = valid[0]
  const meanX = valid.reduce((sum, p) => sum + (p.x - origin.x), 0) / valid.length
  const meanY = valid.reduce((sum, p) => sum + (p.y - origin.y), 0) / valid.length
  let xx = 0, xy = 0, minX = origin.x, maxX = origin.x
  for (const p of valid) {
    const dx = (p.x - origin.x) - meanX
    xx += dx * dx
    xy += dx * ((p.y - origin.y) - meanY)
    minX = Math.min(minX, p.x)
    maxX = Math.max(maxX, p.x)
  }
  if (!xx) return null
  const predict = (x: number) => origin.y + meanY + ((x - origin.x) - meanX) * (xy / xx)
  return { x1: minX, y1: predict(minX), x2: maxX, y2: predict(maxX) }
}

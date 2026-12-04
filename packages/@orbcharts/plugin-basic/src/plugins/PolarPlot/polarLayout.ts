import * as d3 from 'd3'
import type { ComputedDatumGrid } from '../../types/ComputedData'
import type { Layout } from '../../types/PluginParams'
import type { StackLayout } from '../../utils/stackLayout'
import type { PolarGeometry, PolarValueScale } from './types'

const TWO_PI = Math.PI * 2

/** 極座標轉笛卡兒座標（0 弧度朝正上方 12 點鐘方向，順時針增加；與 d3.arc / d3.lineRadial 一致） */
export function polarToCartesian (
  cx: number,
  cy: number,
  radius: number,
  angle: number
): { x: number; y: number } {
  return {
    x: cx + radius * Math.sin(angle),
    y: cy - radius * Math.cos(angle)
  }
}

/** 計算由圓心出發的極座標半徑與角度（[0, 2π)，0 朝正上方順時針） */
export function cartesianToPolar (
  cx: number,
  cy: number,
  x: number,
  y: number
): { radius: number; angle: number } {
  const dx = x - cx
  const dy = y - cy
  const radius = Math.hypot(dx, dy)
  let angle = Math.atan2(dx, -dy)
  if (angle < 0) angle += TWO_PI
  return { radius, angle }
}

/** 判斷角度是否落在 [startAngle, endAngle] 扇區範圍內（支援負角度、大於 2π 與反向角度） */
export function isAngleInArc (angle: number, startAngle: number, endAngle: number): boolean {
  const low = Math.min(startAngle, endAngle)
  const high = Math.max(startAngle, endAngle)
  const span = high - low
  if (span <= 0) return false
  if (span >= TWO_PI - 1e-9) return true
  const rel = (((angle - low) % TWO_PI) + TWO_PI) % TWO_PI
  return rel <= span + 1e-9
}

/** 計算極座標的中心與內外半徑（px） */
export function computePolarGeometry (
  layout: Layout,
  options: {
    startAngle: number
    endAngle: number
    innerRadiusRatio: number
    outerRadiusRatio: number
  }
): PolarGeometry {
  const availW = Math.max(0, layout.width)
  const availH = Math.max(0, layout.height)
  const halfMin = Math.min(availW, availH) / 2
  const outerRatio = Math.max(0.05, Math.min(1, options.outerRadiusRatio))
  const innerRatio = Math.max(0, Math.min(outerRatio - 0.02, options.innerRadiusRatio))
  return {
    cx: layout.left + availW / 2,
    cy: layout.top + availH / 2,
    innerRadius: halfMin * innerRatio,
    outerRadius: halfMin * outerRatio,
    startAngle: options.startAngle,
    endAngle: options.endAngle
  }
}

/**
 * 計算徑向數值軸的 domain（套用 auto/min/max 與 nice 刻度）
 */
export function computePolarValueDomain (
  extent: [number, number],
  scaleDomain: PolarValueScale['scaleDomain'],
  options?: { tickCount?: number; normalized?: boolean }
): [number, number] {
  const tickCount = options?.tickCount ?? 5
  const [extMin, extMax] = extent
  const safeMin = Number.isFinite(extMin) ? extMin : 0
  const safeMax = Number.isFinite(extMax) ? extMax : 0

  let minVal: number
  if (typeof scaleDomain[0] === 'number') {
    minVal = scaleDomain[0]
  } else if (scaleDomain[0] === 'min') {
    minVal = safeMin
  } else {
    minVal = Math.min(0, safeMin)
  }

  let maxVal: number
  if (typeof scaleDomain[1] === 'number') {
    maxVal = scaleDomain[1]
  } else if (scaleDomain[1] === 'max') {
    maxVal = safeMax
  } else if (options?.normalized) {
    maxVal = Math.max(1, safeMax)
  } else {
    maxVal = Math.max(0, safeMax)
  }

  if (minVal === maxVal) {
    maxVal = minVal === 0 ? 1 : minVal + Math.abs(minVal) * 0.2
  }
  if (minVal > maxVal) {
    const tmp = minVal
    minVal = maxVal
    maxVal = tmp
  }

  // 對 'auto' 的端點套用 d3.nice，讓外圈刻度整齊
  if (!options?.normalized && (scaleDomain[0] === 'auto' || scaleDomain[1] === 'auto')) {
    const niceDomain = d3.scaleLinear().domain([minVal, maxVal]).nice(tickCount).domain()
    if (scaleDomain[0] === 'auto') {
      minVal = niceDomain[0]
    }
    if (scaleDomain[1] === 'auto') {
      maxVal = niceDomain[1]
    }
  }

  return [minVal, maxVal]
}

/** 產生徑向數值軸刻度陣列 */
export function computePolarTicks (domain: [number, number], tickCount: number): number[] {
  const count = Math.max(2, Math.round(tickCount))
  const scale = d3.scaleLinear().domain(domain)
  const ticks = scale.ticks(count)
  if (ticks.length >= 2) {
    return ticks
  }
  // 退化情況：均分產生刻度
  const [d0, d1] = domain
  const out: number[] = []
  for (let i = 0; i <= count; i++) {
    out.push(d0 + ((d1 - d0) * i) / count)
  }
  return out
}

/** 建立數值 → 徑向半徑（px）線性比例尺 */
export function createRadialScale (
  domain: [number, number],
  geometry: Pick<PolarGeometry, 'innerRadius' | 'outerRadius'>
): d3.ScaleLinear<number, number> {
  return d3.scaleLinear()
    .domain(domain)
    .range([geometry.innerRadius, geometry.outerRadius])
    .clamp(true)
}

/**
 * 計算各類別的角度位置（弧度）：
 * - align = 'vertex'（Radar）：類別直接落在軸線頂點上；完整一圈均分 N 份，非完整一圈時 N 個點橫跨 startAngle..endAngle
 * - align = 'sector'（RadialBar / RadialStackedBar）：類別各占一個扇區，角度取扇區中央
 */
export function computeCategoryAngles (
  categoryCount: number,
  startAngle: number,
  endAngle: number,
  align: 'vertex' | 'sector'
): number[] {
  if (categoryCount <= 0) return []
  const span = endAngle - startAngle
  const isFullCircle = Math.abs(span) >= TWO_PI - 1e-6
  const angles: number[] = []
  for (let i = 0; i < categoryCount; i++) {
    if (align === 'sector') {
      angles.push(startAngle + ((i + 0.5) / categoryCount) * span)
    } else if (isFullCircle || categoryCount === 1) {
      angles.push(startAngle + (i / categoryCount) * span)
    } else {
      angles.push(startAngle + (i / (categoryCount - 1)) * span)
    }
  }
  return angles
}

/** 計算放射軸線角度（vertex 模式對齊各類別頂點；sector 模式對齊各扇區邊界） */
export function computeSpokeAngles (
  categoryCount: number,
  startAngle: number,
  endAngle: number,
  align: 'vertex' | 'sector'
): number[] {
  if (categoryCount <= 0) return []
  if (align === 'vertex') {
    return computeCategoryAngles(categoryCount, startAngle, endAngle, 'vertex')
  }
  const span = endAngle - startAngle
  const isFullCircle = Math.abs(span) >= TWO_PI - 1e-6
  const count = isFullCircle ? categoryCount : categoryCount + 1
  const angles: number[] = []
  for (let i = 0; i < count; i++) {
    angles.push(startAngle + (i / categoryCount) * span)
  }
  return angles
}

// ---- Radar layout ----

export interface RadarVertexItem {
  id: string
  datum: ComputedDatumGrid
  seriesIndex: number
  categoryIndex: number
  angle: number
  radius: number
  x: number
  y: number
  color: string
}

export interface RadarSeriesItem {
  series: string
  seriesIndex: number
  color: string
  vertices: RadarVertexItem[]
}

/** 計算雷達圖各系列的頂點位置與極座標 */
export function computeRadarLayout (
  visibleData: ComputedDatumGrid[][],
  categoryCount: number,
  domain: [number, number],
  geometry: PolarGeometry
): RadarSeriesItem[] {
  if (categoryCount <= 0 || visibleData.length === 0) return []
  const angles = computeCategoryAngles(categoryCount, geometry.startAngle, geometry.endAngle, 'vertex')
  const rScale = createRadialScale(domain, geometry)
  const result: RadarSeriesItem[] = []

  for (let s = 0; s < visibleData.length; s++) {
    const seriesRow = visibleData[s]
    if (!seriesRow || seriesRow.length === 0) continue

    // 依 categoryIndex 對應每個類別的數值
    const vertices: RadarVertexItem[] = []
    for (const datum of seriesRow) {
      if (!datum || datum.visible === false || datum.value == null || !Number.isFinite(datum.value)) {
        continue
      }
      const cIdx = datum.categoryIndex
      if (cIdx < 0 || cIdx >= categoryCount) continue
      const angle = angles[cIdx]
      const radius = rScale(datum.value)
      const { x, y } = polarToCartesian(geometry.cx, geometry.cy, radius, angle)
      vertices.push({
        id: datum.id,
        datum,
        seriesIndex: datum.seriesIndex,
        categoryIndex: cIdx,
        angle,
        radius,
        x,
        y,
        color: datum.color
      })
    }

    vertices.sort((a, b) => a.categoryIndex - b.categoryIndex)
    if (vertices.length > 0) {
      result.push({
        series: vertices[0].datum.series,
        seriesIndex: vertices[0].seriesIndex,
        color: vertices[0].color,
        vertices
      })
    }
  }
  return result
}

/** 雷達圖命中判斷：優先命中頂點圓點，其次判斷點是否落在多邊形內並回傳該系列最近的頂點 */
export function hitTestRadar (
  seriesList: RadarSeriesItem[],
  x: number,
  y: number,
  hitRadius: number
): RadarVertexItem | null {
  // 1. 優先命中最近的頂點（反序確保上層優先）
  let nearestVertex: RadarVertexItem | null = null
  let nearestDist = hitRadius
  for (let s = seriesList.length - 1; s >= 0; s--) {
    for (const v of seriesList[s].vertices) {
      const dist = Math.hypot(x - v.x, y - v.y)
      if (dist <= nearestDist) {
        nearestDist = dist
        nearestVertex = v
      }
    }
  }
  if (nearestVertex) return nearestVertex

  // 2. 若點落在某系列多邊形內，回傳該系列距離滑鼠最近的頂點
  for (let s = seriesList.length - 1; s >= 0; s--) {
    const verts = seriesList[s].vertices
    if (verts.length < 3) continue
    const polygon: [number, number][] = verts.map(v => [v.x, v.y])
    if (d3.polygonContains(polygon, [x, y])) {
      let best = verts[0]
      let bestDist = Infinity
      for (const v of verts) {
        const d = Math.hypot(x - v.x, y - v.y)
        if (d < bestDist) {
          bestDist = d
          best = v
        }
      }
      return best
    }
  }
  return null
}

// ---- RadialBar & RadialStackedBar layout ----

export interface PolarArcItem {
  id: string
  datum: ComputedDatumGrid
  seriesIndex: number
  categoryIndex: number
  startAngle: number
  endAngle: number
  innerRadius: number
  outerRadius: number
  color: string
  /** 堆疊起點數值（RadialStackedBar 專用） */
  stackStart?: number
  /** 堆疊終點數值（RadialStackedBar 專用） */
  stackEnd?: number
}

/** 計算群組放射長條（RadialBar）的弧形幾何 */
export function computeRadialBarLayout (
  visibleData: ComputedDatumGrid[][],
  categoryCount: number,
  domain: [number, number],
  geometry: PolarGeometry,
  options: {
    padAngle: number
    barPadding: number
  }
): PolarArcItem[] {
  if (categoryCount <= 0 || visibleData.length === 0) return []
  const span = geometry.endAngle - geometry.startAngle
  if (Math.abs(span) < 1e-9) return []

  const rScale = createRadialScale(domain, geometry)
  const baseValue = Math.max(domain[0], Math.min(domain[1], 0))
  const baseRadius = rScale(baseValue)

  const sign = span >= 0 ? 1 : -1
  const absCategoryStep = Math.abs(span) / categoryCount
  const effectivePad = Math.min(Math.max(0, options.padAngle), absCategoryStep * 0.6)
  const groupSpan = Math.max(0, absCategoryStep - effectivePad)

  // 只計入有至少一筆可見資料的 series，確保隱藏某個 series 後其餘長條填滿扇區
  const activeSeries = visibleData.filter(row => row.some(d => d && d.visible !== false && d.value != null))
  const seriesCount = activeSeries.length
  if (seriesCount === 0) return []

  const effectiveBarPad = seriesCount > 1
    ? Math.min(Math.max(0, options.barPadding), (groupSpan * 0.5) / (seriesCount - 1))
    : 0
  const barAngleWidth = Math.max(0, (groupSpan - effectiveBarPad * (seriesCount - 1)) / seriesCount)

  const items: PolarArcItem[] = []
  for (let sSlot = 0; sSlot < seriesCount; sSlot++) {
    const row = activeSeries[sSlot]
    for (const datum of row) {
      if (!datum || datum.visible === false || datum.value == null || !Number.isFinite(datum.value)) {
        continue
      }
      const cIdx = datum.categoryIndex
      if (cIdx < 0 || cIdx >= categoryCount) continue

      const sectorOffset = cIdx * absCategoryStep + effectivePad / 2
      const barStartOffset = sectorOffset + sSlot * (barAngleWidth + effectiveBarPad)
      const a0 = geometry.startAngle + sign * barStartOffset
      const a1 = geometry.startAngle + sign * (barStartOffset + barAngleWidth)
      const valRadius = rScale(datum.value)
      const innerR = Math.min(baseRadius, valRadius)
      const outerR = Math.max(baseRadius, valRadius)

      items.push({
        id: datum.id,
        datum,
        seriesIndex: datum.seriesIndex,
        categoryIndex: cIdx,
        startAngle: Math.min(a0, a1),
        endAngle: Math.max(a0, a1),
        innerRadius: innerR,
        outerRadius: outerR,
        color: datum.color
      })
    }
  }
  return items
}

/** 計算放射堆疊長條（RadialStackedBar）的弧形幾何（複用 utils/stackLayout 的計算結果） */
export function computeRadialStackedBarLayout (
  visibleData: ComputedDatumGrid[][],
  stackLayout: StackLayout,
  categoryCount: number,
  domain: [number, number],
  geometry: PolarGeometry,
  options: {
    padAngle: number
    barPadding: number
  }
): PolarArcItem[] {
  if (categoryCount <= 0 || visibleData.length === 0) return []
  const span = geometry.endAngle - geometry.startAngle
  if (Math.abs(span) < 1e-9) return []

  const rScale = createRadialScale(domain, geometry)
  const sign = span >= 0 ? 1 : -1
  const absCategoryStep = Math.abs(span) / categoryCount
  const effectivePad = Math.min(Math.max(0, options.padAngle), absCategoryStep * 0.6)
  const groupSpan = Math.max(0, absCategoryStep - effectivePad)

  const groupAmount = Math.max(1, stackLayout.groupAmount)
  const effectiveBarPad = groupAmount > 1
    ? Math.min(Math.max(0, options.barPadding), (groupSpan * 0.5) / (groupAmount - 1))
    : 0
  const barAngleWidth = Math.max(0, (groupSpan - effectiveBarPad * (groupAmount - 1)) / groupAmount)

  const items: PolarArcItem[] = []
  for (let s = 0; s < visibleData.length; s++) {
    const row = visibleData[s]
    const stackRow = stackLayout.data[s]
    if (!row || !stackRow) continue

    for (let c = 0; c < row.length; c++) {
      const datum = row[c]
      const stackCell = stackRow[c]
      if (!datum || !stackCell || datum.visible === false || datum.value == null || !Number.isFinite(datum.value)) {
        continue
      }
      const cIdx = datum.categoryIndex
      if (cIdx < 0 || cIdx >= categoryCount) continue

      const gIdx = Math.max(0, Math.min(groupAmount - 1, stackCell.stackGroupIndex))
      const sectorOffset = cIdx * absCategoryStep + effectivePad / 2
      const barStartOffset = sectorOffset + gIdx * (barAngleWidth + effectiveBarPad)
      const a0 = geometry.startAngle + sign * barStartOffset
      const a1 = geometry.startAngle + sign * (barStartOffset + barAngleWidth)

      const rStart = rScale(stackCell.stackStart)
      const rEnd = rScale(stackCell.stackEnd)
      const innerR = Math.min(rStart, rEnd)
      const outerR = Math.max(rStart, rEnd)

      items.push({
        id: datum.id,
        datum,
        seriesIndex: datum.seriesIndex,
        categoryIndex: cIdx,
        startAngle: Math.min(a0, a1),
        endAngle: Math.max(a0, a1),
        innerRadius: innerR,
        outerRadius: outerR,
        color: datum.color,
        stackStart: stackCell.stackStart,
        stackEnd: stackCell.stackEnd
      })
    }
  }
  return items
}

/** 判斷畫布座標 (x, y) 是否命中某個極座標弧形長條 */
export function hitTestPolarArc (
  items: PolarArcItem[],
  cx: number,
  cy: number,
  x: number,
  y: number
): PolarArcItem | null {
  const { radius, angle } = cartesianToPolar(cx, cy, x, y)
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i]
    if (
      radius >= item.innerRadius &&
      radius <= item.outerRadius &&
      isAngleInArc(angle, item.startAngle, item.endAngle)
    ) {
      return item
    }
  }
  return null
}

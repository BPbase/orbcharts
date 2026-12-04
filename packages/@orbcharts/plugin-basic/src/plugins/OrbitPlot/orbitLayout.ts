// OrbitPlot 的軌道版面：泡泡大小、每個泡泡所在軌道的半徑、軌道線（OrbitRing）的位置
// 與 Plugin 無關的純函式，OrbitBubble（svg 與 canvas）與 OrbitRing 共用

/**
 * 泡泡排在哪個軌道：
 * - 'series'：每個 series 一個同心軌道（第一個 series 在最內圈）
 * - 'value'：數值越大越靠近中心（最大值在中心、最小值在最外圈）
 */
export type OrbitRadiusBy = 'series' | 'value'

export interface OrbitDatumInput {
  id: string
  series: string
  value: number | null
  visible: boolean
}

export interface OrbitRingInfo {
  /** 軌道半徑 */
  radius: number
  /** radiusBy 為 'series' 時為 series 名稱 */
  series?: string
  /** radiusBy 為 'value' 時為該軌道代表的數值 */
  value?: number
}

export interface OrbitLayout {
  /** 圓心（圖表座標） */
  cx: number
  cy: number
  /** 繪圖區內切圓的半徑 */
  outerRadius: number
  /** 軌道可用的最大半徑（扣除最大泡泡的半徑，讓外圈的泡泡不超出繪圖區） */
  orbitRadius: number
  /** 每筆資料的泡泡半徑（只有顯示中且有正值的資料） */
  bubbleRadius: Map<string, number>
  /** 每筆資料所在軌道的半徑 */
  targetRadius: Map<string, number>
  /** radiusBy 為 'series' 時的各軌道 */
  seriesOrbits: OrbitRingInfo[]
  /** radiusBy 為 'value' 時的數值範圍；數值對應到軌道半徑見 valueToRadius */
  valueDomain: [number, number] | null
}

/** radiusBy 'value' 時泡泡面積總和占繪圖區內切圓面積的比例（數值大的泡泡集中在中心，比例較小以減少擁擠） */
export const ORBIT_BUBBLE_AREA_RATIO = 0.15
/** 軌道可用半徑的下限（占內切圓半徑的比例），避免泡泡很大時軌道擠在中心 */
const MIN_ORBIT_RADIUS_RATIO = 0.35
/** radiusBy 'series' 時，軌道上泡泡之間保留的周長比例（1.25 為多 25%） */
const ORBIT_CIRCUMFERENCE_SLACK = 1.25
/** radiusBy 'series' 時，相鄰軌道之間除了泡泡半徑外的間距（占兩圈最大泡泡半徑和的比例） */
const ORBIT_GAP_RATIO = 0.35

/**
 * radiusBy 'series' 的軌道半徑（未縮放的單位，與 radii 相同）：
 * 每圈的周長放得下該圈所有泡泡（含間距），相鄰兩圈至少相隔兩圈最大泡泡的半徑和（含間距）。
 * 回傳各圈半徑與最外圈泡泡的外緣（用來縮放到繪圖區）
 */
export function calcSeriesOrbitRadii (radiiBySeries: number[][]): { radii: number[], extent: number } {
  const radii: number[] = []
  let previousMax = 0
  radiiBySeries.forEach((bubbleRadii, i) => {
    const maxR = Math.max(0, ...bubbleRadii)
    // 周長：泡泡直徑總和（含間距）
    const byCircumference = bubbleRadii.reduce((sum, r) => sum + 2 * r, 0) * ORBIT_CIRCUMFERENCE_SLACK / (2 * Math.PI)
    const byPrevious = i === 0
      ? maxR * (1 + ORBIT_GAP_RATIO)
      : radii[i - 1] + (previousMax + maxR) * (1 + ORBIT_GAP_RATIO)
    radii.push(Math.max(byCircumference, byPrevious))
    previousMax = maxR
  })
  const extent = radii.length ? radii[radii.length - 1] + previousMax : 0
  return { radii, extent }
}

export function isOrbitDatumVisible (datum: OrbitDatumInput): boolean {
  return datum.visible !== false && datum.value != null && Number.isFinite(datum.value) && datum.value > 0
}

/**
 * radiusBy 為 'value' 時，數值對應到軌道半徑：最大值在中心（0）、最小值在 orbitRadius；
 * 數值範圍只有一個值時放在 orbitRadius 的一半
 */
export function valueToRadius (value: number, valueDomain: [number, number], orbitRadius: number): number {
  const [min, max] = valueDomain
  if (max === min) return orbitRadius / 2
  const t = Math.max(0, Math.min(1, (value - min) / (max - min)))
  return orbitRadius * (1 - t)
}

export function calcOrbitLayout ({ data, seriesLabels, radiusBy, left, top, width, height, bubbleAreaRatio = ORBIT_BUBBLE_AREA_RATIO }: {
  data: OrbitDatumInput[]
  /** series 的順序（第一個在最內圈） */
  seriesLabels: string[]
  radiusBy: OrbitRadiusBy
  left: number
  top: number
  width: number
  height: number
  bubbleAreaRatio?: number
}): OrbitLayout {
  const cx = left + width / 2
  const cy = top + height / 2
  const outerRadius = Math.max(0, Math.min(width, height) / 2)
  const visible = data.filter(isOrbitDatumVisible)
  const total = visible.reduce((sum, d) => sum + (d.value as number), 0)

  // 泡泡面積依數值（未縮放：面積總和為內切圓面積的 bubbleAreaRatio）
  const bubbleRadius = new Map<string, number>()
  visible.forEach(d => {
    bubbleRadius.set(d.id, total > 0 ? outerRadius * Math.sqrt(bubbleAreaRatio * (d.value as number) / total) : 0)
  })

  const targetRadius = new Map<string, number>()
  let seriesOrbits: OrbitRingInfo[] = []
  let valueDomain: [number, number] | null = null
  let orbitRadius: number

  if (radiusBy === 'value') {
    const maxBubbleRadius = Math.max(0, ...bubbleRadius.values())
    orbitRadius = Math.max(outerRadius * MIN_ORBIT_RADIUS_RATIO, outerRadius - maxBubbleRadius)
    if (visible.length) {
      const values = visible.map(d => d.value as number)
      valueDomain = [Math.min(...values), Math.max(...values)]
      visible.forEach(d => targetRadius.set(d.id, valueToRadius(d.value as number, valueDomain!, orbitRadius)))
    }
  } else {
    // 只為有顯示中資料的 series 建立軌道（依 seriesLabels 的順序）
    const visibleSeries = new Set(visible.map(d => d.series))
    const orbitSeries = seriesLabels.filter(label => visibleSeries.has(label))
    const { radii, extent } = calcSeriesOrbitRadii(orbitSeries.map(series => {
      return visible.filter(d => d.series === series).map(d => bubbleRadius.get(d.id)!)
    }))
    // 軌道與泡泡一起縮放，讓最外圈泡泡的外緣剛好在內切圓上
    const scale = extent > 0 ? outerRadius / extent : 1
    bubbleRadius.forEach((r, id) => bubbleRadius.set(id, r * scale))
    seriesOrbits = orbitSeries.map((series, i) => ({ series, radius: radii[i] * scale }))
    orbitRadius = seriesOrbits.length ? seriesOrbits[seriesOrbits.length - 1].radius : outerRadius / 2
    const radiusOfSeries = new Map(seriesOrbits.map(orbit => [orbit.series!, orbit.radius]))
    visible.forEach(d => targetRadius.set(d.id, radiusOfSeries.get(d.series) ?? orbitRadius))
  }

  return { cx, cy, outerRadius, orbitRadius, bubbleRadius, targetRadius, seriesOrbits, valueDomain }
}

// @ts-ignore venn.js 未隨附型別宣告，改引入其建置入口避免 jsnext:main 內部硬編碼 ../node_modules/fmin 在 pnpm 下解析失敗
import * as vennNamespace from 'venn.js/build/venn.js'
import type { ComputedDatumSeries, Layout, SetPlotVennParams } from './types'

/**
 * SetPlot 文氏圖版面計算（基於 venn.js，供 SVG / Canvas 版與單元測試共用）
 * - 解析 series 資料中的單一集合與交集（以 intersectionSeparator 分隔，如 'Web & Mobile'）
 * - 透過 venn.js 計算等面積比例的圓形位置、標準化方向、文字質心與交集區域路徑
 */

interface VennCircle {
  x: number
  y: number
  radius: number
}

interface VennAreaInput {
  sets: string[]
  size: number
}

interface VennApi {
  venn: (areas: VennAreaInput[]) => Record<string, VennCircle>
  normalizeSolution: (
    solution: Record<string, VennCircle>,
    orientation?: number,
    orientationOrder?: null
  ) => Record<string, VennCircle>
  scaleSolution: (
    solution: Record<string, VennCircle>,
    width: number,
    height: number,
    padding: number
  ) => Record<string, VennCircle>
  computeTextCentres: (
    circles: Record<string, VennCircle>,
    areas: VennAreaInput[]
  ) => Record<string, { x: number, y: number, disjoint?: boolean }>
  intersectionAreaPath: (circles: VennCircle[]) => string
}

const vennApi: VennApi = ((vennNamespace as unknown as { default?: VennApi }).default?.venn
  ? (vennNamespace as unknown as { default: VennApi }).default
  : vennNamespace) as unknown as VennApi

export interface ParsedSetArea {
  sets: string[]
  setKey: string
  size: number
  datum: ComputedDatumSeries
}

export interface VennSetCircleDatum {
  id: string
  setName: string
  cx: number
  cy: number
  r: number
  size: number
  labelX: number
  labelY: number
  datum: ComputedDatumSeries
}

export interface VennIntersectionDatum {
  id: string
  sets: string[]
  setKey: string
  size: number
  path: string
  labelX: number
  labelY: number
  datum: ComputedDatumSeries
}

export interface VennLayoutResult {
  circles: VennSetCircleDatum[]
  intersections: VennIntersectionDatum[]
}

/** 將單筆 series 資料名稱拆解為去重後的集合名稱清單 */
export function parseSetNames (rawLabel: string, separator: string): string[] {
  const sep = separator || '&'
  const parts = rawLabel
    .split(sep)
    .map(s => s.trim())
    .filter(Boolean)
  return Array.from(new Set(parts))
}

/** 產生與集合順序無關的正規鍵值 */
export function makeCanonicalSetKey (sets: string[]): string {
  return [...sets].sort().join('\u0000')
}

/**
 * 將 OrbCharts 的 series 資料轉換為 venn.js 所需的集合與交集面積清單：
 * - 自動合併同集合組合的重複項目、補齊遺漏的單一集合基底，並確保交集面積不超過所屬任一單一集合
 */
export function buildVennAreas (
  datums: ComputedDatumSeries[],
  separator: string
): { areas: ParsedSetArea[], baseSetOrder: string[] } {
  const areaMap = new Map<string, ParsedSetArea>()
  const baseSetOrder: string[] = []
  const seenBase = new Set<string>()

  for (const datum of datums) {
    const value = datum.value ?? 0
    if (value <= 0 || Number.isNaN(value)) continue
    const rawName = datum.series || datum.name || datum.id
    const sets = parseSetNames(rawName, separator)
    if (!sets.length) continue

    for (const s of sets) {
      if (!seenBase.has(s)) {
        seenBase.add(s)
        baseSetOrder.push(s)
      }
    }

    const key = makeCanonicalSetKey(sets)
    const existing = areaMap.get(key)
    if (existing) {
      existing.size += value
    } else {
      areaMap.set(key, {
        sets,
        setKey: key,
        size: value,
        datum
      })
    }
  }

  // 確保每個出現在交集中的基底集合都存在，且基底面積至少大於等於其任一交集
  for (const area of Array.from(areaMap.values())) {
    if (area.sets.length < 2) continue
    for (const setName of area.sets) {
      const baseKey = makeCanonicalSetKey([setName])
      const existingBase = areaMap.get(baseKey)
      if (!existingBase) {
        areaMap.set(baseKey, {
          sets: [setName],
          setKey: baseKey,
          size: area.size,
          datum: {
            ...area.datum,
            id: `venn-set-${setName}`,
            name: setName,
            series: setName,
            value: area.size
          }
        })
      } else if (existingBase.size < area.size) {
        existingBase.size = area.size
      }
    }
  }

  // 依集合階數由小到大排列（先 1-set 圓，再 2-set、3-set 交集）
  const areas = Array.from(areaMap.values()).sort((a, b) => {
    if (a.sets.length !== b.sets.length) return a.sets.length - b.sets.length
    return baseSetOrder.indexOf(a.sets[0]) - baseSetOrder.indexOf(b.sets[0])
  })

  return { areas, baseSetOrder }
}

/** 計算文氏圖所有圓形、交集路徑與標籤質心 */
export function computeVennLayout ({
  layout,
  visibleComputedData,
  layerParams
}: {
  layout: Layout
  visibleComputedData: ComputedDatumSeries[]
  layerParams: SetPlotVennParams
}): VennLayoutResult {
  const width = Math.max(0, layout.width)
  const height = Math.max(0, layout.height)
  if (width <= 0 || height <= 0 || !visibleComputedData.length) {
    return { circles: [], intersections: [] }
  }

  const { areas } = buildVennAreas(visibleComputedData, layerParams.intersectionSeparator)
  if (!areas.length) {
    return { circles: [], intersections: [] }
  }

  const vennInput: VennAreaInput[] = areas.map(a => ({ sets: a.sets, size: a.size }))

  let scaled: Record<string, VennCircle>
  try {
    const raw = vennApi.venn(vennInput)
    const normalized = vennApi.normalizeSolution(raw, layerParams.orientation, null)
    const innerPad = Math.max(8, layerParams.strokeWidth * 2)
    scaled = vennApi.scaleSolution(normalized, width, height, innerPad)
  } catch {
    return { circles: [], intersections: [] }
  }

  const textCentres = vennApi.computeTextCentres(scaled, vennInput)

  const circles: VennSetCircleDatum[] = []
  const intersections: VennIntersectionDatum[] = []

  for (const area of areas) {
    const vennKey = area.sets.join(',')
    const centre = textCentres[vennKey]

    if (area.sets.length === 1) {
      const setName = area.sets[0]
      const c = scaled[setName]
      if (!c || !Number.isFinite(c.x) || !Number.isFinite(c.y) || !(c.radius > 0)) continue
      circles.push({
        id: area.datum.id,
        setName,
        cx: c.x,
        cy: c.y,
        r: c.radius,
        size: area.size,
        labelX: centre && Number.isFinite(centre.x) ? centre.x : c.x,
        labelY: centre && Number.isFinite(centre.y) ? centre.y : c.y,
        datum: area.datum
      })
    } else {
      const memberCircles = area.sets.map(s => scaled[s]).filter(Boolean)
      if (memberCircles.length !== area.sets.length) continue
      const path = (vennApi.intersectionAreaPath(memberCircles) ?? '').trim()
      if (!path) continue
      const fallbackX = memberCircles.reduce((sum, c) => sum + c.x, 0) / memberCircles.length
      const fallbackY = memberCircles.reduce((sum, c) => sum + c.y, 0) / memberCircles.length
      intersections.push({
        id: area.datum.id,
        sets: area.sets,
        setKey: area.setKey,
        size: area.size,
        path,
        labelX: centre && Number.isFinite(centre.x) ? centre.x : fallbackX,
        labelY: centre && Number.isFinite(centre.y) ? centre.y : fallbackY,
        datum: area.datum
      })
    }
  }

  // 交集依階數由低到高排列（高階如 3-way 畫在上層、命中優先權最高）
  intersections.sort((a, b) => a.sets.length - b.sets.length)

  return { circles, intersections }
}

/** 判斷滑鼠座標（局部座標）是否命中任一集合圓形 */
export function hitTestVennCircle (
  circles: VennSetCircleDatum[],
  localX: number,
  localY: number
): VennSetCircleDatum | null {
  for (let i = circles.length - 1; i >= 0; i--) {
    const c = circles[i]
    const dx = localX - c.cx
    const dy = localY - c.cy
    if (dx * dx + dy * dy <= c.r * c.r) {
      return c
    }
  }
  return null
}

/** 格式化文氏圖顯示數值 */
export function formatVennValue (value: number): string {
  return Number.isInteger(value) ? value.toLocaleString('en-US') : value.toFixed(1)
}

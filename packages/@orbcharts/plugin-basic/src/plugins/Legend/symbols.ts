import { getExplicitLayerParams, type PluginInfo } from '@orbcharts/core'
import type { LegendMark } from '../../../../../shared/legendSymbols'
import type { LegendDatum, LegendLegendParams, LegendSymbol } from './types'

export type Shape = Exclude<LegendSymbol, 'auto'>
type Marker = 'circle' | 'hollowCircle'

export interface SymbolStyle {
  shape: Shape
  dash?: string
  outline?: boolean
  marker?: Marker
}

export interface LegendEntry extends SymbolStyle {
  label: string
  color: string
}

const sizes: Record<Shape, [number, number]> = {
  rect: [14, 14], circle: [10, 10], hollowCircle: [10, 10], line: [24, 2],
  lineCircle: [24, 10], lineHollowCircle: [24, 10], area: [24, 14], triangle: [14, 14]
}

export function isLegendSymbol(value: unknown): value is LegendSymbol {
  return value === 'auto' || (typeof value === 'string' && Object.prototype.hasOwnProperty.call(sizes, value))
}

// 在格式化或複製參數之前讀取來源。明寫的新欄位（包括 auto、0）優先。
export function resolveLegendParams(p: LegendLegendParams): LegendLegendParams {
  const e = getExplicitLayerParams(p)
  const legacy = e.listRectWidth !== undefined || e.listRectHeight !== undefined || e.listRectRadius !== undefined
  return {
    ...p,
    symbol: e.symbol ?? (legacy ? 'rect' : p.symbol),
    symbolWidth: e.symbolWidth ?? e.listRectWidth ?? p.symbolWidth,
    symbolHeight: e.symbolHeight ?? e.listRectHeight ?? p.symbolHeight,
    symbolRectRadius: e.symbolRectRadius ?? e.listRectRadius ?? p.symbolRectRadius,
    colorBarThickness: e.colorBarThickness ?? e.listRectHeight ?? p.colorBarThickness
  }
}

export function symbolSize(shape: Shape, { symbolWidth, symbolHeight }: Pick<LegendLegendParams, 'symbolWidth' | 'symbolHeight'>) {
  const [w, h] = sizes[shape]
  return {
    width: symbolWidth === 'auto' ? w : Math.max(0, symbolWidth),
    height: symbolHeight === 'auto' ? h : Math.max(0, symbolHeight)
  }
}

function point(fill: unknown, stroke: unknown, width: unknown): Marker | undefined {
  if (fill !== 'background' && fill !== 'none') return 'circle'
  return stroke !== 'none' && width !== 0 ? 'hollowCircle' : undefined
}

function line(marker?: Marker, dash?: string): SymbolStyle {
  const shape = marker === 'circle' ? 'lineCircle' : marker === 'hollowCircle' ? 'lineHollowCircle' : 'line'
  return dash ? { shape, dash } : { shape }
}

const rect: SymbolStyle = { shape: 'rect' }

// 僅組合同一個 Plot 內的圖層。輔助線及群組外框不覆蓋主要圖形。
export function plotSymbol({ shared, shownLayers, params }: PluginInfo): SymbolStyle {
  let area = false
  let hasLine = false
  let marker: Marker | undefined
  let dash: string | undefined
  let secondary: SymbolStyle | undefined
  let main: SymbolStyle | undefined
  for (const name of shownLayers) {
    const mark = shared['legendSymbol:' + name] as LegendMark | undefined
    const p = params[name] ?? {}
    switch (mark) {
      case 'point':
        if (!p.onlyShowHighlighted && p.radius !== 0) marker = point(p.fillColorType, p.strokeColorType, p.strokeWidth)
        break
      case 'node':
        marker = point(p.point?.fillColorType, p.point?.strokeColorType, p.point?.strokeWidth)
        break
      case 'line':
        hasLine = p.lineWidth !== 0 && p.strokeWidth !== 0
        if (hasLine && p.lineDashArray !== 'none') dash = p.lineDashArray
        break
      case 'racingLine':
        hasLine = p.strokeWidth !== 0
        if (p.pointVisible && !p.pointOnlyShowHighlighted && p.pointRadius > 0) {
          marker = point(p.pointFillColorType, p.pointStrokeColorType, p.pointStrokeWidth)
        }
        break
      case 'radar':
        area = p.fillVisible && p.fillOpacity > 0
        hasLine = p.lineWidth !== 0
        if (p.pointVisible && p.pointRadius > 0) marker = 'circle'
        break
      case 'area': area = true; break
      case 'trend':
        if (p.lineColorType === 'data') secondary = line()
        break
      case 'indicator':
        secondary = { shape: p.indicatorType === 'triangle' ? 'triangle' : 'line' }
        break
      case 'contour':
      case 'hull': secondary = { shape: 'area' }; break
      case 'circle':
        marker = point(p.fillColorType, p.strokeColorType, p.strokeWidth)
        break
      case 'rect':
      case 'triangle':
      case 'hollowCircle':
      case 'lineCircle': main = { shape: mark }; break
    }
  }
  if (main) return main
  if (area) return { shape: 'area', outline: hasLine, marker, dash }
  if (hasLine) return line(marker, dash)
  return marker ? { shape: marker } : secondary ?? rect
}

export function sameSymbol(a: SymbolStyle, b: SymbolStyle) {
  return a.shape === b.shape && a.dash === b.dash && a.marker === b.marker && a.outline === b.outline
}

export function legendSources(plugins: readonly PluginInfo[]) {
  return plugins.filter(p => p.hasVisibleDataLayer).map(p => ({
    dataset: p.params.datasetIndex as number,
    series: p.params.visibleSeries as string[] | 'all' | undefined,
    keys: p.shared.legendKeys as Record<'series' | 'category', string[]> | undefined,
    symbol: plotSymbol(p)
  }))
}

// 以來源 dataset 及最終系列名稱配對。相同標籤沿用原去重規則，衝突時不用其中一方冒充全部。
export function symbolLookup(sources: ReturnType<typeof legendSources>, byCategory: boolean) {
  const plots = sources.map(({ dataset, series, keys, symbol }) => ({
    dataset, symbol,
    series: Array.isArray(series) ? new Set(series) : undefined,
    keys: keys && new Set(byCategory ? keys.category : keys.series)
  }))
  return (rows: Pick<LegendDatum, 'datasetIndex' | 'series' | 'category'>[]): SymbolStyle => {
    let result: SymbolStyle | undefined
    for (const plot of plots) {
      if (!rows.some(row => row.datasetIndex === plot.dataset &&
        (!plot.series || plot.series.has(row.series)) &&
        (!plot.keys || plot.keys.has(byCategory ? row.category : row.series)))) continue
      if (result && !sameSymbol(result, plot.symbol)) return rect
      result = plot.symbol
    }
    return result ?? rect
  }
}

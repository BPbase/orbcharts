import type { HighlightSelection } from '../types/PluginParams'
import * as d3 from 'd3'
import { combineLatest, map, Observable, Subject } from 'rxjs'
import type { EventData, Size } from '@orbcharts/core'
import type {
  ComputedDatumGrid,
  ComputedData,
  ContainerPositionScaled,
  Layout,
  TransformData,
  GraphicStyles } from '../types'
import type { ComputedAxesDataGrid, ComputedLayoutDatumGrid, GridPlotPluginParams } from '../plugins/GridPlot/types'
import type { BaseAreaParams } from './BaseArea'
import { createAreaPath, makeSegmentData } from './BaseArea'
import { createSeriesSegmentCanvas } from './seriesSegmentCanvas'
import { createYExtentContext } from '../utils/gridCanvasLineUtils'

/**
 * 折線面積的 canvas 版本：資料分段、曲線（lineCurve）、面積底線與動畫規則皆與 SVG 版（BaseArea）相同
 * - 面積底線：同 SVG 版以 gridGraphicTransform 的目標值計算（-translate[1] / scale[1]）
 * - 漸層：同 SVG 版 linearGradient（objectBoundingBox，x1 = x2 = 0%、y1 = 100% → y2 = 0%），
 *   以路徑在 y 方向的範圍（含曲線極值）建立 createLinearGradient；顏色為 series 顏色，透明度為 linearGradientOpacity
 * - 填色範圍會觸發事件（同 SVG 的 visiblePainted）
 */
interface BaseAreaCanvasContext {
  canvas: HTMLCanvasElement
  pluginName: string
  layerName: string
  size$: Observable<Size>
  layout$: Observable<Layout>
  computedData$: Observable<ComputedData<'grid'>>
  visibleComputedAxesData$: Observable<ComputedAxesDataGrid>
  seriesLabels$: Observable<string[]>
  CategoryDataMap$: Observable<Map<string, ComputedDatumGrid[]>>
  pluginParams$: Observable<GridPlotPluginParams>
  baseAreaParams$: Observable<BaseAreaParams>
  styles$: Observable<GraphicStyles>
  gridAxesTransform$: Observable<TransformData>
  gridGraphicTransform$: Observable<TransformData>
  gridAxesSize$: Observable<{ width: number, height: number }>
  gridHighlightState$: Observable<HighlightSelection>
  gridContainerPosition$: Observable<ContainerPositionScaled[]>
  allContainerPosition$: Observable<ContainerPositionScaled[]>
  eventTrigger$: Subject<EventData<'grid'>>
  // 面積下緣的座標（同 SVG 版）
  getAreaStartY?: (d: ComputedLayoutDatumGrid) => number
}

// 顏色加上透明度（同 SVG 的 stop-color + stop-opacity）
function colorWithOpacity (color: string, opacity: number) {
  const c = d3.color(color)
  if (!c) return 'rgba(0,0,0,0)'
  c.opacity = c.opacity * Math.max(0, Math.min(1, opacity))
  return c.formatRgb()
}

export function createBaseAreaCanvas ({ baseAreaParams$, getAreaStartY, ...context }: BaseAreaCanvasContext) {
  let params: BaseAreaParams | null = null
  let areaPath: d3.Area<ComputedLayoutDatumGrid> | null = null

  return createSeriesSegmentCanvas({
    ...context,
    makeSegmentData,
    // 同 SVG 版 areaPath$：layer 參數或 gridGraphicTransform（面積底線）改變時重建
    renderTrigger$: combineLatest({
      params: baseAreaParams$,
      gridGraphicTransform: context.gridGraphicTransform$
    }).pipe(
      map(data => {
        params = data.params
        const valueAxisStart = - data.gridGraphicTransform.translate[1] / data.gridGraphicTransform.scale[1]
        areaPath = createAreaPath(data.params.lineCurve, valueAxisStart, getAreaStartY) as unknown as d3.Area<ComputedLayoutDatumGrid>
        return data
      })
    ),
    buildPath: (ctx, segment) => {
      if (!areaPath) return
      areaPath.context(ctx)(segment.data)
      areaPath.context(null)
    },
    paint: (ctx, segment, highlight) => {
      if (!params || !areaPath || !segment.data[0]) return
      // 漸層的範圍：路徑的 bounding box（y 方向），由下（100%）往上（0%）
      const extentContext = createYExtentContext()
      areaPath.context(extentContext.context)(segment.data)
      areaPath.context(null)
      const extent = extentContext.getExtent()
      // SVG 的 objectBoundingBox 在高度為 0 時不會繪製
      if (!extent || extent[1] - extent[0] <= 0) return
      const color = segment.data[0].color
      const gradient = ctx.createLinearGradient(0, extent[1], 0, extent[0])
      for (const { offset, alpha } of highlight.stops(segment.data, params.linearGradientOpacity)) {
        gradient.addColorStop(offset, colorWithOpacity(color, alpha))
      }
      ctx.fillStyle = gradient
      ctx.fill()
    },
    isPointInPath: (ctx, segment, x, y) => {
      return ctx.isPointInPath(x, y)
    }
  })
}

import type { HighlightSelection } from '../types/PluginParams'
import * as d3 from 'd3'
import { map, Observable, Subject } from 'rxjs'
import type { EventData, Size } from '@orbcharts/core'
import type {
  ComputedDatumGrid,
  ComputedData,
  ContainerPositionScaled,
  Layout,
  TransformData,
  GraphicStyles } from '../types'
import type { ComputedAxesDataGrid, ComputedLayoutDatumGrid, GridPlotPluginParams } from '../plugins/GridPlot/types'
import type { BaseLineParams } from './BaseLine'
import { createLinePath, makeSegmentData } from './BaseLine'
import { createSeriesSegmentCanvas } from './seriesSegmentCanvas'
import { strokeNonScaling } from '../utils/gridCanvasLineUtils'

/**
 * 折線的 canvas 版本：資料分段、曲線（lineCurve）、顏色、線寬與動畫規則皆與 SVG 版（BaseLine）相同
 * - 線寬不隨變形縮放（同 SVG 版 vector-effect: non-scaling-stroke）；stroke-miterlimit 同 SVG 預設的 4
 * - 只有線條本身會觸發事件（同 SVG 版 pointer-events: visibleStroke）
 */
interface BaseLineCanvasContext {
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
  baseLineParams$: Observable<BaseLineParams>
  styles$: Observable<GraphicStyles>
  gridAxesTransform$: Observable<TransformData>
  gridGraphicTransform$: Observable<TransformData>
  gridAxesSize$: Observable<{ width: number, height: number }>
  gridHighlightState$: Observable<HighlightSelection>
  gridContainerPosition$: Observable<ContainerPositionScaled[]>
  allContainerPosition$: Observable<ContainerPositionScaled[]>
  eventTrigger$: Subject<EventData<'grid'>>
}

// SVG 預設的 stroke-miterlimit（canvas 預設為 10）
const SVG_MITER_LIMIT = 4

export function createBaseLineCanvas ({ baseLineParams$, ...context }: BaseLineCanvasContext) {
  let params: BaseLineParams | null = null
  let linePath: d3.Line<ComputedLayoutDatumGrid> | null = null

  let dash: number[] = []
  const setLineStyle = (ctx: CanvasRenderingContext2D, scale = 1) => {
    ctx.setLineDash(scale === 1 ? dash : dash.map(n => n * scale))
    ctx.lineJoin = 'miter'
    ctx.lineCap = 'butt'
    ctx.miterLimit = SVG_MITER_LIMIT
  }

  return createSeriesSegmentCanvas({
    ...context,
    makeSegmentData,
    renderTrigger$: baseLineParams$.pipe(
      map(d => {
        params = d
        dash = !d.lineDashArray || d.lineDashArray === 'none' ? [] : d.lineDashArray.trim().split(/[\s,]+/).map(Number)
        linePath = createLinePath(d.lineCurve)
        return d
      })
    ),
    buildPath: (ctx, segment) => {
      if (!linePath) return
      linePath.context(ctx)(segment.data)
      linePath.context(null)
    },
    paint: (ctx, segment, highlight) => {
      if (!params || !segment.data[0]) return
      ctx.globalAlpha = highlight.opacity(segment.data)
      ctx.strokeStyle = segment.data[0].color
      setLineStyle(ctx)
      strokeNonScaling(ctx, highlight.width(segment.data, params.lineWidth))
    },
    isPointInPath: (ctx, segment, x, y) => {
      if (!params) return false
      const dpr = window.devicePixelRatio || 1
      setLineStyle(ctx, dpr)
      ctx.lineWidth = params.lineWidth * dpr
      return ctx.isPointInStroke(x, y)
    }
  })
}

import { isAreaCurve } from '../../../utils/d3Registry'
import * as d3 from 'd3'
import { map, shareReplay, Subject, takeUntil, Observable } from 'rxjs'
import type { GridPlotStackedLineAreaParams, GridPlotPluginParams, ComputedStackedAxesDataGrid, ComputedLayoutDatumGrid, ComputedStackedLayoutDatumGrid } from '../types'
import { defineLayer } from '@orbcharts/core'
import { GridPlotExtendContext } from '../types'
import { validateObject } from '@orbcharts/core'
import { DEFAULT_STACKED_LINE_AREAS_PARAMS } from '../defaults'
import { createBaseLineArea } from '../../../baseLayers/BaseLineArea'
import { createBaseLineAreaCanvas } from '../../../baseLayers/BaseLineAreaCanvas'
import { LAYER_INDEX_OF_GRAPHIC_GROUND } from '../../../const/layerIndex'

const pluginName = 'GridPlot'
const layerName = 'StackedLineArea'

// 堆疊面積的下緣：堆疊的起點
const getAreaStartY = (d: ComputedLayoutDatumGrid) => (d as ComputedStackedLayoutDatumGrid).axisYStart

// 顯示中的堆疊資料（規則同 visibleComputedAxesData$：去除隱藏的資料與沒有資料的 series）
function visibleStackedAxesDataObservable (stackedAxesData$: Observable<ComputedStackedAxesDataGrid>) {
  return stackedAxesData$.pipe(
    map(data => data
      .map(series => series.filter(d => d.visible == true))
      .filter(series => series.length)
    ),
    shareReplay(1)
  )
}

/**
 * 堆疊面積：每個 series 為一層，下緣為堆疊的起點、上緣為終點。
 * 堆疊方式由 GridPlot 的 stackNormalize（百分比堆疊）、stackOffset（串流圖等）決定，與 StackedBar、StackedValueAxis 共用；
 * 搭配 StackedValueAxis 顯示堆疊後的數值軸
 */
export const StackedLineArea = defineLayer<GridPlotExtendContext, GridPlotPluginParams, GridPlotStackedLineAreaParams>({
  name: layerName,
  defaultParams: DEFAULT_STACKED_LINE_AREAS_PARAMS,
  layerIndex: LAYER_INDEX_OF_GRAPHIC_GROUND,
  initShow: false,
  validator: (params) => {
    const result = validateObject(params, {
      lineCurve: { toBe: 'AreaCurve', test: isAreaCurve },
      linearGradientOpacity: {
        toBe: '[number, number]',
        test: (value: any) => {
          return Array.isArray(value)
            && value.length === 2
            && typeof value[0] === 'number'
            && typeof value[1] === 'number'
        }
      },
    })
    return result
  },
  // 依 GridPlot 的 graphicRenderer 參數使用 svg 或 canvas 繪製
  setup: {
    svg: ({ svgG, pluginParams$, layerParams$, context }) => {

      const destroy$ = new Subject()

      context.layout$
        .pipe(
          takeUntil(destroy$)
        )
        .subscribe(layout => {
          d3.select(svgG)
            .attr('transform', `translate(${layout.left}, ${layout.top})`)
        })

      const unsubscribeBaseLineArea = createBaseLineArea({
        selection: d3.select(svgG),
        pluginName,
        layerName,
        computedData$: context.computedData$,
        visibleComputedAxesData$: visibleStackedAxesDataObservable(context.stackedAxesData$),
        seriesLabels$: context.seriesLabels$,
        SeriesDataMap$: context.SeriesDataMap$,
        CategoryDataMap$: context.CategoryDataMap$,
        baseLineAreaParams$: layerParams$,
        pluginParams$,
        styles$: pluginParams$.pipe(
          map(params => params.styles),
        ),
        gridAxesTransform$: context.gridAxesTransform$,
        // 堆疊的座標系（數值範圍為堆疊後的範圍，與 StackedValueAxis 一致）
        gridGraphicTransform$: context.stackedGraphicTransform$,
        gridAxesSize$: context.gridAxesSize$,
        gridHighlight$: context.gridHighlight$,
        gridContainerPosition$: context.gridContainerPosition$,
        allContainerPosition$: context.gridContainerPosition$,
        layout$: context.layout$,
        eventTrigger$: context.eventTrigger$,
        getAreaStartY
      })

      return () => {
        destroy$.next(undefined)
        unsubscribeBaseLineArea()
      }
    },
    canvas: ({ canvas, pluginParams$, layerParams$, context }) => {
      return createBaseLineAreaCanvas({
        canvas,
        pluginName,
        layerName,
        size$: context.size$,
        layout$: context.layout$,
        computedData$: context.computedData$,
        visibleComputedAxesData$: visibleStackedAxesDataObservable(context.stackedAxesData$),
        seriesLabels$: context.seriesLabels$,
        CategoryDataMap$: context.CategoryDataMap$,
        pluginParams$,
        baseLineAreaParams$: layerParams$,
        styles$: pluginParams$.pipe(
          map(params => params.styles),
        ),
        gridAxesTransform$: context.gridAxesTransform$,
        gridGraphicTransform$: context.stackedGraphicTransform$,
        gridAxesSize$: context.gridAxesSize$,
        gridHighlight$: context.gridHighlight$,
        gridContainerPosition$: context.gridContainerPosition$,
        allContainerPosition$: context.gridContainerPosition$,
        eventTrigger$: context.eventTrigger$,
        getAreaStartY
      })
    }
  }
})

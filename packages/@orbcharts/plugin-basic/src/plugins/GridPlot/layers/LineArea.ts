import { isAreaCurve } from '../../../utils/d3Registry'
import * as d3 from 'd3'
import { map, Subject, takeUntil } from 'rxjs'
import type { GridPlotLineAreaParams, GridPlotPluginParams } from '../types'
import { defineLayer } from '@orbcharts/core'
import { GridPlotExtendContext } from '../types'
import { validateObject } from '@orbcharts/core'
import { DEFAULT_LINE_AREAS_PARAMS } from '../defaults'
import { createBaseLineArea } from '../../../baseLayers/BaseLineArea'
import { createBaseLineAreaCanvas } from '../../../baseLayers/BaseLineAreaCanvas'
import { LAYER_INDEX_OF_GRAPHIC_GROUND } from '../../../const/layerIndex'

const pluginName = 'GridPlot'
const layerName = 'LineArea'


export const LineArea = defineLayer<GridPlotExtendContext, GridPlotPluginParams, GridPlotLineAreaParams>({
  name: layerName,
  defaultParams: DEFAULT_LINE_AREAS_PARAMS,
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

      const unsubscribeBaseBars = createBaseLineArea({
        selection: d3.select(svgG),
        pluginName,
        layerName,
        computedData$: context.computedData$,
        // visibleComputedData$: context.visibleComputedData$,
        // computedAxesData$: context.computedAxesData$,
        visibleComputedAxesData$: context.visibleComputedAxesData$,
        seriesLabels$: context.seriesLabels$,
        SeriesDataMap$: context.SeriesDataMap$,
        CategoryDataMap$: context.CategoryDataMap$,
        baseLineAreaParams$: layerParams$,
        pluginParams$: context.hitPluginParams$,
        styles$: pluginParams$.pipe(
          map(params => params.styles),
        ),
        gridAxesTransform$: context.gridAxesTransform$,
        gridGraphicTransform$: context.gridGraphicTransform$,
        gridAxesSize$: context.gridAxesSize$,
        gridHighlight$: context.gridHighlight$,
        gridContainerPosition$: context.gridContainerPosition$,
        allContainerPosition$: context.gridContainerPosition$,
        layout$: context.layout$,
        eventTrigger$: context.eventTrigger$,
      })


      return () => {
        destroy$.next(undefined)
        unsubscribeBaseBars()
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
        visibleComputedAxesData$: context.visibleComputedAxesData$,
        seriesLabels$: context.seriesLabels$,
        CategoryDataMap$: context.CategoryDataMap$,
        pluginParams$: context.hitPluginParams$,
        baseLineAreaParams$: layerParams$,
        styles$: pluginParams$.pipe(
          map(params => params.styles),
        ),
        gridAxesTransform$: context.gridAxesTransform$,
        gridGraphicTransform$: context.gridGraphicTransform$,
        gridAxesSize$: context.gridAxesSize$,
        gridHighlight$: context.gridHighlight$,
        gridContainerPosition$: context.gridContainerPosition$,
        allContainerPosition$: context.gridContainerPosition$,
        eventTrigger$: context.eventTrigger$
      })
    }
  }
})

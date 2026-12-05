import { isLineCurve } from '../../../utils/d3Registry'
import { isLineDashArray } from '../../../utils/referenceValues'
import * as d3 from 'd3'
import { map, Subject, takeUntil } from 'rxjs'
import type { GridPlotLineParams, GridPlotPluginParams } from '../types'
import { defineLayer } from '@orbcharts/core'
import { GridPlotExtendContext } from '../types'
import { validateObject } from '@orbcharts/core'
import { DEFAULT_LINES_PARAMS } from '../defaults'
import { createBaseLine } from '../../../baseLayers/BaseLine'
import { createBaseLineCanvas } from '../../../baseLayers/BaseLineCanvas'
import { LAYER_INDEX_OF_GRAPHIC } from '../../../const/layerIndex'

const pluginName = 'GridPlot'
const layerName = 'Line'

export const Line = defineLayer<GridPlotExtendContext, GridPlotPluginParams, GridPlotLineParams>({
  name: layerName,
  defaultParams: DEFAULT_LINES_PARAMS,
  layerIndex: LAYER_INDEX_OF_GRAPHIC,
  initShow: false,
  validator: (params) => {
    const result = validateObject(params, {
      accumulate: { toBe: 'none | sum | percent', test: value => ['none', 'sum', 'percent'].includes(value) },
      lineCurve: { toBe: 'LineCurve', test: isLineCurve },
      lineDashArray: { toBe: 'none | dash lengths', test: isLineDashArray },
      lineWidth: {
        toBeTypes: ['number']
      },
    })
    return result
  },
  // 依 GridPlot 的 graphicRenderer 參數使用 svg 或 canvas 繪製
  setup: {
    svg: ({ svgG, pluginParams$, layerParams$, context }) => {

      const accumulate = layerParams$.subscribe(p => context.setLineAccumulate(p.accumulate))
      const destroy$ = new Subject()

      context.layout$
        .pipe(
          takeUntil(destroy$)
        )
        .subscribe(layout => {
          d3.select(svgG)
            .attr('transform', `translate(${layout.left}, ${layout.top})`)
        })

      const unsubscribeBaseBars = createBaseLine({
        selection: d3.select(svgG),
        pluginName,
        layerName,
        computedData$: context.computedData$,
        // computedAxesData$: context.computedAxesData$,
        // visibleComputedData$: context.visibleComputedData$,
        visibleComputedAxesData$: context.lineAxesData$,
        seriesLabels$: context.seriesLabels$,
        SeriesDataMap$: context.SeriesDataMap$,
        CategoryDataMap$: context.lineCategoryDataMap$,
        baseLineParams$: layerParams$,
        pluginParams$: context.hitPluginParams$,
        styles$: pluginParams$.pipe(
          map(params => params.styles),
        ),
        gridAxesTransform$: context.gridAxesTransform$,
        gridGraphicTransform$: context.lineGraphicTransform$,
        gridAxesSize$: context.gridAxesSize$,
        gridHighlight$: context.gridHighlight$,
        gridContainerPosition$: context.gridContainerPosition$,
        allContainerPosition$: context.gridContainerPosition$,
        layout$: context.layout$,
        eventTrigger$: context.eventTrigger$
      })


      return () => {
        destroy$.next(undefined)
        unsubscribeBaseBars()
        accumulate.unsubscribe()
        context.setLineAccumulate('none')
      }
    },
    canvas: ({ canvas, pluginParams$, layerParams$, context }) => {
      const accumulate = layerParams$.subscribe(p => context.setLineAccumulate(p.accumulate))
      const cleanup = createBaseLineCanvas({
        canvas,
        pluginName,
        layerName,
        size$: context.size$,
        layout$: context.layout$,
        computedData$: context.computedData$,
        visibleComputedAxesData$: context.lineAxesData$,
        seriesLabels$: context.seriesLabels$,
        CategoryDataMap$: context.lineCategoryDataMap$,
        pluginParams$: context.hitPluginParams$,
        baseLineParams$: layerParams$,
        styles$: pluginParams$.pipe(
          map(params => params.styles),
        ),
        gridAxesTransform$: context.gridAxesTransform$,
        gridGraphicTransform$: context.lineGraphicTransform$,
        gridAxesSize$: context.gridAxesSize$,
        gridHighlight$: context.gridHighlight$,
        gridContainerPosition$: context.gridContainerPosition$,
        allContainerPosition$: context.gridContainerPosition$,
        eventTrigger$: context.eventTrigger$
      })
      return () => {
        cleanup()
        accumulate.unsubscribe()
        context.setLineAccumulate('none')
      }
    }
  }
})

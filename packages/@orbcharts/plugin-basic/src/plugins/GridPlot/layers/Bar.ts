import * as d3 from 'd3'
import {
  Subject,
  Observable,
  map,
  distinctUntilChanged,
  shareReplay,
  takeUntil
} from 'rxjs'
import type { GridPlotBarParams, GridPlotPluginParams } from '../types'
import { DEFAULT_BARS_PARAMS } from '../defaults'
import { LAYER_INDEX_OF_GRAPHIC } from '../../../const/layerIndex'
import { createBaseBar } from '../../../baseLayers/BaseBar'
import { createBaseBarCanvas } from '../../../baseLayers/BaseBarCanvas'
import { defineLayer } from '@orbcharts/core'
import { GridPlotExtendContext } from '../types'
import { validateObject } from '@orbcharts/core'

const pluginName = 'GridPlot'
const layerName = 'Bar'

export const Bar = defineLayer<GridPlotExtendContext, GridPlotPluginParams, GridPlotBarParams>({
  name: layerName,
  defaultParams: DEFAULT_BARS_PARAMS,
  layerIndex: LAYER_INDEX_OF_GRAPHIC,
  initShow: true,
  validator: (params) => {
    const result = validateObject(params, {
      groupLayout: {
        toBe: "'compact' | 'fixed'",
        test: value => value === 'compact' || value === 'fixed'
      },
      barWidth: {
        toBe: 'number | "auto"',
        test: (value: any) => typeof value === 'number' || value === 'auto'
      },
      barPadding: {
        toBeTypes: ['number']
      },
      barGroupPadding: {
        toBe: 'number | "auto"',
        test: (value: any) => typeof value === 'number' || value === 'auto'
      },
      barRadius: {
        toBeTypes: ['number', 'boolean']
      }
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

      const barParams = layerParams$.subscribe(context.setActiveBarParams)
      const unsubscribeBaseBars = createBaseBar({
        selection: d3.select(svgG),
        pluginName,
        layerName,
        computedData$: context.computedData$,
        visibleComputedData$: context.visibleComputedData$,
        visibleComputedAxesData$: context.visibleComputedAxesData$,
        seriesLabels$: context.seriesLabels$,
        SeriesDataMap$: context.SeriesDataMap$,
        CategoryDataMap$: context.CategoryDataMap$,
        baseBarParams$: layerParams$,
        gridAxesTransform$: context.gridAxesTransform$,
        gridGraphicTransform$: context.gridGraphicTransform$,
        gridGraphicReverseScale$: context.gridGraphicReverseScale$,
        gridAxesSize$: context.gridAxesSize$,
        gridHighlight$: context.gridHighlight$,
        gridContainerPosition$: context.gridContainerPosition$,
        isSeriesSeprate$: context.isSeriesSeprate$,
        styles$: pluginParams$.pipe(
          map(params => params.styles),
        ),
        eventTrigger$: context.eventTrigger$
      })

      return () => {
        destroy$.next(undefined)
        barParams.unsubscribe()
        context.setActiveBarParams(null)
        unsubscribeBaseBars()
      }
    },
    canvas: ({ canvas, pluginParams$, layerParams$, context }) => {
      const barParams = layerParams$.subscribe(context.setActiveBarParams)
      const cleanup = createBaseBarCanvas({
        canvas,
        pluginName,
        layerName,
        size$: context.size$,
        layout$: context.layout$,
        computedData$: context.computedData$,
        visibleComputedData$: context.visibleComputedData$,
        visibleComputedAxesData$: context.visibleComputedAxesData$,
        seriesLabels$: context.seriesLabels$,
        baseBarParams$: layerParams$,
        gridAxesTransform$: context.gridAxesTransform$,
        gridGraphicTransform$: context.gridGraphicTransform$,
        gridGraphicReverseScale$: context.gridGraphicReverseScale$,
        gridAxesSize$: context.gridAxesSize$,
        gridHighlight$: context.gridHighlight$,
        gridContainerPosition$: context.gridContainerPosition$,
        isSeriesSeprate$: context.isSeriesSeprate$,
        styles$: pluginParams$.pipe(
          map(params => params.styles),
        ),
        eventTrigger$: context.eventTrigger$
      })
      return () => {
        barParams.unsubscribe()
        context.setActiveBarParams(null)
        cleanup()
      }
    }
  }
})

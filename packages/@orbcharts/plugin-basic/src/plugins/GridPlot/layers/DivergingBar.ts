import * as d3 from 'd3'
import {
  Subject,
  Observable,
  of,
  map,
  distinctUntilChanged,
  shareReplay,
  takeUntil
} from 'rxjs'
import type { GridPlotDivergingBarParams, GridPlotPluginParams } from '../types'
import { DEFAULT_BARS_DIVERGING_PARAMS } from '../defaults'
import { LAYER_INDEX_OF_GRAPHIC } from '../../../const/layerIndex'
import { createBaseBar } from '../../../baseLayers/BaseBar'
import { createBaseBarCanvas } from '../../../baseLayers/BaseBarCanvas'
import { defineLayer } from '@orbcharts/core'
import { GridPlotExtendContext } from '../types'
import { validateObject } from '@orbcharts/core'

const pluginName = 'GridPlot'
const layerName = 'DivergingBar'

/**
 * 所有 series 的長條畫在類別的同一個位置（不並排）：
 * - 正負值長條：例如收入（正值）與支出（負值）兩個 series 畫在同一根的上下
 * - 人口金字塔：搭配 GridPlot 的 mirrorSeries 讓其中一個 series 往反方向繪製
 */
export const DivergingBar = defineLayer<GridPlotExtendContext, GridPlotPluginParams, GridPlotDivergingBarParams>({
  name: layerName,
  defaultParams: DEFAULT_BARS_DIVERGING_PARAMS,
  layerIndex: LAYER_INDEX_OF_GRAPHIC,
  initShow: false,
  validator: (params) => {
    const result = validateObject(params, {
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
        isSeriesSeprate$: of(true), // hack: 永遠為true，可以強制讓每組series的bars的x位置都是一樣的
        styles$: pluginParams$.pipe(
          map(params => params.styles),
        ),
        eventTrigger$: context.eventTrigger$
      })

      return () => {
        destroy$.next(undefined)
        unsubscribeBaseBars()
      }
    },
    canvas: ({ canvas, pluginParams$, layerParams$, context }) => {
      return createBaseBarCanvas({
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
        isSeriesSeprate$: of(true), // 同 SVG 版：永遠為 true，讓每組 series 的長條 x 位置都相同
        styles$: pluginParams$.pipe(
          map(params => params.styles),
        ),
        eventTrigger$: context.eventTrigger$
      })
    }
  }
})

import * as d3 from 'd3'
import {
  Subject,
  map,
  takeUntil
} from 'rxjs'
import type { RacingPlotRacingBarParams, RacingPlotPluginParams } from '../types'
import { DEFAULT_RACING_PLOT_RACING_BAR_PARAMS } from '../defaults'
import { LAYER_INDEX_OF_GRAPHIC } from '../../../const/layerIndex'
import { defineLayer } from '@orbcharts/core'
import type { RacingPlotExtendContext } from '../types'
import { createBaseRacingBar } from '../../../baseLayers/BaseRacingBar'
import { createBaseRacingBarCanvas } from '../../../baseLayers/BaseRacingBarCanvas'
import { validateObject } from '@orbcharts/core'

const pluginName = 'RacingPlot'
const layerName = 'RacingBar'

export const RacingBar = defineLayer<RacingPlotExtendContext, RacingPlotPluginParams, RacingPlotRacingBarParams>({
  name: layerName,
  defaultParams: DEFAULT_RACING_PLOT_RACING_BAR_PARAMS,
  layerIndex: LAYER_INDEX_OF_GRAPHIC,
  initShow: true,
  validator: (params) => {
    const result = validateObject(params, {
      barWidth: {
        toBe: 'number | "auto"',
        // null 已不建議使用（視同 'auto'），保留相容至下一個 major 版本
        test: (value: any) => typeof value === 'number' || value === 'auto' || value === null
      },
      barPadding: {
        toBeTypes: ['number']
      },
      barRadius: {
        toBeTypes: ['number', 'boolean']
      }
    })
    return result
  },
  // 依 RacingPlot 的 graphicRenderer 參數使用 svg 或 canvas 繪製
  setup: {
    svg: ({ svgG, pluginParams$, layerParams$, context }) => {
      const destroy$ = new Subject<void>()

      context.layout$.pipe(takeUntil(destroy$)).subscribe(layout => {
        d3.select(svgG).attr('transform', `translate(${layout.left}, ${layout.top})`)
      })

      const unsubscribe = createBaseRacingBar({
        selection: d3.select(svgG),
        pluginName,
        layerName,
        computedData$: context.computedData$,
        racingRankedSeriesData$: context.racingRankedSeriesData$,
        currentFrameIndex$: context.currentFrameIndex$,
        fullParams$: layerParams$,
        styles$: pluginParams$.pipe(map(p => p.styles)),
        gridHighlight$: context.gridHighlight$,
        rankedItemHeight$: context.rankedItemHeight$,
        rankedScaleList$: context.rankedScaleList$,
        containerPosition$: context.gridContainerPosition$,
        containerSize$: context.containerSize$,
        layout$: context.layout$,
        xScale$: context.xScale$,
        theme$: context.theme$,
        eventTrigger$: context.eventTrigger$
      })

      return () => {
        destroy$.next()
        unsubscribe()
      }
    },
    canvas: ({ canvas, pluginParams$, layerParams$, context }) => {
      return createBaseRacingBarCanvas({
        canvas,
        pluginName,
        layerName,
        size$: context.size$,
        computedData$: context.computedData$,
        racingRankedSeriesData$: context.racingRankedSeriesData$,
        currentFrameIndex$: context.currentFrameIndex$,
        fullParams$: layerParams$,
        styles$: pluginParams$.pipe(map(p => p.styles)),
        gridHighlight$: context.gridHighlight$,
        rankedItemHeight$: context.rankedItemHeight$,
        rankedScaleList$: context.rankedScaleList$,
        containerPosition$: context.gridContainerPosition$,
        containerSize$: context.containerSize$,
        layout$: context.layout$,
        xScale$: context.xScale$,
        eventTrigger$: context.eventTrigger$
      })
    }
  }
})

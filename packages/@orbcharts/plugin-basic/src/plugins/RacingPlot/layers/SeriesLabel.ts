import { positionedAxisTitleRules } from '../../../utils/axisTitle'
import * as d3 from 'd3'
import {
  distinctUntilChanged,
  Subject,
  map,
  takeUntil
} from 'rxjs'
import type { RacingPlotSeriesLabelParams, RacingPlotPluginParams } from '../types'
import { DEFAULT_RACING_PLOT_SERIES_LABEL_PARAMS } from '../defaults'
import { LAYER_INDEX_OF_LABEL } from '../../../const/layerIndex'
import { defineSVGLayer } from '@orbcharts/core'
import type { RacingPlotExtendContext } from '../types'
import { createBaseRacingSeriesLabel } from '../../../baseLayers/BaseRacingSeriesLabel'
import { validateObject } from '@orbcharts/core'

const pluginName = 'RacingPlot'
const layerName = 'SeriesLabel'

export const SeriesLabel = defineSVGLayer<RacingPlotExtendContext, RacingPlotPluginParams, RacingPlotSeriesLabelParams>({
  name: layerName,
  defaultParams: DEFAULT_RACING_PLOT_SERIES_LABEL_PARAMS,
  layerIndex: LAYER_INDEX_OF_LABEL,
  initShow: true,
  validator: (params) => {
    const result = validateObject(params, {
      ...positionedAxisTitleRules,
      seriesLabelPosition: {
        toBe: '"inside-left" | "inside-right" | "outside"',
        test: (value: any) => {
          return value === 'inside-left' || value === 'inside-right' || value === 'outside'
        }
      },
      seriesLabelPadding: {
        toBeTypes: ['number']
      },
      seriesLabelColorType: {
        toBeOption: 'ColorType',
      }
    })
    return result
  },
  setup: ({ svgG, pluginParams$, layerParams$, context }) => {
    const destroy$ = new Subject<void>()

    context.layout$.pipe(takeUntil(destroy$)).subscribe(layout => {
      d3.select(svgG).attr('transform', `translate(${layout.left}, ${layout.top})`)
    })

    const unsubscribe = createBaseRacingSeriesLabel({
      selection: d3.select(svgG),
      pluginName,
      layerName,
      racingRankedSeriesData$: context.racingRankedSeriesData$,
      currentFrameIndex$: context.currentFrameIndex$,
      gridHighlight$: context.gridHighlight$,
      xScale$: context.xScale$,
      fullParams$: layerParams$,
      styles$: pluginParams$.pipe(map(p => p.styles)),
      partnerSide$: context.plugins$.pipe(
        map(plugins => plugins.find(p => p.shared.paddingOwner === context.axisOwner)?.params.ValueAxis?.placement === 'bottom'
          ? 'bottom' as const : 'top' as const),
        distinctUntilChanged()
      ),
      rankedScaleList$: context.rankedScaleList$,
      containerPosition$: context.gridContainerPosition$,
      containerSize$: context.containerSize$,
      theme$: context.theme$,
      // 回報需要的留白，plugin 會據以自動加大 layout 的 padding
      onRequiredPaddingChange: (padding, layout) => context.updateAxisRequiredPadding(layerName, padding, layout),
      layout$: context.layout$
    })

    return () => {
      destroy$.next()
      unsubscribe()
      // layer 關閉時撤回留白需求
      context.updateAxisRequiredPadding(layerName, null)
    }
  }
})

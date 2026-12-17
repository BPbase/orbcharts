import { resolveVisibility } from '../../../utils/axis/resolveParams'
import { axisStyleRules } from '../../../utils/axis/validator'
import { positionedAxisTitleRules } from '../../../utils/axisTitle'
import * as d3 from 'd3'
import {
  distinctUntilChanged,
  Subject,
  map,
  takeUntil
} from 'rxjs'
import type { RankPlotRankAxisParams, RankPlotPluginParams } from '../types'
import { DEFAULT_RANK_PLOT_RANK_AXIS_PARAMS } from '../defaults'
import { LAYER_INDEX_OF_AXIS } from '../../../const/layerIndex'
import { defineSVGLayer, getExplicitLayerParams, validateObject } from '@orbcharts/core'
import type { RankPlotExtendContext } from '../types'
import { createBaseRankAxis } from '../../../baseLayers/BaseRankAxis'

const pluginName = 'RankPlot'
const layerName = 'RankAxis'

export function resolveRankAxisParams(params: RankPlotRankAxisParams) {
  const explicit = getExplicitLayerParams(params)
  return {
    ...params,
    ...resolveVisibility(params, 'discrete'),
    tickPadding: explicit.tickPadding ?? explicit.seriesLabelPadding ?? params.tickPadding,
    tickTextColorType: explicit.tickTextColorType ?? explicit.seriesLabelColorType ?? params.tickTextColorType
  }
}

export const RankAxis = defineSVGLayer<RankPlotExtendContext, RankPlotPluginParams, RankPlotRankAxisParams>({
  name: layerName,
  defaultParams: DEFAULT_RANK_PLOT_RANK_AXIS_PARAMS,
  layerIndex: LAYER_INDEX_OF_AXIS,
  initShow: true,
  reuseSetupOnParamsChange: true,
  validator: (params) => {
    const result = validateObject(params, {
      ...positionedAxisTitleRules,
      ...axisStyleRules,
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
    const destroy$ = new Subject()

    context.layout$.pipe(takeUntil(destroy$)).subscribe(layout => {
      d3.select(svgG).attr('transform', `translate(${layout.left}, ${layout.top})`)
    })

    const unsubscribe = createBaseRankAxis({
      selection: d3.select(svgG),
      pluginName,
      layerName,
      computedData$: context.computedData$,
      rankedSeriesData$: context.rankedSeriesData$,
      fullParams$: layerParams$.pipe(map(resolveRankAxisParams)),
      styles$: pluginParams$.pipe(map(params => params.styles)),
      partnerSide$: context.plugins$.pipe(
        map(plugins => plugins.find(p => p.shared.paddingOwner === context.axisOwner)?.params.CategoryAxis?.placement === 'bottom'
          ? 'bottom' as const : 'top' as const),
        distinctUntilChanged()
      ),
      rankingScaleList$: context.rankedScaleList$,
      rankMode$: context.rankMode$,
      containerPosition$: context.gridContainerPosition$,
      containerSize$: context.containerSize$,
      theme$: context.theme$,
      // 回報需要的留白，plugin 會據以自動加大 layout 的 padding
      onRequiredPaddingChange: (padding, layout) => context.updateAxisRequiredPadding(layerName, padding, layout),
      layout$: context.layout$,
    })

    return () => {
      destroy$.next(undefined)
      unsubscribe()
      // layer 關閉時撤回留白需求
      context.updateAxisRequiredPadding(layerName, null)
    }
  }
})

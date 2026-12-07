import { axisTitleRules } from '../../../utils/axisTitle'
import * as d3 from 'd3'
import {
  Subject,
  map,
  takeUntil
} from 'rxjs'
import type { RankPlotRankAxisParams, RankPlotPluginParams } from '../types'
import { DEFAULT_RANK_PLOT_RANK_AXIS_PARAMS } from '../defaults'
import { LAYER_INDEX_OF_AXIS } from '../../../const/layerIndex'
import { defineSVGLayer, validateObject } from '@orbcharts/core'
import type { RankPlotExtendContext } from '../types'
import { createBaseRankAxis } from '../../../baseLayers/BaseRankAxis'

const pluginName = 'RankPlot'
const layerName = 'RankAxis'

export const RankAxis = defineSVGLayer<RankPlotExtendContext, RankPlotPluginParams, RankPlotRankAxisParams>({
  name: layerName,
  defaultParams: DEFAULT_RANK_PLOT_RANK_AXIS_PARAMS,
  layerIndex: LAYER_INDEX_OF_AXIS,
  initShow: true,
  validator: (params) => {
    const result = validateObject(params, {
      ...axisTitleRules,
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
      fullParams$: layerParams$,
      styles$: pluginParams$.pipe(map(params => params.styles)),
      rankingAxisLabel$: layerParams$.pipe(map(params => params.title)),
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

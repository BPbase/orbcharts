import { axisPlacementObservable } from '../../../utils/axis/placement'
import { resolveAxisStyle } from '../../../utils/axis/resolveParams'
import { axisStyleRules, legacyAxisRules, zeroLineRules } from '../../../utils/axis/validator'
import { positionedAxisTitleRules } from '../../../utils/axisTitle'
import { resolveNumberFormatParams } from '../../../utils/format'
import * as d3 from 'd3'
import {
  Subject,
  combineLatest,
  map,
  takeUntil
} from 'rxjs'
import type { RangePlotValueAxisParams, RangePlotPluginParams } from '../types'
import { DEFAULT_RANGE_PLOT_VALUE_AXIS_PARAMS } from '../defaults'
import { LAYER_INDEX_OF_AXIS } from '../../../const/layerIndex'
import { defineSVGLayer, validateObject } from '@orbcharts/core'
import type { RangePlotExtendContext } from '../types'
import { createBaseValueAxis } from '../../../baseLayers/BaseValueAxis'

const pluginName = 'RangePlot'
const layerName = 'ValueAxis'

export const ValueAxis = defineSVGLayer<RangePlotExtendContext, RangePlotPluginParams, RangePlotValueAxisParams>({
  name: layerName,
  defaultParams: DEFAULT_RANGE_PLOT_VALUE_AXIS_PARAMS,
  layerIndex: LAYER_INDEX_OF_AXIS,
  initShow: true,
  reuseSetupOnParamsChange: true,
  validator: (params) => {
    const result = validateObject(params, {
      ...positionedAxisTitleRules,
      ...axisStyleRules,
      ...legacyAxisRules,
      ...zeroLineRules,
      ticks: {
        toBe: 'number | "auto"',
        // null 已不建議使用（視同 'auto'），保留相容至下一個 major 版本
        test: (value: any) => typeof value === 'number' || value === 'auto' || value === null
      },
      tickFormat: { toBeTypes: ['string', 'Function', 'object'] },
      tickTextRotate: { toBeTypes: ['number'] },
    })
    return result
  },
  setup: ({ svgG, pluginParams$, layerParams$: rawLayerParams$, context }) => {
    // 數字格式依圖表語系解析（'auto'、'compact'、Intl 物件等寫法換成格式化函式）
    const destroy$ = new Subject<void>()
    const placement$ = axisPlacementObservable(context.plugins$, context.axisOwner, 'RangeValueAxis')
    const layerParams$ = combineLatest([rawLayerParams$, placement$, context.locale$]).pipe(
      map(([params, placement, locale]) => ({
        ...resolveNumberFormatParams(params, ['tickFormat'], locale),
        lineStyles: placement.roles.map(role => resolveAxisStyle(params, role))
      }))
    )

    context.layout$.pipe(takeUntil(destroy$)).subscribe(layout => {
      d3.select(svgG).attr('transform', `translate(${layout.left}, ${layout.top})`)
    })

    const unsubscribe = createBaseValueAxis({
      viewportDuration$: pluginParams$.pipe(map(p => p.styles.viewportTransitionDuration)),
      selection: d3.select(svgG),
      pluginName,
      layerName,
      computedData$: context.computedData$,
      filteredMinMaxValue$: context.filteredMinMaxValue$,
      baseValueAxisParams$: layerParams$,
      categoryAxis$: context.zoomedCategoryAxis$,
      // 'valueAxisPosition' in pluginParams controls which side the value axis appears on (left or right)
      valueAxis$: pluginParams$.pipe(map(params => ({ ...params.valueScale, position: params.valueAxisPosition }))),
      theme$: context.theme$,
      gridAxesTransform$: context.gridAxesTransform$,
      gridAxesReverseTransform$: context.gridAxesReverseTransform$,
      gridAxesSize$: context.gridAxesSize$,
      gridContainerPosition$: context.measurementPositions$,
      isSeriesSeprate$: context.isSeriesSeprate$,
      // 回報需要的留白，plugin 會據以自動加大 layout 的 padding
      onRequiredPaddingChange: (padding, layout, shared) => context.updateAxisRequiredPadding(layerName, padding, layout, shared),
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

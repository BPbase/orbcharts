import { withNumberFormats } from '../../../utils/format'
import * as d3 from 'd3'
import {
  Subject,
  of,
  map,
  takeUntil
} from 'rxjs'
import type { CategoricalPlotValueAxisParams, CategoricalPlotPluginParams } from '../types'
import { DEFAULT_CATEGORICAL_PLOT_VALUE_AXIS_PARAMS } from '../defaults'
import { LAYER_INDEX_OF_AXIS } from '../../../const/layerIndex'
import { defineSVGLayer, validateObject } from '@orbcharts/core'
import type { CategoricalPlotExtendContext } from '../types'
import { createBaseValueAxis } from '../../../baseLayers/BaseValueAxis'

const pluginName = 'CategoricalPlot'
const layerName = 'ValueAxis'

export const ValueAxis = defineSVGLayer<CategoricalPlotExtendContext, CategoricalPlotPluginParams, CategoricalPlotValueAxisParams>({
  name: layerName,
  defaultParams: DEFAULT_CATEGORICAL_PLOT_VALUE_AXIS_PARAMS,
  layerIndex: LAYER_INDEX_OF_AXIS,
  initShow: true,
  validator: (params) => {
    const result = validateObject(params, {
      label: { toBeTypes: ['string'] },
      labelOffset: {
        toBe: '[number, number]',
        test: (value: any) => Array.isArray(value) && value.length === 2
          && typeof value[0] === 'number' && typeof value[1] === 'number'
      },
      labelColorType: { toBeOption: 'ColorType' },
      axisLineVisible: { toBeTypes: ['boolean'] },
      axisLineColorType: { toBeOption: 'ColorType' },
      ticks: {
        toBe: 'number | "auto"',
        // null 已不建議使用（視同 'auto'），保留相容至下一個 major 版本
        test: (value: any) => typeof value === 'number' || value === 'auto' || value === null
      },
      tickFormat: { toBeTypes: ['string', 'Function', 'object'] },
      tickLineVisible: { toBeTypes: ['boolean'] },
      tickPadding: { toBeTypes: ['number'] },
      tickFullLine: { toBeTypes: ['boolean'] },
      tickFullLineDasharray: { toBeTypes: ['string'] },
      tickColorType: { toBeOption: 'ColorType' },
      tickTextRotate: { toBeTypes: ['number'] },
      tickTextColorType: { toBeOption: 'ColorType' }
    })
    return result
  },
  setup: ({ svgG, pluginParams$, layerParams$: rawLayerParams$, context }) => {
    // 數字格式依圖表語系解析（'auto'、'compact'、Intl 物件等寫法換成格式化函式）
    const layerParams$ = withNumberFormats(rawLayerParams$, context.locale$, ['tickFormat'])
    const destroy$ = new Subject()

    context.layout$.pipe(takeUntil(destroy$)).subscribe(layout => {
      d3.select(svgG).attr('transform', `translate(${layout.left}, ${layout.top})`)
    })

    const unsubscribe = createBaseValueAxis({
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
      gridContainerPosition$: context.gridContainerPosition$,
      isSeriesSeprate$: of(false),
      // 回報需要的留白，plugin 會據以自動加大 layout 的 padding
      onRequiredPaddingChange: padding => context.updateAxisRequiredPadding(layerName, padding),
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

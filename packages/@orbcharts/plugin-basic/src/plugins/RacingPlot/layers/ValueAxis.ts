import { withNumberFormats } from '../../../utils/format'
import * as d3 from 'd3'
import {
  Subject,
  map,
  takeUntil
} from 'rxjs'
import type { RacingPlotValueAxisParams, RacingPlotPluginParams } from '../types'
import { DEFAULT_RACING_PLOT_VALUE_AXIS_PARAMS } from '../defaults'
import { LAYER_INDEX_OF_AXIS } from '../../../const/layerIndex'
import { defineSVGLayer } from '@orbcharts/core'
import type { RacingPlotExtendContext } from '../types'
import { createBaseValueAxisRacing } from '../../../baseLayers/BaseValueAxisRacing'
import { validateObject } from '@orbcharts/core'

const pluginName = 'RacingPlot'
const layerName = 'ValueAxis'

export const ValueAxis = defineSVGLayer<RacingPlotExtendContext, RacingPlotPluginParams, RacingPlotValueAxisParams>({
  name: layerName,
  defaultParams: DEFAULT_RACING_PLOT_VALUE_AXIS_PARAMS,
  layerIndex: LAYER_INDEX_OF_AXIS,
  initShow: true,
  validator: (params) => {
    const result = validateObject(params, {
      labelOffset: {
        toBe: '[number, number]',
        test: (value: any) => {
          return Array.isArray(value)
            && value.length === 2
            && typeof value[0] === 'number'
            && typeof value[1] === 'number'
        }
      },
      labelColorType: {
        toBeOption: 'ColorType',
      },
      axisLineVisible: {
        toBeTypes: ['boolean']
      },
      axisLineColorType: {
        toBeOption: 'ColorType',
      },
      ticks: {
        toBe: 'number | "auto"',
        // null 已不建議使用（視同 'auto'），保留相容至下一個 major 版本
        test: (value: any) => typeof value === 'number' || value === 'auto' || value === null
      },
      tickFormat: {
        toBeTypes: ['string', 'Function', 'object']
      },
      tickLineVisible: {
        toBeTypes: ['boolean']
      },
      tickPadding: {
        toBeTypes: ['number']
      },
      tickFullLine: {
        toBeTypes: ['boolean']
      },
      tickFullLineDasharray: {
        toBeTypes: ['string']
      },
      tickColorType: {
        toBeOption: 'ColorType',
      },
      tickTextColorType: {
        toBeOption: 'ColorType',
      },
      placement: {
        toBe: '"top" | "bottom"',
        test: (value: any) => value === 'top' || value === 'bottom'
      }
    })
    return result
  },
  setup: ({ svgG, pluginParams$, layerParams$: rawLayerParams$, context }) => {
    // 數字格式依圖表語系解析（'auto'、'compact'、Intl 物件等寫法換成格式化函式）
    const layerParams$ = withNumberFormats(rawLayerParams$, context.locale$, ['tickFormat'])
    const destroy$ = new Subject<void>()

    context.layout$.pipe(takeUntil(destroy$)).subscribe(layout => {
      d3.select(svgG).attr('transform', `translate(${layout.left}, ${layout.top})`)
    })

    const unsubscribe = createBaseValueAxisRacing({
      selection: d3.select(svgG),
      pluginName,
      layerName,
      fullParams$: layerParams$,
      position$: layerParams$.pipe(map(p => p.placement)),
      xScale$: context.xScale$,
      containerPosition$: context.gridContainerPosition$,
      containerSize$: context.containerSize$,
      theme$: context.theme$,
      transitionDuration$: pluginParams$.pipe(map(p => p.styles.transitionDuration)),
      // 回報需要的留白，plugin 會據以自動加大 layout 的 padding
      onRequiredPaddingChange: padding => context.updateAxisRequiredPadding(layerName, padding),
      layout$: context.layout$,
    })

    return () => {
      destroy$.next()
      unsubscribe()
      // layer 關閉時撤回留白需求
      context.updateAxisRequiredPadding(layerName, null)
    }
  }
})

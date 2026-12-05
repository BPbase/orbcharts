import * as d3 from 'd3'
import {
  Subject,
  Observable,
  map,
  distinctUntilChanged,
  shareReplay,
  takeUntil,
  combineLatest,
  debounceTime
} from 'rxjs'
import type { GridPlotValueAxisParams, GridPlotPluginParams } from '../types'
import { DEFAULT_VALUE_AXIS_PARAMS } from '../defaults'
import { LAYER_INDEX_OF_AXIS } from '../../../const/layerIndex'
import { defineSVGLayer } from '@orbcharts/core'
import { GridPlotExtendContext } from '../types'
import { validateObject } from '@orbcharts/core'
import { createBaseValueAxis } from '../../../baseLayers/BaseValueAxis'
import {
  getValueAxisPositionFromDirection,
  gridAxesTransformObservable,
  gridAxesReverseTransformObservable,
  valueAxisOppositeObservable,
  valueAxisParamsObservable
} from '../contextObservables'

const pluginName = 'GridPlot'
const layerName = 'ValueAxis'

export const ValueAxis = defineSVGLayer<GridPlotExtendContext, GridPlotPluginParams, GridPlotValueAxisParams>({
  name: layerName,
  defaultParams: DEFAULT_VALUE_AXIS_PARAMS,
  layerIndex: LAYER_INDEX_OF_AXIS,
  initShow: true,
  validator: (params) => {
    const result = validateObject(params, {
      label: {
        toBeTypes: ['string']
      },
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
      tickTextRotate: {
        toBeTypes: ['number']
      },
      tickTextColorType: {
        toBeOption: 'ColorType',
      },
      opposite: {
        toBe: 'boolean | "auto"',
        test: (value: any) => typeof value === 'boolean' || value === 'auto'
      }
    })
    return result
  },
  setup: ({ svgG, pluginParams$, layerParams$: rawLayerParams$, context }) => {
    // 數字格式依圖表語系解析（'auto'、'compact'、Intl 物件等寫法換成格式化函式）；有 mirrorSeries 時刻度顯示絕對值
    const layerParams$ = valueAxisParamsObservable({
      layerParams$: rawLayerParams$,
      pluginParams$,
      locale$: context.locale$,
      percentWhenNormalized: false
    })
  
    const destroy$ = new Subject()

    context.layout$
      .pipe(
        takeUntil(destroy$)
      )
      .subscribe(layout => {
        d3.select(svgG)
          .attr('transform', `translate(${layout.left}, ${layout.top})`)
      })

    const direction$ = pluginParams$.pipe(
      map(params => params.direction),
      distinctUntilChanged(),
      shareReplay(1)
    )

    const opposite$ = valueAxisOppositeObservable({
      pluginName,
      opposite$: layerParams$.pipe(
        map(params => params.opposite),
        distinctUntilChanged()
      ),
      pluginParams$,
      plugins$: context.plugins$
    }).pipe(
      shareReplay(1)
    )

    const valueAxisPosition$ = combineLatest({
      direction: direction$,
      opposite: opposite$
    }).pipe(
      debounceTime(0),
      map(({ direction, opposite }) => getValueAxisPositionFromDirection(direction, opposite)),
      distinctUntilChanged(),
      shareReplay(1)
    )

    const gridAxesTransform$ = gridAxesTransformObservable({
      direction$,
      opposite$,
      layout$: context.layout$
    })

    const gridAxesReverseTransform$ = gridAxesReverseTransformObservable({
      gridAxesTransform$
    })

    const unsubscribeBaseValueAxis = createBaseValueAxis({
      selection: d3.select(svgG),
      pluginName,
      layerName,
      computedData$: context.computedData$,
      filteredMinMaxValue$: context.filteredMinMaxValue$,
      baseValueAxisParams$: layerParams$,
      categoryAxis$: pluginParams$.pipe(map(params => params.categoryScale)),
      valueAxis$: pluginParams$.pipe(map(params => params.valueScale)),
      theme$: context.theme$,
      gridAxesTransform$: gridAxesTransform$,
      gridAxesReverseTransform$: gridAxesReverseTransform$,
      gridAxesSize$: context.measurementAxesSize$,
      gridContainerPosition$: context.gridContainerPosition$,
      isSeriesSeprate$: context.isSeriesSeprate$,
      categoryAxisPosition$: context.categoryAxisPosition$,
      valueAxisPosition$: valueAxisPosition$,
      // 回報刻度與軸標題需要的留白，GridPlot 會據以自動加大 layout 的 padding
      onRequiredPaddingChange: padding => context.updateAxisRequiredPadding(layerName, padding),
      layout$: context.layout$,
    })

    return () => {
      destroy$.next(undefined)
      unsubscribeBaseValueAxis()
      // layer 關閉時撤回留白需求
      context.updateAxisRequiredPadding(layerName, null)
    }
  }
})
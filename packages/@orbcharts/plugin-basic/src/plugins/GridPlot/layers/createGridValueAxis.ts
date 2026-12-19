import { axisPlacementObservable } from '../../../utils/axis/placement'
import { defineSVGLayer, validateObject } from '@orbcharts/core'
import { resolveAxisStyle } from '../../../utils/axis/resolveParams'
import { axisStyleRules, legacyAxisRules, zeroLineRules } from '../../../utils/axis/validator'
import { positionedAxisTitleRules } from '../../../utils/axisTitle'
import * as d3 from 'd3'
import {
  Subject,
  map,
  distinctUntilChanged,
  shareReplay,
  takeUntil,
  combineLatest,
  debounceTime
} from 'rxjs'
import type { GridPlotValueAxisParams, GridPlotPluginParams, GridPlotExtendContext } from '../types'
import { DEFAULT_VALUE_AXIS_PARAMS, DEFAULT_STACKED_VALUE_AXIS_PARAMS } from '../defaults'
import { LAYER_INDEX_OF_AXIS } from '../../../const/layerIndex'
import { createBaseValueAxis } from '../../../baseLayers/BaseValueAxis'
import {
  getValueAxisPositionFromDirection,
  gridAxesTransformObservable,
  gridAxesReverseTransformObservable,
  valueAxisParamsObservable
} from '../contextObservables'

const pluginName = 'GridPlot'

export function createGridValueAxis(layerName: 'ValueAxis' | 'StackedValueAxis') {
  const stacked = layerName === 'StackedValueAxis'
  return defineSVGLayer<GridPlotExtendContext, GridPlotPluginParams, GridPlotValueAxisParams>({
    name: layerName,
    defaultParams: stacked ? DEFAULT_STACKED_VALUE_AXIS_PARAMS : DEFAULT_VALUE_AXIS_PARAMS,
    layerIndex: LAYER_INDEX_OF_AXIS,
    reuseSetupOnParamsChange: true,
    initShow: !stacked,
    validator: (params) => {
      const result = validateObject(params, {
        ...positionedAxisTitleRules,
        ...axisStyleRules,
        ...legacyAxisRules,
        ...zeroLineRules,
        ticks: {
          toBe: 'number | "auto"',
          // null 已不建議使用（視同 'auto'），保留相容至下一個 major 版本
          test: (value: unknown) => typeof value === 'number' || value === 'auto' || value === null
        },
        tickFormat: {
          toBeTypes: ['string', 'Function', 'object']
        },
        tickTextRotate: {
          toBeTypes: ['number']
        },
        opposite: {
          toBe: 'boolean | "auto"',
          test: (value: unknown) => typeof value === 'boolean' || value === 'auto'
        }
      })
      return result
    },
    setup: ({ svgG, pluginParams$, layerParams$: rawLayerParams$, context }) => {
      const placement$ = axisPlacementObservable(context.plugins$, context.gridScaleOwner, layerName)

      // 數字格式依圖表語系解析（'auto'、'compact'、Intl 物件等寫法換成格式化函式）；有 mirrorSeries 時刻度顯示絕對值
      const layerParams$ = valueAxisParamsObservable({
        layerParams$: combineLatest([rawLayerParams$, placement$]).pipe(map(([params, placement]) => ({
          ...params, lineStyles: placement.roles.map(role => resolveAxisStyle(params, role))
        }))),
        pluginParams$,
        locale$: context.locale$,
        percentWhenNormalized: stacked
      })

      const destroy$ = new Subject()

      context.measurementLayout$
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
        shareReplay({ bufferSize: 1, refCount: true })
      )

      const opposite$ = placement$.pipe(
        map(placement => placement.opposite),
        distinctUntilChanged()
      )

      const valueAxisPosition$ = combineLatest({
        direction: direction$,
        opposite: opposite$
      }).pipe(
        debounceTime(0),
        map(({ direction, opposite }) => getValueAxisPositionFromDirection(direction, opposite)),
        distinctUntilChanged(),
        shareReplay({ bufferSize: 1, refCount: true })
      )

      const gridAxesTransform$ = gridAxesTransformObservable({
        direction$,
        opposite$,
        layout$: context.measurementLayout$
      })

      const gridAxesReverseTransform$ = gridAxesReverseTransformObservable({
        gridAxesTransform$
      })

      const unsubscribeBaseValueAxis = createBaseValueAxis({
        viewportDuration$: pluginParams$.pipe(map(p => p.styles.viewportTransitionDuration)),
        selection: d3.select(svgG),
        pluginName,
        layerName,
        computedData$: stacked ? context.computedStackedData$ : context.computedData$,
        filteredMinMaxValue$: stacked ? context.filteredStackedMinMaxValue$ : context.filteredMinMaxValue$,
        baseValueAxisParams$: layerParams$,
        categoryAxis$: pluginParams$.pipe(map(params => params.categoryScale)),
        valueAxis$: pluginParams$.pipe(map(params => params.valueScale)),
        theme$: context.theme$,
        gridAxesTransform$: gridAxesTransform$,
        gridAxesReverseTransform$: gridAxesReverseTransform$,
        gridAxesSize$: context.measurementAxesSize$,
        gridContainerPosition$: context.measurementPositions$,
        isSeriesSeprate$: context.isSeriesSeprate$,
        categoryAxisPosition$: context.categoryAxisPosition$,
        valueAxisPosition$: valueAxisPosition$,
        // 回報刻度與軸標題需要的留白，GridPlot 會據以自動加大 layout 的 padding
        onRequiredPaddingChange: (padding, layout, shared) => context.updateAxisRequiredPadding(layerName, padding, layout, shared),
        layout$: context.measurementLayout$,
      })

      return () => {
        destroy$.next(undefined)
        unsubscribeBaseValueAxis()
        // layer 關閉時撤回留白需求
        context.updateAxisRequiredPadding(layerName, null)
      }
    }
  })
}

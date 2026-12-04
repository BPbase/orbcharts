import { TIME_UNITS } from '../../../utils/timeTicks'
import * as d3 from 'd3'
import {
  Subject,
  of,
  map,
  takeUntil,
  shareReplay
} from 'rxjs'
import type { RankedPlotCategoryAxisParams, RankedPlotPluginParams } from '../types'
import { DEFAULT_RANKED_PLOT_CATEGORY_AXIS_PARAMS } from '../defaults'
import { LAYER_INDEX_OF_AXIS } from '../../../const/layerIndex'
import { defineSVGLayer, validateObject } from '@orbcharts/core'
import type { RankedPlotExtendContext } from '../types'
import { createBaseCategoryAxis } from '../../../baseLayers/BaseCategoryAxis'
import { gridAxesReverseTransformObservable, gridAxesTransformObservable } from '../contextObservables'

const pluginName = 'RankedPlot'
const layerName = 'CategoryAxis'

export const CategoryAxis = defineSVGLayer<RankedPlotExtendContext, RankedPlotPluginParams, RankedPlotCategoryAxisParams>({
  name: layerName,
  defaultParams: DEFAULT_RANKED_PLOT_CATEGORY_AXIS_PARAMS,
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
        toBe: 'number | "auto" | "all" | { every: TimeUnit, step?: number }',
        // null 已不建議使用（視同 'auto'），保留相容至下一個 major 版本
        test: (value: any) => typeof value === 'number' || value === 'auto' || value === 'all' || value === null
          || (value !== null && typeof value === 'object' && TIME_UNITS.includes(value.every)
            && (value.step === undefined || (typeof value.step === 'number' && value.step >= 1)))
      },
      tickTextRotate: {
        toBe: 'number | "auto"',
        test: (value: any) => typeof value === 'number' || value === 'auto'
      },
      placement: {
        toBe: '"top" | "bottom"',
        test: (value: any) => value === 'top' || value === 'bottom'
      }
    })
    return result
  },
  setup: ({ svgG, pluginParams$, layerParams$, context }) => {
    const destroy$ = new Subject()

    context.layout$.pipe(takeUntil(destroy$)).subscribe(layout => {
      d3.select(svgG).attr('transform', `translate(${layout.left}, ${layout.top})`)
    })

    const gridAxesTransform$ = gridAxesTransformObservable({
      layout$: context.layout$,
      categoryAxisPosition$: layerParams$.pipe(map(p => p.placement))
    }).pipe(shareReplay(1))

    const gridAxesReverseTransform$ = gridAxesReverseTransformObservable({ gridAxesTransform$ }).pipe(shareReplay(1))

    const unsubscribe = createBaseCategoryAxis({
      selection: d3.select(svgG),
      locale$: context.locale$,
      pluginName,
      layerName,
      computedData$: context.computedData$,
      baseCategoryAxisParams$: layerParams$,
      gridAxesTransform$: gridAxesTransform$,
      gridAxesReverseTransform$: gridAxesReverseTransform$,
      gridAxesSize$: context.gridAxesSize$,
      gridContainerPosition$: context.gridContainerPosition$,
      isSeriesSeprate$: of(false),
      fontSizePx$: context.fontSizePx$,
      categoryAxis$: context.zoomedCategoryAxis$.pipe(map(zoomedCategoryAxis => {
        return {
          ...zoomedCategoryAxis,
          reverse: false
        }
      })),
      valueAxis$: pluginParams$.pipe(map(params => params.rankedScale as any)),
      styles$: pluginParams$.pipe(map(params => params.styles)),
      theme$: context.theme$,
      categoryAxisPosition$: layerParams$.pipe(map(p => p.placement)),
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

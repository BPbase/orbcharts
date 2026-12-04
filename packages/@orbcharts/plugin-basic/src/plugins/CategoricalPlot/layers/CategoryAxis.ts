import { TIME_UNITS } from '../../../utils/timeTicks'
import * as d3 from 'd3'
import {
  Subject,
  of,
  combineLatest,
  map,
  takeUntil
} from 'rxjs'
import type { CategoricalPlotCategoryAxisParams, CategoricalPlotPluginParams } from '../types'
import { DEFAULT_CATEGORICAL_PLOT_CATEGORY_AXIS_PARAMS } from '../defaults'
import { LAYER_INDEX_OF_AXIS } from '../../../const/layerIndex'
import { defineSVGLayer, validateObject } from '@orbcharts/core'
import type { CategoricalPlotExtendContext } from '../types'
import { createBaseCategoryAxis } from '../../../baseLayers/BaseCategoryAxis'

const pluginName = 'CategoricalPlot'
const layerName = 'CategoryAxis'

export const CategoryAxis = defineSVGLayer<CategoricalPlotExtendContext, CategoricalPlotPluginParams, CategoricalPlotCategoryAxisParams>({
  name: layerName,
  defaultParams: DEFAULT_CATEGORICAL_PLOT_CATEGORY_AXIS_PARAMS,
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
      }
    })
    return result
  },
  setup: ({ svgG, pluginParams$, layerParams$, context }) => {
    const destroy$ = new Subject()

    context.layout$.pipe(takeUntil(destroy$)).subscribe(layout => {
      d3.select(svgG).attr('transform', `translate(${layout.left}, ${layout.top})`)
    })

    // BaseCategoryAxis reads computedData[0][i].category for tick labels and
    // computedData[0].length for categoryMax. Build a fake grid-compatible view where
    // fakeData[0][i].category = categoryLabels[i] (= computedData[0][i].category)
    const fakeComputedData$ = combineLatest({
      computedData: context.computedData$,
      categoryLabels: context.categoryLabels$
    }).pipe(
      map(({ computedData, categoryLabels }) => {
        const firstSeries = computedData[0] ?? []
        const fakeRow = firstSeries.map((datum, idx) => ({
          id: `fake-${idx}`,
          seriesIndex: 0,
          series: '',
          categoryIndex: idx,
          category: categoryLabels[idx] ?? String(idx),
          value: null as number | null,
          color: '',
          visible: true,
          index: idx,
          seq: idx,
          modelType: 'series' as const,
          name: categoryLabels[idx] ?? String(idx),
          data: null as any,
          valueLabel: ''
        }))
        return [fakeRow]
      })
    )

    const unsubscribe = createBaseCategoryAxis({
      selection: d3.select(svgG),
      locale$: context.locale$,
      pluginName,
      layerName,
      computedData$: fakeComputedData$ as any,
      baseCategoryAxisParams$: layerParams$,
      gridAxesTransform$: context.gridAxesTransform$,
      gridAxesReverseTransform$: context.gridAxesReverseTransform$,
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
      valueAxis$: pluginParams$.pipe(map(params => params.valueScale)),
      styles$: pluginParams$.pipe(map(params => params.styles)),
      theme$: context.theme$,
      // 回報需要的留白，plugin 會據以自動加大 layout 的 padding
      onRequiredPaddingChange: padding => context.updateAxisRequiredPadding(layerName, padding),
      layout$: context.layout$,
      onTickLabelLayoutChange: layout => context.updateCategoryAxisTickLabelLayout(layout),
    })

    return () => {
      destroy$.next(undefined)
      unsubscribe()
      // layer 關閉時撤回留白需求
      context.updateAxisRequiredPadding(layerName, null)
      context.updateCategoryAxisTickLabelLayout(null)
    }
  }
})

import { resolveAxisStyle } from '../../../utils/axis/resolveParams'
import { axisStyleRules, legacyAxisRules } from '../../../utils/axis/validator'
import { positionedAxisTitleRules } from '../../../utils/axisTitle'
import { TIME_UNITS } from '../../../utils/timeTicks'
import * as d3 from 'd3'
import {
  combineLatest,
  Subject,
  map,
  takeUntil
} from 'rxjs'
import type { RangePlotCategoryAxisParams, RangePlotPluginParams } from '../types'
import { DEFAULT_RANGE_PLOT_CATEGORY_AXIS_PARAMS } from '../defaults'
import { LAYER_INDEX_OF_AXIS } from '../../../const/layerIndex'
import { defineSVGLayer, validateObject } from '@orbcharts/core'
import type { RangePlotExtendContext } from '../types'
import { createBaseCategoryAxis } from '../../../baseLayers/BaseCategoryAxis'
import { createCategoryAxisData } from '../../../utils/categoryList'

const pluginName = 'RangePlot'
const layerName = 'CategoryAxis'

export const CategoryAxis = defineSVGLayer<RangePlotExtendContext, RangePlotPluginParams, RangePlotCategoryAxisParams>({
  name: layerName,
  defaultParams: DEFAULT_RANGE_PLOT_CATEGORY_AXIS_PARAMS,
  layerIndex: LAYER_INDEX_OF_AXIS,
  initShow: true,
  reuseSetupOnParamsChange: true,
  validator: (params) => {
    const result = validateObject(params, {
      ...positionedAxisTitleRules,
      ...axisStyleRules,
      ...legacyAxisRules,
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

    // 各格以同一份完整類別清單排刻度，不能用缺月系列的陣列索引。
    const categoryAxisData$ = combineLatest([context.categoryList$, context.seriesLabels$, context.isSeriesSeprate$]).pipe(
      map(([list, labels, split]) => {
        const [categories] = createCategoryAxisData(list)
        return split && labels.length > 1 ? labels.map((series, seriesIndex) =>
          categories.map(d => ({ ...d, series, seriesIndex }))) : [categories]
      })
    )

    const unsubscribe = createBaseCategoryAxis({
      selection: d3.select(svgG),
      locale$: context.locale$,
      pluginName,
      layerName,
      computedData$: categoryAxisData$,
      baseCategoryAxisParams$: combineLatest([layerParams$, pluginParams$]).pipe(
        map(([params, plot]) => ({
          ...params, lineStyle: resolveAxisStyle(params, 'discrete'),
          // Preserve the old offset sign when the numeric axis is on the right.
          titleOffset: plot.valueAxisPosition === 'right'
            ? [-params.titleOffset[0], params.titleOffset[1]] as [number, number] : params.titleOffset
        }))
      ),
      gridAxesTransform$: context.gridAxesTransform$,
      gridAxesReverseTransform$: context.gridAxesReverseTransform$,
      gridAxesSize$: context.gridAxesSize$,
      gridContainerPosition$: context.measurementPositions$,
      isSeriesSeprate$: context.isSeriesSeprate$,
      fontSizePx$: context.fontSizePx$,
      categoryAxis$: context.zoomedCategoryAxis$.pipe(map(zoomedCategoryAxis => {
        return {
          ...zoomedCategoryAxis,
          reverse: false
        }
      })),
      valueAxisPosition$: pluginParams$.pipe(map(params => params.valueAxisPosition)),
      valueAxis$: pluginParams$.pipe(map(params => params.valueScale)),
      styles$: pluginParams$.pipe(map(params => params.styles)),
      theme$: context.theme$,
      // 回報需要的留白，plugin 會據以自動加大 layout 的 padding
      onRequiredPaddingChange: (padding, layout, shared) => context.updateAxisRequiredPadding(layerName, padding, layout, shared),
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

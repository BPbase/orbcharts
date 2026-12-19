import { defineSVGLayer, validateObject } from '@orbcharts/core'
import { resolveAxisStyle } from '../../../utils/axis/resolveParams'
import { axisStyleRules, legacyAxisRules } from '../../../utils/axis/validator'
import { positionedAxisTitleRules } from '../../../utils/axisTitle'
import { TIME_UNITS } from '../../../utils/timeTicks'
import * as d3 from 'd3'
import {
  Subject,
  combineLatest,
  distinctUntilChanged,
  map,
  takeUntil
} from 'rxjs'
import type { GridPlotCategoryAxisParams, GridPlotPluginParams, GridPlotExtendContext } from '../types'
import { DEFAULT_CATEGORY_AXIS_PARAMS } from '../defaults'
import { LAYER_INDEX_OF_AXIS } from '../../../const/layerIndex'
import { categoryPartnerOpposite } from '../../../utils/axis/placement'
import { getValueAxisPositionFromDirection } from '../contextObservables'
import { createBaseCategoryAxis } from '../../../baseLayers/BaseCategoryAxis'

const pluginName = 'GridPlot'
const layerName = 'CategoryAxis'

export const CategoryAxis = defineSVGLayer<GridPlotExtendContext, GridPlotPluginParams, GridPlotCategoryAxisParams>({
  name: layerName,
  defaultParams: DEFAULT_CATEGORY_AXIS_PARAMS,
  layerIndex: LAYER_INDEX_OF_AXIS,
  reuseSetupOnParamsChange: true,
  initShow: true,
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
      },
    })
    return result
  },
  setup: ({ svgG, pluginParams$, layerParams$, context }) => {
    const destroy$ = new Subject()

    context.measurementLayout$
      .pipe(
        takeUntil(destroy$)
      )
      .subscribe(layout => {
        d3.select(svgG)
          .attr('transform', `translate(${layout.left}, ${layout.top})`)
      })

    const unsubscribeBaseGroupAxis = createBaseCategoryAxis({
      selection: d3.select(svgG),
      locale$: context.locale$,
      pluginName,
      layerName,
      computedData$: context.computedData$,
      baseCategoryAxisParams$: combineLatest([layerParams$, context.zoomedCategoryAxis$]).pipe(
        map(([params, scale]) => ({
          ...params,
          lineStyle: resolveAxisStyle(params, scale.scaleType === 'time' ? 'time' : 'discrete')
        }))
      ),
      gridAxesTransform$: context.gridAxesTransform$,
      gridAxesReverseTransform$: context.gridAxesReverseTransform$,
      gridAxesSize$: context.measurementAxesSize$,
      gridContainerPosition$: context.measurementPositions$,
      isSeriesSeprate$: context.isSeriesSeprate$,
      fontSizePx$: context.fontSizePx$,
      categoryAxis$: context.zoomedCategoryAxis$,
      valueAxis$: pluginParams$.pipe(map(params => params.valueScale)),
      styles$: pluginParams$.pipe(
        map(params => params.styles),
      ),
      theme$: context.theme$,
      categoryAxisPosition$: context.categoryAxisPosition$,
      valueAxisPosition$: combineLatest([pluginParams$, context.plugins$]).pipe(
        map(([params, plugins]) => getValueAxisPositionFromDirection(
          params.direction, categoryPartnerOpposite(plugins, context.gridScaleOwner)
        )),
        distinctUntilChanged()
      ),
      // 回報刻度與軸標題需要的留白，GridPlot 會據以自動加大 layout 的 padding
      onRequiredPaddingChange: (padding, layout, shared) => context.updateAxisRequiredPadding(layerName, padding, layout, shared),
      layout$: context.measurementLayout$,
      onTickLabelLayoutChange: layout => context.updateCategoryAxisTickLabelLayout(layout),
    })

    return () => {
      destroy$.next(undefined)
      unsubscribeBaseGroupAxis()
      // layer 關閉時撤回留白需求
      context.updateAxisRequiredPadding(layerName, null)
      context.updateCategoryAxisTickLabelLayout(null)
    }
  }
})

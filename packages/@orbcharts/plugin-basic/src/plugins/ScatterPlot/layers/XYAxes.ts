import { axisPlacementObservable, type ValueAxisPlacement } from '../../../utils/axis/placement'
import { defineSVGLayer, getExplicitLayerParams, validateObject } from '@orbcharts/core'
import { select } from 'd3'
import { combineLatest, map, of, shareReplay, Subject, takeUntil } from 'rxjs'
import { positionedAxisTitleRules } from '../../../utils/axisTitle'
import { axisStyleRules, legacyAxisRules, zeroLineRules } from '../../../utils/axis/validator'
import { resolveAxisStyle } from '../../../utils/axis/resolveParams'
import { resolveNumberFormatParams } from '../../../utils/format'
import type { ScatterPlotPluginParams, ScatterPlotExtendContext, ScatterPlotXYAxesParams } from '../types'
import { DEFAULT_SCATTER_PLOT_X_Y_AXES_PARAMS } from '../defaults'
import { LAYER_INDEX_OF_AXIS } from '../../../const/layerIndex'
import { createBaseXAxis } from '../../../baseLayers/BaseXAxis'
import { createBaseYAxis } from '../../../baseLayers/BaseYAxis'

const layerName = 'XYAxes'

// Only the original Layer snapshot records which nested fields were supplied.
export function resolveXYAxes(params: ScatterPlotXYAxesParams, x: ValueAxisPlacement['roles'], y: ValueAxisPlacement['roles']) {
  const explicit = getExplicitLayerParams(params)
  return {
    xAxis: { ...params.xAxis, lineStyles: x.map(role => resolveAxisStyle(params.xAxis, role, explicit.xAxis ?? {})) },
    yAxis: { ...params.yAxis, lineStyles: y.map(role => resolveAxisStyle(params.yAxis, role, explicit.yAxis ?? {})) }
  }
}

export const XYAxes = defineSVGLayer<ScatterPlotExtendContext, ScatterPlotPluginParams, ScatterPlotXYAxesParams>({
  name: layerName,
  defaultParams: DEFAULT_SCATTER_PLOT_X_Y_AXES_PARAMS,
  layerIndex: LAYER_INDEX_OF_AXIS,
  initShow: true,
  reuseSetupOnParamsChange: true,
  validator: params => {
    const result = validateObject(params, {
      xAxis: { toBeTypes: ['object'] },
      yAxis: { toBeTypes: ['object'] }
    })
    if (result.status === 'error') return result
    for (const axis of [params.xAxis, params.yAxis]) {
      if (!axis) continue
      const check = validateObject(axis, {
        ...positionedAxisTitleRules,
        ...axisStyleRules,
        ...legacyAxisRules,
        ...zeroLineRules,
        ticks: {
          toBe: 'number | "auto"',
          // null 已不建議使用（視同 'auto'），保留相容至下一個 major 版本
          test: (value: unknown) => typeof value === 'number' || value === 'auto' || value === null
        },
        tickFormat: { toBeTypes: ['string', 'Function', 'object'] }
      })
      if (check.status === 'error') return check
    }
    return result
  },
  setup: ({ svgG, pluginParams$, layerParams$, context }) => {
    const destroy$ = new Subject<void>()
    const root = select(svgG)
    context.layout$.pipe(takeUntil(destroy$)).subscribe(layout => {
      root.attr('transform', `translate(${layout.left}, ${layout.top})`)
    })
    const axes$ = combineLatest([
      layerParams$, context.locale$,
      axisPlacementObservable(context.plugins$, context.axisOwner, 'xAxis'),
      axisPlacementObservable(context.plugins$, context.axisOwner, 'yAxis')
    ]).pipe(
      map(([params, locale, x, y]) => resolveNumberFormatParams(resolveXYAxes(params, x.roles, y.roles), ['xAxis.tickFormat', 'yAxis.tickFormat'], locale)),
      shareReplay({ bufferSize: 1, refCount: true })
    )
    const duration$ = pluginParams$.pipe(map(p => p.styles.viewportTransitionDuration))
    const shared = {
      pluginName: 'ScatterPlot',
      computedData$: context.computedData$,
      theme$: context.theme$,
      isSeriesSeprate$: context.isSeriesSeprate$,
      containerPosition$: context.containerPosition$,
      containerSize$: context.containerSize$,
      layout$: context.layout$
    }
    // Independent owners prevent a render or transition on one axis from
    // replacing the other axis's entries in the shared line registry.
    const axisGroup = (name: string) => root.selectAll<SVGGElement, unknown>('g.' + name)
      .data<unknown>([null]).join('g').attr('class', name)
    const x = createBaseXAxis({
      ...shared, selection: axisGroup('x-axis'), layerName: 'XYAxes-x',
      layerParams$: axes$.pipe(map(p => p.xAxis)), position$: of('bottom'),
      xScale$: context.xScale$, transitionDuration$: duration$,
      onRequiredPaddingChange: (padding, layout) => context.updateAxisRequiredPadding('XYAxes-x', padding, layout)
    })
    const y = createBaseYAxis({
      ...shared, selection: axisGroup('y-axis'), layerName: 'XYAxes-y',
      layerParams$: axes$.pipe(map(p => p.yAxis)),
      yScale$: context.yScale$, viewportDuration$: duration$,
      onRequiredPaddingChange: (padding, layout) => context.updateAxisRequiredPadding('XYAxes-y', padding, layout)
    })
    return () => {
      destroy$.next()
      x()
      y()
      context.updateAxisRequiredPadding('XYAxes-x', null)
      context.updateAxisRequiredPadding('XYAxes-y', null)
    }
  }
})

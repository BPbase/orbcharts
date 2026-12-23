import { legendLayers, reportLegendGroups } from '../../../../../shared/legendSymbols'
import { VISIBLE_SERIES_RULE } from '../../../../../shared/visibleSeries'
import { MOTION_VALIDATOR_RULES } from '../../../../../shared/motion'
import {
  tap,
  combineLatest,
  debounceTime,
  distinctUntilChanged,
  map,
  shareReplay
} from 'rxjs'
import { definePlotPlugin, validateObject } from '@orbcharts/core'
import { createAutoPadding } from '../../utils/autoPadding'
import {
  fontSizePxObservable,
  plotHighlightState,
  layoutObservable
} from '../../utils/observables'
import { PADDING_VALIDATOR_RULES } from '../../utils/requiredPadding'
import {
  polarCategoryLabelsObservable,
  polarComputedDataObservable,
  polarGeometryObservable,
  polarSeriesLabelsObservable,
  polarShownLayersObservable,
  polarStackedDomainObservable,
  polarStackLayoutObservable,
  polarUnstackedDomainObservable,
  polarVisibleComputedDataObservable
} from './contextObservables'
import { DEFAULT_POLAR_PLOT_PARAMS } from './defaults'
import { PolarAxis } from './layers/PolarAxis'
import { Radar } from './layers/Radar'
import { RadialBar } from './layers/RadialBar'
import { RadialStackedBar } from './layers/RadialStackedBar'
import type {
  PolarPlotAllLayerParams,
  PolarPlotExtendContext,
  PolarPlotPluginParams
} from './types'

let polarPlotIdSeq = 0

const legend = /* @__PURE__ */ legendLayers({ Radar: 'radar', RadialBar: 'rect', RadialStackedBar: 'rect' })

/** 以 grid 資料繪製極座標圖表（雷達圖、放射長條圖、放射堆疊長條圖）。 */
export const PolarPlot = definePlotPlugin<
  PolarPlotExtendContext,
  PolarPlotPluginParams,
  PolarPlotAllLayerParams
>({
  name: 'PolarPlot',
  defaultParams: DEFAULT_POLAR_PLOT_PARAMS,
  layerRenderer: params => params.graphicRenderer,
  dataLayers: legend.dataLayers,
  layers: [PolarAxis, Radar, RadialBar, RadialStackedBar],
  validator: (params) => {
    const result = validateObject(params, {
      styles: { toBeTypes: ['object'] },
      visibleSeries: VISIBLE_SERIES_RULE,
      visibleFilter: { toBeTypes: ['Function'] },
      datasetIndex: {
        toBe: 'non-negative integer',
        test: v => Number.isInteger(v) && v >= 0
      },
      graphicRenderer: {
        toBe: '"svg" | "canvas"',
        test: v => v === 'svg' || v === 'canvas'
      },
      startAngle: {
        toBe: 'finite number',
        test: v => typeof v === 'number' && Number.isFinite(v)
      },
      endAngle: {
        toBe: 'finite number',
        test: v => typeof v === 'number' && Number.isFinite(v)
      },
      innerRadius: {
        toBe: 'number (0 ~ 0.95) | "auto"',
        test: v => v === 'auto' || (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 0.95)
      },
      outerRadius: {
        toBe: 'number (0.1 ~ 1)',
        test: v => typeof v === 'number' && Number.isFinite(v) && v >= 0.1 && v <= 1
      },
      valueScale: { toBeTypes: ['object'] },
      stackNormalize: { toBeTypes: ['boolean'] },
      stackOffset: {
        toBe: '"none" | "expand" | "wiggle" | "silhouette"',
        test: v => v === 'none' || v === 'expand' || v === 'wiggle' || v === 'silhouette'
      },
      stackGroups: {
        toBe: '"all" | string[][]',
        test: v => v === 'all' || (Array.isArray(v) && v.every(g => Array.isArray(g) && g.every(s => typeof s === 'string')))
      }
    })
    if (result.status === 'error') return result

    if (params.styles) {
      const stylesResult = validateObject(params.styles, {
        padding: { toBeTypes: ['object'] },
        highlightTarget: { toBeTypes: ['string'] },
        highlightDefault: { toBeTypes: ['string', 'null'] },
        unhighlightedOpacity: { toBeTypes: ['number'] },
        ...MOTION_VALIDATOR_RULES,
        transitionEase: { toBeTypes: ['string'] }
      })
      if (stylesResult.status === 'error') return stylesResult
      if (params.styles.padding) {
        const paddingResult = validateObject(params.styles.padding, PADDING_VALIDATOR_RULES)
        if (paddingResult.status === 'error') return paddingResult
      }
    }

    if (params.valueScale) {
      const scaleResult = validateObject(params.valueScale, {
        scaleDomain: {
          toBe: '[number | "min" | "auto", number | "max" | "auto"]',
          test: v =>
            Array.isArray(v) &&
            v.length === 2 &&
            (v[0] === 'auto' || v[0] === 'min' || (typeof v[0] === 'number' && Number.isFinite(v[0]))) &&
            (v[1] === 'auto' || v[1] === 'max' || (typeof v[1] === 'number' && Number.isFinite(v[1])))
        }
      })
      if (scaleResult.status === 'error') return scaleResult
    }

    return result
  },
  setup: (props) => {
    legend.publish(props.updateShared)
    const polarPlotId = `polarPlot-${++polarPlotIdSeq}`
    props.updateShared({ polarPlotId })

    const autoPadding = createAutoPadding({
      waitForInitialLegend: true,
      pluginName: 'PolarPlot',
      size$: props.context.size$,
      plugins$: props.context.plugins$,
      updateShared: props.updateShared,
      padding$: props.pluginParams$.pipe(map(p => p.styles.padding))
    })

    const layout$ = layoutObservable({
      size$: props.context.size$,
      padding$: autoPadding.padding$
    })

    const selectedGridData$ = combineLatest({
      gridData: props.context.gridData$,
      datasetIndex: props.pluginParams$.pipe(
        map(p => p.datasetIndex),
        distinctUntilChanged()
      )
    }).pipe(
      debounceTime(0),
      map(({ gridData, datasetIndex }) => gridData[datasetIndex] ?? []),
      shareReplay(1)
    )

    const computedData$ = polarComputedDataObservable({
      selectedGridData$,
      pluginParams$: props.pluginParams$
    }).pipe(
      tap(data => reportLegendGroups(props.updateShared, data)),
      shareReplay({ bufferSize: 1, refCount: true })
    )

    const visibleComputedData$ = polarVisibleComputedDataObservable(computedData$)
    const categoryLabels$ = polarCategoryLabelsObservable(computedData$)
    const seriesLabels$ = polarSeriesLabelsObservable(computedData$)
    const fontSizePx$ = fontSizePxObservable(props.context.theme$)

    const shownLayers$ = polarShownLayersObservable({
      plugins$: props.context.plugins$,
      polarPlotId
    })

    const isRadarMode$ = shownLayers$.pipe(
      map(layers => layers.includes('Radar')),
      distinctUntilChanged(),
      shareReplay(1)
    )

    const isStackedMode$ = shownLayers$.pipe(
      map(layers =>
        layers.includes('RadialStackedBar') &&
        !layers.includes('Radar') &&
        !layers.includes('RadialBar')
      ),
      distinctUntilChanged(),
      shareReplay(1)
    )

    const isNormalizedStack$ = combineLatest({
      isStackedMode: isStackedMode$,
      stackNormalize: props.pluginParams$.pipe(map(p => p.stackNormalize), distinctUntilChanged()),
      stackOffset: props.pluginParams$.pipe(map(p => p.stackOffset), distinctUntilChanged())
    }).pipe(
      map(({ isStackedMode, stackNormalize, stackOffset }) =>
        isStackedMode && (stackNormalize || stackOffset === 'expand')
      ),
      distinctUntilChanged(),
      shareReplay(1)
    )

    const stackLayout$ = polarStackLayoutObservable({
      visibleComputedData$,
      pluginParams$: props.pluginParams$
    })

    const unstackedValueDomain$ = polarUnstackedDomainObservable({
      visibleComputedData$,
      pluginParams$: props.pluginParams$
    })

    const stackedValueDomain$ = polarStackedDomainObservable({
      visibleComputedData$,
      stackLayout$,
      pluginParams$: props.pluginParams$
    })

    const valueDomain$ = combineLatest({
      isStackedMode: isStackedMode$,
      unstacked: unstackedValueDomain$,
      stacked: stackedValueDomain$
    }).pipe(
      map(({ isStackedMode, unstacked, stacked }) => isStackedMode ? stacked : unstacked),
      shareReplay(1)
    )

    const polarGeometry$ = polarGeometryObservable({
      layout$: layout$.pipe(autoPadding.afterInitialAxes(layout$, { PolarAxis: ['PolarAxis'] }, props.layerGroups)),
      pluginParams$: props.pluginParams$,
      isRadarMode$
    })

    const gridHighlightState$ = plotHighlightState(props, visibleComputedData$.pipe(map(groups => groups.flat().filter(d => d.value != null))))
    const gridHighlight$ = gridHighlightState$.pipe(map(state => state.rows))

    props.context = {
      ...props.context,
      layout$,
      computedData$,
      visibleComputedData$,
      categoryLabels$,
      seriesLabels$,
      fontSizePx$,
      gridHighlightState$,
      gridHighlight$,
      updateAxisRequiredPadding: autoPadding.updateRequiredPadding,
      isRadarMode$,
      isStackedMode$,
      isNormalizedStack$,
      stackLayout$,
      valueDomain$,
      unstackedValueDomain$,
      stackedValueDomain$,
      polarGeometry$
    }

    return () => {
      autoPadding.destroy()
    }
  }
})

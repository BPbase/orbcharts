import { BehaviorSubject, combineLatest, debounceTime, distinctUntilChanged, map, shareReplay } from 'rxjs'
import { defineSVGPlugin, validateObject } from '@orbcharts/core'
import { createAutoPadding } from '../../utils/autoPadding'
import { isDimensionsParam } from '../../utils/dimensions'
import { layoutObservable, highlightObservable } from '../../utils/observables'
import { PADDING_VALIDATOR_RULES } from '../../utils/requiredPadding'
import { computeDistribution } from './contextObservables'
import { DEFAULT_DISTRIBUTION_PLOT_PARAMS } from './defaults'
import { Histogram } from './layers/Histogram'
import { BoxPlot } from './layers/BoxPlot'
import { Strip } from './layers/Strip'
import { ValueAxis } from './layers/ValueAxis'
import type { DistributionPlotExtendContext, DistributionPlotPluginParams, DistributionPlotAllLayerParams, DistributionPlotBoxPlotParams, DistributionPlotHistogramParams } from './types'

export const DistributionPlot = defineSVGPlugin<DistributionPlotExtendContext, DistributionPlotPluginParams, DistributionPlotAllLayerParams>({
  name: 'DistributionPlot', defaultParams: DEFAULT_DISTRIBUTION_PLOT_PARAMS, layers: [Histogram, BoxPlot, Strip, ValueAxis],
  layerRenderer: p => p.graphicRenderer,
  validator: (p: DistributionPlotPluginParams) => {
    const result = validateObject(p, {
      graphicRenderer: { toBe: 'svg | canvas', test: v => v === 'svg' || v === 'canvas' },
      datasetIndex: { toBe: 'non-negative integer', test: v => Number.isInteger(v) && v >= 0 },
      sampleDimensions: { toBe: 'auto | [dimension]', test: v => isDimensionsParam(v, 1) },
      styles: { toBeTypes: ['object'] }, visibleFilter: { toBeTypes: ['Function'] }
    })
    if (result.status === 'error' || !p.styles) return result
    const styles = validateObject(p.styles, {
      padding: { toBeTypes: ['object'] }, highlightTarget: { toBeTypes: ['string'] },
      highlightDefault: { toBeTypes: ['string', 'null'] }, unhighlightedOpacity: { toBeTypes: ['number'] },
      transitionDuration: { toBeTypes: ['number'] }, transitionEase: { toBeTypes: ['string'] }
    })
    return styles.status === 'error' || !p.styles.padding ? styles : validateObject(p.styles.padding, PADDING_VALIDATOR_RULES)
  },
  setup: props => {
    const strip$ = new BehaviorSubject(false)
    const bins$ = new BehaviorSubject<DistributionPlotHistogramParams['binCount'] | undefined>(undefined)
    const boxes$ = new BehaviorSubject<DistributionPlotBoxPlotParams['boxDimensions'] | undefined>(undefined)
    const padding = createAutoPadding({ pluginName: 'DistributionPlot', size$: props.context.size$, plugins$: props.context.plugins$,
      padding$: props.pluginParams$.pipe(map(p => p.styles.padding)), updateShared: props.updateShared })
    const layout$ = layoutObservable({ size$: props.context.size$, padding$: padding.padding$ })
    const rows$ = combineLatest([props.context.multivariateData$, props.pluginParams$.pipe(map(p => p.datasetIndex), distinctUntilChanged())])
      .pipe(map(([data, i]) => data[i] ?? []))
    const distribution$ = combineLatest([rows$, props.pluginParams$, bins$, boxes$, strip$]).pipe(debounceTime(0),
      map(([rows, params, bins, boxes, strip]) => computeDistribution(rows, params, bins, boxes, strip)), shareReplay({ bufferSize: 1, refCount: true }))
    const highlight$ = highlightObservable({ datumList$: rows$.pipe(map(rows => rows.flat())), styles$: props.pluginParams$.pipe(map(p => p.styles)), event$: props.context.event$ }).pipe(shareReplay({ bufferSize: 1, refCount: true }))
    props.context = { ...props.context, layout$, distribution$, highlight$, setStripActive: v => strip$.next(v), setHistogramBins: v => bins$.next(v),
      setBoxDimensions: v => boxes$.next(v), updateAxisRequiredPadding: padding.updateRequiredPadding }
    return () => padding.destroy()
  }
})

import { legendLayers, reportLegendKeys } from '../../../../../shared/legendSymbols'
import { MOTION_VALIDATOR_RULES } from '../../../../../shared/motion'
import { tap, BehaviorSubject, combineLatest, debounceTime, distinctUntilChanged, map, shareReplay } from 'rxjs'
import { definePlotPlugin, validateObject } from '@orbcharts/core'
import { createAutoPadding } from '../../utils/autoPadding'
import { isDimensionsParam } from '../../utils/dimensions'
import { layoutObservable, plotHighlightState } from '../../utils/observables'
import { PADDING_VALIDATOR_RULES } from '../../utils/requiredPadding'
import { computeDistribution } from './contextObservables'
import { DEFAULT_DISTRIBUTION_PLOT_PARAMS } from './defaults'
import { Histogram } from './layers/Histogram'
import { BoxPlot } from './layers/BoxPlot'
import { Strip } from './layers/Strip'
import { ValueAxis } from './layers/ValueAxis'
import { SwarmBubble } from './layers/SwarmBubble'
import { Beeswarm } from './layers/Beeswarm'
import { Violin } from './layers/Violin'
import { Ridgeline } from './layers/Ridgeline'
import type { DistributionPlotExtendContext, DistributionPlotPluginParams, DistributionPlotAllLayerParams, DistributionPlotBoxPlotParams, DistributionPlotHistogramParams } from './types'

const legend = /* @__PURE__ */ legendLayers({
  Histogram: 'rect', BoxPlot: 'rect', Strip: 'circle',
  SwarmBubble: 'circle', Beeswarm: 'circle', Violin: 'area',
  Ridgeline: 'area'
})

export const DistributionPlot = definePlotPlugin<DistributionPlotExtendContext, DistributionPlotPluginParams, DistributionPlotAllLayerParams>({
  name: 'DistributionPlot', defaultParams: DEFAULT_DISTRIBUTION_PLOT_PARAMS,
  dataLayers: legend.dataLayers,
  layers: [Histogram, BoxPlot, Strip, ValueAxis, SwarmBubble, Beeswarm, Violin, Ridgeline],
  layerRenderer: p => p.graphicRenderer,
  validator: (p) => {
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
      ...MOTION_VALIDATOR_RULES, transitionEase: { toBeTypes: ['string'] }
    })
    return styles.status === 'error' || !p.styles.padding ? styles : validateObject(p.styles.padding, PADDING_VALIDATOR_RULES)
  },
  setup: props => {
    legend.publish(props.updateShared)
    const activeSampleLayers = new Set<string>()
    const sampleActive$ = new BehaviorSubject(false)
    const setSampleLayerActive = (layerName: string, active: boolean) => {
      if (active) activeSampleLayers.add(layerName)
      else activeSampleLayers.delete(layerName)
      const next = activeSampleLayers.size > 0
      if (sampleActive$.value !== next) sampleActive$.next(next)
    }
    const bins$ = new BehaviorSubject<DistributionPlotHistogramParams['binCount'] | undefined>(undefined)
    const boxes$ = new BehaviorSubject<DistributionPlotBoxPlotParams['boxDimensions'] | undefined>(undefined)
    const padding = createAutoPadding({ waitForInitialLegend: true, pluginName: 'DistributionPlot', size$: props.context.size$, plugins$: props.context.plugins$,
      padding$: props.pluginParams$.pipe(map(p => p.styles.padding)), updateShared: props.updateShared })
    const layout$ = layoutObservable({ size$: props.context.size$, padding$: padding.padding$ })
    const panel = layout$.pipe(debounceTime(0)).subscribe(({ left, top, width, height }) =>
      props.updateShared({ plotArea: { x: left, y: top, width, height } }))
    const rows$ = combineLatest([props.context.multivariateData$, props.pluginParams$.pipe(map(p => p.datasetIndex), distinctUntilChanged())])
      .pipe(map(([data, i]) => data[i] ?? []))
    // Style changes must not restart swarm simulations.
    const inputs$ = props.pluginParams$.pipe(distinctUntilChanged((a, b) =>
      a.visibleFilter === b.visibleFilter && a.sampleDimensions[0] === b.sampleDimensions[0] &&
      (a.sampleDimensions === 'auto') === (b.sampleDimensions === 'auto')))
    const distribution$ = combineLatest([rows$, inputs$, bins$, boxes$, sampleActive$]).pipe(debounceTime(0),
      map(([rows, params, bins, boxes, sampleActive]) => computeDistribution(rows, params, bins, boxes, sampleActive)),
      tap(data => reportLegendKeys(props.updateShared, data.groups.flatMap(group =>
        [...group.samples, ...group.boxes].map(item => item.datum)), true)),
      shareReplay({ bufferSize: 1, refCount: true }))
    const highlightState$ = plotHighlightState(props, distribution$.pipe(map(data =>
      data.groups.flatMap(group => {
        const members = new Map(group.samples.map(s => [s.datum.id, s.datum]))
        for (const box of group.boxes) members.set(box.datum.id, box.datum)
        return [...members.values()]
      }))))
    const highlight$ = highlightState$.pipe(map(state => state.rows))
    const graphicLayout$ = layout$.pipe(padding.afterInitialAxes(layout$, {
      ValueAxis: ['ValueAxis']
    }, props.layerGroups))
    props.context = { ...props.context, axisOwner: padding.owner, layout$, graphicLayout$, distribution$, highlightState$, highlight$,
      setStripActive: v => setSampleLayerActive('Strip', v),
      setSampleLayerActive,
      setHistogramBins: v => bins$.next(v),
      setBoxDimensions: v => boxes$.next(v), updateAxisRequiredPadding: padding.updateRequiredPadding }
    return () => {
      panel.unsubscribe()
      padding.destroy()
    }
  }
})

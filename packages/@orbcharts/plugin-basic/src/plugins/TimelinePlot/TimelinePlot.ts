import { legendLayers, reportLegendKeys } from '../../../../../shared/legendSymbols'
import { MOTION_VALIDATOR_RULES } from '../../../../../shared/motion'
import { tap, BehaviorSubject, combineLatest, distinctUntilChanged, map, shareReplay } from 'rxjs'
import { definePlotPlugin, validateObject } from '@orbcharts/core'
import { createAutoPadding } from '../../utils/autoPadding'
import { layoutObservable, plotHighlightState } from '../../utils/observables'
import { PADDING_VALIDATOR_RULES } from '../../utils/requiredPadding'
import { timelineData, type TimelineDimensions } from './layout'
import { DEFAULT_TIMELINE_PLOT_PARAMS } from './defaults'
import { TaskBar, Milestone } from './layers/marks'
import { TimeBubble } from './layers/TimeBubble'
import { TimeAxis, ReferenceLine } from './layers/axes'
import type { TimelinePlotExtendContext, TimelinePlotPluginParams, TimelinePlotAllLayerParams } from './types'

const legend = /* @__PURE__ */ legendLayers({ TaskBar: 'rect', Milestone: 'circle', TimeBubble: 'circle' })

/** 依連續時間與類別排列任務區間及里程碑。 */
export const TimelinePlot = definePlotPlugin<TimelinePlotExtendContext, TimelinePlotPluginParams, TimelinePlotAllLayerParams>({
  name: 'TimelinePlot',
  defaultParams: DEFAULT_TIMELINE_PLOT_PARAMS,
  dataLayers: legend.dataLayers,
  layers: [TimeAxis, TaskBar, Milestone, ReferenceLine, TimeBubble],
  layerRenderer: p => p.graphicRenderer,
  validator: (p) => {
    const result = validateObject(p, {
      graphicRenderer: { toBe: 'svg | canvas', test: v => v === 'svg' || v === 'canvas' },
      datasetIndex: { toBe: 'non-negative integer', test: v => Number.isInteger(v) && v >= 0 },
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
    const { context, pluginParams$, updateShared } = props
    const dimensions$ = new BehaviorSubject<TimelineDimensions>({})
    const padding = createAutoPadding({ waitForInitialLegend: true, pluginName: 'TimelinePlot', size$: context.size$, plugins$: context.plugins$, updateShared,
      padding$: pluginParams$.pipe(map(p => p.styles.padding)) })
    const layout$ = layoutObservable({ size$: context.size$, padding$: padding.padding$ })
    const rows$ = combineLatest([context.multivariateData$, pluginParams$.pipe(map(p => p.datasetIndex), distinctUntilChanged())])
      .pipe(map(([data, i]) => data[i] ?? []))
    const timeline$ = combineLatest([rows$, dimensions$, pluginParams$]).pipe(
      map(([rows, dimensions, p]) => timelineData(rows, dimensions, p.visibleFilter)),
      tap(({ bars, points, bubbles }) => reportLegendKeys(props.updateShared,
        [...bars, ...points, ...bubbles].map(entry => entry.datum), true)),
      shareReplay({ bufferSize: 1, refCount: true }))
    const highlight$ = plotHighlightState(props, timeline$.pipe(map(({ bars, bubbles, points }) =>
      [...new Map([...bars, ...bubbles, ...points].map(m => [m.datum.id, m.datum])).values()]
    ))).pipe(map(state => state.rows))
    const graphicLayout$ = layout$.pipe(padding.afterInitialAxes(layout$, {
      TimeAxis: ['TimeAxis']
    }, props.layerGroups))
    props.context = { ...context, timeline$, layout$, graphicLayout$, highlight$,
      updateDimensions: patch => dimensions$.next({ ...dimensions$.value, ...patch }),
      updateAxisRequiredPadding: padding.updateRequiredPadding }
    return () => { dimensions$.complete(); padding.destroy() }
  }
})

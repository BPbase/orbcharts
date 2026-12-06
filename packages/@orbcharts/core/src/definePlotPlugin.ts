import { combineLatest, distinctUntilChanged, filter, map, Subject, Subscription, withLatestFrom } from 'rxjs'
import { defineSVGPlugin } from './defineSVGPlugin'
import type { DefinePluginConfig, EventData, ExtendableContext } from './types'

interface DatasetPlotParams {
  datasetIndex: number
  styles: { highlightTarget?: string; unhighlightedOpacity: number }
}

function highlightsDatum(params: DatasetPlotParams) {
  return (params.styles.highlightTarget ?? 'datum') === 'datum'
}

/** Plot opt-in for chart-wide datum hover. Ordinary plugins keep their own interaction policy. */
export function definePlotPlugin<C extends ExtendableContext, P extends DatasetPlotParams, L extends Record<string, any>>(
  config: DefinePluginConfig<C, P, L>
) {
  return defineSVGPlugin<C, P, L>({
    ...config,
    setup(props) {
      const chart = props.context
      const events = new Subject<EventData>()
      const subscriptions = new Subscription()
      const dataset$ = props.pluginParams$.pipe(map(p => p.datasetIndex), distinctUntilChanged())
      let published = false
      function clear() {
        if (published) props.updateShared({ hoveredDataset: null })
        published = false
      }
      subscriptions.add(dataset$.subscribe(clear))
      subscriptions.add(events.pipe(withLatestFrom(dataset$)).subscribe(([event, datasetIndex]) => {
        if (event.eventName === 'mouseover' && event.target) {
          published = true
          props.updateShared({ hoveredDataset: datasetIndex })
        } else if (event.eventName === 'mouseout') clear()
        chart.eventTrigger$.next({ ...event, datasetIndex })
      }))
      // Graphics and their labels follow the graphic layer order shared by the plot modules.
      const groups = (props.layerGroups ?? []).filter(group =>
        group.layerIndex === 7 || (config.dataLayers
          ? config.dataLayers.includes(group.layerName)
          : [3, 4, 6].includes(group.layerIndex)))
      subscriptions.add(combineLatest([chart.plugins$, props.pluginParams$]).pipe(
        map(([plugins, params]) => {
          const active = plugins.find(p => typeof p.shared.hoveredDataset === 'number')
          return active && active.shared.hoveredDataset !== params.datasetIndex && highlightsDatum(params)
            ? String(params.styles.unhighlightedOpacity) : ''
        }),
        distinctUntilChanged()
      ).subscribe(opacity => groups.forEach(g => { g.element.style.opacity = opacity })))
      props.context = {
        ...chart, eventTrigger$: events,
        event$: chart.event$.pipe(withLatestFrom(props.pluginParams$),
          filter(([e, p]) => e.eventName !== 'mouseover' || e.datasetIndex === undefined ||
            e.datasetIndex === p.datasetIndex || !highlightsDatum(p)),
          map(([e]) => e))
      }
      const cleanup = config.setup?.(props)
      return () => {
        subscriptions.unsubscribe()
        clear()
        groups.forEach(g => { g.element.style.opacity = '' })
        cleanup?.()
      }
    }
  })
}

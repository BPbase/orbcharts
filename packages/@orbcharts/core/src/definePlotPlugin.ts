import { combineLatest, debounceTime, distinctUntilChanged, filter, map, of, pairwise, startWith, Subject, Subscription, withLatestFrom } from 'rxjs'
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
      let published: EventData | undefined
      function clear() {
        if (!published) return
        published = undefined
        props.updateShared({ hoveredDataset: null })
      }
      // Removing a hovered mark does not reliably fire a native mouseout
      // (especially on Canvas). Clear the shared hover and local selections.
      function invalidateHover() {
        const previous = published
        clear()
        if (previous) chart.eventTrigger$.next({ ...previous, eventName: 'mouseout' })
      }
      subscriptions.add(dataset$.subscribe(invalidateHover))
      subscriptions.add(events.pipe(withLatestFrom(dataset$)).subscribe(([event, datasetIndex]) => {
        if (event.eventName === 'mouseover' && event.target) {
          published = { ...event, datasetIndex }
          props.updateShared({ hoveredDataset: datasetIndex })
        } else if (event.eventName === 'mousemove' && published && event.target) {
          published = { ...event, datasetIndex }
        } else if (event.eventName === 'mouseout') clear()
        chart.eventTrigger$.next({ ...event, datasetIndex })
      }))
      // Graphics and their labels follow the graphic layer order shared by the plot modules.
      const groups = (props.layerGroups ?? []).filter(group =>
        group.layerIndex === 7 || (config.dataLayers
          ? config.dataLayers.includes(group.layerName)
          : [3, 4, 6].includes(group.layerIndex)))
      props.context = {
        ...chart, eventTrigger$: events,
        event$: chart.event$.pipe(withLatestFrom(props.pluginParams$),
          filter(([e, p]) => e.eventName !== 'mouseover' || e.datasetIndex === undefined ||
            e.datasetIndex === p.datasetIndex || !highlightsDatum(p)),
          map(([e]) => e))
      }
      const cleanup = config.setup?.(props)
      // A live hover and a local match are independent. Two plots can share
      // a dataset but render disjoint series. Never dim an idle plot just
      // because its default target is missing or outside the viewport.
      if (groups.length) {
        const matches$ = props.highlightMatches$?.pipe(distinctUntilChanged()) ?? of(true)
        if (props.highlightMatches$) {
          // Allow node and edge streams to settle before testing a transition
          // from a visible match to an empty selection in the source plot.
          subscriptions.add(matches$.pipe(
            debounceTime(0), pairwise(), withLatestFrom(props.pluginParams$)
          ).subscribe(([[hadMatch, matches], params]) => {
            if (published && hadMatch && !matches && params.styles.highlightTarget !== 'none') invalidateHover()
          }))
        }
        subscriptions.add(combineLatest([chart.plugins$, props.pluginParams$, matches$.pipe(startWith(true))]).pipe(
          map(([plugins, params, matches]) => {
            const active = plugins.find(p => typeof p.shared.hoveredDataset === 'number')
            if (!active || published || params.styles.highlightTarget === 'none') return ''
            const foreign = active.shared.hoveredDataset !== params.datasetIndex
            const dim = (foreign && highlightsDatum(params)) || !matches
            return dim ? String(params.styles.unhighlightedOpacity) : ''
          }),
          distinctUntilChanged()
        ).subscribe(opacity => groups.forEach(g => { g.element.style.opacity = opacity })))
      }
      return () => {
        subscriptions.unsubscribe()
        invalidateHover()
        groups.forEach(g => { g.element.style.opacity = '' })
        cleanup?.()
      }
    }
  })
}

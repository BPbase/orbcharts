import { plotHighlightStyles } from '../../../../shared/highlight'
import { expect, it } from 'vitest'
import { BehaviorSubject, of, Subject } from 'rxjs'
import type { EventData } from '@orbcharts/core'
import { DEFAULT_FLOW_PLOT_PLUGIN_PARAMS } from '../plugins/FlowPlot/defaults'
import { flowHighlight } from '../plugins/FlowPlot/flowHighlight'
import { flowHighlightObservable } from '../utils/flowUtils'

const rows = [
  { id: 'a', series: 'S', category: 'X' },
  { id: 'b', series: 'S', category: 'Y' },
  { id: 'c', series: 'T', category: 'X' }
]

it('keeps only the incident bands and their endpoints, without following the next hop', () => {
  const links = [
    { id: 'ab', sourceId: 'a', targetId: 'b' },
    { id: 'bc', sourceId: 'b', targetId: 'c' }
  ]
  const focus = flowHighlight(rows, links, new Set(['a']), new Set())
  expect(focus.activeLinkIds).toEqual(new Set(['ab']))
  expect(focus.activeNodeIds).toEqual(new Set(['a', 'b']))
  expect(flowHighlight(rows, links, new Set(), new Set(['ab']))).toEqual(focus)
  expect(flowHighlight(rows, links, new Set(), new Set(['missing'])).hasHl).toBe(false)
})

it('preserves FlowPlot category, group, Legend and default matching across pointer events', () => {
  const styles$ = new BehaviorSubject({ ...DEFAULT_FLOW_PLOT_PLUGIN_PARAMS.styles, highlightDefault: 'T' })
  expect(styles$.value.unhighlightedOpacity).toBe(0.3)
  const event$ = new Subject<EventData>()
  const selections: string[] = []
  const sub = flowHighlightObservable({ datumList$: of(rows), styles$, event$ })
    .subscribe(items => selections.push(items.map(d => d.id).join('')))
  const hover: EventData = {
    pluginName: 'FlowPlot', layerName: 'Sankey', eventName: 'mouseover',
    target: {
      name: 'shared', ...rows[0], modelType: 'graph', seriesIndex: 0, categoryIndex: 0,
      index: 0, value: 1, color: '#fff', data: {}
    }
  }
  event$.next({ ...hover, eventName: 'mousemove', datasetIndex: 1 })
  event$.next(hover)
  event$.next({ ...hover, eventName: 'click' })
  event$.next({ ...hover, eventName: 'mousemove' })
  expect(selections).toEqual(['c', 'a'])
  styles$.next({ ...styles$.value, highlightTarget: 'group' })
  styles$.next({ ...styles$.value, highlightTarget: 'category' })
  event$.next({ ...hover, pluginName: 'Legend' })
  event$.next({ ...hover, eventName: 'mouseout' })
  styles$.next({ ...styles$.value, highlightTarget: 'none' })
  expect(selections.slice(2)).toEqual(['a', 'ac', 'ab', 'c', ''])
  sub.unsubscribe()
})

it('suppresses a local default only while another dataset is dimming the layer', () => {
  const params = { ...DEFAULT_FLOW_PLOT_PLUGIN_PARAMS, styles: { ...DEFAULT_FLOW_PLOT_PLUGIN_PARAMS.styles, highlightDefault: 'a' } }
  const active = [{ shared: { hoveredDataset: 1 } }]
  expect(plotHighlightStyles([params, active]).highlightTarget).toBe('none')
  expect(plotHighlightStyles([params, []])).toBe(params.styles)
  expect(plotHighlightStyles([{ ...params, datasetIndex: 1 }, active])).toBe(params.styles)
  const styles = { ...params.styles, highlightTarget: 'series' as const }
  expect(plotHighlightStyles([{ ...params, styles }, active])).toBe(styles)
})

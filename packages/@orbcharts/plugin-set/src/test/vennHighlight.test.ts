import { expect, it } from 'vitest'
import { BehaviorSubject, of, Subject } from 'rxjs'
import type { EventData } from '@orbcharts/core'
import { DEFAULT_SET_PLOT_PLUGIN_PARAMS } from '../plugins/SetPlot/defaults'
import { vennHighlight } from '../plugins/SetPlot/vennHighlight'
import { setHighlightObservable } from '../utils/setUtils'

const circles = ['A', 'B', 'C'].map(setName => ({ id: setName.toLowerCase(), setName }))
const intersections = [{ id: 'ab', sets: ['A', 'B'] }, { id: 'bc', sets: ['B', 'C'] }]

it('keeps intersection members and caps unrelated fills and labels independently', () => {
  const focus = vennHighlight(circles, intersections, new Set(['ab']), 0.3)
  expect(circles.map(c => focus.fill(c, 0.45))).toEqual([0.45, 0.45, 0.3])
  expect(focus.fill(circles[2], 0.1)).toBe(0.1)
  expect(focus.opacity('C', 0.85)).toBe(0.3)
  expect(intersections.map(focus.label)).toEqual([0.9, 0.3])
  const single = vennHighlight(circles, intersections, new Set(['a']), 1)
  expect(single.fill(circles[0], 0.95)).toBe(0.95)
  expect(single.label(intersections[1])).toBe(0.9)
  expect(vennHighlight(circles, intersections, new Set(['missing']), 0.3).opacity('C')).toBe(1)
})

it('keeps SetPlot category and group as ID aliases, even when categories match', () => {
  const styles$ = new BehaviorSubject({ ...DEFAULT_SET_PLOT_PLUGIN_PARAMS.styles, highlightDefault: 'b' })
  expect(styles$.value.unhighlightedOpacity).toBe(0.3)
  const rows = circles.map(c => ({ ...c, name: 'shared', series: 'S', category: 'X' }))
  const event$ = new Subject<EventData>()
  const selections: string[] = []
  const sub = setHighlightObservable({ datumList$: of(rows), styles$, event$ })
    .subscribe(items => selections.push(items.map(d => d.id).join('')))
  const hover: EventData = {
    pluginName: 'SetPlot', layerName: 'Venn', eventName: 'mouseover',
    target: {
      ...rows[0], modelType: 'series', seriesIndex: 0, categoryIndex: 0,
      index: 0, value: 1, color: '#fff', data: {}
    }
  }
  event$.next(hover)
  styles$.next({ ...styles$.value, highlightTarget: 'category' })
  styles$.next({ ...styles$.value, highlightTarget: 'group' })
  event$.next({ ...hover, pluginName: 'Legend' })
  event$.next({ ...hover, eventName: 'mouseout' })
  styles$.next({ ...styles$.value, highlightDefault: 'shared' })
  styles$.next({ ...styles$.value, highlightDefault: 'S' })
  styles$.next({ ...styles$.value, highlightTarget: 'none' })
  expect(selections).toEqual(['b', 'a', 'a', 'a', 'abc', 'b', '', 'abc', ''])
  sub.unsubscribe()
})

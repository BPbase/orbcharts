import { createTreeHighlight } from '../plugins/HierarchyPlot/treeHighlight'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BehaviorSubject, of, Subject } from 'rxjs'
import type { EventData } from '@orbcharts/core'
import { dimOpacity, hasHighlightMember, highlightStrokeWidth, selectHighlight } from '../../../../shared/highlight'
import { createSegmentHighlight } from '../baseLayers/segmentHighlight'
import { DEFAULT_SERIES_PLOT_PARAMS } from '../plugins/GridPlot/defaults'
import type { ComputedLayoutDatumGrid } from '../plugins/GridPlot/types'
import { highlightStateObservable } from '../utils/observables'

const rows: ComputedLayoutDatumGrid[] = ['A1', 'A2', 'B1', 'B2'].map((id, index) => ({
  id, name: 'same', series: id[0], category: id[1], visible: true, value: 2,
  modelType: 'grid', seriesIndex: index >> 1, categoryIndex: index % 2, index,
  axisX: index, axisY: 1, axisYFromZero: 1, data: {}, color: '#123456'
}))
const styles = { ...DEFAULT_SERIES_PLOT_PARAMS.styles, highlightLeaveDuration: 0 }

describe('highlight selection', () => {
  afterEach(() => { vi.useRealTimers() })
  it('distinguishes ID, series, category, disabled and default selection', () => {
    const active = (mode: typeof styles.highlightTarget) => selectHighlight(rows, mode, rows[1], 'A1', true)
    expect([...active('datum').ids]).toEqual(['A2'])
    expect([...active('category').ids]).toEqual(['A2', 'B2'])
    expect([...active('series').ids]).toEqual(['A1', 'A2'])
    expect(active('series').directId).toBe('A2')
    expect(active('none')).toMatchObject({ directId: null, rows: [] })
    expect(selectHighlight(rows, 'datum', null, 'A1', false)).toMatchObject({ directId: null, rows: [rows[0]] })
    expect(selectHighlight(rows, 'series', null, 'A', false).rows).toEqual(rows.slice(0, 2))
    expect(selectHighlight([], 'datum', rows[1], null, true).directId).toBeNull()
    expect(hasHighlightMember(rows.slice(0, 2), active('datum').ids)).toBe(true)
    expect(hasHighlightMember(rows.slice(2), active('datum').ids)).toBe(false)
    expect(hasHighlightMember([], active('category').ids)).toBe(false)
  })

  it('tracks changes along one path, ignores foreign moves and restores defaults', () => {
    vi.useFakeTimers()
    const event$ = new Subject<EventData>()
    const styles$ = new BehaviorSubject({ ...styles, highlightDefault: 'B1' })
    const observed: [string | null, string[]][] = []
    const sub = highlightStateObservable({ event$, styles$, datumList$: of(rows), datasetIndex$: of(0) })
      .subscribe(s => observed.push([s.directId, [...s.ids]]))
    function emit(eventName: EventData['eventName'], i: number, datasetIndex = 0) {
      event$.next({ pluginName: 'GridPlot', layerName: 'Line', target: rows[i], eventName, datasetIndex })
      vi.runAllTimers()
    }
    vi.runAllTimers()
    emit('mousemove', 1, 1)
    emit('mouseover', 0)
    emit('mousemove', 0)
    emit('mousemove', 1)
    emit('mousemove', 2, 1)
    expect(observed).toEqual([[null, ['B1']], ['A1', ['A1']], ['A2', ['A2']]])
    styles$.next({ ...styles$.value, highlightTarget: 'series' })
    vi.runAllTimers()
    emit('mousemove', 0)
    expect(observed.slice(-2)).toEqual([['A2', ['A1', 'A2']], ['A1', ['A1', 'A2']]])
    styles$.next({ ...styles$.value, highlightTarget: 'none' })
    vi.runAllTimers()
    expect(observed.at(-1)).toEqual([null, []])
    styles$.next({ ...styles$.value, highlightTarget: 'datum' })
    emit('mouseout', 0)
    expect(observed.at(-1)).toEqual([null, ['B1']])
    sub.unsubscribe()
    expect(event$.observed).toBe(false)
  })

  it('selects visible bin members without enlarging any single point', () => {
    vi.useFakeTimers()
    const event$ = new Subject<EventData>()
    const datumList$ = new BehaviorSubject(rows)
    const observed: [string | null, string[]][] = []
    const sub = highlightStateObservable({ event$, styles$: of(styles), datumList$ })
      .subscribe(s => observed.push([s.directId, [...s.ids]]))
    event$.next({
      pluginName: 'ScatterPlotWithHexbin', layerName: 'Hexbin', eventName: 'mouseover',
      datasetIndex: 0, target: rows[0], data: { highlightMembers: [rows[0], rows[2]] }
    })
    vi.runAllTimers()
    datumList$.next(rows.slice(1))
    vi.runAllTimers()
    event$.next({
      pluginName: 'ScatterPlotWithHexbin', layerName: 'Hexbin', eventName: 'mouseout',
      datasetIndex: 0, target: rows[0]
    })
    vi.runAllTimers()
    expect(observed).toEqual([[null, ['A1', 'B1']], [null, ['B1']], [null, []]])
    sub.unsubscribe()
  })

  it('highlights incident links without selecting an extra generation of tree nodes', () => {
    const motion = createTreeHighlight(() => {})
    motion.update(selectHighlight(rows, 'datum', rows[1], null, true), styles)
    // A1 → A2 → B1 → B2
    expect(motion.linkOpacity('A1', 'A2', 0.28)).toBe(1)
    expect(motion.linkOpacity('A2', 'B1', 0.28)).toBe(1)
    expect(motion.linkOpacity('B1', 'B2', 0.28)).toBe(0.28)
    expect(motion.linkOpacity('B1', 'B2', 0.8)).toBeCloseTo(0.3)
    expect(motion.linkOpacity('A2', 'B1', 0)).toBe(0)
    expect(motion.nodeOpacity('B1')).toBeCloseTo(0.3)
    expect(motion.radius('A2', 5)).toBe(7)
    expect(motion.strokeWidth('A2', 1)).toBe(2)
    expect(motion.strokeWidth('A2', 0)).toBe(0)
    motion.update(selectHighlight(rows, 'series', rows[0], null, true), styles)
    expect(motion.radius('A2', 5)).toBe(5)
    expect(motion.nodeOpacity('A2')).toBe(1)
    motion.update(selectHighlight(rows, 'datum', null, 'A2', false), styles)
    expect(motion.radius('A2', 5)).toBe(5)
    expect(motion.linkOpacity('A1', 'A2', 0.28)).toBe(1)
    motion.update(selectHighlight(rows, 'none', rows[0], 'A2', true), styles)
    expect(motion.nodeOpacity('B1')).toBe(1)
    expect(motion.linkOpacity('A1', 'A2', 0.28)).toBe(0.28)
    motion.stop()
  })

  it('thickens existing strokes in sync with point growth without adding a border', () => {
    expect(highlightStrokeWidth(2, 0)).toBe(2)
    expect(highlightStrokeWidth(2, 0.5)).toBe(2.5)
    expect(highlightStrokeWidth(2, 1)).toBe(3)
    expect(highlightStrokeWidth(0, 1)).toBe(0)
  })

  it('caps opacity without brightening a dim mark', () => {
    expect([1, 0.5, 0.15].map(v => dimOpacity(v, 0.3))).toEqual([0.3, 0.3, 0.15])
    expect(dimOpacity(0.5, 0)).toBe(0)
    expect(dimOpacity(0.5, 1)).toBe(0.5)
  })

  it('matches actual path members, including gaps and panels without any match', () => {
    const motion = createSegmentHighlight(() => {})
    const a = rows.slice(0, 2), b = rows.slice(2)
    const selection = selectHighlight(rows, 'datum', rows[1], null, true)
    motion.update([a, b], selection, styles)
    expect(motion.width(a, 2)).toBe(3)
    expect(motion.fill(a, 0.4)).toBeCloseTo(0.54)
    expect(motion.fill(a, 0.9)).toBe(1)
    expect(motion.fill(b, 0.15)).toBeCloseTo(0.15)
    expect(motion.opacity(a, 0.85, 1)).toBe(1)
    expect(motion.opacity(b, 0.85, 1)).toBeCloseTo(0.3)
    expect(motion.width(b, 2)).toBe(2)
    expect(motion.opacity(b)).toBeCloseTo(0.3)
    expect(motion.stops(a, [1, 0])).toContainEqual({ offset: 1 - 1 / 1.35, alpha: 1 })
    expect(motion.stops(a, [0.5, 0]).at(0)?.alpha).toBeCloseTo(0.675)
    expect(motion.stops(a, [1, 0]).at(-1)?.alpha).toBe(0)
    expect(motion.stops(b, [0.15, 0.5]).at(0)?.alpha).toBe(0.15)
    motion.update([[a[0]], b], selection, styles)
    expect(motion.opacity([a[0]])).toBeCloseTo(0.3)
    motion.update([a, b], selectHighlight(rows, 'none', null, null, false), styles)
    expect(motion.width(a, 2)).toBe(2)
    expect(motion.opacity(b)).toBe(1)
    motion.stop()
  })
})

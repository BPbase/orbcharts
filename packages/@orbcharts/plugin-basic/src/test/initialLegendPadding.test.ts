import { expect, it, vi } from 'vitest'
import { BehaviorSubject, of } from 'rxjs'
import type { PluginInfo } from '@orbcharts/core'
import { createAutoPadding } from '../utils/autoPadding'
import { ZERO_PADDING } from '../utils/requiredPadding'
import type { Padding } from '../types/PluginParams'

function legend(id: string, visible: boolean, occupiedPadding?: Padding): PluginInfo {
  return { id, name: 'Legend', shownLayers: visible ? ['Legend'] : [], shared: { occupiedPadding },
    params: {}, elementType: 'svg', layerElementTypes: {} }
}

it('等待初始可見圖例各自回報，之後持續反映留白變化', async () => {
  vi.useFakeTimers()
  const plugins$ = new BehaviorSubject<PluginInfo[]>([])
  const padding = createAutoPadding({ pluginName: 'PartitionPlot', waitForInitialLegend: true,
    plugins$, size$: of({ width: 500, height: 300 }), padding$: of(ZERO_PADDING), updateShared: () => {} })
  const observed: Padding[] = []
  const sub = padding.padding$.subscribe(value => observed.push(value))
  try {
    await vi.runAllTimersAsync()
    expect(observed).toEqual([])
    const left = { ...ZERO_PADDING, left: 40 }
    const bottom = { ...ZERO_PADDING, bottom: 30 }
    plugins$.next([legend('a', true, left), legend('b', true), legend('hidden', false)])
    await vi.runAllTimersAsync()
    expect(observed).toEqual([])
    plugins$.next([legend('a', true, left), legend('b', true, bottom), legend('hidden', false)])
    await vi.runAllTimersAsync()
    expect(observed).toEqual([{ ...left, bottom: 30 }])
    plugins$.next([legend('b', true, ZERO_PADDING)])
    await vi.runAllTimersAsync()
    expect(observed.at(-1)).toEqual(ZERO_PADDING)
  } finally {
    sub.unsubscribe()
    padding.destroy()
    vi.useRealTimers()
  }
})

it('即使留白數值相同，仍等待兩個可見軸針對目前版面回報後才首次繪製', () => {
  const first = { ...ZERO_PADDING, rootWidth: 200, rootHeight: 100, width: 200, height: 100 }
  const current = { ...first, rootWidth: 180, width: 180 }
  const collapsed = { ...current, width: 0 }
  const layout$ = new BehaviorSubject(collapsed)
  const plugins$ = new BehaviorSubject<PluginInfo[]>([])
  const padding = createAutoPadding({
    pluginName: 'GridPlot', size$: layout$, padding$: of(ZERO_PADDING), plugins$,
    updateShared: shared => plugins$.next([{ ...legend('grid', true), name: 'GridPlot', shownLayers: ['X', 'Y'], shared }])
  })
  const onDraw = vi.fn()
  const sub = layout$.pipe(padding.afterInitialAxes(layout$, { X: ['x'], Y: ['y'] })).subscribe(onDraw)
  try {
    padding.updateRequiredPadding('x', ZERO_PADDING, collapsed)
    padding.updateRequiredPadding('y', ZERO_PADDING, collapsed)
    expect(onDraw).not.toHaveBeenCalled()
    const oversized = { ...current, top: 40, height: current.height - 40 }
    layout$.next(oversized)
    padding.updateRequiredPadding('x', ZERO_PADDING, oversized)
    padding.updateRequiredPadding('y', ZERO_PADDING, oversized)
    expect(onDraw).not.toHaveBeenCalled()
    layout$.next(current)
    padding.updateRequiredPadding('x', ZERO_PADDING, current)
    padding.updateRequiredPadding('y', ZERO_PADDING, first)
    expect(onDraw).not.toHaveBeenCalled()
    padding.updateRequiredPadding('y', ZERO_PADDING, current)
    expect(onDraw).toHaveBeenCalledExactlyOnceWith(current)
    layout$.next(first)
    expect(onDraw).toHaveBeenLastCalledWith(first)
  } finally {
    sub.unsubscribe()
    padding.destroy()
  }
})

it('外圍留白足夠時，仍等分面間距符合圖軸量測後才首次繪製', () => {
  const user = { ...ZERO_PADDING, bottom: 50 }
  const measured = { ...ZERO_PADDING, bottom: 37 }
  const first = { ...user, rootWidth: 400, rootHeight: 300, width: 400, height: 250, panelPadding: ZERO_PADDING }
  const current = { ...first, panelPadding: measured }
  const layout$ = new BehaviorSubject(first)
  const plugins$ = new BehaviorSubject<PluginInfo[]>([])
  const padding = createAutoPadding({
    pluginName: 'GridPlot', size$: layout$, padding$: of(user), plugins$,
    updateShared: shared => plugins$.next([{ ...legend('grid', true), name: 'GridPlot', shownLayers: ['X'], shared }])
  })
  const onDraw = vi.fn()
  const sub = layout$.pipe(padding.afterInitialAxes(layout$, { X: ['x'] })).subscribe(onDraw)
  try {
    padding.updateRequiredPadding('x', measured, first)
    expect(onDraw).not.toHaveBeenCalled()
    layout$.next(current)
    expect(onDraw).not.toHaveBeenCalled()
    padding.updateRequiredPadding('x', measured, current)
    expect(onDraw).toHaveBeenCalledExactlyOnceWith(current)
  } finally {
    sub.unsubscribe()
  }
})

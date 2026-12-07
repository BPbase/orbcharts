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

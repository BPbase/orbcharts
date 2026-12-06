import { of } from 'rxjs'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { defineLayer } from '../defineLayer'
import type { ChartContext, LayerSetupProps } from '../types'

function fixture(reuseSetupOnParamsChange?: boolean) {
  type Params = { radius: number }
  const calls: string[] = []
  const setup = (props: LayerSetupProps<'svg' | 'canvas', {}, {}, Params>) => {
    const renderer = 'canvas' in props ? 'canvas' : 'svg'
    calls.push(renderer)
    const subscription = props.layerParams$.subscribe(p => calls.push(String(p.radius)))
    return () => {
      calls.push('cleanup')
      subscription.unsubscribe()
    }
  }
  const Layer = defineLayer<{}, {}, Params>({
    name: 'Probe', defaultParams: { radius: 1 }, initShow: true, layerIndex: 0,
    reuseSetupOnParamsChange, validator: () => ({ status: 'success', columnName: '', expectToBe: '' }),
    setup: { svg: setup, canvas: setup },
  })
  const shared = { context: {} as ChartContext<{}>, pluginParams$: of({}) }
  return { layer: new Layer(), calls, svg: { ...shared, svgG: {} as SVGGElement },
    canvas: { ...shared, canvas: {} as HTMLCanvasElement } }
}

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

it('restarts setup on parameter updates by default', () => {
  const { layer, calls, svg } = fixture()
  layer._enable(svg)
  vi.runAllTimers()
  layer._updateParams({ radius: 2 })
  vi.runAllTimers()
  expect(calls).toEqual(['svg', '1', '2', 'cleanup', 'svg', '2'])
  layer._destroy()
})

it('keeps a subscribed setup on patches and replacements until its drawing element changes', () => {
  const { layer, calls, svg, canvas } = fixture(true)
  layer._enable(svg)
  vi.runAllTimers()
  layer._updateParams({ radius: 2 })
  layer._forceReplaceParams({ radius: 3 })
  vi.runAllTimers()
  expect(calls).toEqual(['svg', '1', '2', '3'])
  layer._enable({ ...svg, svgG: {} as SVGGElement })
  vi.runAllTimers()
  layer._disable()
  layer._enable(canvas)
  vi.runAllTimers()
  layer._destroy()
  expect(calls.slice(4)).toEqual(['cleanup', 'svg', '3', 'cleanup', 'canvas', '3', 'cleanup'])
})

it.each([false, true])('keeps hidden updates dormant and permits remount after destroy (reuse=%s)', reuse => {
  const { layer, calls, svg } = fixture(reuse)
  layer._enable(svg)
  layer._disable()
  vi.runAllTimers()
  expect(calls).toEqual([])
  layer._enable(svg)
  vi.runAllTimers()
  layer._updateParams({ radius: 2 })
  layer._disable()
  layer._destroy()
  layer._updateParams({ radius: 4 })
  vi.runAllTimers()
  expect(calls).toEqual(['svg', '1', '2', 'cleanup'])
  layer._enable({ ...svg, context: {} as ChartContext<{}> })
  vi.runAllTimers()
  expect(calls.slice(-2)).toEqual(['svg', '4'])
  layer._destroy()
})

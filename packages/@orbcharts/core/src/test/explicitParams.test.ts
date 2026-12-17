import { of } from 'rxjs'
import { expect, it, vi } from 'vitest'
import { getExplicitLayerParams } from '../layer/explicitParams'
import { defineSVGLayer } from '../defineSVGLayer'
import { defineSVGPlugin } from '../defineSVGPlugin'
import type { ChartContext, LayerEntity } from '../types'

const defaults = { x: { show: false, size: 0 }, y: { show: true, size: 5 }, values: [1, 2] }
const seen: { params: typeof defaults, explicit: object }[] = []
const Axis = defineSVGLayer<{}, {}, typeof defaults>({
  name: 'Axis', initShow: true, layerIndex: 2, defaultParams: defaults,
  reuseSetupOnParamsChange: true,
  setup({ layerParams$ }) {
    const sub = layerParams$.subscribe(params => seen.push({ params, explicit: getExplicitLayerParams(params) }))
    return () => sub.unsubscribe()
  }
})

it('tracks nested patches per instance and on the exact emission, including remount', () => {
  vi.useFakeTimers()
  const layer: LayerEntity<{}, {}, typeof defaults> = new Axis()
  const target = { svgG: {} as SVGGElement, context: {} as ChartContext<{}>, pluginParams$: of({}) }
  try {
    layer._updateParams({ x: { show: false } })
    layer._enable(target)
    vi.runAllTimers()
    layer._updateParams({ y: { size: 0 }, values: [3] })
    layer._disable()
    layer._updateParams({ x: { size: 0 } })
    layer._enable(target)
    vi.runAllTimers()
    expect(seen.map(s => s.explicit)).toEqual([
      { x: { show: false } },
      { x: { show: false }, y: { size: 0 }, values: [3] },
      { x: { show: false, size: 0 }, y: { size: 0 }, values: [3] }
    ])
    expect(seen[1]).toMatchObject({ params: { y: { show: true, size: 0 } } })
    expect(getExplicitLayerParams(new Axis()._getParams())).toEqual({})
  } finally {
    layer._destroy()
    vi.useRealTimers()
  }
})

it('preserves provenance on direct snapshots and supports exporting overrides before JSON', () => {
  const Plot = defineSVGPlugin<{}, {}, { Axis: typeof defaults }>({ name: 'Plot', layers: [Axis] })
  const plot = new Plot({ Axis: { x: { size: 0 } } })
  const snapshot = (plot.getParams() as { Axis: typeof defaults }).Axis
  const layer: LayerEntity<{}, {}, typeof defaults> = new Axis()
  layer._updateParams(snapshot)
  expect(getExplicitLayerParams(layer._getParams())).toEqual({ x: { size: 0 } })
  layer._forceReplaceParams({ ...defaults })
  expect(getExplicitLayerParams(layer._getParams())).toEqual(defaults)
  layer._forceReplaceParams(snapshot)
  expect(getExplicitLayerParams(layer._getParams())).toEqual({ x: { size: 0 } })
  expect(getExplicitLayerParams({ ...snapshot })).toEqual(defaults)
  expect(getExplicitLayerParams(JSON.parse(JSON.stringify(snapshot)))).toEqual(defaults)
  const saved = JSON.parse(JSON.stringify(getExplicitLayerParams(snapshot)))
  expect(saved).toEqual({ x: { size: 0 } })
  const restored = new Plot({ Axis: saved }).getParams() as { Axis: typeof defaults }
  expect(getExplicitLayerParams(restored.Axis)).toEqual(saved)
  layer._forceReplaceParams({ ...defaults })
  layer._updateParams({ x: { size: 3 } })
  expect(getExplicitLayerParams(layer._getParams())).toEqual({ ...defaults, x: { show: false, size: 3 } })
})

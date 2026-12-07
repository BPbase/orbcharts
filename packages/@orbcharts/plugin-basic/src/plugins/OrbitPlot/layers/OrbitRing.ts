import * as d3 from 'd3'
import { combineLatest, debounceTime, Subject, takeUntil } from 'rxjs'
import { defineSVGLayer, validateObject } from '@orbcharts/core'
import type { Theme } from '@orbcharts/core'
import type { OrbitPlotExtendContext, OrbitPlotPluginParams, OrbitPlotOrbitRingParams } from '../types'
import { DEFAULT_ORBIT_RING_PARAMS } from '../defaults'
import { LAYER_INDEX_OF_GRAPHIC_GROUND } from '../../../const/layerIndex'
import { getColor, createClassName } from '../../../utils/orbchartsUtils'
import { withNumberFormats } from '../../../utils/format'
import { valueToRadius, type OrbitLayout } from '../orbitLayout'

const pluginName = 'OrbitPlot'
const layerName = 'OrbitRing'

interface RingDatum {
  key: string
  radius: number
  label: string
}

/** 軌道線的資料：radiusBy 'series' 為每個 series 的軌道；'value' 為整齊的數值刻度 */
export function calcOrbitRings (layout: OrbitLayout, params: { ticks: number | 'auto' }, format: (value: number) => string): RingDatum[] {
  if (layout.valueDomain) {
    const [min, max] = layout.valueDomain
    const count = params.ticks === 'auto' ? 4 : Math.max(1, params.ticks)
    const values = min === max ? [min] : d3.ticks(min, max, count)
    return values.map(value => ({
      key: `value-${value}`,
      radius: valueToRadius(value, layout.valueDomain!, layout.orbitRadius),
      label: format(value)
    }))
  }
  return layout.seriesOrbits.map(orbit => ({
    key: `series-${orbit.series}`,
    radius: orbit.radius,
    label: orbit.series ?? ''
  }))
}

/**
 * 軌道線（僅 svg，屬於輔助線）：同心圓與軌道標籤，標籤放在軌道的正上方
 */
export const OrbitRing = defineSVGLayer<OrbitPlotExtendContext, OrbitPlotPluginParams, OrbitPlotOrbitRingParams>({
  name: layerName,
  defaultParams: DEFAULT_ORBIT_RING_PARAMS,
  layerIndex: LAYER_INDEX_OF_GRAPHIC_GROUND,
  initShow: true,
  validator: params => validateObject(params, {
    lineColorType: { toBeOption: 'ColorType' },
    lineWidth: { toBeTypes: ['number'] },
    lineDashArray: { toBeTypes: ['string'] },
    labelVisible: { toBeTypes: ['boolean'] },
    labelColorType: { toBeOption: 'ColorType' },
    ticks: { toBe: 'number | "auto"', test: (v: any) => v === 'auto' || (typeof v === 'number' && v > 0) },
    labelFormat: { toBeTypes: ['string', 'Function', 'object'] }
  }),
  setup: ({ svgG, layerParams$: rawLayerParams$, context }) => {
    const destroy$ = new Subject<void>()
    const ringClassName = createClassName(pluginName, layerName, 'ring')
    const layerParams$ = withNumberFormats(rawLayerParams$, context.locale$, ['labelFormat'])
    const selection = d3.select(svgG)

    combineLatest({
      orbitLayout: context.orbitLayout$,
      params: layerParams$,
      theme: context.theme$
    }).pipe(
      debounceTime(0),
      takeUntil(destroy$)
    ).subscribe(({ orbitLayout, params, theme }) => {
      const format = params.labelFormat as unknown as (value: number) => string
      const rings = calcOrbitRings(orbitLayout, params, format)
      const lineColor = getColor(params.lineColorType, theme as Theme)
      const labelColor = getColor(params.labelColorType, theme as Theme)
      const groups = selection
        .selectAll<SVGGElement, RingDatum>(`g.${ringClassName}`)
        .data(rings, d => d.key)
        .join(enter => {
          const g = enter.append('g').classed(ringClassName, true).style('pointer-events', 'none')
          g.append('circle').attr('fill', 'none')
          g.append('text').attr('text-anchor', 'middle').attr('dominant-baseline', 'auto')
            .attr('font-size', '0.75em')
          return g
        })
        .attr('transform', `translate(${orbitLayout.cx},${orbitLayout.cy})`)
      groups.select('circle')
        .attr('r', d => d.radius)
        .attr('stroke', lineColor)
        .attr('stroke-width', params.lineWidth)
        .attr('stroke-dasharray', params.lineDashArray === 'none' ? null : params.lineDashArray)
      groups.select('text')
        .text(d => params.labelVisible ? d.label : '')
        .attr('x', 0)
        .attr('y', d => -d.radius - 4)
        .attr('fill', labelColor)
    })

    return () => {
      destroy$.next()
      selection.selectAll(`g.${ringClassName}`).remove()
    }
  }
})

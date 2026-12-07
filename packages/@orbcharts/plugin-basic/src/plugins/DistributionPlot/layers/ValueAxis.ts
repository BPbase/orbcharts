import { axisTitleRules, renderAxisTitle } from '../../../utils/axisTitle'
import { axisBottom, axisLeft, scaleLinear, select } from 'd3'
import { combineLatest, debounceTime, Subject, takeUntil } from 'rxjs'
import { defineSVGLayer, validateObject } from '@orbcharts/core'
import { LAYER_INDEX_OF_AXIS } from '../../../const/layerIndex'
import { createNumberFormatter } from '../../../utils/format'
import { measureTextWidth } from '../../../utils/commonUtils'
import { fontSizePxObservable } from '../../../utils/observables'
import { getColor } from '../../../utils/orbchartsUtils'
import { DEFAULT_DISTRIBUTION_VALUE_AXIS_PARAMS } from '../defaults'
import { valueScale } from '../graphics'
import type { DistributionPlotExtendContext, DistributionPlotPluginParams, DistributionPlotValueAxisParams } from '../types'

export const ValueAxis = defineSVGLayer<DistributionPlotExtendContext, DistributionPlotPluginParams, DistributionPlotValueAxisParams>({
  name: 'ValueAxis', defaultParams: DEFAULT_DISTRIBUTION_VALUE_AXIS_PARAMS, initShow: true, layerIndex: LAYER_INDEX_OF_AXIS,
  validator: p => validateObject(p, { ...axisTitleRules, tickFormat: { toBeTypes: ['string', 'Function', 'object'] } }),
  setup: ({ context, svgG, layerParams$ }) => {
    const destroy$ = new Subject<void>()
    const root = select(svgG).append('g').attr('pointer-events', 'none')
    const axis = root.append('g'), rows = root.append('g')
    combineLatest({ data: context.distribution$, layout: context.layout$, params: layerParams$, theme: context.theme$,
      locale: context.locale$, fontSize: fontSizePxObservable(context.theme$) })
      .pipe(debounceTime(0), takeUntil(destroy$)).subscribe(({ data, layout, params, theme, locale, fontSize }) => {
        const format = createNumberFormatter(params.tickFormat, locale)
        const color = getColor('primary', theme)
        const countGutter = data.maxCount ? measureTextWidth(String(data.maxCount), fontSize) + 10 : 0
        const namesWidth = data.groups.reduce((max, g) => Math.max(max, measureTextWidth(g.name, fontSize)), 0)
        const right = measureTextWidth(format(data.domain[1]), fontSize) / 2
        context.updateAxisRequiredPadding('ValueAxis', renderAxisTitle(root.node()!, params, theme, { ...layout, left: 0, top: 0 }, { left: Math.ceil(Math.max(namesWidth + countGutter + 10, measureTextWidth(format(data.domain[0]), fontSize) / 2)), bottom: fontSize + 12, right: Math.ceil(right), top: 0 }, 'bottom'), layout)
        root.attr('transform', `translate(${layout.left},${layout.top})`).attr('color', color)
        const scale = valueScale(data.domain, Math.max(0, layout.width))
        axis.attr('transform', `translate(0,${layout.height})`).call(axisBottom(scale)
          .ticks(Math.max(2, Math.floor(layout.width / 70))).tickFormat(v => format(Number(v)))).attr('font-size', fontSize)
        const height = layout.height / Math.max(1, data.groups.length)
        const group = rows.selectAll<SVGGElement, string>('g.series').data(data.groups.map(g => g.name), d => d).join(enter => {
          const g = enter.append('g').attr('class', 'series')
          g.append('text').attr('text-anchor', 'end').attr('dominant-baseline', 'central')
          g.append('g')
          return g
        }).attr('transform', (_, i) => `translate(0,${i * height})`)
        group.select('text').attr('x', -countGutter - 6).attr('y', height / 2).attr('fill', color).attr('font-size', fontSize).text(d => d)
        const counts = group.select<SVGGElement>('g')
        if (data.maxCount) {
          const countScale = scaleLinear().domain([0, data.maxCount]).range([height * 0.91, height * 0.09])
          counts.call(axisLeft(countScale).tickValues([0, data.maxCount]).tickFormat(v => createNumberFormatter('integer', locale)(Number(v))).tickSize(3)).attr('font-size', fontSize)
        } else counts.selectAll('*').remove()
      })
    return () => {
      destroy$.next()
      root.remove()
      context.updateAxisRequiredPadding('ValueAxis', null)
    }
  }
})

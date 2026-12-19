import { NUMERIC_AXIS_STYLE } from '../../../const/axisDefaults'
import { axisPlacementObservable } from '../../../utils/axis/placement'
import { axisStyleRules, zeroLineRules } from '../../../utils/axis/validator'
import { resolveVisibility } from '../../../utils/axis/resolveParams'
import { clearAxisLines, renderAxisLines } from '../../../utils/axis/renderLines'
import { axisRequiredPadding } from '../../../utils/requiredPadding'
import { resolveValueTickValues, tickLabelFootprint } from '../../../utils/autoTicks'
import { positionedAxisTitleRules, renderAxisTitle } from '../../../utils/axisTitle'
import { axisBottom, axisLeft, scaleLinear, select } from 'd3'
import { combineLatest, debounceTime, Subject, takeUntil } from 'rxjs'
import { defineSVGLayer, validateObject } from '@orbcharts/core'
import { LAYER_INDEX_OF_AXIS } from '../../../const/layerIndex'
import { createNumberFormatter } from '../../../utils/format'
import { measureTextWidth } from '../../../utils/commonUtils'
import { fontSizePxObservable } from '../../../utils/observables'
import { getColor } from '../../../utils/orbchartsUtils'
import { DEFAULT_DISTRIBUTION_VALUE_AXIS_PARAMS } from '../defaults'
import { histogramRowBounds, valueScale } from '../graphics'
import type { DistributionPlotExtendContext, DistributionPlotPluginParams, DistributionPlotValueAxisParams } from '../types'

export function frequencyTicks(maxCount: number, rowHeight: number, fontSizePx: number, multipleRows: boolean) {
  if (!maxCount || rowHeight <= 0) return []
  const { top, bottom } = histogramRowBounds(rowHeight)
  const axisLength = bottom - top
  const text = { fontSizePx, rotate: 0, isVerticalAxis: true }
  const spacing = tickLabelFootprint({ ...text, texts: ['0'] })
  if (rowHeight < spacing) return []
  if (axisLength < spacing) return [0]
  // Filter before formatting so fractional ticks cannot become duplicate labels.
  // Leave room above the highest label for the preceding row's zero.
  return resolveValueTickValues({ ...text, domain: [0, maxCount], ticks: 'auto', axisLength, format: String })
    .filter(value => Number.isInteger(value) && (!multipleRows || rowHeight - axisLength * value / maxCount >= fontSizePx))
}

export const ValueAxis = defineSVGLayer<DistributionPlotExtendContext, DistributionPlotPluginParams, DistributionPlotValueAxisParams>({
  name: 'ValueAxis', defaultParams: DEFAULT_DISTRIBUTION_VALUE_AXIS_PARAMS, initShow: true, layerIndex: LAYER_INDEX_OF_AXIS,
  validator: p => validateObject(p, { ...positionedAxisTitleRules, ...axisStyleRules, ...zeroLineRules, tickFormat: { toBeTypes: ['string', 'Function', 'object'] } }),
  setup: ({ context, svgG, layerParams$ }) => {
    const destroy$ = new Subject<void>()
    const root = select(svgG).append('g').attr('pointer-events', 'none')
    const axis = root.append('g').attr('class', 'value-axis'), rows = root.append('g')
    const countStyle = { ...NUMERIC_AXIS_STYLE, ...resolveVisibility(NUMERIC_AXIS_STYLE, 'primary') }
    combineLatest({ data: context.distribution$, layout: context.layout$, params: layerParams$, theme: context.theme$,
      placement: axisPlacementObservable(context.plugins$, context.axisOwner, 'DistributionValueAxis'),
      locale: context.locale$, fontSize: fontSizePxObservable(context.theme$) })
      .pipe(debounceTime(0), takeUntil(destroy$)).subscribe(({ data, layout, params, theme, locale, fontSize, placement }) => {
        const format = createNumberFormatter(params.tickFormat, locale)
        const style = { ...params, ...resolveVisibility(params, data.histogramActive ? 'bins' : placement.roles[0]) }
        const color = getColor('primary', theme)
        const integer = createNumberFormatter('integer', locale)
        const height = layout.height / Math.max(1, data.groups.length)
        const countTicks = frequencyTicks(data.maxCount, height, fontSize, data.groups.length > 1)
        const countGutter = countTicks.reduce((max, v) =>
          Math.max(max, measureTextWidth(integer(v), fontSize) + countStyle.tickPadding), 0)
        const namesWidth = data.groups.reduce((max, g) => Math.max(max, measureTextWidth(g.name, fontSize)), 0)
        const scale = valueScale(data.domain, Math.max(0, layout.width))
        const ticks = scale.ticks(Math.max(2, Math.floor(layout.width / 70)))
        const texts = ticks.map(v => format(v))
        const padding = axisRequiredPadding({ position: 'bottom', texts, fontSizePx: fontSize, rotate: 0,
          tickPadding: style.tickPadding, lineStyle: style })
        padding.left = Math.ceil(namesWidth + countGutter + (data.groups.length ? NUMERIC_AXIS_STYLE.tickPadding : 0))
        if (style.tickTextVisible) {
          ticks.forEach((v, i) => {
            const half = measureTextWidth(texts[i], fontSize) / 2
            padding.left = Math.max(padding.left, Math.ceil(half - scale(v)))
            padding.right = Math.max(padding.right, Math.ceil(scale(v) + half - layout.width))
          })
        }
        context.updateAxisRequiredPadding('ValueAxis', renderAxisTitle(root.node()!, params, theme,
          { ...layout, left: 0, top: 0 }, padding, 'bottom'), layout)
        root.attr('transform', `translate(${layout.left},${layout.top})`).attr('color', color)
        axis.attr('transform', `translate(0,${layout.height})`).call(axisBottom(scale).offset(0)
          .tickValues(ticks).tickFormat(v => format(Number(v))).tickSize(0).tickPadding(style.tickPadding))
          .attr('font-size', fontSize).attr('color', getColor(style.tickTextColorType, theme))
        renderAxisLines(axis.node()!, [axis.node()!], {
          style, theme, horizontal: true, bottom: true, width: layout.width, height: layout.height,
          scale, duration: 0, tickScale: 1
        })
        const group = rows.selectAll<SVGGElement, string>('g.series').data(data.groups.map(g => g.name), d => d).join(enter => {
          const g = enter.append('g').attr('class', 'series')
          g.append('text').attr('text-anchor', 'end').attr('dominant-baseline', 'central')
          g.append('g').attr('class', 'frequency-axis')
          return g
        }).attr('transform', (_, i) => `translate(0,${i * height})`)
        group.select('text').attr('x', -countGutter - NUMERIC_AXIS_STYLE.tickPadding).attr('y', height / 2).attr('fill', color).attr('font-size', fontSize).text(d => d)
        const counts = group.select<SVGGElement>('g')
        if (data.maxCount) {
          const bounds = histogramRowBounds(height)
          const countScale = scaleLinear().domain([0, data.maxCount]).range([bounds.bottom, bounds.top])
          counts.call(axisLeft(countScale).offset(0).tickValues(countTicks)
            .tickFormat(v => integer(Number(v))).tickSize(0).tickPadding(countStyle.tickPadding))
            .attr('font-size', fontSize)
          renderAxisLines(rows.node()!, counts.nodes(), {
            style: countStyle, theme, horizontal: false, width: layout.width, height,
            scale: countScale, duration: 0, tickScale: 1
          })
        } else {
          clearAxisLines(rows.node()!)
          counts.selectAll('*').remove()
        }
      })
    return () => {
      destroy$.next()
      clearAxisLines(axis.node()!)
      clearAxisLines(rows.node()!)
      root.remove()
      context.updateAxisRequiredPadding('ValueAxis', null)
    }
  }
})

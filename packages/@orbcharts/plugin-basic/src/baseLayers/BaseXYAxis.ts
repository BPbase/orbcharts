import { createPanelTitles } from '../utils/axis/panelTitles'
import * as d3 from 'd3'
import { combineLatest, debounceTime, filter, type Observable, Subject, takeUntil } from 'rxjs'
import type { Theme } from '@orbcharts/core'
import type { ContainerPositionScaled, ContainerSize, Layout, Padding } from '../types'
import type { BaseXYAxisParams } from './types'
import { createClassName, getColor } from '../utils/orbchartsUtils'
import { fontSizePxObservable } from '../utils/observables'
import { parseTickFormatValue } from '../utils/d3Utils'
import { resolveValueTickValues, resolveDeprecatedNull } from '../utils/autoTicks'
import { isSamePadding, axisRequiredPadding, renderedAxisPaddingObservable, maxPadding } from '../utils/requiredPadding'
import { clearAxisLines, renderAxisLines } from '../utils/axis/renderLines'
import { directPanUpdates, renderViewportAxis } from '../utils/directPan'

export interface BaseXYAxisContext {
  selection: d3.Selection<SVGGElement, unknown, any, any>
  pluginName: string
  layerName: string
  layerParams$: Observable<BaseXYAxisParams>
  isSeriesSeprate$: Observable<boolean>
  containerPosition$: Observable<ContainerPositionScaled[]>
  containerSize$: Observable<ContainerSize>
  theme$: Observable<Theme>
  onRequiredPaddingChange?: (padding: Padding, layout?: Layout, shared?: Padding) => void
  layout$: Observable<Layout>
}

export function createBaseXYAxis(context: BaseXYAxisContext, dimension: 'x' | 'y',
  position$: Observable<'bottom' | 'top' | 'left'>, scale$: Observable<d3.ScaleLinear<number, number>>,
  duration$: Observable<number>) {
  const { selection, pluginName, layerName, layout$, theme$, onRequiredPaddingChange } = context
  const horizontal = dimension === 'x'
  const destroy$ = new Subject<void>()
  const rendered$ = new Subject<number>()
  const axisClass = createClassName(pluginName, layerName, dimension + 'Axis')
  const titleClass = createClassName(pluginName, layerName, dimension + 'Label')
  const owner = selection.node()!
  const titles = createPanelTitles(owner, titleClass, duration => rendered$.next(duration))
  const containerClass = createClassName(pluginName, layerName, 'container')
  let previousSize: ContainerSize | undefined
  let padding: Padding

  // Measure the same tick set and title that were drawn for this layout.
  if (onRequiredPaddingChange) {
    renderedAxisPaddingObservable(layout$, rendered$, () => owner, ({ panelPadding }) => titles.measure(axisClass, panelPadding))
      .pipe(filter(({ layout }) => titles.matches(layout)), takeUntil(destroy$))
      .subscribe(measured => onRequiredPaddingChange(maxPadding([padding, measured.padding]), measured.layout, measured.shared))
  }

  combineLatest({
    layout: layout$, split: context.isSeriesSeprate$,
    positions: context.containerPosition$, size: context.containerSize$, params: context.layerParams$,
    position: position$, scale: scale$, duration: duration$, theme: theme$, fontSizePx: fontSizePxObservable(theme$)
  }).pipe(debounceTime(0), takeUntil(destroy$)).subscribe(data => {
    const { params, theme, scale, size, position, fontSizePx } = data
    const { width, height } = size
    const axisLength = horizontal ? width : height
    // Scale construction is debounced. An old range must not consume the
    // resize, or the next render will animate ticks across a settled panel.
    if (scale.range()[horizontal ? 1 : 0] !== axisLength) return
    const slots = data.split ? data.positions : data.positions.slice(0, 1)
    const previous = selection.selectAll<SVGGElement, ContainerPositionScaled>('g.' + containerClass)
    // A new slot has no old axis to animate from, even if its size is unchanged.
    const countChanged = previous.size() !== slots.length
    const containers = previous.data(slots, d => d.slotIndex)
      .join('g').attr('class', containerClass)
      .attr('transform', d => 'translate(' + d.translate.join(',') + ')')
    const resized = previousSize?.width !== width || previousSize?.height !== height
    previousSize = size
    const format = (value: number) => String(parseTickFormatValue(value, params.tickFormat))
    const ticks = resolveValueTickValues({
      domain: scale.domain(), ticks: resolveDeprecatedNull(params.ticks, `${pluginName}.${layerName}`, 'ticks'),
      axisLength, format, fontSizePx, rotate: 0, isVerticalAxis: !horizontal
    })
    const required = axisRequiredPadding({
      position, texts: ticks.map(format), fontSizePx, rotate: 0, tickPadding: params.tickPadding,
      lineStyle: params.lineStyles.find(style => style.tickVisible) ?? params.lineStyles[0]
    })
    // Commit a changing layout immediately, before a viewport transition can
    // start a second resize while the user is dragging.
    const relayout = resized || countChanged || !padding || !isSamePadding(required, padding) || owner.parentElement?.style.visibility === 'hidden'
    padding = required
    const duration = relayout || directPanUpdates.has(scale) ? 0 : data.duration
    const groups = containers.selectAll<SVGGElement, string>(`g.${axisClass}G`)
      .data([axisClass]).join('g').attr('class', axisClass + 'G')
    const axes = groups.selectAll<SVGGElement, BaseXYAxisParams>(`g.${axisClass}`)
      .data([params]).join('g').attr('class', axisClass)
      .attr('transform', position === 'bottom' ? `translate(0,${height})` : null)
    const axis = position === 'bottom' ? d3.axisBottom(scale) : position === 'top' ? d3.axisTop(scale) : d3.axisLeft(scale)
    axis.tickValues(ticks).tickFormat(value => format(Number(value))).tickSize(0).offset(0).tickPadding(params.tickPadding)
    renderViewportAxis(axes, axis, duration)
    axes.selectAll('.tick text').attr('font-size', theme.fontSize).attr('dy', 0)
      .attr('text-anchor', horizontal ? 'middle' : 'end')
      .attr('dominant-baseline', horizontal ? (position === 'bottom' ? 'hanging' : 'auto') : 'middle')
      .attr('fill', getColor(params.tickTextColorType, theme))
    renderAxisLines(owner, axes.nodes(), {
      style: params.lineStyles, theme, horizontal, width, height, bottom: position === 'bottom', scale, duration, tickScale: 1
    })

    const [dx, dy] = params.titleOffset
    // Scatter panels already use the individual container size. The outer
    // group translates them but does not apply the GridPlot scale.
    titles.update(params, theme, position, horizontal ? 'left' : 'bottom',
      [dx, position === 'bottom' ? dy : -dy], axes.nodes(), data.positions,
      data.split ? data.layout : size, duration, { scaled: false, scope: data.split ? 'shared' : 'panel' })
    rendered$.next(duration)
  })

  return () => {
    destroy$.next()
    titles.destroy()
    selection.selectAll('*').interrupt()
    clearAxisLines(owner)
  }
}

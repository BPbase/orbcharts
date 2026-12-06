import { renderAxisTitle } from '../utils/axisTitle'
import * as d3 from 'd3'
import {
  combineLatest,
  map,
  switchMap,
  takeUntil,
  Subject,
  Observable
} from 'rxjs'
import type { Theme } from '@orbcharts/core'
import type { ContainerPositionScaled, ContainerSize, Layout, Padding } from '../types'
import { fontSizePxObservable } from '../utils/observables'
import { axisRequiredPadding } from '../utils/requiredPadding'
import { resolveValueTickValues, resolveDeprecatedNull } from '../utils/autoTicks'
import type { RacingPlotValueAxisParams } from '../plugins/RacingPlot/types'
import { createClassName, createUniID, getColor } from '../utils/orbchartsUtils'
import { parseTickFormatValue } from '../utils/d3Utils'

// ---- Types ----

export interface BaseValueAxisRacingContext {
  selection: d3.Selection<any, unknown, any, unknown>
  pluginName: string
  layerName: string
  fullParams$: Observable<RacingPlotValueAxisParams>
  position$: Observable<'top' | 'bottom'>
  xScale$: Observable<(n: number) => number>
  containerPosition$: Observable<ContainerPositionScaled[]>
  containerSize$: Observable<ContainerSize>
  theme$: Observable<Theme>
  transitionDuration$: Observable<number>
  // Optional: 回報此軸需要的留白，供 plugin 自動調整 layout
  onRequiredPaddingChange?: (padding: Padding) => void
  // Optional: 繪圖區 layout（selection 的原點即繪圖區左上角），用於量測軸標題超出繪圖區的距離
  layout$?: Observable<Layout>
}

const defaultTickSize = 6

// ---- Main export ----

export function createBaseValueAxisRacing ({
  selection,
  pluginName,
  layerName,
  fullParams$,
  position$,
  xScale$,
  containerPosition$,
  containerSize$,
  theme$,
  transitionDuration$,
  onRequiredPaddingChange
}: BaseValueAxisRacingContext) {
  const destroy$ = new Subject<void>()

  const containerClassName = createClassName(pluginName, layerName, 'container')
  const axisClassName = createClassName(pluginName, layerName, 'axis')
  const labelClassName = createClassName(pluginName, layerName, 'label')

  // ---- single container ----
  const containerG = selection
    .selectAll<SVGGElement, any>(`g.${containerClassName}`)
    .data([null])
    .join('g')
    .classed(containerClassName, true)

  containerPosition$.pipe(takeUntil(destroy$)).subscribe(positions => {
    const pos = positions[0]
    if (pos) {
      containerG.attr('transform', `translate(${pos.translate[0]}, ${pos.translate[1]})`)
    }
  })

  const axisG = containerG
    .selectAll<SVGGElement, any>(`g.${axisClassName}`)
    .data([null])
    .join('g')
    .classed(axisClassName, true)

  const labelG = containerG
    .selectAll<SVGGElement, any>(`g.${labelClassName}`)
    .data([null])
    .join('g')
    .classed(labelClassName, true)

  const fontSizePx$ = fontSizePxObservable(theme$)

  // 實際顯示的刻度值：ticks 為 'auto' 時依軸長減少數量，避免刻度文字重疊
  const getTickValues = (fullParams: RacingPlotValueAxisParams, xScale: (n: number) => number, axisLength: number, fontSizePx: number) => {
    const domain = (xScale as d3.ScaleLinear<number, number>).domain
      ? (xScale as d3.ScaleLinear<number, number>).domain()
      : [0, 1]
    return resolveValueTickValues({
      domain,
      ticks: resolveDeprecatedNull(fullParams.ticks, `${pluginName}.${layerName}`, 'ticks'),
      axisLength,
      format: d => String(parseTickFormatValue(d, fullParams.tickFormat as any)),
      fontSizePx,
      rotate: 0,
      isVerticalAxis: false
    })
  }

  // ---- render ----
  combineLatest({
    fullParams: fullParams$,
    position: position$,
    xScale: xScale$,
    containerSize: containerSize$,
    theme: theme$,
    transitionDuration: transitionDuration$,
    fontSizePx: fontSizePx$
  }).pipe(
    takeUntil(destroy$),
    switchMap(async d => d)
  ).subscribe(data => {
    const { fullParams, position, xScale, containerSize, theme, transitionDuration } = data

    // Cast to typed d3 scale for axis
    const scale = d3.scaleLinear()
      .domain((xScale as d3.ScaleLinear<number, number>).domain
        ? (xScale as d3.ScaleLinear<number, number>).domain()
        : [0, 1])
      .range([0, containerSize.width])

    const d3Axis = position === 'bottom' ? d3.axisBottom(scale) : d3.axisTop(scale)
    d3Axis.tickValues(getTickValues(fullParams, xScale, containerSize.width, data.fontSizePx))
    d3Axis
      .tickFormat(d => parseTickFormatValue(d, fullParams.tickFormat as any))
      .tickSize(fullParams.tickFullLine
        ? -containerSize.height
        : defaultTickSize)
      .tickSizeOuter(0)
      .tickPadding(fullParams.tickPadding)

    // position by plugin param
    axisG.attr('transform', `translate(0, ${position === 'bottom' ? containerSize.height : 0})`)

    axisG
      .transition()
      .duration(transitionDuration)
      .ease(d3.easeLinear)
      .call(d3Axis)

    axisG.selectAll('line')
      .style('fill', 'none')
      .style('stroke', fullParams.tickLineVisible
        ? getColor(fullParams.tickColorType, theme)
        : 'none')
      .style('stroke-dasharray', fullParams.tickLineDashArray)
      .attr('pointer-events', 'none')

    axisG.selectAll('path')
      .style('fill', 'none')
      .style('stroke', fullParams.axisLineVisible
        ? getColor(fullParams.axisLineColorType, theme)
        : 'none')
      .style('shape-rendering', 'crispEdges')

    axisG.selectAll('text')
      .attr('font-size', theme.fontSize)
      .style('color', getColor(fullParams.tickTextColorType, theme))
      .attr('dy', 0)

    const ticks = axisRequiredPadding({
      position, texts: d3Axis.tickValues()!.map(v => String(parseTickFormatValue(Number(v), fullParams.tickFormat as any))),
      fontSizePx: data.fontSizePx, rotate: 0, tickPadding: fullParams.tickPadding
    })
    const padding = renderAxisTitle(labelG.node()!, fullParams, theme,
      { left: 0, top: 0, ...containerSize }, ticks, position)
    onRequiredPaddingChange?.(padding)
  })

  return () => {
    destroy$.next()
    destroy$.complete()
  }
}

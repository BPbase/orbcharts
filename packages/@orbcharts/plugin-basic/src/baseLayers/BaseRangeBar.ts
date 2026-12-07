import { createProjectionDuration } from '../utils/projectionDuration'
import { highlightOpacity } from '../utils/highlightOpacity'
import * as d3 from 'd3'
import {
  combineLatest,
  map,
  debounceTime,
  takeUntil,
  distinctUntilChanged,
  shareReplay,
  Subject,
  Observable
} from 'rxjs'
import type { EventData } from '@orbcharts/core'
import type { ComputedDatumMultivariate } from '../types/ComputedData'
import type { ContainerPositionScaled, ContainerSize, GraphicStyles, Layout } from '../types'
import type { DimensionsParam } from '../utils/dimensions'
import { resolveDimensionIndexes, getDimensionValues } from '../utils/dimensions'
import { calcBarWidthByCategoryWidth, AUTO_BAR_GROUP_PADDING_MAX } from '../utils/barLayout'
import { createClassName, createUniID } from '../utils/orbchartsUtils'
import { getD3TransitionEase } from '../utils/d3Utils'

/**
 * 浮動長條（RangeBar）：每筆 multivariate 資料畫一根長條，從一個維度的值畫到另一個維度的值
 * （例如每月的最低～最高氣溫）。同一類別有多個 series 時並排。
 * svg 版（本檔）與 canvas 版（BaseRangeBarCanvas）共用 rangeBarDataObservable 的計算結果，外觀、動畫、highlight 與事件一致：
 * - 位置：類別軸為水平（ordinalScale），數值軸為垂直（valueScale，數值大在上）
 * - 動畫：x、y、width、height 以 transitionDuration / transitionEase 補間；進場從長條中線、高度 0 展開
 * - highlight：進入與清除高亮的時間由 styles 控制
 */

export interface BaseRangeBarParams {
  rangeDimensions: DimensionsParam
  barWidth: number | 'auto'
  barPadding: number
  barGroupPadding: number | 'auto'
  barRadius: number | boolean
}

export interface RangeBarDatum {
  id: string
  x: number // 左上角（container 座標）
  y: number
  width: number
  height: number
  radius: number
  color: string
  _refDatum: ComputedDatumMultivariate
}

/** 長條的寬度與同一類別中各 series 的位移 */
export function calcRangeBarLayout ({ categoryWidth, seriesAmount, params }: {
  categoryWidth: number
  seriesAmount: number
  params: BaseRangeBarParams
}): { barWidth: number, offsets: number[] } {
  const barWidth = typeof params.barWidth === 'number'
    ? params.barWidth
    : calcBarWidthByCategoryWidth({
        categoryWidth,
        barAmountOfGroup: seriesAmount,
        barPadding: params.barPadding,
        barGroupPadding: params.barGroupPadding,
        maxGroupPadding: AUTO_BAR_GROUP_PADDING_MAX.bar
      })
  // 長條之間實際的間距：barWidth、barGroupPadding 皆為 'auto' 時不超過長條寬度的 1/4（同 Bar）
  const barPadding = params.barWidth === 'auto' && params.barGroupPadding === 'auto'
    ? Math.min(params.barPadding, barWidth / 4)
    : params.barPadding
  const step = barWidth + barPadding
  const groupWidth = step * seriesAmount - barPadding
  const offsets = Array.from({ length: seriesAmount }, (_, i) => -groupWidth / 2 + step * i)
  return { barWidth, offsets }
}

/** 計算每根長條的位置與尺寸（svg、canvas 共用） */
export function rangeBarDataObservable ({ visibleComputedData$, params$, ordinalScale$, valueScale$, destroy$ }: {
  visibleComputedData$: Observable<ComputedDatumMultivariate[][]>
  params$: Observable<BaseRangeBarParams>
  ordinalScale$: Observable<d3.ScaleLinear<number, number>>
  valueScale$: Observable<d3.ScaleLinear<number, number>>
  destroy$: Subject<void>
}): Observable<RangeBarDatum[]> {
  return combineLatest({
    visibleComputedData: visibleComputedData$,
    params: params$,
    ordinalScale: ordinalScale$,
    valueScale: valueScale$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0),
    map(({ visibleComputedData, params, ordinalScale, valueScale }) => {
      const seriesData = visibleComputedData.filter(series => series.length)
      const dimensionNames = seriesData[0]?.[0]?.multivariate.map(d => d.name) ?? []
      const indexes = resolveDimensionIndexes(params.rangeDimensions, dimensionNames, 2)
      const categoryWidth = Math.abs(ordinalScale(1) - ordinalScale(0))
      const { barWidth, offsets } = calcRangeBarLayout({ categoryWidth, seriesAmount: seriesData.length, params })
      const radius = params.barRadius === true
        ? barWidth / 2
        : params.barRadius === false ? 0 : Math.min(params.barRadius, barWidth / 2)

      const bars: RangeBarDatum[] = []
      seriesData.forEach((series, seriesOrder) => {
        series.forEach(datum => {
          const [start, end] = getDimensionValues(datum, indexes)
          if (start == null || end == null) return
          const y1 = valueScale(start)
          const y2 = valueScale(end)
          bars.push({
            id: datum.id,
            x: ordinalScale(datum.categoryIndex) + offsets[seriesOrder],
            y: Math.min(y1, y2),
            width: barWidth,
            height: Math.abs(y2 - y1),
            radius,
            color: datum.color,
            _refDatum: datum
          })
        })
      })
      return bars
    })
  )
}

/** 進場的起始狀態：長條中線、高度 0 */
export function rangeBarEnterState (bar: RangeBarDatum): RangeBarDatum {
  return { ...bar, y: bar.y + bar.height / 2, height: 0 }
}

export interface BaseRangeBarContext {
  selection: d3.Selection<any, unknown, any, unknown>
  pluginName: string
  layerName: string
  visibleComputedData$: Observable<ComputedDatumMultivariate[][]>
  params$: Observable<BaseRangeBarParams>
  styles$: Observable<GraphicStyles>
  gridHighlight$: Observable<ComputedDatumMultivariate[]>
  containerPosition$: Observable<ContainerPositionScaled[]>
  containerSize$: Observable<ContainerSize>
  layout$: Observable<Layout>
  ordinalScale$: Observable<d3.ScaleLinear<number, number>>
  valueScale$: Observable<d3.ScaleLinear<number, number>>
  eventTrigger$: Subject<EventData<'multivariate'>>
}

export function createBaseRangeBar ({
  selection,
  pluginName,
  layerName,
  visibleComputedData$,
  params$,
  styles$,
  gridHighlight$,
  containerPosition$,
  containerSize$,
  ordinalScale$,
  valueScale$,
  eventTrigger$
}: BaseRangeBarContext) {
  const destroy$ = new Subject<void>()

  const clipPathID = createUniID(pluginName, layerName, 'clipPath-box')
  const containerClassName = createClassName(pluginName, layerName, 'container')
  const barClassName = createClassName(pluginName, layerName, 'bar')

  // ---- container 與裁切 ----
  const defsSelection = selection
    .selectAll<SVGDefsElement, string>('defs')
    .data([clipPathID])
    .join('defs')
  const clipRect = defsSelection
    .selectAll<SVGClipPathElement, string>('clipPath')
    .data([clipPathID])
    .join('clipPath')
    .attr('id', d => d)
    .selectAll<SVGRectElement, string>('rect')
    .data([clipPathID])
    .join('rect')
    .attr('x', 0)
    .attr('y', 0)

  const containerG = selection
    .selectAll<SVGGElement, null>(`g.${containerClassName}`)
    .data([null])
    .join('g')
    .classed(containerClassName, true)
    .attr('clip-path', `url(#${clipPathID})`)

  containerPosition$.pipe(takeUntil(destroy$)).subscribe(positions => {
    const pos = positions[0]
    containerG.attr('transform', pos ? `translate(${pos.translate[0]}, ${pos.translate[1]})` : null)
  })

  containerSize$.pipe(takeUntil(destroy$)).subscribe(size => {
    clipRect.attr('width', size.width).attr('height', size.height)
  })

  // ---- 繪製 ----
  const barData$ = rangeBarDataObservable({ visibleComputedData$, params$, ordinalScale$, valueScale$, destroy$ })

  const projectionDuration = createProjectionDuration()
  const graphicSelection$ = combineLatest({
    barData: barData$,
    ordinalScale: ordinalScale$,
    styles: styles$,
    transitionEase: styles$.pipe(map(d => d.transitionEase), distinctUntilChanged())
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0),
    map(data => {
      const bars = containerG
        .selectAll<SVGRectElement, RangeBarDatum>(`rect.${barClassName}`)
        .data(data.barData, d => d.id)
        .join(
          enter => enter
            .append('rect')
            .classed(barClassName, true)
            .attr('cursor', 'pointer')
            .each((d, i, n) => {
              const start = rangeBarEnterState(d)
              d3.select(n[i])
                .attr('x', start.x)
                .attr('y', start.y)
                .attr('width', start.width)
                .attr('height', start.height)
            }),
          update => update,
          exit => exit.remove()
        )
        .attr('fill', d => d.color)
        .attr('rx', d => d.radius)
        .attr('ry', d => d.radius)
      bars
        .transition()
        .duration(projectionDuration(data.styles, [...data.ordinalScale.domain(), ...data.ordinalScale.range()]))
        .ease(getD3TransitionEase(data.transitionEase))
        .attr('x', d => d.x)
        .attr('y', d => d.y)
        .attr('width', d => d.width)
        .attr('height', d => d.height)
      return bars
    }),
    shareReplay(1)
  )

  // ---- 事件 ----
  graphicSelection$.pipe(takeUntil(destroy$)).subscribe(bars => {
    const emit = (eventName: 'mouseover' | 'mousemove' | 'mouseout' | 'click') => (event: MouseEvent, d: RangeBarDatum) => {
      eventTrigger$.next({ eventName, pluginName, layerName, target: d._refDatum, event })
    }
    bars
      .on('mouseover', emit('mouseover'))
      .on('mousemove', emit('mousemove'))
      .on('mouseout', emit('mouseout'))
      .on('click', emit('click'))
  })

  // ---- highlight ----
  combineLatest({
    bars: graphicSelection$,
    highlight: gridHighlight$.pipe(map(d => d.map(x => x.id))),
    styles: styles$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0)
  ).subscribe(({ bars, highlight, styles }) => {
    const ids = new Set(highlight)
    highlightOpacity(bars, ids.size > 0, styles, d => !ids.size || ids.has(d.id) ? 1 : styles.unhighlightedOpacity)
  })

  return () => {
    destroy$.next()
    destroy$.complete()
    selection.selectAll(`g.${containerClassName}`).remove()
    defsSelection.remove()
  }
}

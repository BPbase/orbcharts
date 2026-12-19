import { dimOpacity } from '../../../../shared/highlight'
import { createProjectionDuration } from '../utils/projectionDuration'
import { highlightOpacity } from '../utils/highlightOpacity'
import * as d3 from 'd3'
import {
  combineLatest,
  map,
  of,
  switchMap,
  takeUntil,
  distinctUntilChanged,
  shareReplay,
  Subject,
  Observable
} from 'rxjs'
import type { EventData, ColorType, Theme } from '@orbcharts/core'
import type { ComputedDatumGrid } from '../types/ComputedData'
import type { ContainerPositionScaled, ContainerSize, GraphicStyles, Layout } from '../types'
import type { RankPlotRankBubbleParams } from '../plugins/RankPlot/types'
import { createClassName, createUniID } from '../utils/orbchartsUtils'
import { getD3TransitionEase } from '../utils/d3Utils'
import { getRankSlotY, makeCategoryRankKey } from '../plugins/RankPlot/rankedLayout'

// ---- Internal types ----

export interface RankBubbleValueDatum {
  categoryIndex: number
  x: number       // ordinalScale(categoryIndex) + ordinalPadding
  y: number       // rankingScale(seriesLabel) 或當期排名槽位 Y
  dy: number      // 相對於 seriesY 的 Y 偏移（'total' 模式為 0、'category' 模式為 y）
  r: number
  opacity: number
  _refDatum: ComputedDatumGrid
}

export interface RankBubbleSeriesDatum extends ComputedDatumGrid {
  seriesY: number
  graphicValue: RankBubbleValueDatum[]
}

type ClipPathDatum = {
  id: string
  width: number
  height: number
}

export interface BaseRankBubbleContext {
  selection: d3.Selection<any, unknown, any, unknown>
  pluginName: string
  layerName: string
  computedData$: Observable<ComputedDatumGrid[][]>
  rankedSeriesData$: Observable<ComputedDatumGrid[][]>
  CategoryDataMap$: Observable<Map<string, ComputedDatumGrid[]>>
  fullParams$: Observable<RankPlotRankBubbleParams>
  styles$: Observable<GraphicStyles>
  gridHighlight$: Observable<ComputedDatumGrid[]>
  rankingItemHeight$: Observable<number>
  rankingScaleList$: Observable<d3.ScalePoint<string>[]>
  rankMode$?: Observable<'total' | 'category'>
  categoryRankMap$?: Observable<Map<string, number>>
  containerPosition$: Observable<ContainerPositionScaled[]>
  containerSize$: Observable<ContainerSize>
  layout$: Observable<Layout>
  ordinalScale$: Observable<d3.ScaleLinear<number, number>>
  eventTrigger$: Subject<EventData<'grid'>>
}

// ---- Shared computation（svg 與 canvas 版共用）----

/**
 * 計算每個 series（排名列）與其泡泡的位置、半徑、透明度（目標狀態）
 */
export function rankBubbleDataObservable ({
  rankedSeriesData$,
  fullParams$,
  rankingItemHeight$,
  rankingScaleList$,
  rankMode$,
  categoryRankMap$,
  ordinalScale$,
  destroy$
}: {
  rankedSeriesData$: Observable<ComputedDatumGrid[][]>
  fullParams$: Observable<RankPlotRankBubbleParams>
  rankingItemHeight$: Observable<number>
  rankingScaleList$: Observable<d3.ScalePoint<string>[]>
  rankMode$?: Observable<'total' | 'category'>
  categoryRankMap$?: Observable<Map<string, number>>
  ordinalScale$: Observable<d3.ScaleLinear<number, number>>
  destroy$: Observable<void>
}): Observable<RankBubbleSeriesDatum[]> {
  // ---- derived scales ----
  const maxRadius$ = combineLatest({
    sizeFactor: fullParams$.pipe(map(p => p.sizeFactor), distinctUntilChanged()),
    rankingItemHeight: rankingItemHeight$
  }).pipe(
    takeUntil(destroy$),
    switchMap(async d => d),
    map(d => (d.rankingItemHeight * d.sizeFactor) / 2),
    distinctUntilChanged(),
    shareReplay(1)
  )

  const minMaxValue$ = rankedSeriesData$.pipe(
    takeUntil(destroy$),
    map(rankedData => {
      const allValues = rankedData.flat().map(d => d.value ?? 0)
      const min = Math.min(0, ...allValues)
      const max = Math.max(0, ...allValues)
      return [min, max] as [number, number]
    }),
    distinctUntilChanged((a, b) => a[0] === b[0] && a[1] === b[1]),
    shareReplay(1)
  )

  const opacityScale$ = combineLatest({
    minMaxValue: minMaxValue$,
    fullParams: fullParams$
  }).pipe(
    takeUntil(destroy$),
    map(data => d3.scaleLinear<number>()
      .domain(data.minMaxValue)
      .range(data.fullParams.opacityRange)
    ),
    shareReplay(1)
  )

  const radiusScale$ = combineLatest({
    maxRadius: maxRadius$,
    minMaxValue: minMaxValue$,
    sizeScaleType: fullParams$.pipe(map(p => p.sizeScaleType), distinctUntilChanged())
  }).pipe(
    takeUntil(destroy$),
    switchMap(async d => d),
    map(data => d3.scalePow<number>()
      .domain([0, Math.max(data.minMaxValue[1], 1)])
      .range([2, data.maxRadius])
      .exponent(data.sizeScaleType === 'area' ? 0.5 : 1)
    ),
    shareReplay(1)
  )

  // ---- bubble data with positions ----
  return combineLatest({
    rankedSeriesData: rankedSeriesData$,
    radiusScale: radiusScale$,
    rankingScaleList: rankingScaleList$,
    rankingItemHeight: rankingItemHeight$,
    rankMode: rankMode$ ?? of<'total' | 'category'>('total'),
    categoryRankMap: categoryRankMap$ ?? of(new Map<string, number>()),
    ordinalScale: ordinalScale$,
    opacityScale: opacityScale$,
    showZeroValue: fullParams$.pipe(map(p => p.showZeroValue), distinctUntilChanged())
  }).pipe(
    takeUntil(destroy$),
    switchMap(async d => d),
    map(data => {
      const rankingScale = data.rankingScaleList[0]
      if (!rankingScale) return []

      const isCategoryMode = data.rankMode === 'category'

      return data.rankedSeriesData.map((seriesCategoryData) => {
        const firstDatum = seriesCategoryData[0]
        if (!firstDatum) return null as any

        const totalYPos = rankingScale(firstDatum.series) ?? 0
        const seriesY = isCategoryMode ? 0 : totalYPos

        const graphicValue: RankBubbleValueDatum[] = seriesCategoryData
          .filter(categoryDatum => data.showZeroValue || (categoryDatum.value !== null && categoryDatum.value !== 0))
          .map((categoryDatum) => {
            let yPos = totalYPos
            if (isCategoryMode) {
              const rank = data.categoryRankMap.get(makeCategoryRankKey(categoryDatum.series, categoryDatum.categoryIndex))
              if (rank === undefined) return null
              yPos = getRankSlotY(rank, data.rankingItemHeight)
            }
            return {
              categoryIndex: categoryDatum.categoryIndex,
              x: data.ordinalScale(categoryDatum.categoryIndex),
              y: yPos,
              dy: isCategoryMode ? yPos : 0,
              r: data.radiusScale(categoryDatum.value ?? 0),
              opacity: data.opacityScale(categoryDatum.value ?? 0),
              _refDatum: categoryDatum
            }
          })
          .filter((d): d is RankBubbleValueDatum => d !== null)

        const bubbleSeriesDatum: RankBubbleSeriesDatum = {
          ...firstDatum,
          seriesY,
          graphicValue
        }

        return bubbleSeriesDatum
      }).filter(Boolean)
    })
  )
}

// ---- Render helpers ----

function renderClipPath ({
  defsSelection,
  clipPathData
}: {
  defsSelection: d3.Selection<SVGDefsElement, any, any, any>
  clipPathData: ClipPathDatum[]
}) {
  defsSelection
    .selectAll<SVGClipPathElement, ClipPathDatum>('clipPath')
    .data(clipPathData)
    .join(
      enter => enter.append('clipPath'),
      update => update,
      exit => exit.remove()
    )
    .attr('id', d => d.id)
    .each((d, i, g) => {
      d3.select(g[i])
        .selectAll<SVGRectElement, ClipPathDatum>('rect')
        .data([d])
        .join(enter => enter.append('rect'), update => update, exit => exit.remove())
        .attr('x', 0)
        .attr('y', 0)
        .attr('width', _d => _d.width)
        .attr('height', _d => _d.height)
    })
}

function renderGraphicG ({
  containerSelection,
  paddingGClassName,
  itemGClassName,
  bubbleData,
  transitionDuration,
  transitionEase
}: {
  containerSelection: d3.Selection<SVGGElement, any, any, any>
  paddingGClassName: string
  itemGClassName: string
  bubbleData: RankBubbleSeriesDatum[]
  transitionDuration: number
  transitionEase: string
}) {
  containerSelection
    .selectAll<SVGGElement, any>(`g.${paddingGClassName}`)
    .data([0])
    .join(
      enter => enter.append('g').attr('class', paddingGClassName),
      update => update,
      exit => exit.remove()
    )
    .selectAll<SVGGElement, RankBubbleSeriesDatum>(`g.${itemGClassName}`)
    .data(bubbleData, d => d.series)
    .join(
      enter => enter
        .append('g')
        .attr('class', itemGClassName)
        .attr('cursor', 'pointer')
        .attr('transform', d => `translate(0, ${d.seriesY})`),
      update => update
        .transition()
        .duration(transitionDuration)
        .ease(getD3TransitionEase(transitionEase))
        .attr('transform', d => `translate(0, ${d.seriesY})`),
      exit => exit.remove()
    )

  return containerSelection.selectAll<SVGGElement, RankBubbleSeriesDatum>(`g.${itemGClassName}`)
}

function renderBubbles ({
  graphicGSelection,
  bubbleValueClassName,
  transitionDuration
}: {
  graphicGSelection: d3.Selection<SVGGElement, RankBubbleSeriesDatum, any, any>
  bubbleValueClassName: string
  transitionDuration: number
}) {
  graphicGSelection.each((datum, i, g) => {
    d3.select(g[i])
      .selectAll<SVGCircleElement, RankBubbleValueDatum>(`circle.${bubbleValueClassName}`)
      .data(datum.graphicValue, d => String(d.categoryIndex))
      .join(
        enter => enter.append('circle').attr('class', bubbleValueClassName),
        update => update,
        exit => exit.remove()
      )
      .attr('fill', () => datum.color)
      .style('opacity', d => d.opacity)
      .transition()
      .duration(transitionDuration)
      .ease(d3.easeLinear)
      .attr('cx', d => d.x)
      .attr('cy', d => d.dy)
      .attr('r', d => d.r)
  })

  return graphicGSelection.selectAll<SVGCircleElement, RankBubbleValueDatum>(`circle.${bubbleValueClassName}`)
}

function highlightBubbles ({
  selection,
  ids,
  styles
}: {
  selection: d3.Selection<SVGCircleElement, RankBubbleValueDatum, any, any>
  ids: string[]
  styles: GraphicStyles
}) {
  const active = new Set(ids)
  highlightOpacity(selection, active.size > 0, styles, d =>
    !active.size || active.has(d._refDatum.id) ? d.opacity : dimOpacity(d.opacity, styles.unhighlightedOpacity))
}

// ---- Main export ----

export function createBaseRankBubble ({
  selection,
  pluginName,
  layerName,
  computedData$,
  rankedSeriesData$,
  CategoryDataMap$,
  fullParams$,
  styles$,
  gridHighlight$,
  rankingItemHeight$,
  rankingScaleList$,
  rankMode$,
  categoryRankMap$,
  containerPosition$,
  containerSize$,
  layout$,
  ordinalScale$,
  eventTrigger$
}: BaseRankBubbleContext) {
  const destroy$ = new Subject<void>()

  const clipPathID = createUniID(pluginName, layerName, 'clipPath-box')
  const containerClassName = createClassName(pluginName, layerName, 'container')
  const paddingGClassName = createClassName(pluginName, layerName, 'padding-g')
  const itemGClassName = createClassName(pluginName, layerName, 'item-g')
  const bubbleValueClassName = createClassName(pluginName, layerName, 'bubble')

  // ---- container selection (single container) ----
  const containerG = selection
    .selectAll<SVGGElement, any>(`g.${containerClassName}`)
    .data([null])
    .join('g')
    .classed(containerClassName, true)
    .attr('clip-path', `url(#${clipPathID})`)

  containerPosition$.pipe(takeUntil(destroy$)).subscribe(positions => {
    const pos = positions[0]
    if (pos) {
      containerG.attr('transform', `translate(${pos.translate[0]}, ${pos.translate[1]})`)
    }
  })

  // ---- clip path ----
  const defsSelection = selection
    .selectAll<SVGDefsElement, any>('defs')
    .data([clipPathID])
    .join('defs')

  combineLatest({ size: containerSize$, layout: layout$ }).pipe(takeUntil(destroy$)).subscribe(({ size, layout }) => {
    renderClipPath({
      defsSelection,
      clipPathData: [{ id: clipPathID, width: size.width + layout.right, height: size.height }]
    })
  })

  // ---- bubble data with positions（與 canvas 版共用）----
  const bubbleData$ = rankBubbleDataObservable({
    rankedSeriesData$,
    fullParams$,
    rankingItemHeight$,
    rankingScaleList$,
    rankMode$,
    categoryRankMap$,
    ordinalScale$,
    destroy$
  })

  const groupDuration = createProjectionDuration()
  const bubbleDuration = createProjectionDuration()
  const transitionEase$ = styles$.pipe(
    takeUntil(destroy$),
    map(d => d.transitionEase),
    distinctUntilChanged()
  )

  // ---- render ----
  const graphicGSelection$ = combineLatest({
    bubbleData: bubbleData$,
    styles: styles$,
    scale: ordinalScale$,
    transitionEase: transitionEase$
  }).pipe(
    takeUntil(destroy$),
    switchMap(async d => d),
    map(data => renderGraphicG({
      containerSelection: containerG,
      paddingGClassName,
      itemGClassName,
      bubbleData: data.bubbleData,
      transitionDuration: groupDuration(data.styles, [...data.scale.domain(), ...data.scale.range()]),
      transitionEase: data.transitionEase
    }))
  )

  const graphicSelection$ = combineLatest({
    graphicGSelection: graphicGSelection$,
    styles: styles$,
    scale: ordinalScale$
  }).pipe(
    takeUntil(destroy$),
    switchMap(async d => d),
    map(data => renderBubbles({
      graphicGSelection: data.graphicGSelection,
      bubbleValueClassName,
      transitionDuration: bubbleDuration(data.styles, [...data.scale.domain(), ...data.scale.range()])
    })),
    shareReplay(1)
  )

  // ---- events ----
  combineLatest({
    graphicSelection: graphicSelection$,
    computedData: computedData$,
    CategoryDataMap: CategoryDataMap$
  }).pipe(
    takeUntil(destroy$),
    switchMap(async d => d)
  ).subscribe(data => {
    data.graphicSelection
      .on('mouseover', (event: MouseEvent, valueDatum: RankBubbleValueDatum) => {
        eventTrigger$.next({
          eventName: 'mouseover',
          pluginName,
          layerName,
          target: valueDatum._refDatum,
          event
        })
      })
      .on('mousemove', (event: MouseEvent, valueDatum: RankBubbleValueDatum) => {
        eventTrigger$.next({
          eventName: 'mousemove',
          pluginName,
          layerName,
          target: valueDatum._refDatum,
          event
        })
      })
      .on('mouseout', (event: MouseEvent, valueDatum: RankBubbleValueDatum) => {
        eventTrigger$.next({
          eventName: 'mouseout',
          pluginName,
          layerName,
          target: valueDatum._refDatum,
          event
        })
      })
      .on('click', (event: MouseEvent, valueDatum: RankBubbleValueDatum) => {
        eventTrigger$.next({
          eventName: 'click',
          pluginName,
          layerName,
          target: valueDatum._refDatum,
          event
        })
      })
  })

  // ---- highlight ----
  combineLatest({
    graphicSelection: graphicSelection$,
    highlight: gridHighlight$.pipe(map(d => d.map(x => x.id))),
    styles: styles$
  }).pipe(
    takeUntil(destroy$),
    switchMap(async d => d)
  ).subscribe(data => {
    highlightBubbles({
      selection: data.graphicSelection,
      ids: data.highlight,
      styles: data.styles
    })
  })

  return () => {
    destroy$.next()
    destroy$.complete()
  }
}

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
import type { RankedPlotRankedBubbleParams } from '../plugins/RankedPlot/types'
import { createClassName, createUniID } from '../utils/orbchartsUtils'
import { getD3TransitionEase } from '../utils/d3Utils'
import { getRankSlotY, makeCategoryRankKey } from '../plugins/RankedPlot/rankedLayout'

// ---- Internal types ----

export interface RankedBubbleValueDatum {
  categoryIndex: number
  x: number       // ordinalScale(categoryIndex) + ordinalPadding
  y: number       // rankingScale(seriesLabel) 或當期排名槽位 Y
  dy: number      // 相對於 seriesY 的 Y 偏移（'total' 模式為 0、'category' 模式為 y）
  r: number
  opacity: number
  _refDatum: ComputedDatumGrid
}

export interface RankedBubbleSeriesDatum extends ComputedDatumGrid {
  seriesY: number
  graphicValue: RankedBubbleValueDatum[]
}

type ClipPathDatum = {
  id: string
  width: number
  height: number
}

export interface BaseRankedBubbleContext {
  selection: d3.Selection<any, unknown, any, unknown>
  pluginName: string
  layerName: string
  computedData$: Observable<ComputedDatumGrid[][]>
  rankedSeriesData$: Observable<ComputedDatumGrid[][]>
  CategoryDataMap$: Observable<Map<string, ComputedDatumGrid[]>>
  fullParams$: Observable<RankedPlotRankedBubbleParams>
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
export function rankedBubbleDataObservable ({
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
  fullParams$: Observable<RankedPlotRankedBubbleParams>
  rankingItemHeight$: Observable<number>
  rankingScaleList$: Observable<d3.ScalePoint<string>[]>
  rankMode$?: Observable<'total' | 'category'>
  categoryRankMap$?: Observable<Map<string, number>>
  ordinalScale$: Observable<d3.ScaleLinear<number, number>>
  destroy$: Observable<void>
}): Observable<RankedBubbleSeriesDatum[]> {
  // ---- derived scales ----
  const maxRadius$ = combineLatest({
    sizeAdjust: fullParams$.pipe(map(p => p.sizeAdjust), distinctUntilChanged()),
    rankingItemHeight: rankingItemHeight$
  }).pipe(
    takeUntil(destroy$),
    switchMap(async d => d),
    map(d => (d.rankingItemHeight * d.sizeAdjust) / 2),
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
      .range(data.fullParams.valueLinearOpacity)
    ),
    shareReplay(1)
  )

  const radiusScale$ = combineLatest({
    maxRadius: maxRadius$,
    minMaxValue: minMaxValue$,
    arcScaleType: fullParams$.pipe(map(p => p.arcScaleType), distinctUntilChanged())
  }).pipe(
    takeUntil(destroy$),
    switchMap(async d => d),
    map(data => d3.scalePow<number>()
      .domain([0, Math.max(data.minMaxValue[1], 1)])
      .range([2, data.maxRadius])
      .exponent(data.arcScaleType === 'area' ? 0.5 : 1)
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

        const graphicValue: RankedBubbleValueDatum[] = seriesCategoryData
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
          .filter((d): d is RankedBubbleValueDatum => d !== null)

        const bubbleSeriesDatum: RankedBubbleSeriesDatum = {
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
  bubbleData: RankedBubbleSeriesDatum[]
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
    .selectAll<SVGGElement, RankedBubbleSeriesDatum>(`g.${itemGClassName}`)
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

  return containerSelection.selectAll<SVGGElement, RankedBubbleSeriesDatum>(`g.${itemGClassName}`)
}

function renderBubbles ({
  graphicGSelection,
  bubbleValueClassName,
  transitionDuration
}: {
  graphicGSelection: d3.Selection<SVGGElement, RankedBubbleSeriesDatum, any, any>
  bubbleValueClassName: string
  transitionDuration: number
}) {
  graphicGSelection.each((datum, i, g) => {
    d3.select(g[i])
      .selectAll<SVGCircleElement, RankedBubbleValueDatum>(`circle.${bubbleValueClassName}`)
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

  return graphicGSelection.selectAll<SVGCircleElement, RankedBubbleValueDatum>(`circle.${bubbleValueClassName}`)
}

function highlightBubbles ({
  selection,
  ids,
  unhighlightedOpacity
}: {
  selection: d3.Selection<SVGCircleElement, RankedBubbleValueDatum, any, any>
  ids: string[]
  unhighlightedOpacity: number
}) {
  selection.interrupt('highlight')

  if (!ids.length) {
    selection.transition('highlight').duration(200)
      .style('opacity', d => d.opacity)
    return
  }

  selection.each((d, i, n) => {
    const datum = d._refDatum
    d3.select<SVGCircleElement, RankedBubbleValueDatum>(n[i])
      .style('opacity', ids.includes(datum.id) ? d.opacity : unhighlightedOpacity)
  })
}

// ---- Main export ----

export function createBaseRankedBubble ({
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
}: BaseRankedBubbleContext) {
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
  const bubbleData$ = rankedBubbleDataObservable({
    rankedSeriesData$,
    fullParams$,
    rankingItemHeight$,
    rankingScaleList$,
    rankMode$,
    categoryRankMap$,
    ordinalScale$,
    destroy$
  })

  const transitionDuration$ = styles$.pipe(
    takeUntil(destroy$),
    map(d => d.transitionDuration),
    distinctUntilChanged()
  )

  const transitionEase$ = styles$.pipe(
    takeUntil(destroy$),
    map(d => d.transitionEase),
    distinctUntilChanged()
  )

  // ---- render ----
  const graphicGSelection$ = combineLatest({
    bubbleData: bubbleData$,
    transitionDuration: transitionDuration$,
    transitionEase: transitionEase$
  }).pipe(
    takeUntil(destroy$),
    switchMap(async d => d),
    map(data => renderGraphicG({
      containerSelection: containerG,
      paddingGClassName,
      itemGClassName,
      bubbleData: data.bubbleData,
      transitionDuration: data.transitionDuration,
      transitionEase: data.transitionEase
    }))
  )

  const graphicSelection$ = combineLatest({
    graphicGSelection: graphicGSelection$,
    transitionDuration: transitionDuration$
  }).pipe(
    takeUntil(destroy$),
    switchMap(async d => d),
    map(data => renderBubbles({
      graphicGSelection: data.graphicGSelection,
      bubbleValueClassName,
      transitionDuration: data.transitionDuration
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
      .on('mouseover', (event: MouseEvent, valueDatum: RankedBubbleValueDatum) => {
        eventTrigger$.next({
          eventName: 'mouseover',
          pluginName,
          layerName,
          target: valueDatum._refDatum,
          event
        })
      })
      .on('mousemove', (event: MouseEvent, valueDatum: RankedBubbleValueDatum) => {
        eventTrigger$.next({
          eventName: 'mousemove',
          pluginName,
          layerName,
          target: valueDatum._refDatum,
          event
        })
      })
      .on('mouseout', (event: MouseEvent, valueDatum: RankedBubbleValueDatum) => {
        eventTrigger$.next({
          eventName: 'mouseout',
          pluginName,
          layerName,
          target: valueDatum._refDatum,
          event
        })
      })
      .on('click', (event: MouseEvent, valueDatum: RankedBubbleValueDatum) => {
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
      unhighlightedOpacity: data.styles.unhighlightedOpacity
    })
  })

  return () => {
    destroy$.next()
    destroy$.complete()
  }
}

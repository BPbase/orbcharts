import * as d3 from 'd3'
import {
  combineLatest,
  debounceTime,
  distinctUntilChanged,
  map,
  Subject,
  takeUntil
} from 'rxjs'
import type { EventData, Size } from '@orbcharts/core'
import { prepareCanvasContext } from '@orbcharts/core'
import type { ComputedDatumGrid } from '../../../types/ComputedData'
import type { ContainerPositionScaled, ContainerSize, GraphicStyles, Layout } from '../../../types'
import type { RankedPlotRankLineParams } from '../types'
import type { RankLinePoint, RankLineSeriesDatum } from '../rankedLayout'
import {
  computeRankLineSeries,
  createRankLineGenerator,
  findNearestRankLinePoint
} from '../rankedLayout'
import { getD3TransitionEase } from '../../../utils/d3Utils'
import { createDrawScheduler } from '../../../baseLayers/bubbleCanvasUtils'
import { bindCanvasHoverEvents } from '../../../utils/canvasHoverEvents'

export interface RankLineCanvasContext {
  canvas: HTMLCanvasElement
  pluginName: string
  layerName: string
  size$: import('rxjs').Observable<Size>
  layout$: import('rxjs').Observable<Layout>
  containerPosition$: import('rxjs').Observable<ContainerPositionScaled[]>
  containerSize$: import('rxjs').Observable<ContainerSize>
  rankedSeriesData$: import('rxjs').Observable<ComputedDatumGrid[][]>
  rankMode$: import('rxjs').Observable<'total' | 'category'>
  categoryRankMap$: import('rxjs').Observable<Map<string, number>>
  rankedScaleList$: import('rxjs').Observable<d3.ScalePoint<string>[]>
  rankedItemHeight$: import('rxjs').Observable<number>
  ordinalScale$: import('rxjs').Observable<d3.ScaleLinear<number, number>>
  layerParams$: import('rxjs').Observable<RankedPlotRankLineParams>
  styles$: import('rxjs').Observable<GraphicStyles>
  gridHighlight$: import('rxjs').Observable<ComputedDatumGrid[]>
  eventTrigger$: Subject<EventData<'grid'>>
}

interface BuiltSegment {
  series: string
  color: string
  points: RankLinePoint[]
  path: Path2D
}

interface HitResult {
  series: string
  datum: ComputedDatumGrid
}

function interpolateSeriesList (
  from: RankLineSeriesDatum[],
  to: RankLineSeriesDatum[],
  t: number
): RankLineSeriesDatum[] {
  if (t >= 1 || !from.length) return to
  const fromMap = new Map<string, Map<number, RankLinePoint>>()
  for (const s of from) {
    const ptMap = new Map<number, RankLinePoint>()
    for (const seg of s.segments) {
      for (const pt of seg) {
        ptMap.set(pt.categoryIndex, pt)
      }
    }
    fromMap.set(s.series, ptMap)
  }

  return to.map(s => {
    const prevPts = fromMap.get(s.series)
    if (!prevPts) return s
    return {
      ...s,
      segments: s.segments.map(seg =>
        seg.map(pt => {
          const prev = prevPts.get(pt.categoryIndex)
          if (!prev) return pt
          return {
            ...pt,
            x: prev.x + (pt.x - prev.x) * t,
            y: prev.y + (pt.y - prev.y) * t
          }
        })
      )
    }
  })
}

export function createRankLineCanvas ({
  canvas,
  pluginName,
  layerName,
  size$,
  layout$,
  containerPosition$,
  containerSize$,
  rankedSeriesData$,
  rankMode$,
  categoryRankMap$,
  rankedScaleList$,
  rankedItemHeight$,
  ordinalScale$,
  layerParams$,
  styles$,
  gridHighlight$,
  eventTrigger$
}: RankLineCanvasContext) {
  const destroy$ = new Subject<void>()

  let size: Size = { width: 0, height: 0 }
  let offset: [number, number] = [0, 0]
  let clipSize: ContainerSize = { width: 0, height: 0 }
  let currentParams: RankedPlotRankLineParams = {
    lineCurve: 'curveBumpX',
    lineWidth: 3,
    opacity: 0.85,
    showZeroValue: false
  }

  let renderedSeries: RankLineSeriesDatum[] = []
  let builtSegments: BuiltSegment[] = []
  let lineTimer: d3.Timer | null = null

  // highlight 狀態（含 200ms 清除淡回，與 SVG 版一致）
  let highlightedSeries = new Set<string>()
  let unhighlightedOpacity = 0.3
  let fadeT = 1
  let fadeFromSeries: Set<string> | null = null
  let fadeFromUnhighlightedOpacity = 0.3
  let highlightTimer: d3.Timer | null = null

  const getSeriesOpacity = (series: string): number => {
    const baseOpacity = currentParams.opacity
    if (highlightedSeries.size > 0) {
      return highlightedSeries.has(series) ? 1 : unhighlightedOpacity
    }
    if (fadeT < 1 && fadeFromSeries) {
      const from = fadeFromSeries.has(series) ? 1 : fadeFromUnhighlightedOpacity
      return from + (baseOpacity - from) * d3.easeCubic(fadeT)
    }
    return baseOpacity
  }

  const rebuildPaths = (seriesList: RankLineSeriesDatum[]) => {
    const lineGen = createRankLineGenerator(currentParams.lineCurve)
    const next: BuiltSegment[] = []
    for (const s of seriesList) {
      for (const seg of s.segments) {
        if (seg.length < 2) continue
        const d = lineGen(seg) ?? ''
        if (!d) continue
        next.push({
          series: s.series,
          color: s.color,
          points: seg,
          path: new Path2D(d)
        })
      }
    }
    builtSegments = next
  }

  const draw = () => {
    const ctx = prepareCanvasContext(canvas, size)
    if (!ctx) return

    ctx.save()
    ctx.translate(offset[0], offset[1])
    ctx.beginPath()
    ctx.rect(0, 0, clipSize.width, clipSize.height)
    ctx.clip()

    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.lineWidth = currentParams.lineWidth

    // 未高亮的線段先畫，高亮的線段後畫（置頂，同 SVG .raise()）
    const normalSegments: BuiltSegment[] = []
    const topSegments: BuiltSegment[] = []
    for (const seg of builtSegments) {
      if (highlightedSeries.size > 0 && highlightedSeries.has(seg.series)) {
        topSegments.push(seg)
      } else {
        normalSegments.push(seg)
      }
    }

    for (const seg of [...normalSegments, ...topSegments]) {
      ctx.globalAlpha = getSeriesOpacity(seg.series)
      ctx.strokeStyle = seg.color
      ctx.stroke(seg.path)
    }

    ctx.restore()
  }

  const scheduler = createDrawScheduler(draw)

  // 資料與參數更新
  combineLatest({
    rankedSeriesData: rankedSeriesData$,
    rankMode: rankMode$,
    categoryRankMap: categoryRankMap$,
    rankedScaleList: rankedScaleList$,
    rankedItemHeight: rankedItemHeight$,
    ordinalScale: ordinalScale$,
    layerParams: layerParams$,
    transitionDuration: styles$.pipe(map(d => d.transitionDuration), distinctUntilChanged()),
    transitionEase: styles$.pipe(map(d => d.transitionEase), distinctUntilChanged())
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0)
  ).subscribe(data => {
    lineTimer?.stop()
    lineTimer = null

    currentParams = data.layerParams
    const targetSeries = computeRankLineSeries({
      rankedSeriesData: data.rankedSeriesData,
      rankMode: data.rankMode,
      categoryRankMap: data.categoryRankMap,
      rankingScale: data.rankedScaleList[0],
      rankingItemHeight: data.rankedItemHeight,
      ordinalScale: data.ordinalScale,
      showZeroValue: data.layerParams.showZeroValue
    })

    const duration = data.transitionDuration
    if (duration > 0 && renderedSeries.length > 0) {
      const fromSnapshot = renderedSeries
      const ease = getD3TransitionEase(data.transitionEase)
      lineTimer = d3.timer(elapsed => {
        const rawT = Math.min(1, elapsed / duration)
        const easedT = ease(rawT)
        renderedSeries = interpolateSeriesList(fromSnapshot, targetSeries, easedT)
        rebuildPaths(renderedSeries)
        draw()
        if (rawT >= 1) {
          lineTimer?.stop()
          lineTimer = null
          renderedSeries = targetSeries
          rebuildPaths(renderedSeries)
          draw()
        }
      })
    } else {
      renderedSeries = targetSeries
      rebuildPaths(renderedSeries)
      scheduler.request()
    }
  })

  // 尺寸與外層變形
  combineLatest({
    size: size$,
    layout: layout$,
    containerPosition: containerPosition$,
    containerSize: containerSize$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0)
  ).subscribe(data => {
    size = data.size
    const pos = data.containerPosition[0]
    offset = [
      data.layout.left + (pos ? pos.translate[0] : 0),
      data.layout.top + (pos ? pos.translate[1] : 0)
    ]
    clipSize = { width: data.containerSize.width, height: data.containerSize.height }
    scheduler.request()
  })

  // highlight
  combineLatest({
    highlightSeries: gridHighlight$.pipe(map(list => Array.from(new Set(list.map(d => d.series))))),
    styles: styles$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0)
  ).subscribe(data => {
    highlightTimer?.stop()
    highlightTimer = null

    const nextSet = new Set(data.highlightSeries)
    unhighlightedOpacity = data.styles.unhighlightedOpacity

    if (nextSet.size > 0) {
      highlightedSeries = nextSet
      fadeT = 1
      fadeFromSeries = null
      scheduler.request()
      return
    }

    if (highlightedSeries.size > 0) {
      fadeFromSeries = new Set(highlightedSeries)
      fadeFromUnhighlightedOpacity = unhighlightedOpacity
      highlightedSeries = new Set()
      fadeT = 0
      const fadeDuration = 200
      highlightTimer = d3.timer(elapsed => {
        fadeT = Math.min(1, elapsed / fadeDuration)
        scheduler.request()
        if (fadeT >= 1) {
          highlightTimer?.stop()
          highlightTimer = null
          fadeFromSeries = null
        }
      })
    } else {
      highlightedSeries = new Set()
      scheduler.request()
    }
  })

  // 滑鼠事件（透過 core registerCanvasPointerTarget 分派）
  const hitTestCtx = document.createElement('canvas').getContext('2d')

  const events = bindCanvasHoverEvents<HitResult>({
    canvas,
    hitTest: (mouseX, mouseY) => {
      if (!hitTestCtx) return null
      const localX = mouseX - offset[0]
      const localY = mouseY - offset[1]
      if (localX < 0 || localY < 0 || localX > clipSize.width || localY > clipSize.height) {
        return null
      }
      hitTestCtx.lineCap = 'round'
      hitTestCtx.lineJoin = 'round'
      hitTestCtx.lineWidth = Math.max(currentParams.lineWidth, 6)

      // 依視覺層級由上往下命中（高亮線優先，其餘由後往前）
      const checkOrder: BuiltSegment[] = []
      for (let i = builtSegments.length - 1; i >= 0; i--) {
        if (highlightedSeries.size > 0 && highlightedSeries.has(builtSegments[i].series)) {
          checkOrder.push(builtSegments[i])
        }
      }
      for (let i = builtSegments.length - 1; i >= 0; i--) {
        if (!(highlightedSeries.size > 0 && highlightedSeries.has(builtSegments[i].series))) {
          checkOrder.push(builtSegments[i])
        }
      }

      for (const seg of checkOrder) {
        if (hitTestCtx.isPointInStroke(seg.path, localX, localY)) {
          const nearest = findNearestRankLinePoint(seg.points, localX)
          if (nearest) {
            return { series: seg.series, datum: nearest.datum }
          }
        }
      }
      return null
    },
    isSameTarget: (a, b) => a.datum.id === b.datum.id,
    emit: (eventName, hit, event) => {
      eventTrigger$.next({
        eventName,
        pluginName,
        layerName,
        target: hit.datum,
        event
      })
    }
  })

  return () => {
    destroy$.next()
    destroy$.complete()
    lineTimer?.stop()
    highlightTimer?.stop()
    scheduler.stop()
    events.destroy()
  }
}

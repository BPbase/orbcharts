import { createProjectionDuration } from '../utils/projectionDuration'
import * as d3 from 'd3'
import {
  combineLatest,
  map,
  switchMap,
  takeUntil,
  distinctUntilChanged,
  Subject,
  Observable
} from 'rxjs'
import type { EventData, Size } from '@orbcharts/core'
import { prepareCanvasContext } from '@orbcharts/core'
import type { ComputedDatumGrid } from '../types/ComputedData'
import type { ContainerPositionScaled, ContainerSize, GraphicStyles, Layout } from '../types'
import type { RankPlotRankBubbleParams } from '../plugins/RankPlot/types'
import type { RankBubbleValueDatum } from './BaseRankBubble'
import { rankBubbleDataObservable } from './BaseRankBubble'
import { getD3TransitionEase } from '../utils/d3Utils'
import { createCanvasTransition } from '../utils/canvasTransition'
import { createCanvasBubbleHighlight, bindCanvasPointerEvents, createDrawScheduler } from './bubbleCanvasUtils'

/**
 * RankBubble 的 canvas 版本：資料計算、幾何與動畫規則皆與 SVG 版（BaseRankBubble）相同
 * - 位置：layer 平移 (layout.left, layout.top) → container 平移（同 SVG 群組，無補間）
 * - 裁切：container 座標的 (0, 0, containerSize.width + layout.right, containerSize.height)（同 SVG 版 clipPath）
 * - 每個 series（排名列）的 y：進場直接定位；更新以 transitionDuration / transitionEase 補間（同 SVG 群組 transform）
 * - 泡泡的 cx、r：以 transitionDuration、easeLinear 補間；進場從 cx = 0、r = 0 開始；顏色、透明度立即改變
 * - 消失立即移除；繪製順序依 series 順序、再依類別順序（同 SVG 的 DOM 順序）
 * - highlight：進入與清除高亮的時間由 styles 控制
 * - 事件：以座標判斷命中的泡泡，發出與 SVG 版相同的 mouseover / mousemove / mouseout / click（不阻止冒泡）
 */
export interface BaseRankBubbleCanvasContext {
  canvas: HTMLCanvasElement
  pluginName: string
  layerName: string
  size$: Observable<Size>
  rankedSeriesData$: Observable<ComputedDatumGrid[][]>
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

// 排名列（同 SVG 版的 item <g>）
interface SeriesState {
  series: string
  y: number
}

// 泡泡（同 SVG 版 item <g> 中的 circle）；y 由所屬排名列決定
interface BubbleState {
  key: string
  series: string
  x: number
  dy: number
  r: number
  opacity: number
  color: string
  valueDatum: RankBubbleValueDatum
}

export function createBaseRankBubbleCanvas ({
  canvas,
  pluginName,
  layerName,
  size$,
  rankedSeriesData$,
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
}: BaseRankBubbleCanvasContext) {
  const destroy$ = new Subject<void>()

  // 與 SVG 版共用的目標狀態計算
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

  // -- 外層變形與裁切 --
  let size: Size = { width: 0, height: 0 }
  let offset: [number, number] = [0, 0]
  let clipSize = { width: 0, height: 0 }

  const getSeriesYMap = () => {
    const yMap = new Map<string, number>()
    for (const s of seriesTransition.getCurrent()) {
      yMap.set(s.series, s.y)
    }
    return yMap
  }

  // -- 繪製 --
  const draw = () => {
    const ctx = prepareCanvasContext(canvas, size)
    if (!ctx) return
    const yMap = getSeriesYMap()
    const bubbles = bubbleTransition.getCurrent()
    ctx.save()
    ctx.translate(offset[0], offset[1])
    ctx.beginPath()
    ctx.rect(0, 0, clipSize.width, clipSize.height)
    ctx.clip()
    // 逐一填色以保留與 SVG 相同的疊加順序與半透明混色
    for (const bubble of bubbles) {
      const seriesY = yMap.get(bubble.series)
      if (seriesY === undefined || !(bubble.r > 0)) continue
      const y = seriesY + bubble.dy
      ctx.globalAlpha = highlight.getOpacity(bubble.valueDatum._refDatum.id, bubble.opacity)
      ctx.fillStyle = bubble.color
      ctx.beginPath()
      ctx.arc(bubble.x, y, bubble.r, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }
  const scheduler = createDrawScheduler(draw)
  const highlight = createCanvasBubbleHighlight(scheduler.request)

  // 排名列的 y（SVG：enter 直接設定 transform，update 才補間）
  const seriesTransition = createCanvasTransition<SeriesState>({
    key: d => d.series,
    enter: target => target,
    interpolate: (from, to, t) => from.y === to.y ? to : ({ ...to, y: from.y + (to.y - from.y) * t }),
    draw: scheduler.request
  })

  // 泡泡的 cx、r（SVG：新增的 circle 沒有屬性，d3 從 0 開始補間）
  const bubbleTransition = createCanvasTransition<BubbleState>({
    key: d => d.key,
    enter: target => ({ ...target, x: 0, dy: target.dy, r: 0 }),
    interpolate: (from, to, t) => ({
      ...to,
      x: from.x + (to.x - from.x) * t,
      dy: from.dy + (to.dy - from.dy) * t,
      r: from.r + (to.r - from.r) * t
    }),
    draw: scheduler.request
  })

  // 資料改變：補間到新的狀態
  const projectionDuration = createProjectionDuration()
  combineLatest({
    bubbleData: bubbleData$,
    ordinalScale: ordinalScale$,
    styles: styles$,
    transitionEase: styles$.pipe(map(d => d.transitionEase), distinctUntilChanged())
  }).pipe(
    takeUntil(destroy$),
    switchMap(async d => d)
  ).subscribe(data => {
    const duration = projectionDuration(data.styles, [...data.ordinalScale.domain(), ...data.ordinalScale.range()])
    const seriesStates: SeriesState[] = []
    const bubbleStates: BubbleState[] = []
    data.bubbleData.forEach(seriesDatum => {
      seriesStates.push({
        series: seriesDatum.series,
        y: seriesDatum.seriesY
      })
      seriesDatum.graphicValue.forEach(valueDatum => {
        bubbleStates.push({
          // SVG 版 circle 依所屬 series 的 <g> 分組、再以 categoryIndex 為 key
          key: `${seriesDatum.series}\u0000${valueDatum.categoryIndex}`,
          series: seriesDatum.series,
          x: valueDatum.x,
          dy: valueDatum.dy,
          r: valueDatum.r,
          opacity: valueDatum.opacity,
          color: seriesDatum.color,
          valueDatum
        })
      })
    })
    seriesTransition.update(seriesStates, {
      duration,
      ease: getD3TransitionEase(data.transitionEase)
    })
    bubbleTransition.update(bubbleStates, {
      duration,
      ease: d3.easeLinear
    })
  })

  // 尺寸與外層平移、裁切範圍改變：重新繪製
  combineLatest({
    size: size$,
    layout: layout$,
    containerPosition: containerPosition$,
    containerSize: containerSize$
  }).pipe(
    takeUntil(destroy$),
    switchMap(async d => d)
  ).subscribe(data => {
    size = data.size
    const pos = data.containerPosition[0]
    offset = [
      data.layout.left + (pos ? pos.translate[0] : 0),
      data.layout.top + (pos ? pos.translate[1] : 0)
    ]
    clipSize = { width: data.containerSize.width + data.layout.right, height: data.containerSize.height }
    scheduler.request()
  })

  // highlight
  combineLatest({
    highlight: gridHighlight$.pipe(map(d => d.map(x => x.id))),
    styles: styles$
  }).pipe(
    takeUntil(destroy$),
    switchMap(async d => d)
  ).subscribe(data => {
    highlight.update(data.highlight, data.styles)
  })

  // -- 事件 --
  const hitTest = (mouseX: number, mouseY: number): BubbleState | null => {
    const x = mouseX - offset[0]
    const y = mouseY - offset[1]
    // 裁切範圍外不命中（同 SVG clipPath）
    if (x < 0 || y < 0 || x > clipSize.width || y > clipSize.height) return null
    const yMap = getSeriesYMap()
    const bubbles = bubbleTransition.getCurrent()
    // 由後往前找（後畫的在上層）
    for (let i = bubbles.length - 1; i >= 0; i--) {
      const bubble = bubbles[i]
      const seriesY = yMap.get(bubble.series)
      if (seriesY === undefined || !(bubble.r > 0)) continue
      const by = seriesY + bubble.dy
      const dx = x - bubble.x
      const dy = y - by
      if (dx * dx + dy * dy <= bubble.r * bubble.r) {
        return bubble
      }
    }
    return null
  }

  const unbindEvents = bindCanvasPointerEvents<BubbleState>({
    canvas,
    hitTest,
    getKey: d => d.key,
    emit: (eventName, d, event) => {
      eventTrigger$.next({
        eventName,
        pluginName,
        layerName,
        target: d.valueDatum._refDatum,
        event
      })
    }
  })

  return () => {
    destroy$.next()
    destroy$.complete()
    seriesTransition.stop()
    bubbleTransition.stop()
    highlight.stop()
    scheduler.stop()
    unbindEvents()
  }
}

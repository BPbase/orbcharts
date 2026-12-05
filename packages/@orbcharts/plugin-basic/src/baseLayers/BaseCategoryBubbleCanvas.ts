import * as d3 from 'd3'
import {
  combineLatest,
  map,
  debounceTime,
  takeUntil,
  distinctUntilChanged,
  Subject,
  Observable
} from 'rxjs'
import type { EventData, Size } from '@orbcharts/core'
import { prepareCanvasContext } from '@orbcharts/core'
import type { ComputedDatumSeries } from '../types/ComputedData'
import type { ContainerPositionScaled, ContainerSize, GraphicStyles, Layout } from '../types'
import type { CategoricalPlotCategoryBubbleParams } from '../plugins/CategoricalPlot/types'
import type { CategoryBubbleDatum } from './BaseCategoryBubble'
import { categoryBubbleDataObservable } from './BaseCategoryBubble'
import { getD3TransitionEase } from '../utils/d3Utils'
import { createCanvasTransition } from '../utils/canvasTransition'
import { createCanvasBubbleHighlight, bindCanvasPointerEvents, createDrawScheduler } from './bubbleCanvasUtils'

/**
 * CategoryBubble 的 canvas 版本：資料計算、幾何與動畫規則皆與 SVG 版（BaseCategoryBubble）相同
 * - 位置：layer 平移 (layout.left, layout.top) → container 平移（同 SVG 群組，無補間）
 * - 裁切：container 座標的 (0, 0, containerSize.width, containerSize.height)（同 SVG 版 clipPath）
 * - 繪製順序：依目標半徑由大到小（大的在下層）
 * - 動畫：cx、cy、r 以 transitionDuration / transitionEase 補間，無延遲；進場從 (0, 0, 0) 開始
 *   （SVG 新增的 circle 沒有屬性，d3 視為 0）；顏色、透明度立即改變；消失立即移除
 * - highlight：套用時立即改變透明度，清除時以 200ms 淡回
 * - 事件：以座標判斷命中的泡泡，發出與 SVG 版相同的 mouseover / mousemove / mouseout / click（不阻止冒泡）
 */
export interface BaseCategoryBubbleCanvasContext {
  canvas: HTMLCanvasElement
  pluginName: string
  layerName: string
  size$: Observable<Size>
  visibleComputedData$: Observable<ComputedDatumSeries[][]>
  fullParams$: Observable<CategoricalPlotCategoryBubbleParams>
  styles$: Observable<GraphicStyles>
  gridHighlight$: Observable<ComputedDatumSeries[]>
  containerPosition$: Observable<ContainerPositionScaled[]>
  containerSize$: Observable<ContainerSize>
  layout$: Observable<Layout>
  ordinalScale$: Observable<d3.ScaleLinear<number, number>>
  valueScale$: Observable<d3.ScaleLinear<number, number>>
  categoryScaleDomainValue$: Observable<[number, number]>
  eventTrigger$: Subject<EventData<'series'>>
}

export function createBaseCategoryBubbleCanvas ({
  canvas,
  pluginName,
  layerName,
  size$,
  visibleComputedData$,
  fullParams$,
  styles$,
  gridHighlight$,
  containerPosition$,
  containerSize$,
  layout$,
  ordinalScale$,
  valueScale$,
  categoryScaleDomainValue$,
  eventTrigger$
}: BaseCategoryBubbleCanvasContext) {
  const destroy$ = new Subject<void>()

  // 與 SVG 版共用的目標狀態計算
  const bubbleData$ = categoryBubbleDataObservable({
    visibleComputedData$,
    fullParams$,
    ordinalScale$,
    valueScale$,
    categoryScaleDomainValue$,
    destroy$
  })

  // -- 外層變形與裁切 --
  let size: Size = { width: 0, height: 0 }
  let offset: [number, number] = [0, 0] // layout + container 的平移（CSS 像素）
  let clipSize = { width: 0, height: 0 }

  // -- 繪製 --
  const draw = () => {
    const ctx = prepareCanvasContext(canvas, size)
    if (!ctx) return
    const bubbles = transition.getCurrent()
    ctx.save()
    ctx.translate(offset[0], offset[1])
    ctx.beginPath()
    ctx.rect(0, 0, clipSize.width, clipSize.height)
    ctx.clip()
    // 逐一填色以保留與 SVG 相同的疊加順序與半透明混色
    for (const bubble of bubbles) {
      if (!(bubble.r > 0)) continue
      ctx.globalAlpha = highlight.getOpacity(bubble._refDatum.id, bubble.opacity)
      ctx.fillStyle = bubble.color
      ctx.beginPath()
      ctx.arc(bubble.x, bubble.y, bubble.r, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }
  const scheduler = createDrawScheduler(draw)
  const highlight = createCanvasBubbleHighlight(scheduler.request)

  const transition = createCanvasTransition<CategoryBubbleDatum>({
    key: d => d._refDatum.id,
    enter: target => ({ ...target, x: 0, y: 0, r: 0 }),
    interpolate: (from, to, t) => ({
      ...to,
      x: from.x + (to.x - from.x) * t,
      y: from.y + (to.y - from.y) * t,
      r: from.r + (to.r - from.r) * t
    }),
    draw: scheduler.request
  })

  // 資料改變：補間到新的狀態（依半徑由大到小排序，同 SVG 版）
  combineLatest({
    bubbleData: bubbleData$,
    transitionDuration: styles$.pipe(map(d => d.transitionDuration), distinctUntilChanged()),
    transitionEase: styles$.pipe(map(d => d.transitionEase), distinctUntilChanged())
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0)
  ).subscribe(data => {
    const sortedData = [...data.bubbleData].sort((a, b) => b.r - a.r)
    transition.update(sortedData, {
      duration: data.transitionDuration,
      ease: getD3TransitionEase(data.transitionEase)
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
    highlight: gridHighlight$.pipe(map(d => d.map(x => x.id))),
    styles: styles$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0)
  ).subscribe(data => {
    highlight.update(data.highlight, data.styles.unhighlightedOpacity)
  })

  // -- 事件 --
  const hitTest = (mouseX: number, mouseY: number): CategoryBubbleDatum | null => {
    const x = mouseX - offset[0]
    const y = mouseY - offset[1]
    // 裁切範圍外不命中（同 SVG clipPath）
    if (x < 0 || y < 0 || x > clipSize.width || y > clipSize.height) return null
    const bubbles = transition.getCurrent()
    // 由後往前找（後畫的在上層）
    for (let i = bubbles.length - 1; i >= 0; i--) {
      const bubble = bubbles[i]
      const dx = x - bubble.x
      const dy = y - bubble.y
      if (bubble.r > 0 && dx * dx + dy * dy <= bubble.r * bubble.r) {
        return bubble
      }
    }
    return null
  }

  const unbindEvents = bindCanvasPointerEvents<CategoryBubbleDatum>({
    canvas,
    hitTest,
    getKey: d => d._refDatum.id,
    emit: (eventName, d, event) => {
      eventTrigger$.next({
        eventName,
        pluginName,
        layerName,
        target: d._refDatum,
        event
      })
    }
  })

  return () => {
    destroy$.next()
    destroy$.complete()
    transition.stop()
    highlight.stop()
    scheduler.stop()
    unbindEvents()
  }
}

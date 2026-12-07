import { createProjectionDuration } from '../utils/projectionDuration'
import type { ScaleLinear } from 'd3'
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
import type { ComputedDatumMultivariate } from '../types/ComputedData'
import type { ContainerPositionScaled, ContainerSize, GraphicStyles, Layout } from '../types'
import type { BaseRangeBarParams, RangeBarDatum } from './BaseRangeBar'
import { rangeBarDataObservable, rangeBarEnterState } from './BaseRangeBar'
import { getD3TransitionEase } from '../utils/d3Utils'
import { createCanvasTransition } from '../utils/canvasTransition'
import { createCanvasBubbleHighlight, bindCanvasPointerEvents, createDrawScheduler } from './bubbleCanvasUtils'

/**
 * RangeBar 的 canvas 版本：資料計算、幾何、動畫、highlight 與事件規則皆與 svg 版（BaseRangeBar）相同
 * - 位置：layer 平移 (layout.left, layout.top) → container 平移
 * - 裁切：container 座標的 (0, 0, containerSize.width, containerSize.height)（同 svg 版 clipPath）
 * - 事件：以座標判斷命中的長條，發出與 svg 版相同的 mouseover / mousemove / mouseout / click
 */
export interface BaseRangeBarCanvasContext {
  canvas: HTMLCanvasElement
  pluginName: string
  layerName: string
  size$: Observable<Size>
  visibleComputedData$: Observable<ComputedDatumMultivariate[][]>
  params$: Observable<BaseRangeBarParams>
  styles$: Observable<GraphicStyles>
  gridHighlight$: Observable<ComputedDatumMultivariate[]>
  containerPosition$: Observable<ContainerPositionScaled[]>
  containerSize$: Observable<ContainerSize>
  layout$: Observable<Layout>
  ordinalScale$: Observable<ScaleLinear<number, number>>
  valueScale$: Observable<ScaleLinear<number, number>>
  eventTrigger$: Subject<EventData<'multivariate'>>
}

export function createBaseRangeBarCanvas ({
  canvas,
  pluginName,
  layerName,
  size$,
  visibleComputedData$,
  params$,
  styles$,
  gridHighlight$,
  containerPosition$,
  containerSize$,
  layout$,
  ordinalScale$,
  valueScale$,
  eventTrigger$
}: BaseRangeBarCanvasContext) {
  const destroy$ = new Subject<void>()

  const barData$ = rangeBarDataObservable({ visibleComputedData$, params$, ordinalScale$, valueScale$, destroy$ })

  let size: Size = { width: 0, height: 0 }
  let offset: [number, number] = [0, 0] // layout + container 的平移（CSS 像素）
  let clipSize = { width: 0, height: 0 }

  // -- 繪製 --
  const draw = () => {
    const ctx = prepareCanvasContext(canvas, size)
    if (!ctx) return
    ctx.save()
    ctx.translate(offset[0], offset[1])
    ctx.beginPath()
    ctx.rect(0, 0, clipSize.width, clipSize.height)
    ctx.clip()
    for (const bar of transition.getCurrent()) {
      if (!(bar.width > 0) || !(bar.height >= 0)) continue
      ctx.globalAlpha = highlight.getOpacity(bar.id, 1)
      ctx.fillStyle = bar.color
      ctx.beginPath()
      const radius = Math.min(bar.radius, bar.width / 2, bar.height / 2)
      if (radius > 0 && typeof (ctx as any).roundRect === 'function') {
        ;(ctx as any).roundRect(bar.x, bar.y, bar.width, bar.height, radius)
      } else {
        ctx.rect(bar.x, bar.y, bar.width, bar.height)
      }
      ctx.fill()
    }
    ctx.restore()
  }
  const scheduler = createDrawScheduler(draw)
  const highlight = createCanvasBubbleHighlight(scheduler.request)

  const transition = createCanvasTransition<RangeBarDatum>({
    key: d => d.id,
    enter: target => rangeBarEnterState(target),
    interpolate: (from, to, t) => ({
      ...to,
      x: from.x + (to.x - from.x) * t,
      y: from.y + (to.y - from.y) * t,
      width: from.width + (to.width - from.width) * t,
      height: from.height + (to.height - from.height) * t
    }),
    draw: scheduler.request
  })

  const projectionDuration = createProjectionDuration()
  combineLatest({
    barData: barData$,
    ordinalScale: ordinalScale$,
    styles: styles$,
    transitionEase: styles$.pipe(map(d => d.transitionEase), distinctUntilChanged())
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0)
  ).subscribe(data => {
    transition.update(data.barData, {
      duration: projectionDuration(data.styles, [...data.ordinalScale.domain(), ...data.ordinalScale.range()]),
      ease: getD3TransitionEase(data.transitionEase)
    })
  })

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

  combineLatest({
    highlight: gridHighlight$.pipe(map(d => d.map(x => x.id))),
    styles: styles$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0)
  ).subscribe(data => {
    highlight.update(data.highlight, data.styles)
  })

  // -- 事件 --
  const hitTest = (mouseX: number, mouseY: number): RangeBarDatum | null => {
    const x = mouseX - offset[0]
    const y = mouseY - offset[1]
    if (x < 0 || y < 0 || x > clipSize.width || y > clipSize.height) return null
    const bars = transition.getCurrent()
    // 由後往前找（後畫的在上層）
    for (let i = bars.length - 1; i >= 0; i--) {
      const bar = bars[i]
      if (x >= bar.x && x <= bar.x + bar.width && y >= bar.y && y <= bar.y + bar.height) {
        return bar
      }
    }
    return null
  }

  const unbindEvents = bindCanvasPointerEvents<RangeBarDatum>({
    canvas,
    hitTest,
    getKey: d => d.id,
    emit: (eventName, d, event) => {
      eventTrigger$.next({ eventName, pluginName, layerName, target: d._refDatum, event })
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

import * as d3 from 'd3'
import {
  combineLatest,
  map,
  switchMap,
  takeUntil,
  distinctUntilChanged,
  shareReplay,
  Subject,
  Observable,
  BehaviorSubject
} from 'rxjs'
import type { EventData, Size } from '@orbcharts/core'
import { prepareCanvasContext, registerCanvasPointerTarget } from '@orbcharts/core'
import type { ComputedDatumGrid } from '../types/ComputedData'
import type { ContainerPositionScaled, ContainerSize, GraphicStyles, Layout } from '../types'
import type { RacingPlotRacingBarParams } from '../plugins/RacingPlot/types'
import { getD3TransitionEase } from '../utils/d3Utils'
import { calcRacingBarWidth, calcRacingBarRadius } from './BaseRacingBar'

/**
 * 賽跑長條圖（RacingBar）的 canvas 版本：資料計算、幾何、顏色與動畫規則皆與 SVG 版（BaseRacingBar）相同
 *
 * 做法：以「不放進文件的 SVG 節點」執行與 SVG 版完全相同的 d3 data join 與 transition，
 * canvas 在每次 tick 後讀取這些節點的屬性來繪製（節點不在文件中，瀏覽器不會排版或繪製它們）。
 * RacingPlot 逐幀播放時，前一段動畫常尚未結束就開始下一段（frameInterval 小於 transitionDuration），
 * 且一次換幀會依資料流先後建立多個 transition；d3 transition 的開始時間、起始值讀取時機與中斷規則
 * 難以用自製補間逐一重現，直接使用 d3 transition 才能確保長條與 svg 的 ValueLabel、SeriesLabel 逐影格對齊。
 * - 群組（g.bar-g，每個 series 一個）：排名位置；進場立即定位，更新時以 styles 的 transitionDuration / transitionEase 補間，消失立即移除
 * - 長條（rect）：寬度＝數值長度、高度＝長條粗細；進場立即套用，更新時顏色與圓角立即改變，寬度、高度、位移以 easeLinear 補間
 * - highlight：以群組為單位設定透明度，套用時立即改變，清除時以 200ms 淡回（transition 名稱 'highlight'）
 * - 事件：以座標判斷命中的長條，發出與 SVG 版相同的 mouseover / mousemove / mouseout / click，target 為長條綁定的 datum
 *   （SVG 版沒有 stopPropagation，canvas 版同樣讓事件往上傳遞）
 */
export interface BaseRacingBarCanvasContext {
  canvas: HTMLCanvasElement
  pluginName: string
  layerName: string
  size$: Observable<Size>
  computedData$: Observable<ComputedDatumGrid[][]>
  racingRankedSeriesData$: Observable<ComputedDatumGrid[][]>
  currentFrameIndex$: BehaviorSubject<number>
  fullParams$: Observable<RacingPlotRacingBarParams>
  styles$: Observable<GraphicStyles>
  gridHighlight$: Observable<ComputedDatumGrid[]>
  rankedItemHeight$: Observable<number>
  rankedScaleList$: Observable<d3.ScalePoint<string>[]>
  containerPosition$: Observable<ContainerPositionScaled[]>
  containerSize$: Observable<ContainerSize>
  layout$: Observable<Layout>
  xScale$: Observable<(n: number) => number>
  eventTrigger$: Subject<EventData<'grid'>>
}

// 畫面上一根長條的狀態（container 座標）
interface DrawnBar {
  series: string
  x: number
  y: number
  width: number
  height: number
  rx: number
  ry: number
  color: string
  opacity: number
  datum: ComputedDatumGrid
}

const SVG_NS = 'http://www.w3.org/2000/svg'

// 清除 highlight 時淡回的時間（同 SVG 版）
const HIGHLIGHT_CLEAR_DURATION = 200

// 圓角矩形的命中判斷（rx、ry 已依 SVG 規則限制在寬、高的一半以內）
function isPointInRoundRect (px: number, py: number, bar: DrawnBar) {
  const { x, y, width: w, height: h, rx, ry } = bar
  if (px < x || px > x + w || py < y || py > y + h) return false
  if (rx <= 0 || ry <= 0) return true
  const cx = px < x + rx ? x + rx : px > x + w - rx ? x + w - rx : px
  const cy = py < y + ry ? y + ry : py > y + h - ry ? y + h - ry : py
  if (cx === px || cy === py) return true
  const dx = (px - cx) / rx
  const dy = (py - cy) / ry
  return dx * dx + dy * dy <= 1
}

const toNumber = (value: string | null, defaultValue: number) => {
  const n = value === null ? NaN : Number(value)
  return Number.isFinite(n) ? n : defaultValue
}

export function createBaseRacingBarCanvas ({
  canvas,
  pluginName,
  layerName,
  size$,
  racingRankedSeriesData$,
  currentFrameIndex$,
  fullParams$,
  styles$,
  gridHighlight$,
  rankedItemHeight$,
  rankedScaleList$,
  containerPosition$,
  containerSize$,
  layout$,
  xScale$,
  eventTrigger$
}: BaseRacingBarCanvasContext) {
  const destroy$ = new Subject<void>()
  let isDestroyed = false

  // 不放進文件的容器：只用來執行 d3 data join 與 transition
  const virtualContainer = d3.select(document.createElementNS(SVG_NS, 'g') as SVGGElement)

  // ---- 外層位移、裁切與尺寸 ----
  let size: Size = { width: 0, height: 0 }
  let originX = 0 // layer 群組（layout）+ container 的位移
  let originY = 0
  let clipSize: ContainerSize = { width: 0, height: 0 }

  // ---- 繪製（同一個 JS 工作中多次要求只繪製一次） ----
  let drawPending = false
  const scheduleDraw = () => {
    if (drawPending || isDestroyed) return
    drawPending = true
    queueMicrotask(() => {
      drawPending = false
      if (isDestroyed) return
      draw()
      updateHoverAfterDraw()
    })
  }
  // 加在每個 transition 上：每次 tick 後重新繪製
  const drawTween = () => () => scheduleDraw()

  // 目前畫面上的長條（依虛擬節點的順序，即 SVG 版的 DOM 順序）
  const getDrawnBars = (): DrawnBar[] => {
    const bars: DrawnBar[] = []
    virtualContainer.selectAll<SVGGElement, ComputedDatumGrid[]>('g.bar-g').each((_, i, groups) => {
      const g = groups[i]
      const rect = g.firstElementChild as SVGRectElement | null
      if (!rect) return
      const datum = (rect as any).__data__ as ComputedDatumGrid
      const width = Math.max(0, toNumber(rect.getAttribute('width'), 0))
      const height = Math.max(0, toNumber(rect.getAttribute('height'), 0))
      const radius = Math.max(0, toNumber(rect.getAttribute('rx'), 0))
      bars.push({
        series: datum.series,
        x: 0,
        y: toNumber(g.getAttribute('data-y'), 0) + toNumber(rect.getAttribute('data-offset-y'), 0),
        width,
        height,
        // SVG 規則：rx、ry 各自限制在寬、高的一半以內
        rx: Math.min(radius, width / 2),
        ry: Math.min(radius, height / 2),
        color: rect.getAttribute('fill') ?? '',
        opacity: toNumber(g.getAttribute('data-opacity'), 1),
        datum
      })
    })
    return bars
  }

  const draw = () => {
    const ctx = prepareCanvasContext(canvas, size)
    if (!ctx) return
    // prepareCanvasContext 已套用 devicePixelRatio，之後以 CSS 像素座標繪製
    ctx.save()
    ctx.translate(originX, originY)
    // 裁切：同 SVG 版 container 群組上的 clipPath
    ctx.beginPath()
    ctx.rect(0, 0, clipSize.width, clipSize.height)
    ctx.clip()
    for (const bar of getDrawnBars()) {
      ctx.globalAlpha = bar.opacity
      ctx.fillStyle = bar.color
      ctx.beginPath()
      if (bar.rx > 0 && bar.ry > 0) {
        ctx.roundRect(bar.x, bar.y, bar.width, bar.height, [{ x: bar.rx, y: bar.ry }])
      } else {
        ctx.rect(bar.x, bar.y, bar.width, bar.height)
      }
      ctx.fill()
    }
    ctx.restore()
  }

  // ---- 與 SVG 版相同的衍生資料 ----
  const barWidth$ = combineLatest({
    fullParams: fullParams$,
    rankedItemHeight: rankedItemHeight$
  }).pipe(
    takeUntil(destroy$),
    map(data => calcRacingBarWidth(data.fullParams, data.rankedItemHeight, pluginName, layerName)),
    distinctUntilChanged()
  )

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

  // ---- 群組（每個 series 一個，以 series 名稱為 key；同 SVG 版的 barGSelection$） ----
  // SVG 版的 transform translate(0, y) 以 data-y 表示
  type BarGSelection = d3.Selection<SVGGElement, ComputedDatumGrid[], SVGGElement, unknown>

  const barGSelection$: Observable<BarGSelection> = combineLatest({
    racingRankedSeriesData: racingRankedSeriesData$,
    rankedScaleList: rankedScaleList$,
    transitionDuration: transitionDuration$,
    transitionEase: transitionEase$
  }).pipe(
    takeUntil(destroy$),
    switchMap(async d => d),
    map(data => {
      const rankingScale = data.rankedScaleList[0]
      const getY = (d: ComputedDatumGrid[]) => rankingScale ? (rankingScale(d[0]?.series ?? '') ?? 0) : 0

      const selection = virtualContainer
        .selectAll<SVGGElement, ComputedDatumGrid[]>('g.bar-g')
        .data(data.racingRankedSeriesData, d => d[0]?.series ?? '')
        .join(
          enter => enter
            .append('g')
            .attr('class', 'bar-g')
            .attr('data-opacity', 1) // 同 SVG 版未設定透明度時的 computed style
            .attr('data-y', getY),
          update => update
            .transition()
            .duration(data.transitionDuration)
            .ease(getD3TransitionEase(data.transitionEase))
            .attr('data-y', getY)
            .tween('draw', drawTween),
          exit => exit.remove()
        ) as BarGSelection
      scheduleDraw()
      return selection
    }),
    shareReplay(1)
  )

  // ---- 長條（同 SVG 版的 barRectSelection$） ----
  // SVG 版的 transform translate(0, -barWidth / 2) 以 data-offset-y 表示
  combineLatest({
    barGSelection: barGSelection$,
    currentFrameIndex: currentFrameIndex$,
    xScale: xScale$,
    barWidth: barWidth$,
    transitionDuration: transitionDuration$,
    transitionEase: transitionEase$,
    fullParams: fullParams$
  }).pipe(
    takeUntil(destroy$),
    switchMap(async d => d)
  ).subscribe(data => {
    const barHalfWidth = data.barWidth / 2
    const radius = calcRacingBarRadius(data.fullParams, data.barWidth)

    data.barGSelection.each((seriesData: ComputedDatumGrid[], _i: number, g: SVGGElement[]) => {
      const currentDatum = seriesData[data.currentFrameIndex]
      if (!currentDatum) return

      d3.select<SVGGElement, ComputedDatumGrid[]>(g[_i])
        .selectAll<SVGRectElement, ComputedDatumGrid>('rect')
        .data([currentDatum], (d: ComputedDatumGrid) => d.series)
        .join(
          enter => enter
            .append('rect')
            .attr('data-offset-y', -barHalfWidth)
            .attr('height', data.barWidth)
            .attr('width', d => Math.max(1, data.xScale(d.value ?? 0)))
            .attr('fill', d => d.color)
            .attr('rx', radius)
            .attr('ry', radius),
          update => update
            .attr('fill', d => d.color)
            .attr('rx', radius)
            .attr('ry', radius)
            .transition()
            .duration(data.transitionDuration)
            .ease(d3.easeLinear)
            .attr('data-offset-y', -barHalfWidth)
            .attr('height', data.barWidth)
            .attr('width', d => Math.max(1, data.xScale(d.value ?? 0)))
            .tween('draw', drawTween),
          exit => exit.remove()
        )
    })
    scheduleDraw()
  })

  // ---- 外層位移、裁切與尺寸 ----
  combineLatest({
    size: size$,
    layout: layout$,
    containerPosition: containerPosition$,
    containerSize: containerSize$
  }).pipe(
    takeUntil(destroy$)
  ).subscribe(data => {
    size = data.size
    const pos = data.containerPosition[0]
    // SVG 版：layer 群組 translate(layout.left, layout.top)，container 群組只套用位移
    originX = data.layout.left + (pos ? pos.translate[0] : 0)
    originY = data.layout.top + (pos ? pos.translate[1] : 0)
    clipSize = data.containerSize
    scheduleDraw()
  })

  // ---- highlight（同 SVG 版：以群組為單位；SVG 版的 style opacity 以 data-opacity 表示） ----
  combineLatest({
    barGSelection: barGSelection$,
    highlight: gridHighlight$.pipe(map(data => data.map(d => d.id))),
    styles: styles$
  }).pipe(
    takeUntil(destroy$),
    switchMap(async d => d)
  ).subscribe(data => {
    data.barGSelection.interrupt('highlight')
    if (!data.highlight.length) {
      data.barGSelection
        .transition('highlight')
        .duration(HIGHLIGHT_CLEAR_DURATION)
        .attr('data-opacity', 1)
        .tween('draw', drawTween)
      return
    }
    data.barGSelection.each((seriesData: ComputedDatumGrid[], _i: number, g: SVGGElement[]) => {
      const isHighlighted = data.highlight.some(id => seriesData.some(d => d.id === id))
      d3.select(g[_i]).attr('data-opacity', isHighlighted ? 1 : data.styles.unhighlightedOpacity)
    })
    scheduleDraw()
  })

  // ---- 事件：以座標判斷命中的長條 ----
  const hitTest = (offsetX: number, offsetY: number): DrawnBar | null => {
    const x = offsetX - originX
    const y = offsetY - originY
    // 裁切範圍外不命中
    if (x < 0 || y < 0 || x > clipSize.width || y > clipSize.height) return null
    const bars = getDrawnBars()
    // 由後往前找（後畫的在上層）
    for (let i = bars.length - 1; i >= 0; i--) {
      if (isPointInRoundRect(x, y, bars[i])) {
        return bars[i]
      }
    }
    return null
  }

  let hovered: DrawnBar | null = null
  // 最後一次滑鼠位置（圖形移動後以此重新判斷 hover）
  let lastPointer: { x: number, y: number, event: MouseEvent } | null = null

  const emit = (eventName: 'mouseover' | 'mousemove' | 'mouseout' | 'click', datum: ComputedDatumGrid, event: MouseEvent) => {
    eventTrigger$.next({
      eventName,
      pluginName,
      layerName,
      target: datum,
      event
    } as EventData<'grid'>)
  }

  // 依命中結果更新 hover 狀態並發出 mouseout / mouseover
  const updateHover = (hit: DrawnBar | null, event: MouseEvent) => {
    if (hovered && hovered.series !== hit?.series) {
      emit('mouseout', hovered.datum, event)
      hovered = null
    }
    if (hit && !hovered) {
      emit('mouseover', hit.datum, event)
    }
    hovered = hit
  }

  // 長條移動到靜止的滑鼠下方（或移開）時更新 hover 狀態
  const updateHoverAfterDraw = () => {
    if (lastPointer) {
      updateHover(hitTest(lastPointer.x, lastPointer.y), lastPointer.event)
    }
  }

  // 滑鼠事件由 core 統一分派（canvas 不直接接收，多個 canvas layer 不互相遮擋）
  // SVG 版沒有 stopPropagation，canvas 版同樣讓事件往上傳遞
  const unregisterPointer = registerCanvasPointerTarget<DrawnBar>(canvas, {
    hitTest,
    onPointerEvent: ({ type, hit, x, y, event }) => {
      if (type === 'mousemove') {
        lastPointer = { x, y, event }
        updateHover(hit, event)
        if (hit) {
          emit('mousemove', hit.datum, event)
        }
      } else if (type === 'mouseleave') {
        lastPointer = null
        updateHover(null, event)
      } else if (type === 'click' && hit) {
        emit('click', hit.datum, event)
      }
    }
  })

  return () => {
    isDestroyed = true
    destroy$.next()
    destroy$.complete()
    // 中斷所有 transition 並移除虛擬節點
    const nodes = virtualContainer.selectAll('*')
    nodes.interrupt()
    nodes.interrupt('highlight')
    nodes.remove()
    unregisterPointer()
  }
}

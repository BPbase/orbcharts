import * as d3 from 'd3'
import {
  combineLatest,
  map,
  filter,
  switchMap,
  debounceTime,
  takeUntil,
  distinctUntilChanged,
  Observable,
  Subject } from 'rxjs'
import type { EventData, Size } from '@orbcharts/core'
import { prepareCanvasContext } from '@orbcharts/core'
import type {
  ComputedDatumGrid,
  ComputedData,
  ContainerPositionScaled,
  Layout,
  TransformData,
  GraphicStyles } from '../types'
import type { ComputedAxesDataGrid, ComputedLayoutDatumGrid, GridPlotPluginParams } from '../plugins/GridPlot/types'
import { getD3TransitionEase } from '../utils/d3Utils'
import { gridCategoryPositionFnObservable, gridSeriesPointerEnabledObservable } from '../utils/gridObservables'
import {
  createCanvasAnimator,
  observeGridCanvasTransform,
  registerCanvasPointerTarget } from '../utils/gridCanvasLineUtils'
import type { GridCanvasTransform } from '../utils/gridCanvasLineUtils'

/**
 * Line、LineArea canvas 版共用：每個 series 依無值資料分段，每段一條路徑（同 SVG 版每段一個 <path>）
 * - 路徑立即套用（SVG 版的 d 屬性沒有補間）
 * - 進場動畫：同 SVG 版 clipPath 的 rect，裁切寬度從 0 補間到軸寬（transitionDuration / transitionEase），只在 layer 建立時播放一次
 * - highlight（highlightTarget 為 'series' 時）：整個 series 的透明度，套用時立即改變，清除時以 200ms 補間回 1
 * - 事件：命中路徑時依滑鼠位置取得類別，發出與 SVG 版相同 payload 的事件（SVG 版不 stopPropagation）
 */
export interface SeriesSegment {
  key: string
  seriesIndex: number
  seriesLabel: string
  data: ComputedLayoutDatumGrid[]
}

export interface SeriesSegmentCanvasContext {
  canvas: HTMLCanvasElement
  pluginName: string
  layerName: string
  size$: Observable<Size>
  layout$: Observable<Layout>
  computedData$: Observable<ComputedData<'grid'>>
  visibleComputedAxesData$: Observable<ComputedAxesDataGrid>
  seriesLabels$: Observable<string[]>
  CategoryDataMap$: Observable<Map<string, ComputedDatumGrid[]>>
  pluginParams$: Observable<GridPlotPluginParams>
  styles$: Observable<GraphicStyles>
  gridAxesTransform$: Observable<TransformData>
  gridGraphicTransform$: Observable<TransformData>
  gridAxesSize$: Observable<{ width: number, height: number }>
  gridHighlight$: Observable<ComputedDatumGrid[]>
  gridContainerPosition$: Observable<ContainerPositionScaled[]>
  allContainerPosition$: Observable<ContainerPositionScaled[]>
  eventTrigger$: Subject<EventData<'grid'>>
  // 將 series 資料分段
  makeSegmentData: (data: ComputedLayoutDatumGrid[]) => ComputedLayoutDatumGrid[][]
  // 重繪的觸發來源（例如 layer 參數）
  renderTrigger$: Observable<unknown>
  // 在目前的變形（圖形群組座標）下建立路徑
  buildPath: (ctx: CanvasRenderingContext2D, segment: SeriesSegment, transform: GridCanvasTransform) => void
  // 繪製已建立的路徑（ctx 的變形為圖形群組座標）
  paint: (ctx: CanvasRenderingContext2D, segment: SeriesSegment, transform: GridCanvasTransform) => void
  // 命中判斷（路徑已建立；x、y 為 canvas 像素座標，ctx 的變形為單位矩陣）
  isPointInPath: (ctx: CanvasRenderingContext2D, segment: SeriesSegment, x: number, y: number) => boolean
}

// highlight 清除時的補間時間（同 SVG 版）
const HIGHLIGHT_DURATION = 200

export function createSeriesSegmentCanvas ({
  canvas,
  pluginName,
  layerName,
  size$,
  layout$,
  computedData$,
  visibleComputedAxesData$,
  seriesLabels$,
  CategoryDataMap$,
  pluginParams$,
  styles$,
  gridAxesTransform$,
  gridGraphicTransform$,
  gridAxesSize$,
  gridHighlight$,
  gridContainerPosition$,
  allContainerPosition$,
  eventTrigger$,
  makeSegmentData,
  renderTrigger$,
  buildPath,
  paint,
  isPointInPath
}: SeriesSegmentCanvasContext) {
  const destroy$ = new Subject<void>()

  let segments: SeriesSegment[] = []
  let seriesLabels: string[] = []
  // series label → 透明度（同 SVG 版 graphic <g> 的 style opacity）
  let seriesOpacityMap = new Map<string, number>()
  // 進場的裁切寬度比例（同 SVG 版 clipPath rect 的 width 補間）
  let introProgress = 0
  let isIntroStarted = false
  let isIntroEnded = false
  // 同 SVG 版：補間使用開始時的軸寬（之後軸寬改變不影響進行中的補間）
  let introWidth = 0

  const getClipRect = () => ({
    width: isIntroEnded ? transform.clipSize.width : introWidth * introProgress,
    height: transform.clipSize.height
  })

  // -- 繪製 --

  const draw = () => {
    if (!transform.ready) return
    const ctx = prepareCanvasContext(canvas, transform.size)
    if (!ctx) return
    const dpr = window.devicePixelRatio || 1
    const pixelMatrix = new DOMMatrix().scale(dpr, dpr)
    const clipRect = getClipRect()
    if (clipRect.width <= 0 || clipRect.height <= 0) return

    for (const segment of segments) {
      const seriesMatrix = transform.seriesMatrices[segment.seriesIndex] ?? transform.seriesMatrices[0]
      if (!seriesMatrix) continue
      const opacity = seriesOpacityMap.get(segment.seriesLabel) ?? 1
      if (opacity <= 0) continue
      ctx.save()
      ctx.setTransform(pixelMatrix.multiply(seriesMatrix))
      ctx.beginPath()
      ctx.rect(0, 0, clipRect.width, clipRect.height)
      ctx.clip()
      ctx.globalAlpha = opacity
      ctx.setTransform(pixelMatrix.multiply(seriesMatrix).multiply(transform.graphicMatrix))
      ctx.beginPath()
      buildPath(ctx, segment, transform)
      paint(ctx, segment, transform)
      ctx.restore()
    }
  }

  const animator = createCanvasAnimator(draw)

  const transform = observeGridCanvasTransform({
    destroy$,
    animator,
    size$,
    layout$,
    seriesLabels$,
    gridContainerPosition$,
    gridAxesTransform$,
    gridAxesSize$,
    gridGraphicTransform$
  })

  // 進場：同 SVG 版 clipPath rect 的 enter transition（只播放一次）
  combineLatest({
    gridAxesSize: gridAxesSize$,
    styles: styles$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0)
  ).subscribe(data => {
    if (isIntroStarted) return
    isIntroStarted = true
    introWidth = data.gridAxesSize.width
    animator.animate('intro', {
      duration: data.styles.transitionDuration,
      ease: getD3TransitionEase(data.styles.transitionEase),
      step: t => {
        introProgress = t
        if (t >= 1) {
          isIntroEnded = true
        }
      }
    })
  })

  // 路徑資料
  combineLatest({
    visibleComputedAxesData: visibleComputedAxesData$,
    seriesLabels: seriesLabels$,
    renderTrigger: renderTrigger$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0)
  ).subscribe(data => {
    seriesLabels = data.seriesLabels
    const nextSegments: SeriesSegment[] = []
    // 同 SVG 版：每個 series <g>（依 seriesLabels）對應 visibleComputedAxesData 的同一索引
    data.seriesLabels.forEach((seriesLabel, seriesIndex) => {
      const segmentData = makeSegmentData(data.visibleComputedAxesData[seriesIndex] ?? [])
      segmentData.forEach((seg, i) => {
        nextSegments.push({
          key: `${seriesIndex}|${seg.length ? `${seg[0].id}_${seg[seg.length - 1].id}` : i}`,
          seriesIndex,
          seriesLabel,
          data: seg
        })
      })
    })
    segments = nextSegments
    animator.draw()
  })

  // highlight：同 SVG 版只在 highlightTarget 為 'series' 時處理
  const applyHighlight = (seriesLabel: string | null, styles: GraphicStyles) => {
    animator.cancel('highlight')
    if (!seriesLabel) {
      // 清除 highlight：以 200ms 補間回 1
      const fromMap = new Map(seriesLabels.map(label => [label, seriesOpacityMap.get(label) ?? 1]))
      seriesOpacityMap = new Map(fromMap)
      if (Array.from(fromMap.values()).some(v => v !== 1)) {
        animator.animate('highlight', {
          duration: HIGHLIGHT_DURATION,
          step: t => {
            fromMap.forEach((from, label) => seriesOpacityMap.set(label, from + (1 - from) * t))
          }
        })
      }
      animator.draw()
      return
    }
    seriesOpacityMap = new Map(seriesLabels.map(label => [label, label === seriesLabel ? 1 : styles.unhighlightedOpacity]))
    animator.draw()
  }

  styles$.pipe(
    takeUntil(destroy$),
    filter(d => d.highlightTarget === 'series'),
    switchMap(d => combineLatest({
      seriesLabels: seriesLabels$,
      gridHighlight: gridHighlight$,
      styles: styles$
    }).pipe(
      takeUntil(destroy$),
      debounceTime(0)
    ))
  ).subscribe(data => {
    seriesLabels = data.seriesLabels
    const seriesLabel = data.gridHighlight[0] ? data.gridHighlight[0].series : null
    applyHighlight(seriesLabel, data.styles)
  })

  // -- 事件 --

  // 取得事件座標的類別資料（同 SVG 版）
  let gridCategoryPositionFn: ((event: any) => { categoryIndex: number, categoryLabel: string }) | null = null
  let CategoryDataMap: Map<string, ComputedDatumGrid[]> = new Map()
  gridCategoryPositionFnObservable({
    pluginParams$,
    gridAxesSize$,
    computedData$,
    gridContainerPosition$: allContainerPosition$,
    layout$
  }).pipe(
    takeUntil(destroy$)
  ).subscribe(fn => {
    gridCategoryPositionFn = fn
  })
  CategoryDataMap$.pipe(
    takeUntil(destroy$)
  ).subscribe(data => {
    CategoryDataMap = data
  })

  let pointerEnabled = false
  gridSeriesPointerEnabledObservable(pluginParams$, computedData$)
    .pipe(takeUntil(destroy$))
    .subscribe(enabled => { pointerEnabled = enabled })

  const hitTest = (x: number, y: number): SeriesSegment | null => {
    if (!pointerEnabled || !transform.ready) return null
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    const dpr = window.devicePixelRatio || 1
    const clipRect = getClipRect()
    let hit: SeriesSegment | null = null
    ctx.save()
    // 由後往前找（後畫的在上層）
    for (let i = segments.length - 1; i >= 0; i--) {
      const segment = segments[i]
      if (!segment.data.length) continue
      const seriesMatrix = transform.seriesMatrices[segment.seriesIndex] ?? transform.seriesMatrices[0]
      if (!seriesMatrix) continue
      // 裁切範圍外不觸發事件（同 SVG 的 clip-path）
      const axesPoint = new DOMPoint(x, y).matrixTransform(seriesMatrix.inverse())
      if (axesPoint.x < 0 || axesPoint.y < 0 || axesPoint.x > clipRect.width || axesPoint.y > clipRect.height) continue
      ctx.setTransform(new DOMMatrix().scale(dpr, dpr).multiply(seriesMatrix).multiply(transform.graphicMatrix))
      ctx.beginPath()
      buildPath(ctx, segment, transform)
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      if (isPointInPath(ctx, segment, x * dpr, y * dpr)) {
        hit = segment
        break
      }
    }
    ctx.restore()
    return hit
  }

  let hovered: SeriesSegment | null = null
  const emit = (eventName: 'mouseover' | 'mousemove' | 'mouseout' | 'click', segment: SeriesSegment, event: MouseEvent) => {
    // 同 SVG 版：依滑鼠位置的類別取得同 series 的資料，取不到時使用線段的第一筆
    const seriesLabel = segment.data[0] ? segment.data[0].series : ''
    let targetDatum: ComputedDatumGrid | undefined
    if (gridCategoryPositionFn) {
      const { categoryLabel } = gridCategoryPositionFn(event)
      const groupData = CategoryDataMap.get(categoryLabel)
      targetDatum = groupData?.find(d => d.series === seriesLabel)
    }
    eventTrigger$.next({
      eventName,
      pluginName,
      layerName,
      target: targetDatum ?? segment.data[0],
      event
    } as EventData<'grid'>)
  }

  const unregisterPointer = registerCanvasPointerTarget({
    canvas,
    hitTest,
    onEvent: (eventName, hit, event) => {
      const segment = hit as SeriesSegment | null
      if (eventName === 'click') {
        if (segment) emit('click', segment, event)
        return
      }
      if (hovered && hovered.key !== segment?.key) {
        emit('mouseout', hovered, event)
        hovered = null
      }
      if (!segment) return
      if (!hovered) {
        hovered = segment
        emit('mouseover', segment, event)
      }
      emit('mousemove', segment, event)
    }
  })

  return () => {
    destroy$.next()
    animator.stop()
    unregisterPointer()
  }
}

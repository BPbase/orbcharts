import * as d3 from 'd3'
import { bindCanvasHoverEvents } from './canvasHoverEvents'
import {
  combineLatest,
  map,
  debounceTime,
  takeUntil,
  Observable,
  Subject } from 'rxjs'
import type { EventData, Size } from '@orbcharts/core'
import type {
  ComputedDatumGrid,
  ContainerPositionScaled,
  Layout,
  TransformData,
  GraphicStyles } from '../types'
import { interpolateMatrix } from './canvasTransition'

/**
 * GridPlot canvas Layer 共用的工具（StackedBar、TriangleBar 等 canvas 版使用）
 * 行為與 BaseBarCanvas 中的對應部份相同：
 * - 外層變形：layout translate → series container translate/scale → gridAxesTransform；圖形群組變形（gridGraphicTransform）以 50ms 補間
 * - highlight：套用時立即改變透明度，清除時以 200ms 淡回
 * - 事件：以座標命中判斷，發出與 SVG 版相同的 mouseover / mousemove / mouseout / click
 */

// 圖形群組變形的補間時間（同 SVG 版 gridSelectionsObservable 中群組 transform 的 transition）
const GRAPHIC_TRANSFORM_DURATION = 50
// 清除 highlight 時淡回的時間（同 SVG 版）
const HIGHLIGHT_CLEAR_DURATION = 200

export interface GridCanvasFrame {
  size: Size
  // 每個 series 的 layout + container + axes 變形（CSS 像素座標）
  seriesMatrices: DOMMatrix[]
  // 裁切範圍（軸的座標，同 SVG 版的 clipPath）
  clipSize: { width: number, height: number }
  // 圖形群組的變形（補間中的目前值）
  graphicMatrix: DOMMatrix
}

/**
 * 訂閱外層變形與尺寸，維護目前的變形狀態；改變時呼叫 redraw（圖形群組變形以 50ms 補間）
 */
export function observeGridCanvasFrame ({ destroy$, size$, layout$, gridContainerPosition$, gridAxesTransform$, gridAxesSize$, gridGraphicTransform$, redraw }: {
  destroy$: Subject<void>
  size$: Observable<Size>
  layout$: Observable<Layout>
  gridContainerPosition$: Observable<ContainerPositionScaled[]>
  gridAxesTransform$: Observable<TransformData>
  gridAxesSize$: Observable<{ width: number, height: number }>
  gridGraphicTransform$: Observable<TransformData>
  redraw: () => void
}) {
  const frame: GridCanvasFrame = {
    size: { width: 0, height: 0 },
    seriesMatrices: [],
    clipSize: { width: 0, height: 0 },
    graphicMatrix: new DOMMatrix()
  }
  let graphicMatrixFrom = new DOMMatrix()
  let graphicMatrixTo = new DOMMatrix()
  let graphicTimer: d3.Timer | null = null
  let hasGraphicMatrix = false

  combineLatest({
    size: size$,
    layout: layout$,
    gridContainerPosition: gridContainerPosition$,
    gridAxesTransform: gridAxesTransform$,
    gridAxesSize: gridAxesSize$,
    gridGraphicTransform: gridGraphicTransform$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0)
  ).subscribe(data => {
    frame.size = data.size
    frame.clipSize = data.gridAxesSize
    const axesMatrix = new DOMMatrix(data.gridAxesTransform.value || 'none')
    frame.seriesMatrices = data.gridContainerPosition.map(container => new DOMMatrix()
      .translate(data.layout.left, data.layout.top)
      .translate(container.translate[0], container.translate[1])
      .scale(container.scale[0], container.scale[1])
      .multiply(axesMatrix))

    const nextGraphicMatrix = new DOMMatrix(data.gridGraphicTransform.value || 'none')
    graphicTimer?.stop()
    graphicMatrixFrom = frame.graphicMatrix
    graphicMatrixTo = nextGraphicMatrix
    // 第一次繪製直接套用（不從單位矩陣補間）
    if (!hasGraphicMatrix) {
      hasGraphicMatrix = true
      frame.graphicMatrix = nextGraphicMatrix
      redraw()
      return
    }
    if (graphicMatrixFrom.toString() === graphicMatrixTo.toString()) {
      redraw()
      return
    }
    graphicTimer = d3.timer(elapsed => {
      const t = d3.easeCubic(Math.min(1, elapsed / GRAPHIC_TRANSFORM_DURATION))
      frame.graphicMatrix = interpolateMatrix(graphicMatrixFrom, graphicMatrixTo, t)
      redraw()
      if (t >= 1) {
        graphicTimer?.stop()
        graphicTimer = null
      }
    })
  })

  return {
    frame,
    stop: () => {
      graphicTimer?.stop()
    }
  }
}

/**
 * highlight 狀態：套用時立即改變透明度，清除時以 200ms（d3 transition 預設的 easeCubic）淡回 1
 */
export function observeGridCanvasHighlight ({ destroy$, gridHighlight$, styles$, redraw }: {
  destroy$: Subject<void>
  gridHighlight$: Observable<ComputedDatumGrid[]>
  styles$: Observable<GraphicStyles>
  redraw: () => void
}) {
  let highlightIds = new Set<string>()
  let unhighlightedOpacity = 1
  let highlightFade = 1 // 清除 highlight 時，未 highlight 的圖形從 unhighlightedOpacity 淡回 1 的進度
  let fadingFromIds = new Set<string>()
  let highlightTimer: d3.Timer | null = null

  combineLatest({
    highlight: gridHighlight$.pipe(map(data => data.map(d => d.id))),
    styles: styles$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0)
  ).subscribe(data => {
    highlightTimer?.stop()
    unhighlightedOpacity = data.styles.unhighlightedOpacity
    if (data.highlight.length) {
      highlightIds = new Set(data.highlight)
      highlightFade = 1
      redraw()
      return
    }
    // 清除 highlight：以 200ms 淡回
    fadingFromIds = highlightIds
    highlightIds = new Set()
    highlightFade = 0
    highlightTimer = d3.timer(elapsed => {
      const progress = Math.min(1, elapsed / HIGHLIGHT_CLEAR_DURATION)
      highlightFade = d3.easeCubic(progress)
      redraw()
      if (progress >= 1) {
        highlightTimer?.stop()
        highlightTimer = null
        fadingFromIds = new Set()
      }
    })
  })

  return {
    getOpacity: (id: string) => {
      if (highlightIds.size) {
        return highlightIds.has(id) ? 1 : unhighlightedOpacity
      }
      if (highlightFade < 1 && fadingFromIds.size && !fadingFromIds.has(id)) {
        return unhighlightedOpacity + (1 - unhighlightedOpacity) * highlightFade
      }
      return 1
    },
    // 所有圖形的透明度是否相同（皆為 1）
    isOpacityUniform: () => !highlightIds.size && (highlightFade >= 1 || !fadingFromIds.size),
    stop: () => {
      highlightTimer?.stop()
    }
  }
}

// 相對於 canvas（圖表）左上角的滑鼠座標（CSS 像素）
export interface CanvasPoint {
  offsetX: number
  offsetY: number
}

/**
 * 將滑鼠位置轉換到圖形群組座標；不在裁切範圍內時回傳 null
 */
export function toGraphicPoint (event: CanvasPoint, frame: GridCanvasFrame, seriesIndex: number): DOMPoint | null {
  const seriesMatrix = frame.seriesMatrices[seriesIndex] ?? frame.seriesMatrices[0]
  if (!seriesMatrix) return null
  const axesPoint = new DOMPoint(event.offsetX, event.offsetY).matrixTransform(seriesMatrix.inverse())
  if (axesPoint.x < 0 || axesPoint.y < 0 || axesPoint.x > frame.clipSize.width || axesPoint.y > frame.clipSize.height) {
    return null
  }
  return axesPoint.matrixTransform(frame.graphicMatrix.inverse())
}

/**
 * 以命中判斷綁定滑鼠事件（由 core 統一分派，多個 canvas layer 不互相遮擋），發出與 SVG 版相同的 mouseover / mousemove / mouseout / click
 */
export function bindGridCanvasEvents<T> ({ canvas, pluginName, layerName, eventTrigger$, hitTest, getKey, getDatum }: {
  canvas: HTMLCanvasElement
  pluginName: string
  layerName: string
  eventTrigger$: Subject<EventData<'grid'>>
  hitTest: (point: CanvasPoint) => T | null
  getKey: (item: T) => string
  getDatum: (item: T) => ComputedDatumGrid
}) {
  const events = bindCanvasHoverEvents<T>({
    canvas,
    hitTest: (x, y) => hitTest({ offsetX: x, offsetY: y }),
    isSameTarget: (a, b) => getKey(a) === getKey(b),
    emit: (eventName, item, event) => {
      eventTrigger$.next({
        eventName,
        pluginName,
        layerName,
        target: getDatum(item),
        event
      } as EventData<'grid'>)
    },
    stopPropagation: true // 同 SVG 版：命中圖形時不往上傳遞
  })
  return events.destroy
}

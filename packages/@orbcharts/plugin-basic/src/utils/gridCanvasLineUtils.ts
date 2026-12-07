import { createViewportMotion } from './viewportMotion'
import { gridViewportUpdates } from './directPan'
import * as d3 from 'd3'
import { registerCanvasPointerTarget as registerCorePointerTarget } from '@orbcharts/core'
import {
  combineLatest,
  debounceTime,
  takeUntil,
  Observable,
  Subject } from 'rxjs'
import type { Size } from '@orbcharts/core'
import type {
  ContainerPositionScaled,
  Layout,
  TransformData } from '../types'
import { interpolateMatrix } from './canvasTransition'

/**
 * GridPlot 的 Point、Line、Area canvas 版共用的工具
 * - createCanvasAnimator：以單一 d3.timer 驅動多個補間，每個影格只重繪一次
 * - observeGridCanvasTransform：外層變形（layout → series container → axes → graphic），
 *   container 與 graphic 群組的變形補間方式同 SVG 版 gridSelectionsObservable
 * - registerCanvasPointerTarget：canvas 本身不接收滑鼠事件（pointer-events: none，避免遮住下層的 layer），由 core 分派；
 *   改在根 svg 以 capture 監聽，並在同一個根 svg 的 canvas layer 間判斷最上層命中的圖形（模擬 SVG 元素的上下層）
 */


// -- 補間 --

interface AnimatorTween {
  start: number
  delay: number
  duration: number
  ease: (t: number) => number
  step: (t: number) => void
}

export interface CanvasAnimator {
  // 開始補間（同 id 的補間會被中斷並取代，同 d3 transition 的 interrupt）
  animate: (id: string, options: { duration: number, ease?: (t: number) => number, delay?: number, step: (t: number) => void }) => void
  // 停止補間（不會套用最後的值）
  cancel: (id: string) => void
  // 立即重繪
  draw: () => void
  stop: () => void
}

export function createCanvasAnimator (draw: () => void): CanvasAnimator {
  const tweens = new Map<string, AnimatorTween>()
  let timer: d3.Timer | null = null

  const tick = () => {
    const now = d3.now()
    tweens.forEach((tween, id) => {
      const elapsed = now - tween.start - tween.delay
      if (elapsed < 0) {
        return
      }
      const progress = tween.duration > 0 ? Math.min(1, elapsed / tween.duration) : 1
      tween.step(tween.ease(progress))
      if (progress >= 1) {
        tweens.delete(id)
      }
    })
    draw()
    if (!tweens.size && timer) {
      timer.stop()
      timer = null
    }
  }

  return {
    animate: (id, { duration, ease = d3.easeCubic, delay = 0, step }) => {
      if (!duration && !delay) {
        tweens.delete(id)
        step(1)
        return
      }
      tweens.set(id, { start: d3.now(), delay, duration, ease, step })
      if (!timer) {
        timer = d3.timer(tick)
      }
    },
    cancel: (id) => {
      tweens.delete(id)
    },
    draw,
    stop: () => {
      tweens.clear()
      timer?.stop()
      timer = null
    }
  }
}

// -- 外層變形 --

export interface GridCanvasTransform {
  size: Size
  // 裁切範圍（軸的座標，同 SVG 版的 clipPath）
  clipSize: { width: number, height: number }
  // 每個 series 的 layout + container + axes 變形（CSS 像素座標；container 補間中為目前值）
  seriesMatrices: DOMMatrix[]
  // graphic 群組的變形（補間中為目前值）
  graphicMatrix: DOMMatrix
  // graphic 群組變形的目標值（例如 Area 計算面積底線用）
  graphicTransform: TransformData | null
  ready: boolean
}

/**
 * 訂閱外層變形與尺寸，維護目前的變形狀態
 * - series container（translate / scale）：同 SVG 版 series <g> 的 transition（viewportTransitionDuration、easeCubic），
 *   以 series label 對應，新出現的 series 從單位矩陣開始補間
 * - axes（方向）：立即套用
 * - graphic 群組（scale 範圍）：同 SVG 版依 viewportTransitionDuration 補間（第一次從單位矩陣開始，同 SVG 版 style transform 從 none 開始）
 */
export function observeGridCanvasTransform ({ destroy$, animator, size$, layout$, seriesLabels$, gridContainerPosition$, gridAxesTransform$, gridAxesSize$, styles$, gridGraphicTransform$, onChange }: {
  destroy$: Subject<void>
  animator: CanvasAnimator
  size$: Observable<Size>
  layout$: Observable<Layout>
  seriesLabels$: Observable<string[]>
  gridContainerPosition$: Observable<ContainerPositionScaled[]>
  gridAxesTransform$: Observable<TransformData>
  gridAxesSize$: Observable<{ width: number, height: number }>
  styles$: Observable<{ viewportTransitionDuration: number }>
  gridGraphicTransform$: Observable<TransformData>
  onChange?: () => void
}): GridCanvasTransform {
  const viewport = createViewportMotion()
  const state: GridCanvasTransform = {
    size: { width: 0, height: 0 },
    clipSize: { width: 0, height: 0 },
    seriesMatrices: [],
    graphicMatrix: new DOMMatrix(),
    graphicTransform: null,
    ready: false
  }

  // series label → 目前的 container 變形
  let containerMatrixMap = new Map<string, DOMMatrix>()
  let containerMatrices: DOMMatrix[] = []
  let outerMatrix = new DOMMatrix() // layout translate
  let axesMatrix = new DOMMatrix()

  const updateSeriesMatrices = () => {
    state.seriesMatrices = containerMatrices.map(containerMatrix => outerMatrix
      .multiply(containerMatrix)
      .multiply(axesMatrix))
  }

  combineLatest({
    size: size$,
    layout: layout$,
    seriesLabels: seriesLabels$,
    gridContainerPosition: gridContainerPosition$,
    gridAxesTransform: gridAxesTransform$,
    gridAxesSize: gridAxesSize$,
    styles: styles$,
    gridGraphicTransform: gridGraphicTransform$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0)
  ).subscribe(data => {
    state.size = data.size
    state.clipSize = data.gridAxesSize
    outerMatrix = new DOMMatrix().translate(data.layout.left, data.layout.top)
    axesMatrix = new DOMMatrix(data.gridAxesTransform.value || 'none')

    // series container：從目前值補間到目標值
    const fromMatrices = data.seriesLabels.map(label => containerMatrixMap.get(label) ?? new DOMMatrix())
    const toMatrices = data.seriesLabels.map((label, i) => {
      const position = data.gridContainerPosition[i] ?? data.gridContainerPosition[0]
      return position
        ? new DOMMatrix().translate(position.translate[0], position.translate[1]).scale(position.scale[0], position.scale[1])
        : new DOMMatrix()
    })
    const setContainers = (matrices: DOMMatrix[]) => {
      containerMatrices = matrices
      containerMatrixMap = new Map(data.seriesLabels.map((label, i) => [label, matrices[i]]))
      updateSeriesMatrices()
    }
    setContainers(fromMatrices)
    const isContainerChanged = fromMatrices.some((m, i) => m.toString() !== toMatrices[i].toString())
    if (isContainerChanged) {
      animator.animate('container', {
        duration: data.styles.viewportTransitionDuration,
        step: t => setContainers(fromMatrices.map((m, i) => interpolateMatrix(m, toMatrices[i], t)))
      })
    } else {
      animator.cancel('container')
    }

    // graphic 群組：依 viewportTransitionDuration 補間
    state.graphicTransform = data.gridGraphicTransform
    const graphicFrom = state.graphicMatrix
    const graphicTo = new DOMMatrix(data.gridGraphicTransform.value || 'none')
    if (gridViewportUpdates.has(data.gridGraphicTransform)) {
      const duration = data.styles.viewportTransitionDuration
      viewport.target(data.gridGraphicTransform, duration, d3.now())
      const done = viewport.sample(d3.now())
      state.graphicMatrix = viewport.matrix
      if (!done) animator.animate('graphic', { duration, step: () => { viewport.sample(d3.now()) } })
      else animator.cancel('graphic')
    } else if (graphicFrom.toString() !== graphicTo.toString()) {
      animator.animate('graphic', {
        duration: data.styles.viewportTransitionDuration,
        step: t => { state.graphicMatrix = interpolateMatrix(graphicFrom, graphicTo, t) }
      })
    }

    state.ready = true
    onChange?.()
    animator.draw()
  })

  return state
}

/**
 * 將「已在指定變形下建立的路徑」以非縮放的線寬描邊（同 SVG 的 vector-effect: non-scaling-stroke）
 * canvas 的路徑在建立時即套用當下的變形，因此描邊前切回只含 devicePixelRatio 的變形即可
 */
export function strokeNonScaling (ctx: CanvasRenderingContext2D, lineWidth: number) {
  const dpr = window.devicePixelRatio || 1
  ctx.save()
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.lineWidth = lineWidth
  ctx.stroke()
  ctx.restore()
}

/**
 * 計算路徑在 y 方向的範圍（含曲線的極值），用於模擬 SVG objectBoundingBox 的漸層
 * 以 d3-shape 的 context 介面記錄路徑
 */
export function createYExtentContext () {
  let minY = Infinity
  let maxY = -Infinity
  let lastX = 0
  let lastY = 0
  let startX = 0
  let startY = 0
  const addY = (y: number) => {
    if (y < minY) minY = y
    if (y > maxY) maxY = y
  }
  // 三次貝茲曲線在 y 方向的極值
  const addCubic = (y0: number, y1: number, y2: number, y3: number) => {
    addY(y3)
    const a = -y0 + 3 * y1 - 3 * y2 + y3
    const b = 2 * (y0 - 2 * y1 + y2)
    const c = y1 - y0
    const roots: number[] = []
    if (Math.abs(a) < 1e-12) {
      if (Math.abs(b) > 1e-12) roots.push(-c / b)
    } else {
      const disc = b * b - 4 * a * c
      if (disc >= 0) {
        const sqrt = Math.sqrt(disc)
        roots.push((-b + sqrt) / (2 * a), (-b - sqrt) / (2 * a))
      }
    }
    roots.forEach(t => {
      if (t > 0 && t < 1) {
        const mt = 1 - t
        addY(mt * mt * mt * y0 + 3 * mt * mt * t * y1 + 3 * mt * t * t * y2 + t * t * t * y3)
      }
    })
  }
  const context = {
    moveTo: (x: number, y: number) => { lastX = startX = x; lastY = startY = y; addY(y) },
    lineTo: (x: number, y: number) => { lastX = x; lastY = y; addY(y) },
    bezierCurveTo: (x1: number, y1: number, x2: number, y2: number, x: number, y: number) => {
      addCubic(lastY, y1, y2, y)
      lastX = x
      lastY = y
    },
    quadraticCurveTo: (x1: number, y1: number, x: number, y: number) => {
      // 轉為三次貝茲
      addCubic(lastY, lastY + 2 / 3 * (y1 - lastY), y + 2 / 3 * (y1 - y), y)
      lastX = x
      lastY = y
    },
    closePath: () => { lastX = startX; lastY = startY },
    arc: (x: number, y: number, r: number) => { addY(y - r); addY(y + r) },
    rect: (x: number, y: number, w: number, h: number) => { addY(y); addY(y + h) },
    arcTo: (x1: number, y1: number, x2: number, y2: number) => { addY(y1); addY(y2) }
  }
  return {
    context: context as unknown as CanvasRenderingContext2D,
    getExtent: (): [number, number] | null => minY <= maxY ? [minY, maxY] : null
  }
}

// -- 滑鼠事件 --

export type CanvasPointerEventName = 'mousemove' | 'click' | 'leave'

interface PointerTarget {
  canvas: HTMLCanvasElement
  // 傳入相對於 canvas（圖表）左上角的座標（CSS 像素），回傳命中的目標（null 為未命中）
  hitTest: (x: number, y: number) => unknown | null
  // 命中最上層時傳入 hit；未命中（或被上層的 layer 擋住）時 hit 為 null
  onEvent: (eventName: CanvasPointerEventName, hit: unknown | null, event: MouseEvent) => void
}

/**
 * 登記 canvas layer 的滑鼠命中判斷（由 core 的 registerCanvasPointerTarget 在根 svg 統一分派）；回傳取消登記的函式
 */
export function registerCanvasPointerTarget (target: PointerTarget): () => void {
  return registerCorePointerTarget<unknown>(target.canvas, {
    hitTest: target.hitTest,
    onPointerEvent: ({ type, hit, event }) => {
      if (type === 'mousemove' || type === 'click') {
        target.onEvent(type, hit, event)
      } else if (type === 'mouseleave') {
        target.onEvent('leave', null, event)
      }
    }
  })
}

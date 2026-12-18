import { POINT_RADIUS_INCREASE, highlightStrokeWidth, dimOpacity } from '../../../../shared/highlight'
import { createHighlightMotion } from '../../../../shared/highlightMotion'
import type { HighlightSelection } from '../types/PluginParams'
import { createViewportMotion } from '../utils/viewportMotion'
import * as d3 from 'd3'
import { getD3TransitionEase } from '../utils/d3Utils'
import { bindCanvasHoverEvents } from '../utils/canvasHoverEvents'
import {
  combineLatest,
  map,
  debounceTime,
  takeUntil,
  Observable,
  Subject } from 'rxjs'
import type { EventData, Size, Theme, ColorType } from '@orbcharts/core'
import { prepareCanvasContext } from '@orbcharts/core'
import type { ComputedDatumMultivariate, ContainerPositionScaled, GraphicStyles, Layout, TransformData } from '../types'
import { getDatumColor } from '../utils/orbchartsUtils'
import { interpolateMatrix } from '../utils/canvasTransition'

/**
 * ScatterPlot 圓點（Point、Bubble）的 canvas 版本：幾何、顏色與動畫規則皆與 SVG 版相同
 *
 * SVG 版的結構：layer <g>（translate layout）→ series <g>（container 的 translate + scale，viewportTransitionDuration）
 *   → axes <g>（clip-path：0, 0, layout.width, layout.height）→ graphic <g>（style transform，viewportTransitionDuration）
 *   → 每個點 <g translate(axisX, axisY)> → <circle r scale(reverseScale)>（vector-effect: non-scaling-stroke）
 *
 * 透明度有兩個來源，同 SVG 版：
 * - attr opacity（資料 join）：進場從 0 開始，延遲 i × (transitionDuration / 進場數量) 後以 2依 viewportTransitionDuration 補間到目標值；
 *   更新時以 transitionDuration 補間到目標值；消失時立即移除。ease 皆為 d3 transition 預設的 easeCubic
 * - style opacity（highlight，優先於 attr）：套用 highlight 時立即設定（命中者為目標值，其餘為 unhighlightedOpacity）；
 *   清除時從目前的透明度依 highlightLeaveDuration 補間回目標值。每次重新繪製資料後都會重新套用一次（同 SVG 版）
 */

// 單一圓點的輸入資料
export interface ScatterCircleDatum<T extends ComputedDatumMultivariate & { axisX: number, axisY: number }> {
  datum: T
  r: number // 半徑（螢幕像素，套用 reverseScale 前）
  opacity: number // 目標透明度
}

export interface ScatterCircleParams {
  fillColorType: ColorType
  strokeColorType: ColorType
  strokeWidth: number
}

interface BaseScatterCircleCanvasContext<T extends ComputedDatumMultivariate & { axisX: number, axisY: number }> {
  canvas: HTMLCanvasElement
  animateRadius?: boolean
  pluginName: string
  layerName: string
  size$: Observable<Size>
  layout$: Observable<Layout>
  seriesLabels$: Observable<string[]>
  containerPosition$: Observable<ContainerPositionScaled[]>
  graphicTransform$: Observable<TransformData>
  graphicReverseScale$: Observable<[number, number][]>
  circleData$: Observable<ScatterCircleDatum<T>[][]>
  params$: Observable<ScatterCircleParams>
  theme$: Observable<Theme>
  styles$: Observable<GraphicStyles>
  highlightState$: Observable<HighlightSelection>
  eventTrigger$: Subject<EventData>
}

// 補間中的數值（start 為排程時間，同 d3 transition 的 delay 起算點）
interface Tween {
  ease?: (t: number) => number
  from: number
  to: number
  start: number
  delay: number
  duration: number
}

interface CircleState<T> {
  id: string
  categoryIndex: number
  index: number // 在所屬 category 中的繪製順序
  datum: T
  axisX: number
  axisY: number
  r: number
  radiusTween: Tween | null
  targetOpacity: number
  fill: string
  stroke: string
  attrOpacity: number
  attrTween: Tween | null
  styleOpacity: number | null // null：未設定 style（使用 attr opacity）
  styleTween: Tween | null
}

// 同 d3 transition 預設值
const DEFAULT_EASE = d3.easeCubic




// 補間矩陣（從目前狀態補間到目標，同 d3 transition 的 interrupt 後接續）
interface MatrixTween {
  from: DOMMatrix
  to: DOMMatrix
  current: DOMMatrix
  start: number
  duration: number
}

const tweenValue = (tween: Tween, now: number) => {
  const progress = tween.duration > 0 ? (now - tween.start - tween.delay) / tween.duration : (now >= tween.start + tween.delay ? 1 : 0)
  if (progress <= 0) return { value: tween.from, done: false }
  if (progress >= 1) return { value: tween.to, done: true }
  return { value: tween.from + (tween.to - tween.from) * (tween.ease ?? DEFAULT_EASE)(progress), done: false }
}

const isColorVisible = (color: string) => !!color && color !== 'none' && color !== 'transparent'

export function createBaseScatterCircleCanvas<T extends ComputedDatumMultivariate & { axisX: number, axisY: number }> ({
  canvas,
  animateRadius = false,
  pluginName,
  layerName,
  size$,
  layout$,
  seriesLabels$,
  containerPosition$,
  graphicTransform$,
  graphicReverseScale$,
  circleData$,
  params$,
  theme$,
  styles$,
  highlightState$,
  eventTrigger$
}: BaseScatterCircleCanvasContext<T>) {
  const destroy$ = new Subject<void>()

  // -- 狀態 --

  let size: Size = { width: 0, height: 0 }
  let layout: Layout | null = null
  let containerTweens: MatrixTween[] = [] // 每個 category 的 container 變形
  const viewport = createViewportMotion()
  let hasViewport = false
  let reverseScale: [number, number][] = []
  let strokeWidth = 0
  let categories: CircleState<T>[][] = []
  let stateMap = new Map<string, CircleState<T>>()
  let quadtrees: d3.Quadtree<CircleState<T>>[] = []
  let maxRadius: number[] = [] // 每個 category 的最大半徑（命中判斷搜尋範圍用）
  let timer: d3.Timer | null = null

  // -- 動畫推進 --

  const tickMatrix = (tween: MatrixTween, now: number) => {
    if (tween.current === tween.to) return true
    const progress = tween.duration > 0 ? (now - tween.start) / tween.duration : 1
    if (progress >= 1) {
      tween.current = tween.to
      return true
    }
    tween.current = interpolateMatrix(tween.from, tween.to, DEFAULT_EASE(Math.max(0, progress)))
    return false
  }

  // 推進所有補間到 now，回傳是否全部完成
  const tick = (now: number) => {
    let done = true
    for (const tween of containerTweens) {
      if (!tickMatrix(tween, now)) done = false
    }
    if (hasViewport && !viewport.sample(now)) done = false
    for (const list of categories) {
      for (const s of list) {
        if (s.radiusTween) {
          const radius = tweenValue(s.radiusTween, now)
          s.r = radius.value
          if (radius.done) s.radiusTween = null
          else done = false
        }
        if (s.attrTween) {
          const r = tweenValue(s.attrTween, now)
          s.attrOpacity = r.value
          if (r.done) s.attrTween = null
          else done = false
        }
        if (s.styleTween) {
          const r = tweenValue(s.styleTween, now)
          s.styleOpacity = r.value
          if (r.done) s.styleTween = null
          else done = false
        }
      }
    }
    return done
  }

  const requestAnimation = () => {
    if (timer) return
    timer = d3.timer(() => {
      const done = tick(d3.now())
      draw()
      if (done) {
        timer?.stop()
        timer = null
      }
    })
  }

  // -- 變形 --

  // category 的「軸座標」變形（CSS 像素）：layer translate → container
  const getAxesMatrix = (categoryIndex: number) => {
    const container = containerTweens[categoryIndex] ?? containerTweens[0]
    if (!layout || !container) return null
    return new DOMMatrix().translate(layout.left, layout.top).multiply(container.current)
  }

  // -- 繪製 --

  const draw = () => {
    const ctx = prepareCanvasContext(canvas, size)
    if (!ctx || !layout || !hasViewport) return
    const dpr = window.devicePixelRatio || 1

    categories.forEach((list, categoryIndex) => {
      if (!list.length) return
      const axesMatrix = getAxesMatrix(categoryIndex)
      if (!axesMatrix) return
      const deviceAxes = new DOMMatrix().scale(dpr, dpr).multiply(axesMatrix)
      const m = deviceAxes.multiply(viewport.matrix)
      const rs = reverseScale[categoryIndex] ?? reverseScale[0] ?? [1, 1]
      // 每個點的半徑在裝置座標的縮放（circle 的 scale(reverseScale) × 外層所有縮放）
      const radiusScaleX = animateRadius ? dpr : Math.abs(rs[0] * m.a)
      const radiusScaleY = animateRadius ? dpr : Math.abs(rs[1] * m.d)

      // 裁切範圍（裝置座標；變形只有 translate + scale，所以仍是矩形）
      const p0 = new DOMPoint(0, 0).matrixTransform(deviceAxes)
      const p1 = new DOMPoint(layout!.width, layout!.height).matrixTransform(deviceAxes)
      const clipX0 = Math.min(p0.x, p1.x)
      const clipX1 = Math.max(p0.x, p1.x)
      const clipY0 = Math.min(p0.y, p1.y)
      const clipY1 = Math.max(p0.y, p1.y)

      ctx.save()
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.beginPath()
      ctx.rect(clipX0, clipY0, clipX1 - clipX0, clipY1 - clipY0)
      ctx.clip()

      // 連續且「不透明、無外框」的同色圓點合併成一個 path 填色（結果與逐一繪製相同）；
      // 半透明或有外框時逐一繪製，以維持與 SVG 相同的重疊效果
      let batchColor: string | null = null
      const flush = () => {
        if (batchColor !== null) {
          ctx.globalAlpha = 1
          ctx.fillStyle = batchColor
          ctx.fill()
          batchColor = null
        }
      }

      for (const s of list) {
        const opacity = s.styleOpacity ?? s.attrOpacity
        if (!(opacity > 0) || !(s.r > 0)) continue
        const emphasis = pointMotion.getEmphasis(s.id)
        const radius = s.r + POINT_RADIUS_INCREASE * emphasis
        const lineWidth = highlightStrokeWidth(strokeWidth, emphasis) * dpr
        const rx = radius * radiusScaleX
        const ry = radius * radiusScaleY
        const cx = m.a * s.axisX + m.c * s.axisY + m.e
        const cy = m.b * s.axisX + m.d * s.axisY + m.f
        const pad = lineWidth / 2
        // 在裁切範圍外的點略過
        if (cx + rx + pad < clipX0 || cx - rx - pad > clipX1 || cy + ry + pad < clipY0 || cy - ry - pad > clipY1) continue

        const hasFill = isColorVisible(s.fill)
        const hasStroke = lineWidth > 0 && isColorVisible(s.stroke)
        if (!hasFill && !hasStroke) continue

        if (opacity >= 1 && !hasStroke) {
          if (batchColor !== s.fill) {
            flush()
            batchColor = s.fill
            ctx.beginPath()
          }
          ctx.moveTo(cx + rx, cy)
          ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
          continue
        }

        flush()
        const alpha = Math.min(1, opacity)
        ctx.globalAlpha = alpha
        if (hasFill) {
          // SVG 的 opacity 是整個 circle（填色 + 外框）合成後才套用；半透明且有外框時，
          // 填色只畫到外框內緣，避免外框內半部與填色重疊而顏色變深
          const inset = hasStroke && alpha < 1 ? pad : 0
          const fillRx = rx - inset
          const fillRy = ry - inset
          if (fillRx > 0 && fillRy > 0) {
            ctx.beginPath()
            ctx.ellipse(cx, cy, fillRx, fillRy, 0, 0, Math.PI * 2)
            ctx.fillStyle = s.fill
            ctx.fill()
          }
        }
        if (hasStroke) {
          ctx.beginPath()
          ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
          ctx.lineWidth = lineWidth
          ctx.strokeStyle = s.stroke
          ctx.stroke()
        }
      }
      flush()
      ctx.restore()
    })
  }

  // -- 資料改變：同 SVG 版的 data join --

  const rendered$ = new Subject<void>()

  combineLatest({
    // 同 SVG 版：graphic 群組（graphicGSelection$）在變形改變時也會觸發重新繪製資料與套用 highlight
    graphicTransform: graphicTransform$.pipe(debounceTime(0)),
    circleData: circleData$,
    params: params$,
    graphicReverseScale: graphicReverseScale$,
    styles: styles$,
    theme: theme$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0)
  ).subscribe(data => {
    const now = d3.now()
    reverseScale = data.graphicReverseScale
    strokeWidth = data.params.strokeWidth

    const nextMap = new Map<string, CircleState<T>>()
    maxRadius = []
    categories = data.circleData.map((list, categoryIndex) => {
      // 同 SVG 版：每個進場點的延遲 = 索引 × (transitionDuration / 該 category 的進場數量)
      const enterCount = list.reduce((count, d) => stateMap.has(d.datum.id) ? count : count + 1, 0)
      const enterDuration = data.styles.transitionDuration / enterCount
      let max = 0
      const states = list.map((d, index) => {
        const id = d.datum.id
        const previous = stateMap.get(id)
        const fill = getDatumColor({ datum: d.datum, colorType: data.params.fillColorType, theme: data.theme })
        const stroke = getDatumColor({ datum: d.datum, colorType: data.params.strokeColorType, theme: data.theme })
        let state: CircleState<T>
        if (previous && !nextMap.has(id)) {
          // 更新：attr opacity 以 transitionDuration 從目前的值補間到目標值
          state = previous
          state.attrTween = state.attrOpacity === d.opacity && !state.attrTween
            ? null
            : { from: state.attrOpacity, to: d.opacity, start: now, delay: 0, duration: data.styles.transitionDuration }
        } else {
          // 進場：從 0 開始，延遲後以 d3 預設的 2依 viewportTransitionDuration 補間
          state = {
            id,
            categoryIndex,
            index,
            datum: d.datum,
            axisX: 0,
            axisY: 0,
            r: d.r,
            radiusTween: null,
            targetOpacity: d.opacity,
            fill,
            stroke,
            attrOpacity: 0,
            attrTween: { from: 0, to: d.opacity, start: now, delay: index * enterDuration, duration: enterDuration },
            styleOpacity: null,
            styleTween: null
          }
        }
        state.categoryIndex = categoryIndex
        state.index = index
        state.datum = d.datum
        state.axisX = d.datum.axisX
        state.axisY = d.datum.axisY
        if (animateRadius && data.styles.transitionDuration > 0) {
          if ((state.radiusTween?.to ?? state.r) !== d.r) {
            state.radiusTween = { from: state.r, to: d.r, start: now, delay: 0,
              duration: data.styles.transitionDuration, ease: getD3TransitionEase(data.styles.transitionEase) }
          }
        } else {
          state.radiusTween = null
          state.r = d.r
        }
        max = Math.max(max, state.r, d.r)
        state.targetOpacity = d.opacity
        state.fill = fill
        state.stroke = stroke
        nextMap.set(id, state)
        return state
      })
      maxRadius[categoryIndex] = max
      return states
    })
    // 不在新資料中的點立即移除（同 SVG 版 exit().remove()）
    stateMap = nextMap

    // 命中判斷用的索引（以 graphic 群組座標建立；位置不會補間）
    quadtrees = categories.map(list => d3.quadtree<CircleState<T>>()
      .x(d => d.axisX)
      .y(d => d.axisY)
      .addAll(list))

    tick(now)
    draw()
    requestAnimation()
    rendered$.next()
  })

  const pointMotion = createHighlightMotion(requestAnimation)

  // -- highlight：每次繪製資料後、highlight 或 styles 改變時套用（同 SVG 版） --

  combineLatest({
    rendered: rendered$,
    highlight: highlightState$,
    styles: styles$
  }).pipe(
    takeUntil(destroy$)
  ).subscribe(data => {
    const now = d3.now()
    const { ids, directId } = data.highlight
    if (layerName === 'Point') pointMotion.update(directId == null ? [] : [directId], data.styles, ids.size > 0)
    const duration = ids.size ? data.styles.highlightEnterDuration : data.styles.highlightLeaveDuration
    for (const list of categories) {
      for (const s of list) {
        const target = !ids.size || ids.has(s.id) ? s.targetOpacity : dimOpacity(s.targetOpacity, data.styles.unhighlightedOpacity)
        const current = s.styleOpacity ?? s.attrOpacity
        s.styleTween = duration && current !== target ? { from: current, to: target, start: now, delay: 0, duration } : null
        if (!ids.size && s.styleOpacity === null) { s.styleTween = null; continue }
        if (s.styleTween || s.styleOpacity !== null || ids.size) s.styleOpacity = s.styleTween ? current : target
      }
    }
    requestAnimation()
  })

  // -- 外層變形與尺寸 --

  const setMatrixTarget = (tween: MatrixTween | undefined, to: DOMMatrix, duration: number, now: number): MatrixTween => {
    const current = tween?.current ?? to
    if (current.toString() === to.toString()) {
      return { from: current, to, current: to, start: now, duration }
    }
    return { from: current, to, current, start: now, duration }
  }

  combineLatest({
    size: size$,
    layout: layout$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0)
  ).subscribe(data => {
    size = data.size
    layout = data.layout
    draw()
  })

  // 同 SVG 版：series 群組重新 join（seriesLabels 改變）或 container 位置改變時，都會重新開始 transition
  combineLatest({
    seriesLabels: seriesLabels$,
    styles: styles$,
    containerPosition: containerPosition$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0)
  ).subscribe(({ containerPosition, styles }) => {
    const now = d3.now()
    containerTweens = containerPosition.map((container, i) => setMatrixTarget(
      containerTweens[i],
      new DOMMatrix()
        .translate(container.translate[0], container.translate[1])
        .scale(container.scale[0], container.scale[1]),
      styles.viewportTransitionDuration,
      now
    ))
    requestAnimation()
  })

  combineLatest({ graphicTransform: graphicTransform$, styles: styles$ }).pipe(
    takeUntil(destroy$),
    debounceTime(0)
  ).subscribe(({ graphicTransform, styles }) => {
    hasViewport = true
    viewport.target(graphicTransform, styles.viewportTransitionDuration, d3.now())
    viewport.sample(d3.now())
    requestAnimation()
  })

  // -- 事件：以座標判斷命中的圓點（後畫的在上層） --

  // 座標由 core 以 clientX/Y 換算（不使用可能被取整數的 offsetX/Y，邊緣的命中判斷才會與 SVG 一致）
  const hitTest = (mouseX: number, mouseY: number): CircleState<T> | null => {
    if (!layout || !hasViewport) return null
    const pad = strokeWidth / 2
    for (let categoryIndex = categories.length - 1; categoryIndex >= 0; categoryIndex--) {
      const list = categories[categoryIndex]
      const tree = quadtrees[categoryIndex]
      if (!list.length || !tree) continue
      const axesMatrix = getAxesMatrix(categoryIndex)
      if (!axesMatrix) continue
      // 先確認在裁切範圍內
      const axesPoint = new DOMPoint(mouseX, mouseY).matrixTransform(axesMatrix.inverse())
      if (axesPoint.x < 0 || axesPoint.y < 0 || axesPoint.x > layout.width || axesPoint.y > layout.height) continue

      const m = axesMatrix.multiply(viewport.matrix)
      const rs = reverseScale[categoryIndex] ?? reverseScale[0] ?? [1, 1]
      const radiusScaleX = animateRadius ? 1 : Math.abs(rs[0] * m.a)
      const radiusScaleY = animateRadius ? 1 : Math.abs(rs[1] * m.d)
      const point = new DOMPoint(mouseX, mouseY).matrixTransform(m.inverse())
      // 搜尋範圍（graphic 群組座標）
      const rangeX = ((maxRadius[categoryIndex] ?? 0) * radiusScaleX + pad) / Math.abs(m.a || 1)
      const rangeY = ((maxRadius[categoryIndex] ?? 0) * radiusScaleY + pad) / Math.abs(m.d || 1)
      const x0 = point.x - rangeX
      const x1 = point.x + rangeX
      const y0 = point.y - rangeY
      const y1 = point.y + rangeY

      let hit: CircleState<T> | null = null
      tree.visit((node, nx0, ny0, nx1, ny1) => {
        if (!node.length) {
          let leaf: d3.QuadtreeLeaf<CircleState<T>> | undefined = node as d3.QuadtreeLeaf<CircleState<T>>
          while (leaf) {
            const s = leaf.data
            if (!hit || s.index > hit.index) {
              const hasFill = isColorVisible(s.fill)
              const hasStroke = strokeWidth > 0 && isColorVisible(s.stroke)
              const rx = s.r * radiusScaleX
              const ry = s.r * radiusScaleY
              // 以螢幕座標判斷
              const cx = m.a * s.axisX + m.c * s.axisY + m.e
              const cy = m.b * s.axisX + m.d * s.axisY + m.f
              const dx = mouseX - cx
              const dy = mouseY - cy
              const outerX = rx + (hasStroke ? pad : 0)
              const outerY = ry + (hasStroke ? pad : 0)
              const inOuter = outerX > 0 && outerY > 0 && (dx * dx) / (outerX * outerX) + (dy * dy) / (outerY * outerY) <= 1
              let isHit = inOuter && hasFill
              if (inOuter && !hasFill && hasStroke) {
                // 沒有填色時只有外框可命中
                const innerX = rx - pad
                const innerY = ry - pad
                isHit = innerX <= 0 || innerY <= 0 || (dx * dx) / (innerX * innerX) + (dy * dy) / (innerY * innerY) >= 1
              }
              if (isHit) hit = s
            }
            leaf = leaf.next
          }
        }
        return nx0 > x1 || ny0 > y1 || nx1 < x0 || ny1 < y0
      })
      if (hit) return hit
    }
    return null
  }

  // 滑鼠事件由 core 統一分派（canvas 不直接接收，多個 canvas layer 不互相遮擋）
  // 同 SVG 版：不呼叫 stopPropagation（SVG 版的 circle 事件也會冒泡到根 svg）
  const events = bindCanvasHoverEvents<CircleState<T>>({
    canvas,
    hitTest,
    isSameTarget: (a, b) => a.id === b.id,
    emit: (eventName, s, event) => {
      eventTrigger$.next({
        eventName,
        pluginName,
        layerName,
        target: s.datum,
        event
      } as EventData)
    }
  })

  return () => {
    destroy$.next()
    pointMotion.stop()
    rendered$.complete()
    timer?.stop()
    timer = null
    events.destroy()
  }
}

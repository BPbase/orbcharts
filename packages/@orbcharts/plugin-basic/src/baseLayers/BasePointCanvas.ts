import type { HighlightSelection } from '../types/PluginParams'
import { highlightStrokeWidth, POINT_RADIUS_INCREASE } from '../../../../shared/highlight'
import * as d3 from 'd3'
import {
  combineLatest,
  map,
  debounceTime,
  takeUntil,
  distinctUntilChanged,
  Observable,
  Subject } from 'rxjs'
import type { EventData, Size, Theme } from '@orbcharts/core'
import { prepareCanvasContext } from '@orbcharts/core'
import type {
  ComputedDatumGrid,
  ComputedData,
  ContainerPositionScaled,
  Layout,
  TransformData,
  GraphicStyles } from '../types'
import type { ComputedAxesDataGrid, ComputedLayoutDatumGrid } from '../plugins/GridPlot/types'
import type { BasePointParams } from './BasePoint'
import { getDatumColor } from '../utils/orbchartsUtils'
import {
  createCanvasAnimator,
  observeGridCanvasTransform,
  registerCanvasPointerTarget,
  strokeNonScaling } from '../utils/gridCanvasLineUtils'

/**
 * 點的 canvas 版本：幾何、顏色與動畫規則皆與 SVG 版（BasePoint）相同
 * - 位置、半徑、顏色、線寬立即套用（SVG 版沒有位置補間）
 * - 圓形以 gridGraphicReverseScale 抵銷圖形群組的縮放；描邊不隨變形縮放（vector-effect: non-scaling-stroke）
 * - 透明度：SVG 版每次繪製後都會執行 highlight（style opacity 會蓋過 attr opacity 的進場動畫），因此實際效果為
 *   沒有 highlight 時，所有點從目前透明度依 highlightLeaveDuration 補間到 1（onlyShowHighlighted 時為 0；新出現的點從 0 開始）；
 *   有 highlight 時立即套用（highlight 的點為 1，其他為 unhighlightedOpacity，onlyShowHighlighted 時為 0）
 * - 事件：以座標判斷命中的點，發出與 SVG 版相同的 mouseover / mousemove / mouseout / click（SVG 版不 stopPropagation）
 */
interface BasePointCanvasContext {
  canvas: HTMLCanvasElement
  pluginName: string
  layerName: string
  size$: Observable<Size>
  layout$: Observable<Layout>
  computedData$: Observable<ComputedData<'grid'>>
  visibleComputedAxesData$: Observable<ComputedAxesDataGrid>
  seriesLabels$: Observable<string[]>
  basePointParams$: Observable<BasePointParams>
  styles$: Observable<GraphicStyles>
  theme$: Observable<Theme>
  gridAxesTransform$: Observable<TransformData>
  gridGraphicTransform$: Observable<TransformData>
  gridGraphicReverseScale$: Observable<[number, number][]>
  gridAxesSize$: Observable<{ width: number, height: number }>
  gridHighlightState$: Observable<HighlightSelection>
  gridContainerPosition$: Observable<ContainerPositionScaled[]>
  eventTrigger$: Subject<EventData<'grid'>>
}

interface PointState {
  id: string
  seriesIndex: number
  x: number
  y: number
  fill: string
  stroke: string
  datum: ComputedLayoutDatumGrid
}

// highlight 清除時的補間時間（同 SVG 版）

export function createBasePointCanvas ({
  canvas,
  pluginName,
  layerName,
  size$,
  layout$,
  computedData$,
  visibleComputedAxesData$,
  seriesLabels$,
  basePointParams$,
  styles$,
  theme$,
  gridAxesTransform$,
  gridGraphicTransform$,
  gridGraphicReverseScale$,
  gridAxesSize$,
  gridHighlightState$,
  gridContainerPosition$,
  eventTrigger$
}: BasePointCanvasContext) {
  const destroy$ = new Subject<void>()

  let points: PointState[] = []
  let params: BasePointParams | null = null
  let reverseScales: [number, number][] = []
  // 半徑與既有描邊以同一個進度補間，命中測試仍讀取原始尺寸。
  const emphasis = new Map<string, number>()
  let opacityMap = new Map<string, number>()

  // -- 繪製 --

  const draw = () => {
    if (!transform.ready || !params) return
    const ctx = prepareCanvasContext(canvas, transform.size)
    if (!ctx) return
    const dpr = window.devicePixelRatio || 1
    const pixelMatrix = new DOMMatrix().scale(dpr, dpr)

    let currentSeriesIndex = -1
    let graphicMatrix = new DOMMatrix()
    let scaleX = 1
    let scaleY = 1
    ctx.save()
    for (const point of points) {
      if (point.seriesIndex !== currentSeriesIndex) {
        currentSeriesIndex = point.seriesIndex
        const seriesMatrix = transform.seriesMatrices[point.seriesIndex] ?? transform.seriesMatrices[0]
        if (!seriesMatrix) continue
        ctx.restore()
        ctx.save()
        // 裁切：同 SVG 版的 clipPath，限制在軸的範圍內
        ctx.setTransform(pixelMatrix.multiply(seriesMatrix))
        ctx.beginPath()
        ctx.rect(0, 0, transform.clipSize.width, transform.clipSize.height)
        ctx.clip()
        graphicMatrix = pixelMatrix.multiply(seriesMatrix).multiply(transform.graphicMatrix)
        const reverseScale = reverseScales[point.seriesIndex] ?? reverseScales[0]
        scaleX = reverseScale?.[0] ?? 1
        scaleY = reverseScale?.[1] ?? 1
      }
      const weight = params.radius > 0 ? emphasis.get(point.id) ?? 0 : 0
      const radius = params.radius + POINT_RADIUS_INCREASE * weight
      const strokeWidth = highlightStrokeWidth(params.strokeWidth, weight)
      const opacity = opacityMap.get(point.id) ?? 0
      if (opacity <= 0) continue
      const hasStroke = point.stroke !== 'none' && strokeWidth > 0
      const hasFill = point.fill !== 'none'
      if (!hasStroke && !hasFill) continue

      // 圓形：translate(axisX, axisY) scale(reverseScale)，同 SVG 版
      const circleMatrix = graphicMatrix.translate(point.x, point.y).scale(scaleX, scaleY)
      ctx.globalAlpha = opacity
      if (hasFill) {
        let fillRadius = radius
        // 半透明時 SVG 是整個 circle（填色 + 描邊）一起套用透明度，
        // 因此填色避開描邊內側的範圍，避免兩者重疊處顏色較深
        if (opacity < 1 && hasStroke) {
          const screenScale = Math.sqrt(Math.abs(circleMatrix.a * circleMatrix.d - circleMatrix.b * circleMatrix.c)) / dpr
          fillRadius = Math.max(0, radius - (strokeWidth / 2) / (screenScale || 1))
        }
        ctx.setTransform(circleMatrix)
        ctx.beginPath()
        ctx.arc(0, 0, fillRadius, 0, Math.PI * 2)
        ctx.fillStyle = point.fill
        ctx.fill()
      }
      if (hasStroke) {
        ctx.setTransform(circleMatrix)
        ctx.beginPath()
        ctx.arc(0, 0, radius, 0, Math.PI * 2)
        ctx.strokeStyle = point.stroke
        strokeNonScaling(ctx, strokeWidth)
      }
    }
    ctx.restore()
  }

  const animator = createCanvasAnimator(draw)

  const transform = observeGridCanvasTransform({
    styles$,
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

  // 同 SVG 版：每個 series 取對應的 reverse scale
  const graphicReverseScale$ = combineLatest({
    computedData: computedData$,
    gridGraphicReverseScale: gridGraphicReverseScale$
  }).pipe(
    takeUntil(destroy$),
    map(data => data.computedData.map((series, seriesIndex) => data.gridGraphicReverseScale[seriesIndex]))
  )

  // 點的資料
  const points$ = combineLatest({
    visibleComputedAxesData: visibleComputedAxesData$,
    graphicReverseScale: graphicReverseScale$,
    theme: theme$,
    basePointParams: basePointParams$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0),
    map(data => {
      params = data.basePointParams
      reverseScales = data.graphicReverseScale
      const states: PointState[] = []
      data.visibleComputedAxesData.forEach((series, seriesIndex) => {
        series.forEach(d => {
          if (d.value == null) return
          states.push({
            id: d.id,
            seriesIndex,
            x: d.axisX,
            y: d.axisY,
            fill: getDatumColor({ datum: d, colorType: data.basePointParams.fillColorType, theme: data.theme }),
            stroke: getDatumColor({ datum: d, colorType: data.basePointParams.strokeColorType, theme: data.theme }),
            datum: d
          })
        })
      })
      return states
    })
  )

  const onlyShowHighlighted$ = basePointParams$.pipe(
    takeUntil(destroy$),
    map(d => d.onlyShowHighlighted),
    distinctUntilChanged()
  )

  // 同 SVG 版：每次繪製（points$）或 highlight 改變時，重新套用 highlight 透明度
  combineLatest({
    points: points$,
    highlight: gridHighlightState$,
    onlyShowHighlighted: onlyShowHighlighted$,
    styles: styles$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0)
  ).subscribe(data => {
    points = data.points
    // 新出現的點從 0 開始（同 SVG 版進場時 opacity 為 0）；消失的點移除
    const nextOpacityMap = new Map<string, number>()
    points.forEach(point => nextOpacityMap.set(point.id, opacityMap.get(point.id) ?? 0))
    opacityMap = nextOpacityMap

    animator.cancel('highlight')
    const { ids, directId } = data.highlight
    const previous = new Map(emphasis)
    const duration = ids.size ? data.styles.highlightEnterDuration : data.styles.highlightLeaveDuration
    const from = new Map(opacityMap)
    animator.animate('highlight', {
      duration,
      step: t => {
        emphasis.clear()
        for (const [id, opacity] of from) {
          const start = previous.get(id) ?? 0
          const weight = start + ((id === directId ? 1 : 0) - start) * t
          if (weight) emphasis.set(id, weight)
          const target = ids.has(id) ? 1 : data.onlyShowHighlighted ? 0 : ids.size ? data.styles.unhighlightedOpacity : 1
          opacityMap.set(id, opacity + (target - opacity) * t)
        }
      }
    })
    animator.draw()
  })

  // -- 事件：以座標判斷命中的點 --

  const hitTest = (x: number, y: number): PointState | null => {
    if (!transform.ready || !params) return null
    const strokeWidth = params.strokeWidth
    // 由後往前找（後畫的在上層）
    for (let i = points.length - 1; i >= 0; i--) {
      const point = points[i]
      const seriesMatrix = transform.seriesMatrices[point.seriesIndex] ?? transform.seriesMatrices[0]
      if (!seriesMatrix) continue
      // 先確認在裁切範圍內
      const axesPoint = new DOMPoint(x, y).matrixTransform(seriesMatrix.inverse())
      if (axesPoint.x < 0 || axesPoint.y < 0 || axesPoint.x > transform.clipSize.width || axesPoint.y > transform.clipSize.height) continue
      const reverseScale = reverseScales[point.seriesIndex] ?? reverseScales[0]
      const circleMatrix = seriesMatrix
        .multiply(transform.graphicMatrix)
        .translate(point.x, point.y)
        .scale(reverseScale?.[0] ?? 1, reverseScale?.[1] ?? 1)
      const local = new DOMPoint(x, y).matrixTransform(circleMatrix.inverse())
      const distance = Math.hypot(local.x, local.y)
      // 描邊的寬度為螢幕像素，換算回圓形的座標
      const screenScale = Math.sqrt(Math.abs(circleMatrix.a * circleMatrix.d - circleMatrix.b * circleMatrix.c)) || 1
      const hasStroke = point.stroke !== 'none' && strokeWidth > 0
      const hitRadius = params.radius + (hasStroke ? strokeWidth / 2 / screenScale : 0)
      // fill 為 none 時只有描邊可以觸發事件（同 SVG 的 visiblePainted）
      if (point.fill === 'none') {
        if (hasStroke && Math.abs(distance - params.radius) <= strokeWidth / 2 / screenScale) return point
        continue
      }
      if (distance <= hitRadius) {
        return point
      }
    }
    return null
  }

  let hovered: PointState | null = null
  const emit = (eventName: 'mouseover' | 'mousemove' | 'mouseout' | 'click', point: PointState, event: MouseEvent) => {
    eventTrigger$.next({
      eventName,
      pluginName,
      layerName,
      target: point.datum,
      event
    } as EventData<'grid'>)
  }

  const unregisterPointer = registerCanvasPointerTarget({
    canvas,
    hitTest,
    onEvent: (eventName, hit, event) => {
      const point = hit as PointState | null
      if (eventName === 'click') {
        if (point) emit('click', point, event)
        return
      }
      if (hovered && hovered.id !== point?.id) {
        emit('mouseout', hovered, event)
        hovered = null
      }
      if (!point) return
      if (!hovered) {
        hovered = point
        emit('mouseover', point, event)
      }
      emit('mousemove', point, event)
    }
  })

  return () => {
    destroy$.next()
    animator.stop()
    unregisterPointer()
  }
}

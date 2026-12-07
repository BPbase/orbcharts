import * as d3 from 'd3'
import {
  combineLatest,
  map,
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
import type { ComputedAxesDataGrid, ComputedLayoutDatumGrid } from '../plugins/GridPlot/types'
import type { BaseTriangleBarParams } from './BaseTriangleBar'
import { calcBarWidth, makeBarScale, calcDelayGroup, calctransitionItem } from './BaseTriangleBar'
import { getVisibleSeriesLabels } from '../utils/barLayout'
import { getD3TransitionEase } from '../utils/d3Utils'
import { resolveDeprecatedZero } from '../utils/autoTicks'
import { createCanvasTransition } from '../utils/canvasTransition'
import {
  observeGridCanvasFrame,
  observeGridCanvasHighlight,
  toGraphicPoint,
  bindGridCanvasEvents,
  type CanvasPoint } from '../utils/gridCanvasUtils'

/**
 * 三角形長條圖的 canvas 版本：資料計算、幾何與動畫規則皆與 SVG 版（BaseTriangleBar）相同
 * - 三角形路徑：M(-w/2, zeroY) L(0, axisY) (w/2, zeroY)，填色為由下（linearGradientOpacity[0]）到上（[1]）的漸層，外框為 1px（non-scaling-stroke）
 * - 進場：頂點從零點開始；更新：位置立即改變，路徑的數值（半寬、零點、頂點）補間（同 d3 對 path d 字串的數值補間）；消失：立即移除
 * - SVG 版的 data join 沒有 key（依索引對應），canvas 版同樣以「series 位置 + 索引」對應
 * - 依類別索引延遲；圖形群組的變形依 viewportTransitionDuration 補間
 * - highlight：進入與清除高亮的時間由 styles 控制
 * - 事件：以座標判斷命中的三角形，發出與 SVG 版相同的 mouseover / mousemove / mouseout / click
 */
interface BaseTriangleBarCanvasContext {
  canvas: HTMLCanvasElement
  pluginName: string
  layerName: string
  size$: Observable<Size>
  layout$: Observable<Layout>
  computedData$: Observable<ComputedData<'grid'>>
  visibleComputedData$: Observable<ComputedDatumGrid[][]>
  visibleComputedAxesData$: Observable<ComputedAxesDataGrid>
  seriesLabels$: Observable<string[]>
  baseBarsTriangleParams$: Observable<BaseTriangleBarParams>
  styles$: Observable<GraphicStyles>
  gridAxesTransform$: Observable<TransformData>
  gridGraphicTransform$: Observable<TransformData>
  gridAxesSize$: Observable<{ width: number, height: number }>
  gridHighlight$: Observable<ComputedDatumGrid[]>
  gridContainerPosition$: Observable<ContainerPositionScaled[]>
  isSeriesSeprate$: Observable<boolean>
  eventTrigger$: Subject<EventData<'grid'>>
}

// 每個三角形在「圖形群組座標」中的狀態
interface TriangleState {
  key: string
  seriesIndex: number
  translateX: number // series 內的位移（barScale）+ 類別位置（axisX），立即改變
  halfWidth: number
  zeroY: number
  peakY: number
  strokeColor: string
  gradientColor: string
  opacityRange: [number, number]
  datum: ComputedLayoutDatumGrid
}

// 帶透明度的顏色字串（同 SVG stop-color + stop-opacity）
function colorWithOpacity (color: string, opacity: number) {
  const c = d3.color(color)
  if (!c) return color
  c.opacity = c.opacity * opacity
  return c.formatRgb()
}

export function createBaseTriangleBarCanvas ({
  canvas,
  pluginName,
  layerName,
  size$,
  layout$,
  computedData$,
  visibleComputedData$,
  visibleComputedAxesData$,
  seriesLabels$,
  baseBarsTriangleParams$,
  styles$,
  gridAxesTransform$,
  gridGraphicTransform$,
  gridAxesSize$,
  gridHighlight$,
  gridContainerPosition$,
  isSeriesSeprate$,
  eventTrigger$
}: BaseTriangleBarCanvasContext) {
  const destroy$ = new Subject<void>()

  // -- 與 SVG 版相同的衍生資料 --

  const zeroYArr$ = visibleComputedAxesData$.pipe(
    map(data => data.map(d => d[0] ? d[0].axisY - d[0].axisYFromZero : 0))
  )

  const barWidth$ = combineLatest({
    computedData: computedData$,
    visibleComputedData: visibleComputedData$,
    params: baseBarsTriangleParams$,
    gridAxesSize: gridAxesSize$,
    isSeriesSeprate: isSeriesSeprate$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0),
    map(data => {
      const barWidth = resolveDeprecatedZero(data.params.barWidth, `${pluginName}.${layerName}`, 'barWidth')
      if (typeof barWidth === 'number') {
        return barWidth
      }
      return calcBarWidth({
        axisWidth: data.gridAxesSize.width,
        groupAmount: data.computedData[0] ? data.computedData[0].length : 0,
        barAmountOfGroup: data.isSeriesSeprate ? 1 : data.visibleComputedData.length,
        barPadding: data.params.barPadding,
        barGroupPadding: data.params.barGroupPadding
      })
    })
  )

  const categoryAmount$ = visibleComputedData$.pipe(
    map(data => new Set(data.flatMap(d => d.map(_d => _d.category))).size),
    distinctUntilChanged()
  )

  // -- 變形、highlight --

  const redraw = () => transition.redraw()
  const frameState = observeGridCanvasFrame({
    styles$,
    destroy$,
    size$,
    layout$,
    gridContainerPosition$,
    gridAxesTransform$,
    gridAxesSize$,
    gridGraphicTransform$,
    redraw
  })
  const frame = frameState.frame
  const highlight = observeGridCanvasHighlight({
    destroy$,
    gridHighlight$,
    styles$,
    redraw
  })

  // -- 繪製 --

  const draw = (triangles: TriangleState[]) => {
    const ctx = prepareCanvasContext(canvas, frame.size)
    if (!ctx) return
    const dpr = window.devicePixelRatio || 1
    const pixelMatrix = new DOMMatrix().scale(dpr, dpr)

    let clippedSeriesIndex: number | null = null
    for (const tri of triangles) {
      const seriesMatrix = frame.seriesMatrices[tri.seriesIndex] ?? frame.seriesMatrices[0]
      if (!seriesMatrix) continue
      // 裁切：同 SVG 版的 clipPath，限制在軸的範圍內（同一 series 共用一次裁切）
      if (clippedSeriesIndex !== tri.seriesIndex) {
        if (clippedSeriesIndex !== null) {
          ctx.restore()
        }
        ctx.save()
        ctx.setTransform(pixelMatrix.multiply(seriesMatrix))
        ctx.beginPath()
        ctx.rect(0, 0, frame.clipSize.width, frame.clipSize.height)
        ctx.clip()
        clippedSeriesIndex = tri.seriesIndex
      }
      ctx.globalAlpha = highlight.getOpacity(tri.datum.id)

      // 路徑（圖形群組座標，再加上三角形本身的位移）
      ctx.setTransform(pixelMatrix.multiply(seriesMatrix).multiply(frame.graphicMatrix).translate(tri.translateX, 0))
      ctx.beginPath()
      ctx.moveTo(-tri.halfWidth, tri.zeroY)
      ctx.lineTo(0, tri.peakY)
      ctx.lineTo(tri.halfWidth, tri.zeroY)

      // 填色：objectBoundingBox 的垂直漸層，由下（y 較大）到上；高度為 0 時 SVG 不繪製漸層
      const minY = Math.min(tri.zeroY, tri.peakY)
      const maxY = Math.max(tri.zeroY, tri.peakY)
      if (maxY > minY && tri.halfWidth !== 0) {
        const gradient = ctx.createLinearGradient(0, maxY, 0, minY)
        gradient.addColorStop(0, colorWithOpacity(tri.gradientColor, tri.opacityRange[0]))
        gradient.addColorStop(1, colorWithOpacity(tri.gradientColor, tri.opacityRange[1]))
        ctx.fillStyle = gradient
        ctx.fill()
      }

      // 外框：non-scaling-stroke，以 CSS 像素 1px 繪製（路徑已在加入時套用變形）
      ctx.setTransform(pixelMatrix)
      ctx.lineWidth = 1
      ctx.lineJoin = 'miter'
      ctx.lineCap = 'butt'
      ctx.miterLimit = 4 // SVG 預設 stroke-miterlimit
      ctx.strokeStyle = tri.strokeColor
      ctx.stroke()
    }
    if (clippedSeriesIndex !== null) {
      ctx.restore()
    }
  }

  const lerp = (a: number, b: number, t: number) => a + (b - a) * t
  // 進場時的半寬：SVG 版的 barWidth$ 有 debounce，資料改變時會先以「前一次的寬度」繪製一次（新增的路徑以舊寬度建立），
  // 之後寬度才補間到新的值，canvas 版以前一次的半寬作為進場狀態來對應
  let enterHalfWidth: number | null = null
  const transition = createCanvasTransition<TriangleState>({
    key: tri => tri.key,
    enter: target => ({ ...target, halfWidth: enterHalfWidth ?? target.halfWidth, peakY: target.zeroY }),
    // 路徑的數值補間（同 d3 對 d 字串的補間）；位置、顏色立即改變
    interpolate: (from, to, t) => (from.halfWidth === to.halfWidth && from.zeroY === to.zeroY && from.peakY === to.peakY)
      ? to
      : ({
        ...to,
        halfWidth: lerp(from.halfWidth, to.halfWidth, t),
        zeroY: lerp(from.zeroY, to.zeroY, t),
        peakY: lerp(from.peakY, to.peakY, t)
      }),
    draw
  })

  // 資料改變：補間到新的狀態
  combineLatest({
    computedData: computedData$,
    visibleComputedAxesData: visibleComputedAxesData$,
    zeroYArr: zeroYArr$,
    seriesLabels: seriesLabels$,
    barWidth: barWidth$,
    params: baseBarsTriangleParams$,
    styles: styles$,
    categoryAmount: categoryAmount$,
    isSeriesSeprate: isSeriesSeprate$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0)
  ).subscribe(data => {
    const barScale = makeBarScale(data.barWidth, getVisibleSeriesLabels(data.seriesLabels, data.visibleComputedAxesData), data.params)
    const halfWidth = data.barWidth / 2
    // 漸層顏色：每個 series 一個漸層，使用該 series 第一筆資料的顏色（同 SVG 版 linearGradient）
    const gradientColorMap = new Map<number, string>()
    data.computedData.forEach(series => {
      if (series[0]) {
        gradientColorMap.set(series[0].seriesIndex, series[0].color)
      }
    })
    const targets: TriangleState[] = []
    data.visibleComputedAxesData.forEach((series, seriesIndex) => {
      const zeroY = data.zeroYArr[seriesIndex]
      series.forEach((d, i) => {
        targets.push({
          key: `${seriesIndex}_${i}`,
          seriesIndex,
          translateX: (data.isSeriesSeprate ? 0 : (barScale(d.series) ?? 0)) + (d ? d.axisX : 0),
          halfWidth,
          zeroY,
          peakY: d.axisY,
          strokeColor: d.color,
          gradientColor: gradientColorMap.get(d.seriesIndex) ?? d.color,
          opacityRange: data.params.linearGradientOpacity,
          datum: d
        })
      })
    })
    const delayGroup = calcDelayGroup(data.categoryAmount, data.styles.transitionDuration)
    transition.update(targets, {
      duration: calctransitionItem(data.categoryAmount, data.styles.transitionDuration),
      ease: getD3TransitionEase(data.styles.transitionEase),
      delay: tri => tri.datum.categoryIndex * delayGroup
    })
    enterHalfWidth = halfWidth
  })

  // -- 事件：以座標判斷命中的三角形（填色範圍） --

  const sign = (px: number, py: number, ax: number, ay: number, bx: number, by: number) => (px - bx) * (ay - by) - (ax - bx) * (py - by)
  const hitTest = (event: CanvasPoint): TriangleState | null => {
    const triangles = transition.getCurrent()
    // 由後往前找（後畫的在上層）
    for (let i = triangles.length - 1; i >= 0; i--) {
      const tri = triangles[i]
      const point = toGraphicPoint(event, frame, tri.seriesIndex)
      if (!point) continue
      const x = point.x - tri.translateX
      const y = point.y
      const d1 = sign(x, y, -tri.halfWidth, tri.zeroY, 0, tri.peakY)
      const d2 = sign(x, y, 0, tri.peakY, tri.halfWidth, tri.zeroY)
      const d3_ = sign(x, y, tri.halfWidth, tri.zeroY, -tri.halfWidth, tri.zeroY)
      const hasNeg = d1 < 0 || d2 < 0 || d3_ < 0
      const hasPos = d1 > 0 || d2 > 0 || d3_ > 0
      // 面積為 0 時不命中
      if (!(hasNeg && hasPos) && (d1 !== 0 || d2 !== 0 || d3_ !== 0) && tri.zeroY !== tri.peakY) {
        return tri
      }
    }
    return null
  }

  const unbindEvents = bindGridCanvasEvents<TriangleState>({
    canvas,
    pluginName,
    layerName,
    eventTrigger$,
    hitTest,
    getKey: tri => tri.key,
    getDatum: tri => tri.datum
  })

  return () => {
    destroy$.next()
    transition.stop()
    frameState.stop()
    highlight.stop()
    unbindEvents()
  }
}

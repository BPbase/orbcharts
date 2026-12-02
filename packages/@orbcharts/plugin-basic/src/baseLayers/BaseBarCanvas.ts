import * as d3 from 'd3'
import {
  combineLatest,
  map,
  debounceTime,
  takeUntil,
  distinctUntilChanged,
  shareReplay,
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
import type { BaseBarParams } from './BaseBar'
import { calcBarWidth, makeBarScale, calcDelayGroup, calctransitionItem } from './BaseBar'
import { getD3TransitionEase } from '../utils/d3Utils'
import { resolveDeprecatedZero } from '../utils/autoTicks'
import { createCanvasTransition, interpolateMatrix } from '../utils/canvasTransition'

/**
 * 長條圖的 canvas 版本：資料計算、幾何與動畫規則皆與 SVG 版（BaseBar）相同
 * - 進場：高度從 1 開始；更新：x、y、寬度立即改變，只有高度補間（依類別索引延遲）；消失：立即移除
 * - 圖形群組的變形（縮放）以 50ms 補間，同 SVG 群組 transform 的 transition
 * - highlight：套用時立即改變透明度，清除時以 200ms 淡回
 * - 事件：以座標判斷命中的長條，發出與 SVG 版相同的 mouseover / mousemove / mouseout / click
 */
interface BaseBarCanvasContext {
  canvas: HTMLCanvasElement
  pluginName: string
  layerName: string
  size$: Observable<Size>
  layout$: Observable<Layout>
  computedData$: Observable<ComputedData<'grid'>>
  visibleComputedData$: Observable<ComputedDatumGrid[][]>
  visibleComputedAxesData$: Observable<ComputedAxesDataGrid>
  seriesLabels$: Observable<string[]>
  baseBarParams$: Observable<BaseBarParams>
  gridAxesTransform$: Observable<TransformData>
  gridGraphicTransform$: Observable<TransformData>
  gridGraphicReverseScale$: Observable<[number, number][]>
  gridAxesSize$: Observable<{ width: number, height: number }>
  gridHighlight$: Observable<ComputedDatumGrid[]>
  gridContainerPosition$: Observable<ContainerPositionScaled[]>
  isSeriesSeprate$: Observable<boolean>
  styles$: Observable<GraphicStyles>
  eventTrigger$: Subject<EventData<'grid'>>
}

// 每根長條在「圖形群組座標」中的狀態
interface BarState {
  id: string
  seriesIndex: number
  x: number
  y: number
  width: number
  height: number
  radius: [number, number]
  color: string
  datum: ComputedLayoutDatumGrid
}

// 圖形群組變形的補間時間（同 SVG 版 gridSelectionsObservable 中群組 transform 的 transition）
const GRAPHIC_TRANSFORM_DURATION = 50
// 清除 highlight 時淡回的時間（同 SVG 版）
const HIGHLIGHT_CLEAR_DURATION = 200

export function createBaseBarCanvas ({
  canvas,
  pluginName,
  layerName,
  size$,
  layout$,
  computedData$,
  visibleComputedData$,
  visibleComputedAxesData$,
  seriesLabels$,
  baseBarParams$,
  gridAxesTransform$,
  gridGraphicTransform$,
  gridGraphicReverseScale$,
  gridAxesSize$,
  gridHighlight$,
  gridContainerPosition$,
  isSeriesSeprate$,
  styles$,
  eventTrigger$
}: BaseBarCanvasContext) {
  const destroy$ = new Subject<void>()

  // -- 與 SVG 版相同的衍生資料 --

  const barWidth$ = combineLatest({
    computedData: computedData$,
    visibleComputedData: visibleComputedData$,
    params: baseBarParams$,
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
    }),
    distinctUntilChanged()
  )

  const radius$: Observable<[number, number][]> = combineLatest({
    computedData: computedData$,
    barWidth: barWidth$,
    params: baseBarParams$,
    gridGraphicReverseScale: gridGraphicReverseScale$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0),
    map(data => {
      const barHalfWidth = data.barWidth / 2
      const radius = data.params.barRadius === true ? barHalfWidth
        : typeof data.params.barRadius === 'number' ? data.params.barRadius
        : 0
      return data.computedData.map((_, seriesIndex) => {
        const reverseScale = data.gridGraphicReverseScale[seriesIndex] ?? data.gridGraphicReverseScale[0]
        let rx = radius * reverseScale[0]
        let ry = radius * reverseScale[1]
        if (rx > barHalfWidth) {
          const rScale = barHalfWidth / rx
          rx *= rScale
          ry *= rScale
        }
        return [rx, ry] as [number, number]
      })
    })
  )

  const categoryAmount$ = visibleComputedData$.pipe(
    map(data => new Set(data.flatMap(d => d.map(_d => _d.category))).size),
    distinctUntilChanged()
  )

  // 長條的目標狀態
  const barStates$: Observable<BarState[]> = combineLatest({
    visibleComputedAxesData: visibleComputedAxesData$,
    seriesLabels: seriesLabels$,
    barWidth: barWidth$,
    radius: radius$,
    params: baseBarParams$,
    isSeriesSeprate: isSeriesSeprate$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0),
    map(data => {
      const barScale = makeBarScale(data.barWidth, data.seriesLabels, data.params)
      const barHalfWidth = data.barWidth / 2
      const states: BarState[] = []
      data.visibleComputedAxesData.forEach((series, seriesIndex) => {
        if (!series[0]) return
        const zeroY = series[0].axisY - series[0].axisYFromZero
        const radius = data.radius[seriesIndex] ?? data.radius[0] ?? [0, 0]
        series.forEach(d => {
          states.push({
            id: d.id,
            seriesIndex,
            x: d.axisX - barHalfWidth + (data.isSeriesSeprate ? 0 : (barScale(d.series) ?? 0)),
            y: d.axisY < zeroY ? d.axisY : zeroY,
            width: data.barWidth,
            height: Math.abs(d.axisYFromZero) || 1, // 無值還是給一個 1 的高度（同 SVG 版）
            radius,
            color: d.color,
            datum: d
          })
        })
      })
      return states
    }),
    shareReplay(1)
  )

  // -- 外層變形：layer → series container → axes（方向）；圖形群組的變形另外補間 --

  let size: Size = { width: 0, height: 0 }
  let seriesMatrices: DOMMatrix[] = [] // 每個 series 的 container + axes 變形（CSS 像素座標）
  let clipSize = { width: 0, height: 0 }
  let graphicMatrix = new DOMMatrix()
  let graphicMatrixFrom = new DOMMatrix()
  let graphicMatrixTo = new DOMMatrix()
  let graphicTimer: d3.Timer | null = null
  let hasGraphicMatrix = false

  // -- highlight --

  let highlightIds = new Set<string>()
  let unhighlightedOpacity = 1
  let highlightFade = 1 // 清除 highlight 時，未 highlight 的長條從 unhighlightedOpacity 淡回 1 的進度
  let fadingFromIds = new Set<string>()
  let highlightTimer: d3.Timer | null = null

  const getOpacity = (id: string) => {
    if (highlightIds.size) {
      return highlightIds.has(id) ? 1 : unhighlightedOpacity
    }
    if (highlightFade < 1 && fadingFromIds.size && !fadingFromIds.has(id)) {
      return unhighlightedOpacity + (1 - unhighlightedOpacity) * highlightFade
    }
    return 1
  }

  // -- 繪製 --

  const draw = (bars: BarState[]) => {
    const ctx = prepareCanvasContext(canvas, size)
    if (!ctx) return
    const dpr = window.devicePixelRatio || 1
    const pixelMatrix = new DOMMatrix().scale(dpr, dpr)

    // 依 series 分組繪製（各 series 可能有不同的 container 變形）
    const bySeries = new Map<number, BarState[]>()
    for (const bar of bars) {
      const list = bySeries.get(bar.seriesIndex)
      list ? list.push(bar) : bySeries.set(bar.seriesIndex, [bar])
    }
    bySeries.forEach((seriesBars, seriesIndex) => {
      const seriesMatrix = seriesMatrices[seriesIndex] ?? seriesMatrices[0]
      if (!seriesMatrix) return
      ctx.save()
      // 裁切：同 SVG 版的 clipPath，限制在軸的範圍內
      ctx.setTransform(pixelMatrix.multiply(seriesMatrix))
      ctx.beginPath()
      ctx.rect(0, 0, clipSize.width, clipSize.height)
      ctx.clip()
      ctx.setTransform(pixelMatrix.multiply(seriesMatrix).multiply(graphicMatrix))

      // 依顏色與透明度分批填色，減少狀態切換（沒有 highlight 時只依顏色分批）
      const isOpacityUniform = !highlightIds.size && (highlightFade >= 1 || !fadingFromIds.size)
      const batches = new Map<string, BarState[]>()
      for (const bar of seriesBars) {
        const key = isOpacityUniform ? bar.color : `${bar.color}|${getOpacity(bar.id)}`
        const list = batches.get(key)
        list ? list.push(bar) : batches.set(key, [bar])
      }
      batches.forEach((list, key) => {
        const [color, opacity] = isOpacityUniform ? [key, '1'] : key.split('|')
        ctx.globalAlpha = Number(opacity)
        ctx.fillStyle = color
        ctx.beginPath()
        for (const bar of list) {
          if (bar.radius[0] > 0 || bar.radius[1] > 0) {
            ctx.roundRect(bar.x, bar.y, bar.width, bar.height, [{ x: bar.radius[0], y: bar.radius[1] }])
          } else {
            ctx.rect(bar.x, bar.y, bar.width, bar.height)
          }
        }
        ctx.fill()
      })
      ctx.restore()
    })
  }

  const transition = createCanvasTransition<BarState>({
    key: bar => bar.id,
    enter: target => ({ ...target, height: 1 }),
    // 只有高度補間（x、y、寬度立即改變，同 SVG 版）；高度相同時直接使用目標狀態
    interpolate: (from, to, t) => from.height === to.height ? to : ({ ...to, height: from.height + (to.height - from.height) * t }),
    draw
  })

  // 長條資料改變：補間到新的狀態
  combineLatest({
    barStates: barStates$,
    styles: styles$,
    categoryAmount: categoryAmount$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0)
  ).subscribe(data => {
    const delayGroup = calcDelayGroup(data.categoryAmount, data.styles.transitionDuration)
    transition.update(data.barStates, {
      duration: calctransitionItem(data.categoryAmount, data.styles.transitionDuration),
      ease: getD3TransitionEase(data.styles.transitionEase),
      delay: bar => bar.datum.categoryIndex * delayGroup
    })
  })

  // 外層變形與尺寸改變：重新繪製；圖形群組的變形以 50ms 補間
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
    size = data.size
    clipSize = data.gridAxesSize
    const axesMatrix = new DOMMatrix(data.gridAxesTransform.value || 'none')
    seriesMatrices = data.gridContainerPosition.map(container => new DOMMatrix()
      .translate(data.layout.left, data.layout.top)
      .translate(container.translate[0], container.translate[1])
      .scale(container.scale[0], container.scale[1])
      .multiply(axesMatrix))

    const nextGraphicMatrix = new DOMMatrix(data.gridGraphicTransform.value || 'none')
    graphicTimer?.stop()
    graphicMatrixFrom = graphicMatrix
    graphicMatrixTo = nextGraphicMatrix
    // 第一次繪製直接套用（不從單位矩陣補間）
    if (!hasGraphicMatrix) {
      hasGraphicMatrix = true
      graphicMatrix = nextGraphicMatrix
      transition.redraw()
      return
    }
    if (graphicMatrixFrom.toString() === graphicMatrixTo.toString()) {
      transition.redraw()
      return
    }
    graphicTimer = d3.timer(elapsed => {
      const t = d3.easeCubic(Math.min(1, elapsed / GRAPHIC_TRANSFORM_DURATION))
      graphicMatrix = interpolateMatrix(graphicMatrixFrom, graphicMatrixTo, t)
      transition.redraw()
      if (t >= 1) {
        graphicTimer?.stop()
        graphicTimer = null
      }
    })
  })

  // highlight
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
      transition.redraw()
      return
    }
    // 清除 highlight：以 200ms 淡回
    fadingFromIds = highlightIds
    highlightIds = new Set()
    highlightFade = 0
    highlightTimer = d3.timer(elapsed => {
      highlightFade = Math.min(1, elapsed / HIGHLIGHT_CLEAR_DURATION)
      transition.redraw()
      if (highlightFade >= 1) {
        highlightTimer?.stop()
        highlightTimer = null
        fadingFromIds = new Set()
      }
    })
  })

  // -- 事件：以座標判斷命中的長條 --

  const hitTest = (event: MouseEvent): BarState | null => {
    const bars = transition.getCurrent()
    // 由後往前找（後畫的在上層）
    for (let i = bars.length - 1; i >= 0; i--) {
      const bar = bars[i]
      const seriesMatrix = seriesMatrices[bar.seriesIndex] ?? seriesMatrices[0]
      if (!seriesMatrix) continue
      // 滑鼠位置轉換到軸的座標，先確認在裁切範圍內
      const axesPoint = new DOMPoint(event.offsetX, event.offsetY).matrixTransform(seriesMatrix.inverse())
      if (axesPoint.x < 0 || axesPoint.y < 0 || axesPoint.x > clipSize.width || axesPoint.y > clipSize.height) continue
      const point = axesPoint.matrixTransform(graphicMatrix.inverse())
      const top = Math.min(bar.y, bar.y + bar.height)
      const bottom = Math.max(bar.y, bar.y + bar.height)
      if (point.x >= bar.x && point.x <= bar.x + bar.width && point.y >= top && point.y <= bottom) {
        return bar
      }
    }
    return null
  }

  let hovered: BarState | null = null
  const emit = (eventName: 'mouseover' | 'mousemove' | 'mouseout' | 'click', bar: BarState, event: MouseEvent) => {
    eventTrigger$.next({
      eventName,
      pluginName,
      layerName,
      target: bar.datum,
      event
    } as EventData<'grid'>)
  }
  const onMouseMove = (event: MouseEvent) => {
    const hit = hitTest(event)
    if (hovered && hovered.id !== hit?.id) {
      emit('mouseout', hovered, event)
      hovered = null
    }
    canvas.style.cursor = hit ? 'pointer' : ''
    if (!hit) return
    event.stopPropagation() // 同 SVG 版：命中長條時不往上傳遞
    if (!hovered) {
      hovered = hit
      emit('mouseover', hit, event)
    }
    emit('mousemove', hit, event)
  }
  const onMouseLeave = (event: MouseEvent) => {
    if (hovered) {
      emit('mouseout', hovered, event)
      hovered = null
    }
    canvas.style.cursor = ''
  }
  const onClick = (event: MouseEvent) => {
    const hit = hitTest(event)
    if (!hit) return
    event.stopPropagation()
    emit('click', hit, event)
  }
  canvas.addEventListener('mousemove', onMouseMove)
  canvas.addEventListener('mouseleave', onMouseLeave)
  canvas.addEventListener('click', onClick)

  return () => {
    destroy$.next()
    transition.stop()
    graphicTimer?.stop()
    highlightTimer?.stop()
    canvas.removeEventListener('mousemove', onMouseMove)
    canvas.removeEventListener('mouseleave', onMouseLeave)
    canvas.removeEventListener('click', onClick)
    canvas.style.cursor = ''
  }
}

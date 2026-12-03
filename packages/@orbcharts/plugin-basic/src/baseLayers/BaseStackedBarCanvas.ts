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
import type { ComputedAxesDataGrid, GridPlotPluginParams } from '../plugins/GridPlot/types'
import type { BaseStackedBarParams, GraphicDatum } from './BaseStackedBar'
import {
  calcBarWidth,
  calcDelayGroup,
  calctransitionItem,
  calcStackedGraphicData,
  calcNoneStackedGraphicData } from './BaseStackedBar'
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
 * 堆疊長條圖的 canvas 版本：資料計算、幾何與動畫規則皆與 SVG 版（BaseStackedBar）相同
 * - 每次重新繪製時 y 先立即回到零點，再與高度一起補間到目標（同 SVG 版先設定 attr('y', zeroY) 再 transition）
 * - 進場：高度從 1 開始；x、寬度、圓角、顏色立即改變；消失：立即移除
 * - 依類別索引延遲；圖形群組的變形以 50ms 補間
 * - highlight：套用時立即改變透明度，清除時以 200ms 淡回
 * - 事件：以座標判斷命中的長條，發出與 SVG 版相同的 mouseover / mousemove / mouseout / click
 */
interface BaseStackedBarCanvasContext {
  canvas: HTMLCanvasElement
  pluginName: string
  layerName: string
  size$: Observable<Size>
  layout$: Observable<Layout>
  computedData$: Observable<ComputedData<'grid'>>
  computedAxesData$: Observable<ComputedAxesDataGrid>
  visibleComputedData$: Observable<ComputedDatumGrid[][]>
  visibleComputedAxesData$: Observable<ComputedAxesDataGrid>
  filteredMinMaxValue$: Observable<[number, number]>
  filteredStackedMinMaxValue$: Observable<[number, number]>
  seriesLabels$: Observable<string[]>
  baseStackedBarParams$: Observable<BaseStackedBarParams>
  pluginParams$: Observable<GridPlotPluginParams>
  styles$: Observable<GraphicStyles>
  gridAxesTransform$: Observable<TransformData>
  gridGraphicTransform$: Observable<TransformData>
  gridGraphicReverseScale$: Observable<[number, number][]>
  gridAxesSize$: Observable<{ width: number, height: number }>
  gridHighlight$: Observable<ComputedDatumGrid[]>
  gridContainerPosition$: Observable<ContainerPositionScaled[]>
  isSeriesSeprate$: Observable<boolean>
  eventTrigger$: Subject<EventData<'grid'>>
}

// 每根長條在「圖形群組座標」中的狀態
interface StackedBarState {
  id: string
  seriesIndex: number
  x: number
  y: number
  width: number
  height: number
  radius: [number, number]
  color: string
  datum: GraphicDatum
}

export function createBaseStackedBarCanvas ({
  canvas,
  pluginName,
  layerName,
  size$,
  layout$,
  computedData$,
  computedAxesData$,
  visibleComputedData$,
  visibleComputedAxesData$,
  filteredMinMaxValue$,
  filteredStackedMinMaxValue$,
  seriesLabels$,
  baseStackedBarParams$,
  pluginParams$,
  styles$,
  gridAxesTransform$,
  gridGraphicTransform$,
  gridGraphicReverseScale$,
  gridAxesSize$,
  gridHighlight$,
  gridContainerPosition$,
  isSeriesSeprate$,
  eventTrigger$
}: BaseStackedBarCanvasContext) {
  const destroy$ = new Subject<void>()

  // -- 與 SVG 版相同的衍生資料 --

  const zeroY$ = visibleComputedAxesData$.pipe(
    takeUntil(destroy$),
    map(d => d[0] && d[0][0]
      ? d[0][0].axisY - d[0][0].axisYFromZero
      : 0),
    distinctUntilChanged()
  )

  const barWidth$ = combineLatest({
    computedData: computedData$,
    params: baseStackedBarParams$,
    axisSize: gridAxesSize$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0),
    map(data => {
      const paramBarWidth = resolveDeprecatedZero(data.params.barWidth, `${pluginName}.${layerName}`, 'barWidth')
      return typeof paramBarWidth === 'number'
        ? paramBarWidth
        : calcBarWidth({
          axisWidth: data.axisSize.width,
          groupAmount: data.computedData[0] ? data.computedData[0].length : 0,
          barGroupPadding: data.params.barGroupPadding
        })
    }),
    distinctUntilChanged()
  )

  // 圓角的值 [rx, ry]（SVG 版不修正上限，由 rect 的繪製規則限制在寬高的一半；canvas 於繪製時處理）
  const radius$: Observable<[number, number][]> = combineLatest({
    computedData: computedData$,
    barWidth: barWidth$,
    params: baseStackedBarParams$,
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
        return [radius * reverseScale[0], radius * reverseScale[1]] as [number, number]
      })
    })
  )

  const categoryAmount$ = visibleComputedData$.pipe(
    map(data => new Set(data.flatMap(d => d.map(_d => _d.category))).size),
    distinctUntilChanged()
  )

  const yRatio$ = combineLatest({
    filteredMinMaxValue: filteredMinMaxValue$,
    filteredStackedMinMaxValue: filteredStackedMinMaxValue$
  }).pipe(
    takeUntil(destroy$),
    map(data => data.filteredMinMaxValue[1] / data.filteredStackedMinMaxValue[1])
  )

  const graphicData$: Observable<GraphicDatum[][]> = combineLatest({
    computedAxesData: computedAxesData$,
    yRatio: yRatio$,
    zeroY: zeroY$,
    isSeriesSeprate: isSeriesSeprate$
  }).pipe(
    takeUntil(destroy$),
    map(data => data.isSeriesSeprate
      ? calcNoneStackedGraphicData(data.computedAxesData, data.zeroY)
      : calcStackedGraphicData(data.computedAxesData, data.yRatio, data.zeroY))
  )

  // -- 變形、highlight --

  const redraw = () => transition.redraw()
  const frameState = observeGridCanvasFrame({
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

  const draw = (bars: StackedBarState[]) => {
    const ctx = prepareCanvasContext(canvas, frame.size)
    if (!ctx) return
    const dpr = window.devicePixelRatio || 1
    const pixelMatrix = new DOMMatrix().scale(dpr, dpr)

    // 依 series 分組繪製（各 series 可能有不同的 container 變形）
    const bySeries = new Map<number, StackedBarState[]>()
    for (const bar of bars) {
      const list = bySeries.get(bar.seriesIndex)
      list ? list.push(bar) : bySeries.set(bar.seriesIndex, [bar])
    }
    const isOpacityUniform = highlight.isOpacityUniform()
    bySeries.forEach((seriesBars, seriesIndex) => {
      const seriesMatrix = frame.seriesMatrices[seriesIndex] ?? frame.seriesMatrices[0]
      if (!seriesMatrix) return
      ctx.save()
      // 裁切：同 SVG 版的 clipPath，限制在軸的範圍內
      ctx.setTransform(pixelMatrix.multiply(seriesMatrix))
      ctx.beginPath()
      ctx.rect(0, 0, frame.clipSize.width, frame.clipSize.height)
      ctx.clip()
      ctx.setTransform(pixelMatrix.multiply(seriesMatrix).multiply(frame.graphicMatrix))

      // 依顏色與透明度分批填色
      const batches = new Map<string, StackedBarState[]>()
      for (const bar of seriesBars) {
        const key = isOpacityUniform ? bar.color : `${bar.color}|${highlight.getOpacity(bar.id)}`
        const list = batches.get(key)
        list ? list.push(bar) : batches.set(key, [bar])
      }
      batches.forEach((list, key) => {
        const [color, opacity] = isOpacityUniform ? [key, '1'] : key.split('|')
        ctx.globalAlpha = Number(opacity)
        ctx.fillStyle = color
        ctx.beginPath()
        for (const bar of list) {
          // 同 SVG rect 的規則：rx 不超過寬度一半、ry 不超過高度一半，任一為 0 時為直角
          const rx = Math.min(Math.max(bar.radius[0], 0), Math.abs(bar.width) / 2)
          const ry = Math.min(Math.max(bar.radius[1], 0), Math.abs(bar.height) / 2)
          if (rx > 0 && ry > 0) {
            ctx.roundRect(bar.x, bar.y, bar.width, bar.height, [{ x: rx, y: ry }])
          } else {
            ctx.rect(bar.x, bar.y, bar.width, bar.height)
          }
        }
        ctx.fill()
      })
      ctx.restore()
    })
  }

  const transition = createCanvasTransition<StackedBarState>({
    key: bar => bar.id,
    enter: target => ({ ...target, height: 1 }),
    // y 與高度補間；x、寬度、圓角、顏色立即改變（同 SVG 版）
    interpolate: (from, to, t) => (from.y === to.y && from.height === to.height)
      ? to
      : ({
        ...to,
        y: from.y + (to.y - from.y) * t,
        height: from.height + (to.height - from.height) * t
      }),
    draw
  })

  // 長條資料改變：補間到新的狀態
  // 觸發條件比照 SVG 版 barSelection$ 的來源（包含 series、軸與圖形群組的變形），
  // 因為 SVG 版每次重新繪製都會讓 y 從零點重新補間
  combineLatest({
    graphicData: graphicData$,
    zeroY: zeroY$,
    barWidth: barWidth$,
    radius: radius$,
    params: baseStackedBarParams$,
    styles: styles$,
    categoryAmount: categoryAmount$,
    seriesLabels: seriesLabels$,
    gridAxesTransform: gridAxesTransform$,
    gridGraphicTransform: gridGraphicTransform$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0)
  ).subscribe(data => {
    const barHalfWidth = data.barWidth / 2
    const targets: StackedBarState[] = []
    data.graphicData.forEach((series, seriesIndex) => {
      const radius = data.radius[seriesIndex] ?? data.radius[0] ?? [1, 1]
      series.forEach(d => {
        targets.push({
          id: d.id,
          seriesIndex,
          x: (d ? d.axisX : 0) - barHalfWidth,
          y: d._barStartY,
          width: data.barWidth,
          height: d._barHeight > 0 ? Math.abs(d._barHeight) : 1, // 無值還是給一個 1 的高度（同 SVG 版）
          radius,
          color: d.color,
          datum: d
        })
      })
    })

    // 先立即套用：y 回到零點、高度維持目前的值（進場為 1），其餘屬性為目標值
    const currentMap = new Map(transition.getCurrent().map(bar => [bar.id, bar]))
    transition.update(
      targets.map(target => ({
        ...target,
        y: data.zeroY,
        height: currentMap.get(target.id)?.height ?? 1
      })),
      { duration: 0, ease: t => t }
    )

    // 再補間到目標
    const delayGroup = calcDelayGroup(data.categoryAmount, data.styles.transitionDuration)
    transition.update(targets, {
      duration: calctransitionItem(data.categoryAmount, data.styles.transitionDuration),
      ease: getD3TransitionEase(data.styles.transitionEase),
      delay: bar => bar.datum.categoryIndex * delayGroup
    })
  })

  // -- 事件：以座標判斷命中的長條 --

  const hitTest = (event: CanvasPoint): StackedBarState | null => {
    const bars = transition.getCurrent()
    // 由後往前找（後畫的在上層）
    for (let i = bars.length - 1; i >= 0; i--) {
      const bar = bars[i]
      const point = toGraphicPoint(event, frame, bar.seriesIndex)
      if (!point) continue
      const top = Math.min(bar.y, bar.y + bar.height)
      const bottom = Math.max(bar.y, bar.y + bar.height)
      if (point.x >= bar.x && point.x <= bar.x + bar.width && point.y >= top && point.y <= bottom) {
        return bar
      }
    }
    return null
  }

  const unbindEvents = bindGridCanvasEvents<StackedBarState>({
    canvas,
    pluginName,
    layerName,
    eventTrigger$,
    hitTest,
    getKey: bar => bar.id,
    getDatum: bar => bar.datum
  })

  return () => {
    destroy$.next()
    transition.stop()
    frameState.stop()
    highlight.stop()
    unbindEvents()
  }
}

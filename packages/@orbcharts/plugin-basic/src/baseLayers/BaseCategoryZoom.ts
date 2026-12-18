import { directPanUpdates, isPanGesture } from '../utils/directPan'
import * as d3 from 'd3'
import {
  combineLatest,
  debounceTime,
  map,
  of,
  takeUntil,
  Observable,
  Subject
} from 'rxjs'
import type { BaseLayerFn } from '../types/BaseLayer'
import { createValueToAxisScale } from '../utils/d3Scale'
import { panCategoryDomain } from '../utils/categoryPan'
import type { CategoryLinkController, PlotArea } from '../utils/categoryLink'
import { panelAt, rebaseZoomOffset } from '../utils/panel/layout'
import { registerZoomTarget } from '../utils/zoomDispatcher'

// 類別索引的縮放（GridPlot、RankPlot、RangePlot 的 CategoryZoom 共用）
// 手勢由根 svg 共用的縮放分派處理（見 utils/zoomDispatcher.ts）：滑鼠在同一個 categoryLink 群組的任一繪圖區時
// 由此 Layer 處理，縮放結果透過 categoryLink 同步給同組的 Plugin

export interface BaseCategoryZoomContext {
  rootSelection: d3.Selection<any, unknown, any, unknown>
  pluginName: string
  layerName: string
  // The non-zoomed (initial) category axis settings used to build the shadow scale.
  // Must NOT use zoomedCategoryAxis$ here — the shadow scale is the reference for rescaling.
  initCategoryAxis$: Observable<{
    scaleDomain: [number, number | 'max']
    scaleType?: 'band' | 'time'
    reverse?: boolean
    scalePadding: number
  }>
  categoryMaxIndex$: Observable<number>
  // Length of the category axis in pixels.
  // Use gridAxesSize.width for all plugins (it is already transposed for vertical charts).
  axisWidth$: Observable<number>
  // true  = rescaleX (category on horizontal X axis, e.g. 'bottom-up'/'top-down')
  // false = rescaleY (category on vertical Y axis, e.g. 'left-right'/'right-left')
  // Defaults to true (most plugins have a horizontal category axis).
  isHorizontal$?: Observable<boolean>
  // 共用類別軸：決定手勢範圍（同組的繪圖區），並把縮放結果同步給同組的 Plugin
  categoryLink: CategoryLinkController
}

export const createBaseCategoryZoom: BaseLayerFn<BaseCategoryZoomContext> = ({
  rootSelection,
  layerName,
  initCategoryAxis$,
  categoryMaxIndex$,
  axisWidth$,
  isHorizontal$ = of(true),
  categoryLink
}) => {
  const destroy$ = new Subject<void>()

  // Track last transform to prevent zooming beyond domain limits
  const lastTransform = { k: 1, x: 0, y: 0 }
  let visibleDomain: [number, number] | null = null
  categoryLink.zoomScaleDomain$.pipe(takeUntil(destroy$)).subscribe(domain => {
    visibleDomain = domain
  })
  let pointerOffset = 0
  let remainder = 0

  // 手勢的範圍：同組所有 Plugin 的繪圖區
  let linkedPlotAreas: PlotArea[] = []
  categoryLink.linkedPlotAreas$.pipe(takeUntil(destroy$)).subscribe(areas => {
    linkedPlotAreas = areas
  })

  const initGroupScale$ = combineLatest({
    initCategoryAxis: initCategoryAxis$,
    categoryMaxIndex: categoryMaxIndex$,
    axisWidth: axisWidth$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0),
    map(data => {
      const categoryScaleDomainMin =
        data.initCategoryAxis.scaleDomain[0] - data.initCategoryAxis.scalePadding
      const categoryScaleDomainMax =
        data.initCategoryAxis.scaleDomain[1] === 'max'
          ? data.categoryMaxIndex + data.initCategoryAxis.scalePadding
          : (data.initCategoryAxis.scaleDomain[1] as number) + data.initCategoryAxis.scalePadding

      if (data.initCategoryAxis.scaleType === 'time') {
        return d3.scaleLinear().domain([categoryScaleDomainMin, categoryScaleDomainMax])
          .range(data.initCategoryAxis.reverse ? [data.axisWidth, 0] : [0, data.axisWidth])
      }
      return createValueToAxisScale({
        maxValue: data.categoryMaxIndex,
        minValue: 0,
        axisWidth: data.axisWidth,
        scaleDomain: [categoryScaleDomainMin, categoryScaleDomainMax],
        scaleRange: [0, 1],
        reverse: data.initCategoryAxis.reverse
      })
    })
  )

  // 縮放計算所需的最新狀態（資料或尺寸改變時更新，手勢處理時讀取）
  let zoomState: {
    continuous: boolean
    initialDomain: [number, number]
    scalePadding: number
    shadowScale: d3.ScaleLinear<number, number>
    categoryMaxIndex: number
    isHorizontal: boolean
  } | null = null

  combineLatest({
    initGroupScale: initGroupScale$,
    axis: initCategoryAxis$,
    categoryMaxIndex: categoryMaxIndex$,
    isHorizontal: isHorizontal$,
    plotArea: categoryLink.plotArea$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0)
  ).subscribe(data => {
    // 縮放手勢的座標相對於根 svg，比例尺的範圍也平移到繪圖區的位置，縮放才會以滑鼠位置為中心
    const offset = data.isHorizontal ? data.plotArea.x : data.plotArea.y
    const shadowScale = data.initGroupScale.copy()
    shadowScale.range(shadowScale.range().map(r => r + offset))
    zoomState = {
      continuous: data.axis.scaleType === 'time',
      initialDomain: [data.axis.scaleDomain[0], data.axis.scaleDomain[1] === 'max' ? data.categoryMaxIndex : data.axis.scaleDomain[1]],
      scalePadding: data.axis.scalePadding,
      shadowScale,
      categoryMaxIndex: data.categoryMaxIndex,
      isHorizontal: data.isHorizontal
    }
  })

  let activeArea: PlotArea | undefined
  let previousRange: number[] | undefined
  const rootNode = rootSelection.node() as Element | null
  const unregister = rootNode
    ? registerZoomTarget(rootNode, {
      hitTest: (x, y) => {
        activeArea = panelAt(linkedPlotAreas, x, y)
        return !!activeArea
      },
      prepareTransform: current => {
        if (!zoomState || !activeArea) return current
        const { shadowScale, isHorizontal } = zoomState
        const start = isHorizontal ? activeArea.x : activeArea.y
        const end = start + (isHorizontal ? activeArea.width : activeArea.height)
        const [a, b] = shadowScale.range()
        const next = a > b ? [end, start] : [start, end]
        shadowScale.range(next)
        const prior = previousRange
        previousRange = next
        const axis = isHorizontal ? 'x' : 'y'
        const offset = prior ? rebaseZoomOffset(current[axis], current.k, prior, next) : current[axis]
        pointerOffset = offset
        remainder = 0
        if (offset === current[axis]) return current
        lastTransform[axis] = offset
        return new d3.ZoomTransform(current.k, isHorizontal ? offset : current.x, isHorizontal ? current.y : offset)
      },
      onZoom: event => {
        if (!zoomState) return
        const { shadowScale, categoryMaxIndex, isHorizontal } = zoomState
        const categoryMinIndex = 0
        const t = event.transform

        if (zoomState.continuous) {
          const [lo, hi] = shadowScale.domain()
          const [from, to] = (isHorizontal ? t.rescaleX(shadowScale) : t.rescaleY(shadowScale)).domain()
          const span = Math.max(1, Math.min(hi - lo, to - from))
          const left = Math.max(lo, Math.min(hi - span, from))
          // 回寫限制後的變換，讓到達邊界時可立即反向平移或縮放。
          const k = (hi - lo) / span
          Object.assign(t, { k, [isHorizontal ? 'x' : 'y']: shadowScale.range()[0] - k * shadowScale(left) })
          const domain: [number, number] = [left, left + span]
          if (isPanGesture(event.sourceEvent)) directPanUpdates.add(domain)
          categoryLink.zoom(domain, layerName)
          return
        }

        const axis = isHorizontal ? 'x' : 'y'
        if (isPanGesture(event.sourceEvent)) {
          const domain = visibleDomain ?? zoomState.initialDomain
          const [a, b] = shadowScale.range()
          if (a === b) return
          // D3 measures the drag from pointer-down. Use the actual rendered
          // category spacing, including padding and the direction of the axis.
          const movement = (pointerOffset - t[axis]) / (b - a) * (domain[1] - domain[0] + 2 * zoomState.scalePadding)
          pointerOffset = t[axis]
          const pan = panCategoryDomain(domain, categoryMaxIndex, remainder + movement)
          remainder = pan.remainder
          // Keep the next gesture anchored to the snapped, bounded window.
          lastTransform[axis] += t.k * (shadowScale(domain[0]) - shadowScale(pan.domain[0]))
          Object.assign(t, { [axis]: lastTransform[axis] })
          categoryLink.zoom(pan.domain, layerName)
          return
        }

        const mapGroupIndex = (d: number) => {
          const n = Math.round(d)
          return Math.min(categoryMaxIndex, Math.max(categoryMinIndex, n))
        }

        const zoomedDomain = (
          isHorizontal
            ? t.rescaleX(shadowScale)
            : t.rescaleY(shadowScale)
        ).domain().map(mapGroupIndex) as [number, number]

        // Prevent zooming out beyond full extent
        if (zoomedDomain[0] <= categoryMinIndex && zoomedDomain[1] >= categoryMaxIndex) {
          if (t.k < lastTransform.k) {
            ;(t as any).k = lastTransform.k; (t as any).x = lastTransform.x; (t as any).y = lastTransform.y
          }
        // Prevent zooming in until only 1 category remains
        } else if ((zoomedDomain[1] - zoomedDomain[0]) <= 1) {
          if (t.k > lastTransform.k) {
            ;(t as any).k = lastTransform.k; (t as any).x = lastTransform.x; (t as any).y = lastTransform.y
          }
        }

        lastTransform.k = t.k; lastTransform.x = t.x; lastTransform.y = t.y
        pointerOffset = t[axis]
        remainder = 0

        categoryLink.zoom(zoomedDomain, layerName)
      }
    })
    : () => {}

  return () => {
    destroy$.next()
    unregister()
  }
}

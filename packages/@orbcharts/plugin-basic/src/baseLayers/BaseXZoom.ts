import * as d3 from 'd3'
import {
  combineLatest,
  map,
  switchMap,
  debounceTime,
  takeUntil,
  shareReplay,
  distinctUntilChanged,
  Observable,
  Subject } from 'rxjs'
import type { BaseLayerFn } from '../types/BaseLayer'
import type { Layout, GraphicStyles, ContainerPositionScaled, XYAxis } from '../types/PluginParams'
import { ColorType, EventData, Theme } from '@orbcharts/core'
import { createValueToAxisScale } from '../utils/d3Scale'
import { registerZoomTarget } from '../utils/zoomDispatcher'

interface BaseXZoomContext {
  rootSelection: d3.Selection<any, unknown, any, unknown>
  pluginName: string
  layerName: string
  initXAxis$: Observable<XYAxis>
  initYAxis$: Observable<XYAxis>
  xyMinMax$: Observable<{
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
  }>
  layout$: Observable<Layout>
  eventTrigger$: Subject<EventData>
}

export const createBaseXZoom: BaseLayerFn<BaseXZoomContext> = ({
  rootSelection,
  pluginName,
  layerName,
  initXAxis$,
  initYAxis$,
  xyMinMax$,
  layout$,
  eventTrigger$
}) => {

  const destroy$ = new Subject()

  // 紀錄zoom最後一次的transform
  let lastTransform = {
    k: 1,
    x: 0,
    y: 0
  }

  // const initXAxis$ = fullDataFormatter$.pipe(
  //   map(d => d.xAxis),
  //   // 只用第一次資料來計算scale才不會造成每次變動都受到影響
  //   first()
  // )

  // const initYAxis$ = fullDataFormatter$.pipe(
  //   map(d => d.yAxis),
  //   // 只用第一次資料來計算scale才不會造成每次變動都受到影響
  //   first()
  // )

  const initXScale$: Observable<d3.ScaleLinear<number, number>> = new Observable(subscriber => {
    combineLatest({
      initXAxis: initXAxis$,
      layout: layout$,
      xyMinMax: xyMinMax$
    }).pipe(
      takeUntil(destroy$),
      debounceTime(0),
    ).subscribe(data => {
    
      const xScale: d3.ScaleLinear<number, number> = createValueToAxisScale({
        maxValue: data.xyMinMax.maxX,
        minValue: data.xyMinMax.minX,
        axisWidth: data.layout.width,
        scaleDomain: data.initXAxis.scaleDomain,
        scaleRange: data.initXAxis.scaleRange,
      })

      subscriber.next(xScale)
    })
  })

  // const initYScale$: Observable<d3.ScaleLinear<number, number>> = new Observable(subscriber => {
  //   combineLatest({
  //     initYAxis: initYAxis$,
  //     layout: observer.layout$,
  //     xyMinMax: observer.xyMinMax$
  //   }).pipe(
  //     takeUntil(destroy$),
  //     debounceTime(0),
  //   ).subscribe(data => {
    
  //     const yScale: d3.ScaleLinear<number, number> = createValueToAxisScale({
  //       maxValue: data.xyMinMax.maxY,
  //       minValue: data.xyMinMax.minY,
  //       axisWidth: data.layout.height,
  //       scaleDomain: data.initYAxis.scaleDomain,
  //       scaleRange: data.initYAxis.scaleRange,
  //       reverse: true
  //     })

  //     subscriber.next(yScale)
  //   })
  // })

  const minMaxScaleDomain$ = combineLatest({
    initXAxis: initXAxis$,
    initYAxis: initYAxis$,
    xyMinMax: xyMinMax$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0),
    map(data => {
      let minX = data.xyMinMax.minX
      let maxX = data.xyMinMax.maxX
      let minY = data.xyMinMax.minY
      let maxY = data.xyMinMax.maxY

      // 原始設定為auto時要額外判斷
      if (data.initXAxis.scaleDomain[0] === 'auto' && minX > 0) {
        minX = 0
      }
      if (data.initXAxis.scaleDomain[1] === 'auto' && maxX < 0) {
        maxX = 0
      }
      if (data.initYAxis.scaleDomain[0] === 'auto' && minY > 0) {
        minY = 0
      }
      if (data.initYAxis.scaleDomain[1] === 'auto' && maxY < 0) {
        maxY = 0
      }

      return {
        minX,
        maxX,
        minY,
        maxY
      }
    }),
  )

  // 縮放計算所需的最新狀態（資料或尺寸改變時更新，手勢處理時讀取）
  let zoomState: {
    shadowScale: d3.ScaleLinear<number, number>
    minMaxScaleDomain: { minX: number, maxX: number }
  } | null = null

  combineLatest({
    initXScale: initXScale$,
    minMaxScaleDomain: minMaxScaleDomain$,
    layout: layout$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0),
  ).subscribe(data => {
    // 縮放手勢的座標相對於根 svg，比例尺的範圍平移到繪圖區的位置，縮放才會以滑鼠位置為中心
    const shadowScale = data.initXScale.copy()
    shadowScale.range(shadowScale.range().map((r: number) => r + data.layout.left))
    zoomState = {
      shadowScale,
      minMaxScaleDomain: data.minMaxScaleDomain
    }
  })

  // 手勢範圍：自己的繪圖區
  let plotLayout: Layout | null = null
  layout$.pipe(takeUntil(destroy$)).subscribe(layout => {
    plotLayout = layout
  })

  // 根 svg 共用的縮放分派（見 utils/zoomDispatcher.ts），避免與其他 Plugin 的縮放互相覆蓋
  const rootNode = rootSelection.node() as Element | null
  const unregister = rootNode
    ? registerZoomTarget(rootNode, {
      hitTest: (x, y) => !!plotLayout
        && x >= plotLayout.left && x <= plotLayout.left + plotLayout.width
        && y >= plotLayout.top && y <= plotLayout.top + plotLayout.height,
      onZoom: event => {
        if (!zoomState) return
        const { shadowScale, minMaxScaleDomain } = zoomState
        const t = event.transform as any

        const mapGroupindex = (d: number) => {
          const n = Math.round(d)
          return Math.min(minMaxScaleDomain.maxX, Math.max(minMaxScaleDomain.minX, n))
        }

        const zoomedDomain = t.rescaleX(shadowScale)
          .domain()
          .map(mapGroupindex)

        // domain超過極限值
        if (zoomedDomain[0] <= minMaxScaleDomain.minX && zoomedDomain[1] >= minMaxScaleDomain.maxX) {
          // 繼續縮小：維持前一次的transform
          if (t.k < lastTransform.k) {
            t.k = lastTransform.k
            t.x = lastTransform.x
            t.y = lastTransform.y
          }
        // domain間距小於1
        } else if ((zoomedDomain[1] - zoomedDomain[0]) <= 1) {
          // 繼續放大：維持前一次的transform
          if (t.k > lastTransform.k) {
            t.k = lastTransform.k
            t.x = lastTransform.x
            t.y = lastTransform.y
          }
        }

        // 紀錄transform
        lastTransform.k = t.k
        lastTransform.x = t.x
        lastTransform.y = t.y

        eventTrigger$.next({
          eventName: 'zoom',
          pluginName,
          layerName,
          target: null,
          data: {
            scaleDomain: zoomedDomain
          }
        })
      }
    })
    : () => {}

  return () => {
    destroy$.next(undefined)
    unregister()
  }
}
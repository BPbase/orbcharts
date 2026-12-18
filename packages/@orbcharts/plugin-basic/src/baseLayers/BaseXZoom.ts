import { panelAreas, panelAt, rebaseZoomOffset } from '../utils/panel/layout'
import type { ContainerPositionScaled } from '../types'
import * as d3 from 'd3'
import { combineLatest, debounceTime, takeUntil, Observable, Subject } from 'rxjs'
import type { BaseLayerFn } from '../types/BaseLayer'
import type { Layout, XYAxis } from '../types/PluginParams'
import type { EventData } from '@orbcharts/core'
import { createValueToAxisScale } from '../utils/d3Scale'
import { directPanUpdates, isPanGesture } from '../utils/directPan'
import { registerZoomTarget } from '../utils/zoomDispatcher'

interface BaseXZoomContext {
  rootSelection: d3.Selection<any, unknown, any, unknown>
  pluginName: string
  layerName: string
  initXAxis$: Observable<XYAxis>
  xyMinMax$: Observable<{
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
  }>
  layout$: Observable<Layout>
  containerPosition$: Observable<ContainerPositionScaled[]>
  eventTrigger$: Subject<EventData>
}

export const createBaseXZoom: BaseLayerFn<BaseXZoomContext> = ({
  rootSelection,
  pluginName,
  layerName,
  initXAxis$,
  xyMinMax$,
  layout$,
  containerPosition$,
  eventTrigger$
}) => {

  const destroy$ = new Subject()

  // Both domains include the configured axis margins, just like the rendered X scale.
  let zoomState: { scale: d3.ScaleLinear<number, number>, bounds: number[] } | undefined
  let areas: ReturnType<typeof panelAreas> = []
  let activeArea: ReturnType<typeof panelAt>
  let previousRange: number[] | undefined
  let lastDomain: number[] | undefined
  let lastTransform = d3.zoomIdentity

  combineLatest({ axis: initXAxis$, extent: xyMinMax$, layout: layout$, positions: containerPosition$ }).pipe(
    debounceTime(0),
    takeUntil(destroy$)
  ).subscribe(({ axis, extent, layout, positions }) => {
    areas = panelAreas({ x: layout.left, y: layout.top, width: layout.width, height: layout.height }, positions)
    const options = {
      minValue: extent.minX, maxValue: extent.maxX, axisWidth: layout.width,
      scaleRange: axis.scaleRange, scaleDomain: axis.scaleDomain
    }
    const scale = createValueToAxisScale(options).range(previousRange ?? [layout.left, layout.left + layout.width])
    const full = createValueToAxisScale({ ...options, scaleDomain: ['min', 'max'] }).domain()
    const [left, right] = scale.domain()
    zoomState = { scale, bounds: [Math.min(left, full[0]), Math.max(right, full[1])] }
  })

  // 根 svg 共用的縮放分派（見 utils/zoomDispatcher.ts），避免與其他 Plugin 的縮放互相覆蓋
  const rootNode = rootSelection.node() as Element | null
  const unregister = rootNode
    ? registerZoomTarget(rootNode, {
      hitTest: (x, y) => {
        activeArea = panelAt(areas, x, y)
        return !!activeArea
      },
      prepareTransform: current => {
        if (!activeArea || !zoomState) return current
        const next = [activeArea.x, activeArea.x + activeArea.width]
        zoomState.scale.range(next)
        const prior = previousRange
        previousRange = next
        if (!prior || (prior[0] === next[0] && prior[1] === next[1])) return current
        const x = rebaseZoomOffset(current.x, current.k, prior, next)
        lastTransform = new d3.ZoomTransform(current.k, x, current.y)
        return lastTransform
      },
      onZoom: event => {
        if (!zoomState) return
        const { scale, bounds } = zoomState
        const transform = event.transform
        const [left, right] = transform.rescaleX(scale).domain()
        const span = Math.min(right - left, bounds[1] - bounds[0])
        const start = Math.max(bounds[0], Math.min(left, bounds[1] - span))
        const end = start + span
        if (!Number.isFinite(end) || !(end > start)) {
          Object.assign(transform, lastTransform)
          return
        }
        if (left < bounds[0] || right > bounds[1]) {
          const [baseLeft, baseRight] = scale.domain()
          const k = (baseRight - baseLeft) / span
          Object.assign(transform, { k, x: scale.range()[0] - k * scale(start) })
        }
        lastTransform = transform
        if (lastDomain?.[0] === start && lastDomain[1] === end) return
        const zoomedDomain: [number, number] = [start, end]
        lastDomain = zoomedDomain
        if (isPanGesture(event.sourceEvent)) {
          directPanUpdates.add(zoomedDomain)
        }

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
import { createHighlightValues } from '../../../../../../shared/highlightValues'
import { createMarkEnter } from '../../../../../../shared/markEnter'
import {
  combineLatest,
  map,
  debounceTime,
  takeUntil,
  Observable,
  Subject
} from 'rxjs'
import type { EventData, Size, Theme } from '@orbcharts/core'
import { prepareCanvasContext } from '@orbcharts/core'
import type { NetworkPlotArcDiagramParams } from '../types'
import type { ComputedData, ComputedDatumGraphNode, ComputedDatumGraphEdge } from '../../../types/ComputedData'
import type { GraphicStyles, Layout } from '../../../types/PluginParams'
import { getDatumColor } from '../../../utils/orbchartsUtils'
import { getD3TransitionEase } from '../../../utils/d3Utils'
import { bindCanvasHoverEvents } from '../../../utils/canvasHoverEvents'
import { createDrawScheduler } from '../../../baseLayers/bubbleCanvasUtils'
import {
  computeArcDiagramLayout,
  type ArcDiagramNodeDatum,
  type ArcDiagramEdgeDatum
} from '../networkLayout'
import {
  HORIZONTAL_LABEL_ROTATION_RAD,
  makeArcDiagramPath,
  createArcEdgeEventTarget
} from './ArcDiagram'

interface ArcDiagramCanvasContext {
  canvas: HTMLCanvasElement
  pluginName: string
  layerName: string
  size$: Observable<Size>
  layout$: Observable<Layout>
  visibleComputedData$: Observable<ComputedData<'graph'>>
  layerParams$: Observable<NetworkPlotArcDiagramParams>
  theme$: Observable<Theme>
  fontSizePx$: Observable<number>
  graphHighlightNodes$: Observable<ComputedDatumGraphNode[]>
  graphHighlightEdges$: Observable<ComputedDatumGraphEdge[]>
  styles$: Observable<GraphicStyles>
  eventTrigger$: Subject<EventData<'graph'>>
}

type HitTarget =
  | { kind: 'node', id: string, node: ArcDiagramNodeDatum }
  | { kind: 'edge', id: string, edge: ArcDiagramEdgeDatum }

function getCanvasFont (canvas: HTMLCanvasElement, fontSizePx: number): string {
  const style = getComputedStyle(canvas)
  return `${style.fontStyle || 'normal'} ${style.fontWeight || 'normal'} ${fontSizePx}px ${style.fontFamily || 'sans-serif'}`
}

export function createArcDiagramCanvas ({
  canvas,
  pluginName,
  layerName,
  size$,
  layout$,
  visibleComputedData$,
  layerParams$,
  theme$,
  fontSizePx$,
  graphHighlightNodes$,
  graphHighlightEdges$,
  styles$,
  eventTrigger$
}: ArcDiagramCanvasContext) {
  const destroy$ = new Subject<void>()

  let size: Size = { width: 0, height: 0 }
  let layout: Layout | null = null
  let currentParams: NetworkPlotArcDiagramParams | null = null
  let currentTheme: Theme | null = null
  let currentBaseline = 0
  let nodes: ArcDiagramNodeDatum[] = []
  let edges: ArcDiagramEdgeDatum[] = []
  let edgePaths: Array<{ edge: ArcDiagramEdgeDatum, path: Path2D }> = []
  let font = ''
  const motion = createHighlightValues(() => draw())
  const enter = createMarkEnter(() => draw())

  let highlightNodeIds = new Set<string>()
  let highlightEdgeIds = new Set<string>()
  let unhighlightedOpacity = 0.3

  const draw = () => {
    motion.beginFrame()
    const ctx = prepareCanvasContext(canvas, size)
    if (!ctx || !layout || !currentParams || !currentTheme) return

    const hasNodeHl = highlightNodeIds.size > 0
    const hasEdgeHl = highlightEdgeIds.size > 0
    const activeNodeIds = new Set<string>(highlightNodeIds)

    if (hasEdgeHl) {
      for (const e of edges) {
        if (highlightEdgeIds.has(e.id)) {
          activeNodeIds.add(e.source.id)
          activeNodeIds.add(e.target.id)
        }
      }
    } else if (hasNodeHl) {
      for (const e of edges) {
        if (highlightNodeIds.has(e.source.id) || highlightNodeIds.has(e.target.id)) {
          activeNodeIds.add(e.source.id)
          activeNodeIds.add(e.target.id)
        }
      }
    }

    const isHorizontal = currentParams.direction === 'horizontal'
    const labelGap = currentParams.nodeRadius + currentParams.labelOffset

    ctx.save()
    ctx.translate(layout.left, layout.top)

    // 1. 弧線
    for (const edge of edges) {
      let alpha = currentParams.arcOpacity
      if (hasNodeHl || hasEdgeHl) {
        const connected = hasEdgeHl
          ? highlightEdgeIds.has(edge.id)
          : (highlightNodeIds.has(edge.source.id) || highlightNodeIds.has(edge.target.id))
        alpha = connected
          ? Math.min(1, currentParams.arcOpacity + 0.4)
          : currentParams.arcOpacity * unhighlightedOpacity
      }
      ctx.save()
      ctx.globalAlpha = motion.value('edge:' + edge.id, alpha) * enter.alpha('edge:' + edge.id)
      ctx.strokeStyle = getDatumColor({ colorType: currentParams.arcColorType, datum: edge.source.datum, theme: currentTheme })
      ctx.lineWidth = edge.strokeWidth
      ctx.beginPath()
      if (isHorizontal) {
        const midX = (edge.source.x + edge.target.x) / 2
        ctx.ellipse(midX, currentBaseline, edge.rx, edge.ry, 0, Math.PI, 0, false)
      } else {
        const midY = (edge.source.y + edge.target.y) / 2
        ctx.ellipse(currentBaseline, midY, edge.rx, edge.ry, 0, -Math.PI / 2, Math.PI / 2, false)
      }
      ctx.stroke()
      ctx.restore()
    }

    // 2. 節點圓點
    for (const node of nodes) {
      const alpha = (!hasNodeHl && !hasEdgeHl) || activeNodeIds.has(node.id)
        ? 1
        : unhighlightedOpacity
      ctx.save()
      ctx.globalAlpha = motion.value('node:' + node.id, alpha) * enter.alpha('node:' + node.id)
      ctx.beginPath()
      ctx.arc(node.x, node.y, currentParams.nodeRadius, 0, Math.PI * 2)
      ctx.fillStyle = node.datum.color
      ctx.fill()
      const stroke = getDatumColor({ colorType: currentParams.nodeStrokeColorType, datum: node.datum, theme: currentTheme })
      if (currentParams.nodeStrokeWidth > 0 && stroke !== 'none') {
        ctx.strokeStyle = stroke
        ctx.lineWidth = currentParams.nodeStrokeWidth
        ctx.stroke()
      }
      ctx.restore()
    }

    // 3. 標籤
    if (currentParams.labelVisible) {
      ctx.font = font
      ctx.textBaseline = 'middle'
      ctx.fontKerning = 'normal'
      for (const node of nodes) {
        const alpha = (!hasNodeHl && !hasEdgeHl) || activeNodeIds.has(node.id)
          ? 1
          : unhighlightedOpacity
        ctx.save()
        ctx.globalAlpha = motion.value('node:' + node.id, alpha) * enter.alpha('node:' + node.id)
        ctx.fillStyle = getDatumColor({ colorType: currentParams.labelColorType, datum: node.datum, theme: currentTheme })
        if (isHorizontal) {
          ctx.translate(node.x, node.y + labelGap)
          ctx.rotate(HORIZONTAL_LABEL_ROTATION_RAD)
          ctx.textAlign = 'left'
          ctx.fillText(node.datum.name, 0, 0)
        } else {
          ctx.textAlign = 'right'
          ctx.fillText(node.datum.name, node.x - labelGap, node.y)
        }
        ctx.restore()
      }
    }

    ctx.restore()
  }

  const scheduler = createDrawScheduler(draw)

  combineLatest({
    size: size$,
    layout: layout$,
    visibleComputedData: visibleComputedData$,
    layerParams: layerParams$,
    theme: theme$,
    fontSizePx: fontSizePx$,
    styles: styles$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0)
  ).subscribe(data => {

    size = data.size
    layout = data.layout
    currentParams = data.layerParams
    currentTheme = data.theme
    font = getCanvasFont(canvas, data.fontSizePx)

    const diagram = computeArcDiagramLayout({
      layout: data.layout,
      visibleComputedData: data.visibleComputedData,
      layerParams: data.layerParams,
      fontSizePx: data.fontSizePx
    })
    currentBaseline = diagram.baseline
    nodes = diagram.nodes
    edges = diagram.edges
    edgePaths = edges.map(edge => ({
      edge,
      path: new Path2D(makeArcDiagramPath(edge, diagram.direction, diagram.baseline))
    }))

    enter.update([
      ...nodes.map(n => 'node:' + n.id),
      ...edges.map(e => 'edge:' + e.id)
    ], data.styles.transitionDuration, getD3TransitionEase(data.styles.transitionEase))
  })

  combineLatest({
    highlightNodes: graphHighlightNodes$.pipe(map(data => data.map(d => d.id))),
    highlightEdges: graphHighlightEdges$.pipe(map(data => data.map(d => d.id))),
    styles: styles$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0)
  ).subscribe(data => {
    highlightNodeIds = new Set(data.highlightNodes)
    highlightEdgeIds = new Set(data.highlightEdges)
    unhighlightedOpacity = data.styles.unhighlightedOpacity
    motion.update(data.highlightNodes.length || data.highlightEdges.length ? data.styles.highlightEnterDuration : data.styles.highlightLeaveDuration)
  })

  const hitTestCtx = document.createElement('canvas').getContext('2d')

  const events = bindCanvasHoverEvents<HitTarget>({
    canvas,
    hitTest: (mouseX, mouseY) => {
      if (!layout || !currentParams) return null
      const localX = mouseX - layout.left
      const localY = mouseY - layout.top

      const hitR = Math.max(currentParams.nodeRadius + 4, 10)
      const hitRSq = hitR * hitR
      for (let i = nodes.length - 1; i >= 0; i--) {
        const node = nodes[i]
        const dx = localX - node.x
        const dy = localY - node.y
        if (dx * dx + dy * dy <= hitRSq) {
          return { kind: 'node', id: `node:${node.id}`, node }
        }
      }

      if (hitTestCtx) {
        for (let i = edgePaths.length - 1; i >= 0; i--) {
          const item = edgePaths[i]
          hitTestCtx.lineWidth = Math.max(item.edge.strokeWidth + 6, 8)
          if (hitTestCtx.isPointInStroke(item.path, localX, localY)) {
            return { kind: 'edge', id: `edge:${item.edge.id}`, edge: item.edge }
          }
        }
      }
      return null
    },
    isSameTarget: (a, b) => a.id === b.id,
    emit: (eventName, target, event) => {
      const payloadTarget = target.kind === 'node'
        ? target.node.datum
        : createArcEdgeEventTarget(target.edge)
      eventTrigger$.next({
        eventName,
        pluginName,
        layerName,
        target: payloadTarget as any,
        event
      } as EventData<'graph'>)
    },
    stopPropagation: true
  })

  return () => {
    destroy$.next()
    motion.stop()
    enter.stop()
    scheduler.stop()
    events.destroy()
  }
}

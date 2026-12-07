import { createHighlightValues } from '../../../../../../shared/highlightValues'
import { createMarkEnter } from '../../../../../../shared/markEnter'
import {
  combineLatest,
  debounceTime,
  map,
  Subject,
  takeUntil
} from 'rxjs'
import type { Observable } from 'rxjs'
import type { EventData, Size, Theme } from '@orbcharts/core'
import { prepareCanvasContext } from '@orbcharts/core'
import type {
  ComputedDatumGraphEdge,
  ComputedDatumGraphNode,
  ComputedGraphData,
  GraphicStyles,
  Layout
} from '../types'
import type { FlowLayerParams, FlowLinkDatum, FlowNodeDatum } from '../flowLayout'
import {
  computeFlowLabelPosition,
  computeFlowLayout,
  createFlowLinkEventTarget,
  hitTestFlowNode
} from '../flowLayout'
import {
  bindCanvasHoverEvents,
  createDrawScheduler,
  getCanvasFont,
  getD3Ease,
  getDatumColor,
  getThemeColor
} from '../../../utils/flowUtils'

export interface FlowCanvasRendererContext {
  canvas: HTMLCanvasElement
  pluginName: string
  layerName: string
  size$: Observable<Size>
  layout$: Observable<Layout>
  visibleComputedData$: Observable<ComputedGraphData>
  layerParams$: Observable<FlowLayerParams>
  styles$: Observable<GraphicStyles>
  theme$: Observable<Theme>
  fontSizePx$: Observable<number>
  graphHighlightNodes$: Observable<ComputedDatumGraphNode[]>
  graphHighlightEdges$: Observable<ComputedDatumGraphEdge[]>
  eventTrigger$: Subject<EventData>
}

interface BuiltFlowLink {
  link: FlowLinkDatum
  path: Path2D
}

type HitTarget =
  | { kind: 'node', id: string, node: FlowNodeDatum }
  | { kind: 'link', id: string, link: FlowLinkDatum }

function drawRoundedRect (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(Math.max(0, r), w / 2, h / 2)
  ctx.beginPath()
  if (radius <= 0) {
    ctx.rect(x, y, w, h)
  } else {
    ctx.moveTo(x + radius, y)
    ctx.lineTo(x + w - radius, y)
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius)
    ctx.lineTo(x + w, y + h - radius)
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h)
    ctx.lineTo(x + radius, y + h)
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius)
    ctx.lineTo(x, y + radius)
    ctx.quadraticCurveTo(x, y, x + radius, y)
  }
  ctx.closePath()
}

export function createFlowCanvas ({
  canvas,
  pluginName,
  layerName,
  size$,
  layout$,
  visibleComputedData$,
  layerParams$,
  styles$,
  theme$,
  fontSizePx$,
  graphHighlightNodes$,
  graphHighlightEdges$,
  eventTrigger$
}: FlowCanvasRendererContext) {
  const destroy$ = new Subject<void>()

  let size: Size = { width: 0, height: 0 }
  let layout: Layout | null = null
  let currentParams: FlowLayerParams | null = null
  let currentTheme: Theme | null = null
  let font = '14px sans-serif'

  let nodes: FlowNodeDatum[] = []
  let builtLinks: BuiltFlowLink[] = []
  const motion = createHighlightValues(() => draw())
  const enter = createMarkEnter(() => draw())

  let highlightNodeIds = new Set<string>()
  let highlightEdgeIds = new Set<string>()
  let unhighlightedOpacity = 0.25

  const draw = () => {
    motion.beginFrame()
    const ctx = prepareCanvasContext(canvas, size)
    if (!ctx || !layout || !currentParams || !currentTheme) return

    const hasHl = highlightNodeIds.size > 0 || highlightEdgeIds.size > 0
    const activeNodeIds = new Set<string>(highlightNodeIds)
    const activeLinkIds = new Set<string>(highlightEdgeIds)

    if (hasHl) {
      for (const item of builtLinks) {
        const link = item.link
        if (highlightNodeIds.has(link.sourceId) || highlightNodeIds.has(link.targetId)) {
          activeLinkIds.add(link.id)
          activeNodeIds.add(link.sourceId)
          activeNodeIds.add(link.targetId)
        }
        if (highlightEdgeIds.has(link.id)) {
          activeNodeIds.add(link.sourceId)
          activeNodeIds.add(link.targetId)
        }
      }
    }

    ctx.save()
    ctx.translate(layout.left, layout.top)

    // 1. 流量帶（未高亮先畫、高亮置頂，與 SVG 版一致）
    const normalLinks: BuiltFlowLink[] = []
    const activeLinks: BuiltFlowLink[] = []
    for (const item of builtLinks) {
      if (hasHl && activeLinkIds.has(item.link.id)) {
        activeLinks.push(item)
      } else {
        normalLinks.push(item)
      }
    }

    for (const item of [...normalLinks, ...activeLinks]) {
      const link = item.link
      const alpha = !hasHl
        ? currentParams.linkOpacity
        : activeLinkIds.has(link.id)
          ? currentParams.linkHighlightOpacity
          : unhighlightedOpacity * currentParams.linkOpacity

      const sourceColor = getDatumColor({ colorType: currentParams.nodeColorType, datumColor: link.sourceNode.datum.color, theme: currentTheme })
      const targetColor = getDatumColor({ colorType: currentParams.nodeColorType, datumColor: link.targetNode.datum.color, theme: currentTheme })

      let strokeStyle: string | CanvasGradient
      if (currentParams.linkColorMode === 'gradient') {
        const grad = ctx.createLinearGradient(link.sourceNode.x1, link.y0, link.targetNode.x0, link.y1)
        grad.addColorStop(0, sourceColor)
        grad.addColorStop(1, targetColor)
        strokeStyle = grad
      } else if (currentParams.linkColorMode === 'target') {
        strokeStyle = targetColor
      } else if (currentParams.linkColorMode === 'data') {
        strokeStyle = link.edgeDatum.color
      } else {
        strokeStyle = sourceColor
      }

      ctx.save()
      ctx.globalAlpha = motion.value('link:' + link.id, alpha) * enter.alpha('link:' + link.id)
      ctx.strokeStyle = strokeStyle
      ctx.lineWidth = link.width
      ctx.stroke(item.path)
      ctx.restore()
    }

    // 2. 節點矩形
    for (const node of nodes) {
      const alpha = !hasHl || activeNodeIds.has(node.id) ? 1 : unhighlightedOpacity
      const fillColor = getDatumColor({ colorType: currentParams.nodeColorType, datumColor: node.datum.color, theme: currentTheme })
      ctx.save()
      ctx.globalAlpha = motion.value('node:' + node.id, alpha) * enter.alpha('node:' + node.id)
      ctx.fillStyle = fillColor
      drawRoundedRect(
        ctx,
        node.x0,
        node.y0,
        Math.max(1, node.x1 - node.x0),
        Math.max(1, node.y1 - node.y0),
        currentParams.nodeBorderRadius
      )
      ctx.fill()
      ctx.restore()
    }

    // 3. 節點標籤
    if (currentParams.labelVisible) {
      const themeLabelColor = getThemeColor(currentParams.labelColorType, currentTheme)
      ctx.font = font
      ctx.textBaseline = 'middle'
      ctx.fontKerning = 'normal'
      for (const node of nodes) {
        const alpha = !hasHl || activeNodeIds.has(node.id) ? 1 : unhighlightedOpacity
        const pos = computeFlowLabelPosition(node, layout.width, currentParams.labelOffset, currentParams.labelPosition)
        ctx.save()
        ctx.globalAlpha = motion.value('node:' + node.id, alpha) * enter.alpha('node:' + node.id)
        ctx.fillStyle = currentParams.labelColorType === 'data' ? node.datum.color : themeLabelColor
        ctx.textAlign = pos.anchor === 'start' ? 'left' : 'right'
        ctx.fillText(node.datum.name, pos.x, pos.y)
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
    styles: styles$,
    theme: theme$,
    fontSizePx: fontSizePx$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0)
  ).subscribe(data => {

    size = data.size
    layout = data.layout
    currentParams = data.layerParams
    currentTheme = data.theme
    font = getCanvasFont(canvas, data.fontSizePx)

    const flow = computeFlowLayout({
      layout: data.layout,
      visibleComputedData: data.visibleComputedData,
      layerParams: data.layerParams
    })
    nodes = flow.nodes
    builtLinks = flow.links.map(link => ({
      link,
      path: new Path2D(link.path)
    }))

    enter.update([
      ...nodes.map(n => 'node:' + n.id),
      ...builtLinks.map(l => 'link:' + l.link.id)
    ], data.styles.transitionDuration, getD3Ease(data.styles.transitionEase))
  })

  combineLatest({
    highlightNodes: graphHighlightNodes$.pipe(map(list => list.map(d => d.id))),
    highlightEdges: graphHighlightEdges$.pipe(map(list => list.map(d => d.id))),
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
      if (!layout) return null
      const localX = mouseX - layout.left
      const localY = mouseY - layout.top

      const hitNode = hitTestFlowNode(nodes, localX, localY)
      if (hitNode) {
        return { kind: 'node', id: `node:${hitNode.id}`, node: hitNode }
      }

      if (hitTestCtx) {
        for (let i = builtLinks.length - 1; i >= 0; i--) {
          const item = builtLinks[i]
          hitTestCtx.lineWidth = Math.max(4, item.link.width)
          if (hitTestCtx.isPointInStroke(item.path, localX, localY)) {
            return { kind: 'link', id: `link:${item.link.id}`, link: item.link }
          }
        }
      }

      return null
    },
    isSameTarget: (a, b) => a.id === b.id,
    emit: (eventName, hit, event) => {
      const target = hit.kind === 'node'
        ? hit.node.datum
        : createFlowLinkEventTarget(hit.link)
      eventTrigger$.next({
        eventName,
        pluginName,
        layerName,
        target,
        event
      })
    }
  })

  return () => {
    destroy$.next()
    destroy$.complete()
    motion.stop()
    enter.stop()
    scheduler.stop()
    events.destroy()
  }
}

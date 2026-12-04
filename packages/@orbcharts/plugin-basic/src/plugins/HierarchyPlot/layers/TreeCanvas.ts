import * as d3 from 'd3'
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
import type { HierarchyPlotTreeParams } from '../types'
import type { ComputedData, ComputedDatumTree } from '../../../types/ComputedData'
import type { GraphicStyles, Layout } from '../../../types/PluginParams'
import { getColor, getDatumColor } from '../../../utils/orbchartsUtils'
import { getD3TransitionEase } from '../../../utils/d3Utils'
import { createCanvasTransition } from '../../../utils/canvasTransition'
import { bindCanvasHoverEvents } from '../../../utils/canvasHoverEvents'
import { createCanvasBubbleHighlight, createDrawScheduler } from '../../../baseLayers/bubbleCanvasUtils'
import {
  computeTreeLayout,
  type TreeNodeDatum,
  type TreeLinkDatum
} from '../hierarchyLayout'
import { getCanvasFont } from '../breadcrumbUtils'

interface TreeCanvasContext {
  canvas: HTMLCanvasElement
  pluginName: string
  layerName: string
  size$: Observable<Size>
  layout$: Observable<Layout>
  visibleComputedData$: Observable<ComputedData<'tree'>>
  layerParams$: Observable<HierarchyPlotTreeParams>
  theme$: Observable<Theme>
  fontSizePx$: Observable<number>
  treeHighlight$: Observable<ComputedDatumTree[]>
  styles$: Observable<GraphicStyles>
  eventTrigger$: Subject<EventData<'tree'>>
}

interface TreeNodeRenderItem extends TreeNodeDatum {
  strokeColor: string
  labelColor: string
  alpha: number
}

function anchorToCanvasAlign (anchor: 'start' | 'middle' | 'end'): CanvasTextAlign {
  if (anchor === 'start') return 'left'
  if (anchor === 'end') return 'right'
  return 'center'
}

export function createTreeCanvas ({
  canvas,
  pluginName,
  layerName,
  size$,
  layout$,
  visibleComputedData$,
  layerParams$,
  theme$,
  fontSizePx$,
  treeHighlight$,
  styles$,
  eventTrigger$
}: TreeCanvasContext) {
  const destroy$ = new Subject<void>()

  let size: Size = { width: 0, height: 0 }
  let layout: Layout | null = null
  let currentParams: HierarchyPlotTreeParams | null = null
  let currentLinkStroke = '#94a3b8'
  let currentCenterX = 0
  let currentCenterY = 0
  let currentLinkPairs: Array<{ id: string, sourceId: string, targetId: string }> = []
  let font = ''

  const drawItems = (nodes: TreeNodeRenderItem[]) => {
    const ctx = prepareCanvasContext(canvas, size)
    if (!ctx || !layout || !currentParams) return

    const nodeMap = new Map<string, TreeNodeRenderItem>()
    for (const node of nodes) {
      nodeMap.set(node.id, node)
    }

    ctx.save()
    ctx.translate(layout.left, layout.top)

    // 1. 繪製連線
    if (currentParams.linkWidth > 0 && currentLinkStroke !== 'none') {
      ctx.save()
      if (currentParams.layout === 'radial') {
        ctx.translate(currentCenterX, currentCenterY)
      }
      ctx.strokeStyle = currentLinkStroke
      ctx.lineWidth = currentParams.linkWidth

      const radialGen = d3.linkRadial<TreeLinkDatum, TreeNodeDatum>()
        .angle(d => d.rawX)
        .radius(d => d.rawY)
        .context(ctx)
      const verticalGen = d3.linkVertical<TreeLinkDatum, TreeNodeDatum>()
        .x(d => d.x)
        .y(d => d.y)
        .context(ctx)
      const horizontalGen = d3.linkHorizontal<TreeLinkDatum, TreeNodeDatum>()
        .x(d => d.x)
        .y(d => d.y)
        .context(ctx)

      for (const pair of currentLinkPairs) {
        const source = nodeMap.get(pair.sourceId)
        const target = nodeMap.get(pair.targetId)
        if (!source || !target) continue

        const sourceOp = highlight.getOpacity(source.id, 1)
        const targetOp = highlight.getOpacity(target.id, 1)
        const linkHighlightFactor = Math.max(sourceOp, targetOp)
        const opacity = currentParams.linkOpacity * linkHighlightFactor * Math.min(source.alpha, target.alpha)
        if (opacity <= 0) continue

        ctx.globalAlpha = opacity
        ctx.beginPath()
        const linkDatum: TreeLinkDatum = { id: pair.id, source, target }
        if (currentParams.layout === 'radial') {
          radialGen(linkDatum)
        } else if (currentParams.layout === 'vertical') {
          verticalGen(linkDatum)
        } else {
          horizontalGen(linkDatum)
        }
        ctx.stroke()
      }
      ctx.restore()
    }

    // 2. 繪製節點與標籤
    for (const node of nodes) {
      const opacity = highlight.getOpacity(node.id, 1) * node.alpha
      if (opacity <= 0) continue

      ctx.save()
      ctx.globalAlpha = opacity
      ctx.translate(node.x, node.y)

      // 節點圓點
      ctx.beginPath()
      ctx.arc(0, 0, currentParams.nodeRadius, 0, Math.PI * 2)
      ctx.fillStyle = node.datum.color
      ctx.fill()
      if (currentParams.nodeStrokeWidth > 0 && node.strokeColor !== 'none') {
        ctx.strokeStyle = node.strokeColor
        ctx.lineWidth = currentParams.nodeStrokeWidth
        ctx.stroke()
      }

      // 標籤文字
      if (currentParams.labelVisible) {
        ctx.save()
        if (node.labelRotation) {
          ctx.rotate(node.labelRotation)
        }
        ctx.font = font
        ctx.textAlign = anchorToCanvasAlign(node.labelAnchor)
        ctx.textBaseline = 'middle'
        ctx.fontKerning = 'normal'
        ctx.fillStyle = node.labelColor
        ctx.fillText(node.datum.name, node.labelDx, node.labelDy)
        ctx.restore()
      }

      ctx.restore()
    }

    ctx.restore()
  }

  const scheduler = createDrawScheduler(() => drawItems(transition.getCurrent()))
  const highlight = createCanvasBubbleHighlight(scheduler.request)

  const transition = createCanvasTransition<TreeNodeRenderItem>({
    key: d => d.id,
    enter: target => ({
      ...target,
      alpha: 0
    }),
    interpolate: (from, to, t) => ({
      ...to,
      x: from.x + (to.x - from.x) * t,
      y: from.y + (to.y - from.y) * t,
      rawX: from.rawX + (to.rawX - from.rawX) * t,
      rawY: from.rawY + (to.rawY - from.rawY) * t,
      labelRotation: from.labelRotation + (to.labelRotation - from.labelRotation) * t,
      alpha: from.alpha + (to.alpha - from.alpha) * t
    }),
    draw: drawItems
  })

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
    currentLinkStroke = getColor(data.layerParams.linkColorType, data.theme)
    font = getCanvasFont(canvas, data.fontSizePx)

    const tree = computeTreeLayout({
      layout: data.layout,
      visibleComputedData: data.visibleComputedData,
      layerParams: data.layerParams,
      fontSizePx: data.fontSizePx
    })

    currentCenterX = tree.centerX
    currentCenterY = tree.centerY
    currentLinkPairs = tree.links.map(l => ({
      id: l.id,
      sourceId: l.source.id,
      targetId: l.target.id
    }))

    const items: TreeNodeRenderItem[] = tree.nodes.map(node => ({
      ...node,
      strokeColor: getDatumColor({
        colorType: data.layerParams.nodeStrokeColorType,
        datum: node.datum,
        theme: data.theme
      }),
      labelColor: getDatumColor({
        colorType: data.layerParams.labelColorType,
        datum: node.datum,
        theme: data.theme
      }),
      alpha: 1
    }))

    transition.update(items, {
      duration: data.styles.transitionDuration,
      ease: getD3TransitionEase(data.styles.transitionEase)
    })
  })

  combineLatest({
    highlight: treeHighlight$.pipe(map(data => data.map(d => d.id))),
    styles: styles$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0)
  ).subscribe(data => {
    highlight.update(data.highlight, data.styles.unhighlightedOpacity)
  })

  const events = bindCanvasHoverEvents<TreeNodeRenderItem>({
    canvas,
    hitTest: (mouseX, mouseY) => {
      if (!layout || !currentParams) return null
      const localX = mouseX - layout.left
      const localY = mouseY - layout.top
      const hitRadius = Math.max(currentParams.nodeRadius + 5, 10)
      const hitRadiusSq = hitRadius * hitRadius
      const items = transition.getCurrent()

      let closest: TreeNodeRenderItem | null = null
      let minDistSq = hitRadiusSq
      for (const node of items) {
        const dx = localX - node.x
        const dy = localY - node.y
        const distSq = dx * dx + dy * dy
        if (distSq <= minDistSq) {
          minDistSq = distSq
          closest = node
        }
      }
      return closest
    },
    isSameTarget: (a, b) => a.id === b.id,
    emit: (eventName, node, event) => {
      eventTrigger$.next({
        eventName,
        pluginName,
        layerName,
        target: node.datum,
        event
      } as EventData<'tree'>)
    },
    stopPropagation: true
  })

  return () => {
    destroy$.next()
    scheduler.stop()
    transition.stop()
    highlight.stop()
    events.destroy()
  }
}

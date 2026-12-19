import * as d3 from 'd3'
import {
  combineLatest,
  map,
  debounceTime,
  takeUntil,
  Observable,
  Subject,
  BehaviorSubject
} from 'rxjs'
import type { EventData, Size, Theme } from '@orbcharts/core'
import { prepareCanvasContext } from '@orbcharts/core'
import type { HierarchyPlotCirclePackParams } from '../types'
import type { ComputedData, ComputedDatumTree } from '../../../types/ComputedData'
import type { GraphicStyles, Layout } from '../../../types/PluginParams'
import { getColor } from '../../../utils/orbchartsUtils'
import { getD3TransitionEase } from '../../../utils/d3Utils'
import { bindCanvasHoverEvents } from '../../../utils/canvasHoverEvents'
import { createCanvasBubbleHighlight, createDrawScheduler } from '../../../baseLayers/bubbleCanvasUtils'
import {
  computeCirclePackLayout,
  projectCirclePackNodes,
  hitTestCirclePack,
  findHierarchyNodeById,
  getAncestorPath,
  computeBreadcrumbLayout,
  type CirclePackNodeDatum,
  type CirclePackView,
  type ProjectedCirclePackNode,
  type BreadcrumbItem
} from '../hierarchyLayout'
import {
  getCirclePackFillOpacity,
  getCirclePackStrokeOpacity,
  computeCirclePackLabelInfo,
  resolveCirclePackZoomTarget
} from './CirclePack'
import { drawBreadcrumbCanvas, hitTestBreadcrumb, getCanvasFont } from '../breadcrumbUtils'

interface CirclePackCanvasContext {
  canvas: HTMLCanvasElement
  pluginName: string
  layerName: string
  size$: Observable<Size>
  layout$: Observable<Layout>
  visibleComputedData$: Observable<ComputedData<'tree'>>
  layerParams$: Observable<HierarchyPlotCirclePackParams>
  theme$: Observable<Theme>
  fontSizePx$: Observable<number>
  treeHighlight$: Observable<ComputedDatumTree[]>
  styles$: Observable<GraphicStyles>
  eventTrigger$: Subject<EventData<'tree'>>
}

type HitTarget =
  | { kind: 'circle', id: string, node: ProjectedCirclePackNode }
  | { kind: 'breadcrumb', id: string, item: BreadcrumbItem }

export function createCirclePackCanvas ({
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
}: CirclePackCanvasContext) {
  const destroy$ = new Subject<void>()
  const focusId$ = new BehaviorSubject<string | null>(null)

  let size: Size = { width: 0, height: 0 }
  let layout: Layout | null = null
  let currentParams: HierarchyPlotCirclePackParams | null = null
  let currentTheme: Theme | null = null
  let currentFontSizePx = 14
  let currentHeaderHeight = 0
  let currentCenterX = 0
  let currentCenterY = 0
  let currentDiameter = 0
  let currentRootId = ''
  let currentFocusId = ''
  let currentNodes: CirclePackNodeDatum[] = []
  let currentProjected: ProjectedCirclePackNode[] = []
  let currentView: CirclePackView | null = null
  let breadcrumbItems: BreadcrumbItem[] = []
  let zoomTimer: d3.Timer | null = null

  const draw = () => {
    const ctx = prepareCanvasContext(canvas, size)
    if (!ctx || !layout || !currentParams || !currentTheme) return

    const strokeColor = getColor(currentParams.strokeColorType, currentTheme)
    const regularFont = getCanvasFont(canvas, currentFontSizePx, '400')
    const boldFont = getCanvasFont(canvas, currentFontSizePx, '600')

    ctx.save()
    ctx.translate(layout.left, layout.top)

    // 1. 裁切圓形繪製區域（縮放時避免鄰近圓形超出繪圖區或蓋住麵包屑）
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, currentHeaderHeight, Math.max(0, layout.width), Math.max(0, layout.height - currentHeaderHeight))
    ctx.clip()

    for (const node of currentProjected) {
      if (node.screenR <= 0) continue
      const opacity = highlight.getOpacity(node.id, 1)
      if (opacity <= 0) continue

      ctx.beginPath()
      ctx.arc(node.screenX, node.screenY, node.screenR, 0, Math.PI * 2)
      ctx.fillStyle = node.datum.color
      ctx.globalAlpha = highlight.getOpacity(node.id, getCirclePackFillOpacity(node))
      ctx.fill()

      if (currentParams.strokeWidth > 0 && strokeColor !== 'none') {
        ctx.strokeStyle = strokeColor
        ctx.lineWidth = currentParams.strokeWidth
        ctx.globalAlpha = highlight.getOpacity(node.id, getCirclePackStrokeOpacity(node))
        ctx.stroke()
      }
    }

    // 2. 繪製文字標籤
    if (currentParams.labelVisible) {
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fontKerning = 'normal'

      for (const node of currentProjected) {
        const info = computeCirclePackLabelInfo(
          node,
          currentFocusId,
          currentParams.zoomable,
          currentFontSizePx,
          currentTheme,
          currentParams
        )
        if (!info.visible) continue
        const opacity = highlight.getOpacity(node.id, 1)
        if (opacity <= 0) continue

        ctx.globalAlpha = opacity
        ctx.font = info.fontWeight === '600' ? boldFont : regularFont
        ctx.fillStyle = info.fill
        ctx.fillText(info.text, node.screenX, node.screenY)
      }
    }

    ctx.restore()

    // 3. 繪製麵包屑導覽列（縮放模式）
    if (currentParams.zoomable && breadcrumbItems.length) {
      ctx.globalAlpha = 1
      drawBreadcrumbCanvas({
        ctx,
        canvas,
        items: breadcrumbItems,
        theme: currentTheme,
        fontSizePx: currentFontSizePx
      })
    }

    ctx.restore()
  }

  const scheduler = createDrawScheduler(draw)
  const highlight = createCanvasBubbleHighlight(scheduler.request)

  const applyView = (view: CirclePackView) => {
    currentView = view
    currentProjected = projectCirclePackNodes(
      currentNodes,
      view,
      currentCenterX,
      currentCenterY,
      currentDiameter
    )
    draw()
  }

  layerParams$
    .pipe(takeUntil(destroy$))
    .subscribe(params => {
      if (!params.zoomable && focusId$.getValue() !== null) {
        focusId$.next(null)
      }
    })

  combineLatest({
    size: size$,
    layout: layout$,
    visibleComputedData: visibleComputedData$,
    layerParams: layerParams$,
    theme: theme$,
    fontSizePx: fontSizePx$,
    styles: styles$,
    focusId: focusId$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0)
  ).subscribe(data => {
    zoomTimer?.stop()
    zoomTimer = null

    size = data.size
    layout = data.layout
    currentParams = data.layerParams
    currentTheme = data.theme
    currentFontSizePx = data.fontSizePx

    const headerGap = 6
    const breadcrumbHeight = Math.round(data.fontSizePx + 14)
    currentHeaderHeight = data.layerParams.zoomable ? breadcrumbHeight + headerGap : 0

    const pack = computeCirclePackLayout({
      layout: data.layout,
      visibleComputedData: data.visibleComputedData,
      layerParams: data.layerParams,
      headerHeight: currentHeaderHeight
    })

    currentCenterX = pack.centerX
    currentCenterY = pack.centerY
    currentDiameter = pack.diameter
    currentNodes = pack.nodes
    currentRootId = pack.root.data.id

    const focusNode = data.layerParams.zoomable
      ? findHierarchyNodeById(pack.root, data.focusId)
      : pack.root
    currentFocusId = focusNode.data.id

    if (data.layerParams.zoomable) {
      const ancestors = getAncestorPath(focusNode)
      const { items } = computeBreadcrumbLayout({
        ancestors,
        width: data.layout.width,
        fontSizePx: data.fontSizePx
      })
      breadcrumbItems = items
    } else {
      breadcrumbItems = []
    }

    const targetView: CirclePackView = [focusNode.x, focusNode.y, Math.max(1e-6, focusNode.r * 2)]
    const fromView: CirclePackView = currentView ?? targetView

    const viewChanged =
      Math.abs(fromView[0] - targetView[0]) > 0.5 ||
      Math.abs(fromView[1] - targetView[1]) > 0.5 ||
      Math.abs(fromView[2] - targetView[2]) > 0.5

    if (data.layerParams.zoomable && viewChanged && data.styles.viewportTransitionDuration > 0) {
      const interp = d3.interpolateZoom(fromView, targetView)
      const duration = data.styles.viewportTransitionDuration
      const ease = getD3TransitionEase(data.styles.transitionEase)
      applyView(fromView)

      zoomTimer = d3.timer(elapsed => {
        const t = Math.min(1, elapsed / duration)
        applyView(interp(ease(t)) as CirclePackView)
        if (t >= 1) {
          zoomTimer?.stop()
          zoomTimer = null
          applyView(targetView)
        }
      })
    } else {
      applyView(targetView)
    }
  })

  combineLatest({
    highlight: treeHighlight$.pipe(map(data => data.map(d => d.id))),
    styles: styles$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0)
  ).subscribe(data => {
    highlight.update(data.highlight, data.styles)
  })

  const events = bindCanvasHoverEvents<HitTarget>({
    canvas,
    hitTest: (mouseX, mouseY) => {
      if (!layout || !currentParams) return null
      const localX = mouseX - layout.left
      const localY = mouseY - layout.top

      if (currentParams.zoomable && breadcrumbItems.length) {
        const crumb = hitTestBreadcrumb(breadcrumbItems, localX, localY)
        if (crumb) {
          return { kind: 'breadcrumb', id: `crumb:${crumb.id}`, item: crumb }
        }
      }

      if (localY < currentHeaderHeight || localY > layout.height || localX < 0 || localX > layout.width) {
        return null
      }

      const hit = hitTestCirclePack(currentProjected, localX, localY)
      if (!hit) return null
      return { kind: 'circle', id: `circle:${hit.id}`, node: hit }
    },
    isSameTarget: (a, b) => a.id === b.id,
    emit: (eventName, target, event) => {
      if (target.kind === 'breadcrumb') {
        if (eventName === 'click') {
          focusId$.next(target.item.id === currentRootId ? null : target.item.id)
        }
        return
      }
      const node = target.node
      eventTrigger$.next({
        eventName,
        pluginName,
        layerName,
        target: node.datum,
        event
      } as EventData<'tree'>)

      if (eventName === 'click' && currentParams?.zoomable) {
        const { shouldZoom, nextFocusId } = resolveCirclePackZoomTarget(node, currentFocusId, currentRootId)
        if (shouldZoom) {
          eventTrigger$.next({
            eventName: 'mouseout',
            pluginName,
            layerName,
            target: node.datum,
            event
          } as EventData<'tree'>)
          focusId$.next(nextFocusId)
        }
      }
    },
    stopPropagation: true
  })

  return () => {
    destroy$.next()
    focusId$.complete()
    zoomTimer?.stop()
    scheduler.stop()
    highlight.stop()
    events.destroy()
  }
}

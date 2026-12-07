import { createHighlightValues } from '../../../../../../shared/highlightValues'
import { createMarkEnter } from '../../../../../../shared/markEnter'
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
import type { NetworkPlotChordParams } from '../types'
import type { ComputedData, ComputedDatumGraphNode, ComputedDatumGraphEdge } from '../../../types/ComputedData'
import type { GraphicStyles, Layout } from '../../../types/PluginParams'
import { getDatumColor } from '../../../utils/orbchartsUtils'
import { getD3TransitionEase } from '../../../utils/d3Utils'
import { bindCanvasHoverEvents } from '../../../utils/canvasHoverEvents'
import { createDrawScheduler } from '../../../baseLayers/bubbleCanvasUtils'
import {
  computeChordLayout,
  hitTestChordGroup,
  type ChordGroupDatum,
  type ChordRibbonDatum
} from '../networkLayout'
import {
  createChordRibbonEventTarget,
  computeChordLabelTransform
} from './Chord'

interface ChordCanvasContext {
  canvas: HTMLCanvasElement
  pluginName: string
  layerName: string
  size$: Observable<Size>
  layout$: Observable<Layout>
  visibleComputedData$: Observable<ComputedData<'graph'>>
  layerParams$: Observable<NetworkPlotChordParams>
  theme$: Observable<Theme>
  fontSizePx$: Observable<number>
  graphHighlightNodes$: Observable<ComputedDatumGraphNode[]>
  graphHighlightEdges$: Observable<ComputedDatumGraphEdge[]>
  styles$: Observable<GraphicStyles>
  eventTrigger$: Subject<EventData<'graph'>>
}

type HitTarget =
  | { kind: 'group', id: string, group: ChordGroupDatum }
  | { kind: 'ribbon', id: string, ribbon: ChordRibbonDatum }

function getCanvasFont (canvas: HTMLCanvasElement, fontSizePx: number): string {
  const style = getComputedStyle(canvas)
  return `${style.fontStyle || 'normal'} ${style.fontWeight || 'normal'} ${fontSizePx}px ${style.fontFamily || 'sans-serif'}`
}

export function createChordCanvas ({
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
}: ChordCanvasContext) {
  const destroy$ = new Subject<void>()

  let size: Size = { width: 0, height: 0 }
  let layout: Layout | null = null
  let currentParams: NetworkPlotChordParams | null = null
  let currentTheme: Theme | null = null
  let currentCx = 0
  let currentCy = 0
  let currentInnerR = 0
  let currentOuterR = 0
  let groups: ChordGroupDatum[] = []
  let ribbons: ChordRibbonDatum[] = []
  let ribbonPaths: Array<{ ribbon: ChordRibbonDatum, path: Path2D }> = []
  let font = ''
  // d3 can swap the source and target of a ribbon when their relative weights change.
  const ribbonKey = (r: ChordRibbonDatum) => JSON.stringify([r.sourceNode.id, r.targetNode.id].sort())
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
      for (const r of ribbons) {
        const eid = r.edgeDatum?.id ?? r.id
        if (highlightEdgeIds.has(eid)) {
          activeNodeIds.add(r.sourceNode.id)
          activeNodeIds.add(r.targetNode.id)
        }
      }
    } else if (hasNodeHl) {
      for (const r of ribbons) {
        if (highlightNodeIds.has(r.sourceNode.id) || highlightNodeIds.has(r.targetNode.id)) {
          activeNodeIds.add(r.sourceNode.id)
          activeNodeIds.add(r.targetNode.id)
        }
      }
    }

    const arcGen = d3.arc<ChordGroupDatum>()
      .innerRadius(currentInnerR)
      .outerRadius(currentOuterR)
      .context(ctx)

    const ribbonGen = d3.ribbon<d3.Chord, d3.ChordSubgroup>()
      .radius(Math.max(0, currentInnerR - 1))
      .context(ctx)

    ctx.save()
    ctx.translate(layout.left + currentCx, layout.top + currentCy)

    // 1. 弦帶
    for (const r of ribbons) {
      const eid = r.edgeDatum?.id ?? r.id
      let alpha = currentParams.ribbonOpacity
      if (hasNodeHl || hasEdgeHl) {
        const connected = hasEdgeHl
          ? highlightEdgeIds.has(eid)
          : (highlightNodeIds.has(r.sourceNode.id) || highlightNodeIds.has(r.targetNode.id))
        alpha = connected
          ? Math.min(1, currentParams.ribbonOpacity + 0.25)
          : currentParams.ribbonOpacity * unhighlightedOpacity
      }
      ctx.save()
      ctx.globalAlpha = motion.value(ribbonKey(r), alpha) * enter.alpha(ribbonKey(r))
      ctx.beginPath()
      ribbonGen(r.chord)
      ctx.fillStyle = r.sourceNode.color
      ctx.fill()
      const stroke = getDatumColor({ colorType: currentParams.strokeColorType, datum: r.sourceNode, theme: currentTheme })
      if (stroke !== 'none') {
        ctx.strokeStyle = stroke
        ctx.lineWidth = 0.5
        ctx.stroke()
      }
      ctx.restore()
    }

    // 2. 外環弧段
    for (const g of groups) {
      const alpha = (!hasNodeHl && !hasEdgeHl) || activeNodeIds.has(g.id)
        ? 1
        : unhighlightedOpacity
      ctx.save()
      ctx.globalAlpha = motion.value('group:' + g.id, alpha) * enter.alpha('group:' + g.id)
      ctx.beginPath()
      arcGen(g)
      ctx.fillStyle = g.datum.color
      ctx.fill()
      const stroke = getDatumColor({ colorType: currentParams.strokeColorType, datum: g.datum, theme: currentTheme })
      if (currentParams.strokeWidth > 0 && stroke !== 'none') {
        ctx.strokeStyle = stroke
        ctx.lineWidth = currentParams.strokeWidth
        ctx.stroke()
      }
      ctx.restore()
    }

    // 3. 外圍標籤
    if (currentParams.labelVisible) {
      ctx.font = font
      ctx.textBaseline = 'middle'
      ctx.fontKerning = 'normal'
      for (const g of groups) {
        const alpha = (!hasNodeHl && !hasEdgeHl) || activeNodeIds.has(g.id)
          ? 1
          : unhighlightedOpacity
        const t = computeChordLabelTransform(g, currentOuterR, currentParams.labelOffset)
        ctx.save()
        ctx.globalAlpha = motion.value('group:' + g.id, alpha) * enter.alpha('group:' + g.id)
        ctx.translate(t.x, t.y)
        ctx.rotate(t.rotationRad)
        ctx.textAlign = t.anchor === 'start' ? 'left' : 'right'
        ctx.fillStyle = getDatumColor({ colorType: currentParams.labelColorType, datum: g.datum, theme: currentTheme })
        ctx.fillText(g.datum.name, 0, 0)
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

    const chord = computeChordLayout({
      layout: data.layout,
      visibleComputedData: data.visibleComputedData,
      layerParams: data.layerParams
    })
    currentCx = chord.cx
    currentCy = chord.cy
    currentInnerR = chord.innerRadiusPx
    currentOuterR = chord.outerRadiusPx
    groups = chord.groups
    ribbons = chord.ribbons

    // 預建 Path2D 供命中判斷使用（與 SVG 曲線完全一致）
    const svgRibbonGen = d3.ribbon<d3.Chord, d3.ChordSubgroup>()
      .radius(Math.max(0, currentInnerR - 1))
    ribbonPaths = ribbons.map(ribbon => ({
      ribbon,
      path: new Path2D((svgRibbonGen(ribbon.chord) as unknown as string) ?? '')
    }))

    enter.update([
      ...groups.map(g => 'group:' + g.id),
      ...ribbons.map(ribbonKey)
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
      if (!layout) return null
      const localX = mouseX - layout.left
      const localY = mouseY - layout.top

      const group = hitTestChordGroup(groups, currentCx, currentCy, currentInnerR, currentOuterR, localX, localY)
      if (group) {
        return { kind: 'group', id: `group:${group.id}`, group }
      }

      if (hitTestCtx) {
        const relX = localX - currentCx
        const relY = localY - currentCy
        for (let i = ribbonPaths.length - 1; i >= 0; i--) {
          const item = ribbonPaths[i]
          if (hitTestCtx.isPointInPath(item.path, relX, relY)) {
            return { kind: 'ribbon', id: `ribbon:${item.ribbon.id}`, ribbon: item.ribbon }
          }
        }
      }
      return null
    },
    isSameTarget: (a, b) => a.id === b.id,
    emit: (eventName, target, event) => {
      const payloadTarget = target.kind === 'group'
        ? target.group.datum
        : createChordRibbonEventTarget(target.ribbon)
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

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
import type { HierarchyPlotSunburstParams } from '../types'
import type { ComputedData, ComputedDatumTree } from '../../../types/ComputedData'
import type { GraphicStyles, Layout } from '../../../types/PluginParams'
import { getDatumColor } from '../../../utils/orbchartsUtils'
import { getD3TransitionEase } from '../../../utils/d3Utils'
import { createCanvasTransition } from '../../../utils/canvasTransition'
import { bindCanvasHoverEvents } from '../../../utils/canvasHoverEvents'
import { createCanvasBubbleHighlight, createDrawScheduler } from '../../../baseLayers/bubbleCanvasUtils'
import {
  computeSunburstLayout,
  hitTestSunburstArc,
  estimateTextWidth,
  type SunburstArcDatum
} from '../hierarchyLayout'
import { makeSunburstArcGenerator, computeSunburstLabelInfo } from './Sunburst'
import { getCanvasFont } from '../breadcrumbUtils'

interface SunburstCanvasContext {
  canvas: HTMLCanvasElement
  pluginName: string
  layerName: string
  size$: Observable<Size>
  layout$: Observable<Layout>
  visibleComputedData$: Observable<ComputedData<'tree'>>
  layerParams$: Observable<HierarchyPlotSunburstParams>
  theme$: Observable<Theme>
  fontSizePx$: Observable<number>
  treeHighlight$: Observable<ComputedDatumTree[]>
  styles$: Observable<GraphicStyles>
  eventTrigger$: Subject<EventData<'tree'>>
}

interface SunburstRenderItem extends SunburstArcDatum {
  strokeColor: string
  labelColor: string
  labelAlpha: number
}

export function createSunburstCanvas ({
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
}: SunburstCanvasContext) {
  const destroy$ = new Subject<void>()

  let size: Size = { width: 0, height: 0 }
  let layout: Layout | null = null
  let currentParams: HierarchyPlotSunburstParams | null = null
  let currentCx = 0
  let currentCy = 0
  let currentOuterRadiusPx = 0
  let currentFontSizePx = 14
  let font = ''

  const drawItems = (items: SunburstRenderItem[]) => {
    const ctx = prepareCanvasContext(canvas, size)
    if (!ctx || !layout || !currentParams) return

    const arcGen = makeSunburstArcGenerator(currentParams, currentOuterRadiusPx).context(ctx)

    ctx.save()
    ctx.translate(layout.left + currentCx, layout.top + currentCy)

    for (const item of items) {
      if (item.endAngle <= item.startAngle || item.outerRadius <= item.innerRadius) continue
      const opacity = highlight.getOpacity(item.id, 1)
      if (opacity <= 0) continue

      ctx.save()
      ctx.globalAlpha = opacity
      ctx.beginPath()
      arcGen(item)
      ctx.fillStyle = item.datum.color
      ctx.fill()
      if (currentParams.strokeWidth > 0 && item.strokeColor !== 'none') {
        ctx.strokeStyle = item.strokeColor
        ctx.lineWidth = currentParams.strokeWidth
        ctx.stroke()
      }

      if (currentParams.labelVisible && item.labelAlpha > 0) {
        const labelInfo = computeSunburstLabelInfo(
          item,
          currentFontSizePx,
          str => estimateTextWidth(str, currentFontSizePx)
        )
        if (labelInfo.visible) {
          ctx.save()
          ctx.globalAlpha = opacity * item.labelAlpha
          ctx.translate(labelInfo.x, labelInfo.y)
          ctx.rotate(labelInfo.rotationRad)
          ctx.font = font
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fontKerning = 'normal'
          ctx.fillStyle = item.labelColor
          ctx.fillText(labelInfo.text, 0, 0)
          ctx.restore()
        }
      }

      ctx.restore()
    }

    ctx.restore()
  }

  const scheduler = createDrawScheduler(() => drawItems(transition.getCurrent()))
  const highlight = createCanvasBubbleHighlight(scheduler.request)

  const transition = createCanvasTransition<SunburstRenderItem>({
    key: d => d.id,
    enter: target => ({
      ...target,
      endAngle: target.startAngle,
      labelAlpha: 0
    }),
    interpolate: (from, to, t) => ({
      ...to,
      startAngle: from.startAngle + (to.startAngle - from.startAngle) * t,
      endAngle: from.endAngle + (to.endAngle - from.endAngle) * t,
      innerRadius: from.innerRadius + (to.innerRadius - from.innerRadius) * t,
      outerRadius: from.outerRadius + (to.outerRadius - from.outerRadius) * t,
      labelAlpha: from.labelAlpha + (to.labelAlpha - from.labelAlpha) * t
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
    currentFontSizePx = data.fontSizePx
    font = getCanvasFont(canvas, data.fontSizePx)

    const sunburst = computeSunburstLayout({
      layout: data.layout,
      visibleComputedData: data.visibleComputedData,
      layerParams: data.layerParams
    })
    currentCx = sunburst.cx
    currentCy = sunburst.cy
    currentOuterRadiusPx = sunburst.outerRadiusPx

    const items: SunburstRenderItem[] = sunburst.arcs.map(arc => ({
      ...arc,
      strokeColor: getDatumColor({
        colorType: data.layerParams.strokeColorType,
        datum: arc.datum,
        theme: data.theme
      }),
      labelColor: getDatumColor({
        colorType: data.layerParams.labelColorType,
        datum: arc.datum,
        theme: data.theme
      }),
      labelAlpha: 1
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

  const events = bindCanvasHoverEvents<SunburstRenderItem>({
    canvas,
    hitTest: (mouseX, mouseY) => {
      if (!layout) return null
      const localX = mouseX - layout.left
      const localY = mouseY - layout.top
      return hitTestSunburstArc(transition.getCurrent(), currentCx, currentCy, localX, localY) as SunburstRenderItem | null
    },
    isSameTarget: (a, b) => a.id === b.id,
    emit: (eventName, item, event) => {
      eventTrigger$.next({
        eventName,
        pluginName,
        layerName,
        target: item.datum,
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

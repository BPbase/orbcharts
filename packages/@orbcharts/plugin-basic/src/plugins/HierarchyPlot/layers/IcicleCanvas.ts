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
import type { HierarchyPlotIcicleParams } from '../types'
import type { ComputedData, ComputedDatumTree } from '../../../types/ComputedData'
import type { GraphicStyles, Layout } from '../../../types/PluginParams'
import { getDatumColor } from '../../../utils/orbchartsUtils'
import { getD3TransitionEase } from '../../../utils/d3Utils'
import { createCanvasTransition } from '../../../utils/canvasTransition'
import { bindCanvasHoverEvents } from '../../../utils/canvasHoverEvents'
import { createCanvasBubbleHighlight, createDrawScheduler } from '../../../baseLayers/bubbleCanvasUtils'
import {
  computeIcicleLayout,
  estimateTextWidth,
  type IcicleCellDatum
} from '../hierarchyLayout'
import { computeIcicleLabelInfo } from './Icicle'
import { getCanvasFont } from '../breadcrumbUtils'

interface IcicleCanvasContext {
  canvas: HTMLCanvasElement
  pluginName: string
  layerName: string
  size$: Observable<Size>
  layout$: Observable<Layout>
  visibleComputedData$: Observable<ComputedData<'tree'>>
  layerParams$: Observable<HierarchyPlotIcicleParams>
  theme$: Observable<Theme>
  fontSizePx$: Observable<number>
  treeHighlight$: Observable<ComputedDatumTree[]>
  styles$: Observable<GraphicStyles>
  eventTrigger$: Subject<EventData<'tree'>>
}

interface IcicleRenderItem extends IcicleCellDatum {
  labelColor: string
  labelAlpha: number
}

export function createIcicleCanvas ({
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
}: IcicleCanvasContext) {
  const destroy$ = new Subject<void>()

  let size: Size = { width: 0, height: 0 }
  let layout: Layout | null = null
  let currentParams: HierarchyPlotIcicleParams | null = null
  let currentFontSizePx = 14
  let font = ''

  const drawItems = (items: IcicleRenderItem[]) => {
    const ctx = prepareCanvasContext(canvas, size)
    if (!ctx || !layout || !currentParams) return

    ctx.save()
    ctx.translate(layout.left, layout.top)

    for (const cell of items) {
      if (cell.width <= 0 || cell.height <= 0) continue
      const opacity = highlight.getOpacity(cell.id, 1)
      if (opacity <= 0) continue

      ctx.save()
      ctx.globalAlpha = opacity
      ctx.fillStyle = cell.datum.color
      const r = Math.min(currentParams.cornerRadius, cell.width / 2, cell.height / 2)
      ctx.beginPath()
      if (r > 0 && typeof (ctx as any).roundRect === 'function') {
        ;(ctx as any).roundRect(cell.x, cell.y, cell.width, cell.height, r)
      } else {
        ctx.rect(cell.x, cell.y, cell.width, cell.height)
      }
      ctx.fill()

      if (currentParams.labelVisible && cell.labelAlpha > 0) {
        const labelInfo = computeIcicleLabelInfo(
          cell,
          currentFontSizePx,
          str => estimateTextWidth(str, currentFontSizePx)
        )
        if (labelInfo.visible) {
          ctx.save()
          ctx.globalAlpha = opacity * cell.labelAlpha
          ctx.font = font
          ctx.textBaseline = 'hanging'
          ctx.textAlign = 'left'
          ctx.fontKerning = 'normal'
          ctx.fillStyle = cell.labelColor
          ctx.fillText(labelInfo.text, cell.x + labelInfo.x, cell.y + labelInfo.y)
          ctx.restore()
        }
      }

      ctx.restore()
    }

    ctx.restore()
  }

  const scheduler = createDrawScheduler(() => drawItems(transition.getCurrent()))
  const highlight = createCanvasBubbleHighlight(scheduler.request)

  const transition = createCanvasTransition<IcicleRenderItem>({
    key: d => d.id,
    enter: target => ({
      ...target,
      width: currentParams?.direction === 'top-bottom' ? target.width : 0,
      height: currentParams?.direction === 'top-bottom' ? 0 : target.height,
      labelAlpha: 0
    }),
    interpolate: (from, to, t) => ({
      ...to,
      x: from.x + (to.x - from.x) * t,
      y: from.y + (to.y - from.y) * t,
      width: from.width + (to.width - from.width) * t,
      height: from.height + (to.height - from.height) * t,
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

    const cells = computeIcicleLayout({
      layout: data.layout,
      visibleComputedData: data.visibleComputedData,
      layerParams: data.layerParams
    })

    const items: IcicleRenderItem[] = cells.map(cell => ({
      ...cell,
      labelColor: getDatumColor({
        colorType: data.layerParams.labelColorType,
        datum: cell.datum,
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

  const events = bindCanvasHoverEvents<IcicleRenderItem>({
    canvas,
    hitTest: (mouseX, mouseY) => {
      if (!layout) return null
      const localX = mouseX - layout.left
      const localY = mouseY - layout.top
      const items = transition.getCurrent()
      for (let i = items.length - 1; i >= 0; i--) {
        const cell = items[i]
        if (
          localX >= cell.x &&
          localX <= cell.x + cell.width &&
          localY >= cell.y &&
          localY <= cell.y + cell.height
        ) {
          return cell
        }
      }
      return null
    },
    isSameTarget: (a, b) => a.id === b.id,
    emit: (eventName, cell, event) => {
      eventTrigger$.next({
        eventName,
        pluginName,
        layerName,
        target: cell.datum,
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

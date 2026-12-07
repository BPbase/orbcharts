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
  ComputedDatumSeries,
  GraphicStyles,
  Layout,
  SetPlotVennParams
} from '../types'
import type { VennIntersectionDatum, VennSetCircleDatum } from '../vennLayout'
import {
  computeVennLayout,
  formatVennValue,
  hitTestVennCircle
} from '../vennLayout'
import {
  bindCanvasHoverEvents,
  createDrawScheduler,
  getCanvasFont,
  getD3Ease,
  getDatumColor,
  getThemeColor
} from '../../../utils/setUtils'

export interface VennCanvasContext {
  canvas: HTMLCanvasElement
  pluginName: string
  layerName: string
  size$: Observable<Size>
  layout$: Observable<Layout>
  visibleComputedData$: Observable<ComputedDatumSeries[]>
  layerParams$: Observable<SetPlotVennParams>
  styles$: Observable<GraphicStyles>
  theme$: Observable<Theme>
  fontSizePx$: Observable<number>
  seriesHighlight$: Observable<ComputedDatumSeries[]>
  eventTrigger$: Subject<EventData>
}

interface BuiltIntersection {
  item: VennIntersectionDatum
  path: Path2D
}

type HitTarget =
  | { kind: 'intersection', id: string, intersection: VennIntersectionDatum }
  | { kind: 'circle', id: string, circle: VennSetCircleDatum }

export function createVennCanvas ({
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
  seriesHighlight$,
  eventTrigger$
}: VennCanvasContext) {
  const destroy$ = new Subject<void>()

  let size: Size = { width: 0, height: 0 }
  let layout: Layout | null = null
  let currentParams: SetPlotVennParams | null = null
  let currentTheme: Theme | null = null
  let fontSizePx = 14
  let labelFont = '600 14px sans-serif'
  let valueFont = 'normal 12px sans-serif'

  let circles: VennSetCircleDatum[] = []
  let builtIntersections: BuiltIntersection[] = []
  const motion = createHighlightValues(() => draw())
  const enter = createMarkEnter(() => draw())

  let highlightIds = new Set<string>()
  let unhighlightedOpacity = 0.25

  const draw = () => {
    motion.beginFrame()
    const ctx = prepareCanvasContext(canvas, size)
    if (!ctx || !layout || !currentParams || !currentTheme) return

    const hasHl = highlightIds.size > 0
    const activeSetNames = new Set<string>()
    const activeIntersectionIds = new Set<string>()

    if (hasHl) {
      for (const c of circles) {
        if (highlightIds.has(c.id)) activeSetNames.add(c.setName)
      }
      for (const bi of builtIntersections) {
        if (highlightIds.has(bi.item.id)) {
          activeIntersectionIds.add(bi.item.id)
          for (const s of bi.item.sets) activeSetNames.add(s)
        }
      }
    }

    ctx.save()
    ctx.translate(layout.left, layout.top)

    // 1. 集合圓形（先填色後描邊，半透明自然呈現交集混色）
    for (const c of circles) {
      const isHighlighted = !hasHl || activeSetNames.has(c.setName)
      const fillAlpha = isHighlighted
        ? (hasHl && highlightIds.has(c.id) ? Math.min(0.85, currentParams.fillOpacity + 0.15) : currentParams.fillOpacity)
        : currentParams.fillOpacity * unhighlightedOpacity
      const strokeAlpha = isHighlighted ? 1 : unhighlightedOpacity

      ctx.save()
      ctx.beginPath()
      ctx.arc(c.cx, c.cy, c.r, 0, Math.PI * 2)
      ctx.fillStyle = c.datum.color
      ctx.globalAlpha = motion.value('fill:' + c.setName, fillAlpha) * enter.alpha('set:' + c.setName)
      ctx.fill()

      if (currentParams.strokeWidth > 0 && currentParams.strokeColorType !== 'none') {
        ctx.strokeStyle = getDatumColor({
          colorType: currentParams.strokeColorType,
          datumColor: c.datum.color,
          theme: currentTheme
        })
        ctx.lineWidth = currentParams.strokeWidth
        ctx.globalAlpha = motion.value('stroke:' + c.setName, strokeAlpha) * enter.alpha('set:' + c.setName)
        ctx.stroke()
      }
      ctx.restore()
    }

    // 2. 高亮的交集區域外框（僅在 hover 該交集時凸顯輪廓）
    {
      const highlightStrokeColor = getThemeColor('primary', currentTheme)
      for (const bi of builtIntersections) {
        const weight = motion.value('intersection:' + bi.item.id, activeIntersectionIds.has(bi.item.id) ? 1 : 0)
        if (!weight) continue
        ctx.save()
        ctx.globalAlpha = weight * 0.2 * enter.alpha('intersection:' + bi.item.id)
        ctx.fillStyle = highlightStrokeColor
        ctx.fill(bi.path)
        if (currentParams.intersectionHighlightStrokeWidth > 0) {
          ctx.globalAlpha = weight * 0.9 * enter.alpha('intersection:' + bi.item.id)
          ctx.strokeStyle = highlightStrokeColor
          ctx.lineWidth = currentParams.intersectionHighlightStrokeWidth
          ctx.stroke(bi.path)
        }
        ctx.restore()
      }
    }

    // 3. 標籤（集合名稱與數值、交集數值）
    const textColor = getThemeColor(currentParams.labelColorType, currentTheme)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fontKerning = 'normal'

    if (currentParams.labelVisible || currentParams.valueLabelVisible) {
      for (const c of circles) {
        const alpha = motion.value('stroke:' + c.setName, !hasHl || activeSetNames.has(c.setName) ? 1 : unhighlightedOpacity) * enter.alpha('set:' + c.setName)
        const color = currentParams.labelColorType === 'data' ? c.datum.color : textColor
        ctx.save()
        ctx.globalAlpha = alpha
        ctx.fillStyle = color

        if (currentParams.labelVisible && currentParams.valueLabelVisible) {
          ctx.font = labelFont
          ctx.fillText(c.setName, c.labelX, c.labelY - fontSizePx * 0.55)
          ctx.font = valueFont
          ctx.globalAlpha = alpha * 0.85
          ctx.fillText(formatVennValue(c.size), c.labelX, c.labelY + fontSizePx * 0.55)
        } else if (currentParams.labelVisible) {
          ctx.font = labelFont
          ctx.fillText(c.setName, c.labelX, c.labelY)
        } else {
          ctx.font = valueFont
          ctx.fillText(formatVennValue(c.size), c.labelX, c.labelY)
        }
        ctx.restore()
      }

      if (currentParams.valueLabelVisible) {
        for (const bi of builtIntersections) {
          const item = bi.item
          const isHighlighted = !hasHl || activeIntersectionIds.has(item.id) || item.sets.every(s => activeSetNames.has(s))
          ctx.save()
          ctx.globalAlpha = motion.value('label:' + item.id, isHighlighted ? 0.9 : unhighlightedOpacity) * enter.alpha('intersection:' + item.id)
          ctx.fillStyle = textColor
          ctx.font = valueFont
          ctx.fillText(formatVennValue(item.size), item.labelX, item.labelY)
          ctx.restore()
        }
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
    fontSizePx = data.fontSizePx
    labelFont = getCanvasFont(canvas, data.fontSizePx, '600')
    valueFont = getCanvasFont(canvas, Math.max(10, Math.round(data.fontSizePx * 0.85)), 'normal')

    const venn = computeVennLayout({
      layout: data.layout,
      visibleComputedData: data.visibleComputedData,
      layerParams: data.layerParams
    })
    circles = venn.circles
    builtIntersections = venn.intersections.map(item => ({
      item,
      path: new Path2D(item.path)
    }))

    enter.update([
      ...circles.map(c => 'set:' + c.setName),
      ...builtIntersections.map(i => 'intersection:' + i.item.id)
    ], data.styles.transitionDuration, getD3Ease(data.styles.transitionEase))
  })

  combineLatest({
    highlight: seriesHighlight$.pipe(map(list => list.map(d => d.id))),
    styles: styles$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0)
  ).subscribe(data => {
    highlightIds = new Set(data.highlight)
    unhighlightedOpacity = data.styles.unhighlightedOpacity
    motion.update(data.highlight.length ? data.styles.highlightEnterDuration : data.styles.highlightLeaveDuration)
  })

  const hitTestCtx = document.createElement('canvas').getContext('2d')

  const events = bindCanvasHoverEvents<HitTarget>({
    canvas,
    hitTest: (mouseX, mouseY) => {
      if (!layout) return null
      const localX = mouseX - layout.left
      const localY = mouseY - layout.top

      // 優先由高階交集往下命中（如 3-way -> 2-way -> 單一集合圓）
      if (hitTestCtx) {
        for (let i = builtIntersections.length - 1; i >= 0; i--) {
          const bi = builtIntersections[i]
          if (hitTestCtx.isPointInPath(bi.path, localX, localY)) {
            return { kind: 'intersection', id: bi.item.id, intersection: bi.item }
          }
        }
      }

      const circle = hitTestVennCircle(circles, localX, localY)
      if (circle) {
        return { kind: 'circle', id: circle.id, circle }
      }

      return null
    },
    isSameTarget: (a, b) => a.id === b.id,
    emit: (eventName, hit, event) => {
      const target = hit.kind === 'intersection' ? hit.intersection.datum : hit.circle.datum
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

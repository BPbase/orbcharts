import * as d3 from 'd3'
import { bindCanvasHoverEvents } from '../../../utils/canvasHoverEvents'
import { createCanvasTransition } from '../../../utils/canvasTransition'
import { getD3TransitionEase } from '../../../utils/d3Utils'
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
import type { HierarchyPlotTreemapParams } from '../types'
import type { ComputedData, ComputedDatumTree } from '../../../types/ComputedData'
import type { GraphicStyles, Layout } from '../../../types/PluginParams'
import { getDatumColor } from '../../../utils/orbchartsUtils'
import { computeTreemapLeaves, wrapTreemapLabel, getTreemapCellTranslate } from './Treemap'
import {
  computeDrilldownTreemap,
  computeBreadcrumbLayout,
  type BreadcrumbItem
} from '../hierarchyLayout'
import { drawBreadcrumbCanvas, hitTestBreadcrumb } from '../breadcrumbUtils'

/**
 * Treemap 的 canvas 版本：資料計算、幾何、文字斷行、下鑽與 highlight 規則皆與 SVG 版相同
 * - 非下鑽模式（drilldown: false）：外觀、座標與事件與原版完全一致
 * - 下鑽模式（drilldown: true）：顯示麵包屑導覽列、點擊群組方塊下鑽並平滑轉場、點擊麵包屑返回上層
 */
interface TreemapCanvasContext {
  canvas: HTMLCanvasElement
  pluginName: string
  layerName: string
  size$: Observable<Size>
  layout$: Observable<Layout>
  visibleComputedData$: Observable<ComputedData<'tree'>>
  layerParams$: Observable<HierarchyPlotTreemapParams>
  theme$: Observable<Theme>
  fontSizePx$: Observable<number>
  treeHighlight$: Observable<ComputedDatumTree[]>
  styles$: Observable<GraphicStyles>
  eventTrigger$: Subject<EventData<'tree'>>
}

interface LabelLine {
  text: string
  y: number
  width: number
  top: number
  bottom: number
}

// 每個方塊在「layer 群組座標」中的狀態
interface CellState {
  id: string
  tx: number
  ty: number
  width: number
  height: number
  alpha: number
  color: string
  labelColor: string
  labelX: number
  lines: LabelLine[]
  hasChildren: boolean
  showBadge: boolean
  bounds: { x0: number, y0: number, x1: number, y1: number }
  datum: ComputedDatumTree
}

type HitTarget =
  | { kind: 'cell', id: string, cell: CellState }
  | { kind: 'breadcrumb', id: string, item: BreadcrumbItem }

const HIGHLIGHT_CLEAR_DURATION = 200

function getFont (canvas: HTMLCanvasElement, fontSizePx: number) {
  const style = getComputedStyle(canvas)
  return `${style.fontStyle || 'normal'} ${style.fontWeight || 'normal'} ${fontSizePx}px ${style.fontFamily || 'sans-serif'}`
}

export function createTreemapCanvas ({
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
}: TreemapCanvasContext) {
  const destroy$ = new Subject<void>()
  const focusId$ = new BehaviorSubject<string | null>(null)

  let size: Size = { width: 0, height: 0 }
  let layout: Layout | null = null
  let currentTheme: Theme | null = null
  let currentFontSizePx = 14
  let currentDrilldown = false
  let currentRootId: string | null = null
  let breadcrumbItems: BreadcrumbItem[] = []
  let font = ''

  // 離屏 canvas：透明度小於 1 時，先把「方塊 + 文字」畫在這裡再整組以透明度合成（同 SVG 群組 opacity）
  const scratch = document.createElement('canvas')

  // -- highlight --
  let highlightIds = new Set<string>()
  let unhighlightedOpacity = 1
  let fadeFrom: Map<string, number> | null = null
  let fadeT = 1
  let highlightTimer: d3.Timer | null = null

  const getOpacity = (id: string) => {
    if (highlightIds.size) {
      return highlightIds.has(id) ? 1 : unhighlightedOpacity
    }
    if (fadeFrom && fadeT < 1) {
      const from = fadeFrom.get(id) ?? 1
      return from + (1 - from) * d3.easeCubic(fadeT)
    }
    return 1
  }

  // -- 繪製 --
  const drawCell = (ctx: CanvasRenderingContext2D, cell: CellState) => {
    ctx.fillStyle = cell.color
    ctx.fillRect(0, 0, cell.width, cell.height)
    if (cell.lines.length) {
      ctx.font = font
      ctx.textBaseline = 'hanging'
      ctx.textAlign = 'left'
      ctx.fontKerning = 'normal'
      ctx.fillStyle = cell.labelColor
      for (const line of cell.lines) {
        if (line.text) {
          ctx.fillText(line.text, cell.labelX, line.y)
        }
      }
    }
    if (cell.showBadge) {
      ctx.save()
      ctx.font = font
      ctx.textBaseline = 'hanging'
      ctx.textAlign = 'right'
      ctx.fillStyle = cell.labelColor
      ctx.globalAlpha = 0.75
      ctx.fillText('›', cell.width - cell.labelX, cell.labelX)
      ctx.restore()
    }
  }

  const drawItems = (cells: CellState[]) => {
    const ctx = prepareCanvasContext(canvas, size)
    if (!ctx || !layout) return
    const dpr = window.devicePixelRatio || 1
    let scratchCtx: CanvasRenderingContext2D | null = null

    for (const cell of cells) {
      const opacity = getOpacity(cell.id) * cell.alpha
      if (opacity <= 0) continue
      const cellMatrix = new DOMMatrix()
        .scale(dpr, dpr)
        .translate(layout.left + cell.tx, layout.top + cell.ty)
      if (opacity >= 1) {
        ctx.setTransform(cellMatrix)
        drawCell(ctx, cell)
        continue
      }
      if (!scratchCtx) {
        if (scratch.width !== canvas.width || scratch.height !== canvas.height) {
          scratch.width = canvas.width
          scratch.height = canvas.height
        }
        scratchCtx = scratch.getContext('2d')
        if (!scratchCtx) return
      }
      const sx = Math.max(0, Math.floor((layout.left + cell.tx + cell.bounds.x0) * dpr) - 2)
      const sy = Math.max(0, Math.floor((layout.top + cell.ty + cell.bounds.y0) * dpr) - 2)
      const ex = Math.min(canvas.width, Math.ceil((layout.left + cell.tx + cell.bounds.x1) * dpr) + 2)
      const ey = Math.min(canvas.height, Math.ceil((layout.top + cell.ty + cell.bounds.y1) * dpr) + 2)
      const sw = ex - sx
      const sh = ey - sy
      if (sw <= 0 || sh <= 0) continue
      scratchCtx.setTransform(1, 0, 0, 1, 0, 0)
      scratchCtx.clearRect(sx, sy, sw, sh)
      scratchCtx.save()
      scratchCtx.beginPath()
      scratchCtx.rect(sx, sy, sw, sh)
      scratchCtx.clip()
      scratchCtx.setTransform(cellMatrix)
      drawCell(scratchCtx, cell)
      scratchCtx.restore()

      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.globalAlpha = opacity
      ctx.drawImage(scratch, sx, sy, sw, sh, sx, sy, sw, sh)
      ctx.globalAlpha = 1
    }

    // 繪製麵包屑導覽列（下鑽模式）
    if (currentDrilldown && currentTheme && breadcrumbItems.length) {
      ctx.setTransform(new DOMMatrix().scale(dpr, dpr).translate(layout.left, layout.top))
      drawBreadcrumbCanvas({
        ctx,
        canvas,
        items: breadcrumbItems,
        theme: currentTheme,
        fontSizePx: currentFontSizePx
      })
    }
  }

  const transition = createCanvasTransition<CellState>({
    key: cell => cell.id,
    enter: target => ({
      ...target,
      alpha: 0
    }),
    interpolate: (from, to, t) => ({
      ...to,
      tx: from.tx + (to.tx - from.tx) * t,
      ty: from.ty + (to.ty - from.ty) * t,
      width: from.width + (to.width - from.width) * t,
      height: from.height + (to.height - from.height) * t,
      alpha: from.alpha + (to.alpha - from.alpha) * t
    }),
    draw: drawItems
  })

  // drilldown 關閉時重設焦點
  layerParams$
    .pipe(takeUntil(destroy$))
    .subscribe(params => {
      if (!params.drilldown && focusId$.getValue() !== null) {
        focusId$.next(null)
      }
    })

  // -- 資料：計算方塊與文字（斷行規則同 SVG 版） --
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
    size = data.size
    layout = data.layout
    currentTheme = data.theme
    currentFontSizePx = data.fontSizePx
    currentDrilldown = data.layerParams.drilldown
    font = getFont(canvas, data.fontSizePx)

    const padding = data.fontSizePx / 2
    const lineHeight = data.fontSizePx

    const measureCtx = canvas.getContext('2d')
    if (!measureCtx) return
    measureCtx.save()
    measureCtx.font = font
    measureCtx.textBaseline = 'hanging'
    measureCtx.fontKerning = 'normal'

    const buildCellState = (item: {
      id: string
      tx: number
      ty: number
      width: number
      height: number
      hasChildren: boolean
      datum: ComputedDatumTree
    }): CellState => {
      const showBadge = data.layerParams.drilldown && item.hasChildren && item.width >= data.fontSizePx * 2.5 && item.height >= data.fontSizePx * 1.8
      const maxTextWidth = item.hasChildren && data.layerParams.drilldown
        ? Math.max(0, item.width - padding * 2 - data.fontSizePx)
        : item.width - padding

      const lines: LabelLine[] = wrapTreemapLabel(
        item.datum.name,
        maxTextWidth,
        (str: string) => measureCtx.measureText(str).width
      ).map((text, lineIndex) => {
        const y = padding + lineIndex * lineHeight
        const metrics = measureCtx.measureText(text)
        return {
          text,
          y,
          width: metrics.width,
          top: y - (metrics.fontBoundingBoxAscent ?? 0),
          bottom: y + (metrics.fontBoundingBoxDescent ?? lineHeight)
        }
      })
      const bounds = { x0: 0, y0: 0, x1: item.width, y1: item.height }
      for (const line of lines) {
        if (!line.text) continue
        bounds.x0 = Math.min(bounds.x0, padding)
        bounds.y0 = Math.min(bounds.y0, line.top)
        bounds.x1 = Math.max(bounds.x1, padding + line.width)
        bounds.y1 = Math.max(bounds.y1, line.bottom)
      }
      return {
        id: item.id,
        tx: item.tx,
        ty: item.ty,
        width: item.width,
        height: item.height,
        alpha: 1,
        color: item.datum.color,
        labelColor: getDatumColor({
          colorType: data.layerParams.labelColorType,
          datum: item.datum,
          theme: data.theme
        }),
        labelX: padding,
        lines,
        hasChildren: item.hasChildren,
        showBadge,
        bounds,
        datum: item.datum
      }
    }

    let nextCells: CellState[] = []

    if (!data.layerParams.drilldown) {
      breadcrumbItems = []
      currentRootId = null
      const leaves = computeTreemapLeaves({
        layout: data.layout,
        visibleComputedData: data.visibleComputedData,
        layerParams: data.layerParams
      })
      nextCells = leaves.map(d => {
        const [tx, ty] = getTreemapCellTranslate(d)
        return buildCellState({
          id: d.data.id,
          tx,
          ty,
          width: d.x1 - d.x0,
          height: d.y1 - d.y0,
          hasChildren: false,
          datum: d.data
        })
      })
    } else {
      const headerGap = 6
      const breadcrumbHeight = Math.round(data.fontSizePx + 14)
      const headerHeight = breadcrumbHeight + headerGap

      const drill = computeDrilldownTreemap({
        layout: data.layout,
        visibleComputedData: data.visibleComputedData,
        layerParams: data.layerParams,
        focusId: data.focusId,
        headerHeight
      })
      currentRootId = drill.ancestors[0]?.data.id ?? null
      const { items } = computeBreadcrumbLayout({
        ancestors: drill.ancestors,
        width: data.layout.width,
        fontSizePx: data.fontSizePx
      })
      breadcrumbItems = items
      nextCells = drill.cells.map(c => buildCellState({
        id: c.id,
        tx: c.x,
        ty: c.y,
        width: c.width,
        height: c.height,
        hasChildren: c.hasChildren,
        datum: c.datum
      }))
    }

    measureCtx.restore()

    transition.update(nextCells, {
      duration: data.layerParams.drilldown ? data.styles.transitionDuration : 0,
      ease: getD3TransitionEase(data.styles.transitionEase)
    })
  })

  // highlight
  combineLatest({
    highlight: treeHighlight$.pipe(map(data => data.map(d => d.id))),
    styles: styles$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0)
  ).subscribe(data => {
    highlightTimer?.stop()
    highlightTimer = null
    if (data.highlight.length) {
      unhighlightedOpacity = data.styles.unhighlightedOpacity
      highlightIds = new Set(data.highlight)
      fadeFrom = null
      fadeT = 1
      transition.redraw()
      return
    }
    const currentCells = transition.getCurrent()
    fadeFrom = new Map(currentCells.map(cell => [cell.id, getOpacity(cell.id)]))
    highlightIds = new Set()
    unhighlightedOpacity = data.styles.unhighlightedOpacity
    if (!Array.from(fadeFrom.values()).some(v => v < 1)) {
      fadeFrom = null
      fadeT = 1
      transition.redraw()
      return
    }
    fadeT = 0
    highlightTimer = d3.timer(elapsed => {
      fadeT = Math.min(1, elapsed / HIGHLIGHT_CLEAR_DURATION)
      transition.redraw()
      if (fadeT >= 1) {
        highlightTimer?.stop()
        highlightTimer = null
        fadeFrom = null
      }
    })
  })

  // -- 事件：以座標判斷命中的麵包屑或方塊 --
  const hitTest = (mouseX: number, mouseY: number): HitTarget | null => {
    if (!layout) return null
    const localX = mouseX - layout.left
    const localY = mouseY - layout.top

    if (currentDrilldown && breadcrumbItems.length) {
      const crumb = hitTestBreadcrumb(breadcrumbItems, localX, localY)
      if (crumb) {
        return { kind: 'breadcrumb', id: `crumb:${crumb.id}`, item: crumb }
      }
    }

    const currentCells = transition.getCurrent()
    for (let i = currentCells.length - 1; i >= 0; i--) {
      const cell = currentCells[i]
      const x = localX - cell.tx
      const y = localY - cell.ty
      if (x >= 0 && x <= cell.width && y >= 0 && y <= cell.height) {
        return { kind: 'cell', id: `cell:${cell.id}`, cell }
      }
      for (const line of cell.lines) {
        if (line.text && x >= cell.labelX && x <= cell.labelX + line.width && y >= line.top && y <= line.bottom) {
          return { kind: 'cell', id: `cell:${cell.id}`, cell }
        }
      }
    }
    return null
  }

  const events = bindCanvasHoverEvents<HitTarget>({
    canvas,
    hitTest,
    isSameTarget: (a, b) => a.id === b.id,
    emit: (eventName, target, event) => {
      if (target.kind === 'breadcrumb') {
        if (eventName === 'click') {
          focusId$.next(target.item.id === currentRootId ? null : target.item.id)
        }
        return
      }
      const cell = target.cell
      eventTrigger$.next({
        eventName,
        pluginName,
        layerName,
        target: cell.datum,
        event
      } as EventData<'tree'>)
      if (eventName === 'click' && currentDrilldown && cell.hasChildren) {
        eventTrigger$.next({
          eventName: 'mouseout',
          pluginName,
          layerName,
          target: cell.datum,
          event
        } as EventData<'tree'>)
        focusId$.next(cell.id)
      }
    },
    stopPropagation: true
  })

  return () => {
    destroy$.next()
    focusId$.complete()
    transition.stop()
    highlightTimer?.stop()
    events.destroy()
  }
}

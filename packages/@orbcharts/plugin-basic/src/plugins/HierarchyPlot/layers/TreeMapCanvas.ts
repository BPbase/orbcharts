import * as d3 from 'd3'
import { bindCanvasHoverEvents } from '../../../utils/canvasHoverEvents'
import {
  combineLatest,
  map,
  debounceTime,
  takeUntil,
  Observable,
  Subject } from 'rxjs'
import type { EventData, Size, Theme } from '@orbcharts/core'
import { prepareCanvasContext } from '@orbcharts/core'
import type { HierarchyPlotTreeMapParams } from '../types'
import type { ComputedData, ComputedDatumTree } from '../../../types/ComputedData'
import type { GraphicStyles, Layout } from '../../../types/PluginParams'
import { getDatumColor } from '../../../utils/orbchartsUtils'
import { computeTreeMapLeaves, wrapTreeMapLabel, getTreeMapCellTranslate } from './TreeMap'

/**
 * TreeMap 的 canvas 版本：資料計算、幾何、文字斷行與 highlight 規則皆與 SVG 版相同
 * - 方塊：位置與尺寸同 d3.treemap 計算結果（同 SVG 版，無圓角、無外框）
 * - 文字：字級為 theme.fontSize，位置為方塊左上角往內 fontSizePx / 2，
 *   基線為 hanging，行高 fontSizePx，以 wrapTreeMapLabel 斷行（與 SVG 版共用），超出方塊不裁切
 * - 動畫：SVG 版無 transition（資料更新時立即改變），canvas 版同樣立即重繪
 * - highlight：套用時立即改變透明度，清除時以 200ms（easeCubic，同 d3 transition 預設）淡回；
 *   透明度套用在「方塊 + 文字」整組上（同 SVG 群組 opacity），以離屏 canvas 合成
 * - 事件：以座標判斷命中的方塊或文字，發出與 SVG 版相同的 mouseover / mousemove / mouseout / click
 */
interface TreeMapCanvasContext {
  canvas: HTMLCanvasElement
  pluginName: string
  layerName: string
  size$: Observable<Size>
  layout$: Observable<Layout>
  visibleComputedData$: Observable<ComputedData<'tree'>>
  layerParams$: Observable<HierarchyPlotTreeMapParams>
  theme$: Observable<Theme>
  fontSizePx$: Observable<number>
  treeHighlight$: Observable<ComputedDatumTree[]>
  styles$: Observable<GraphicStyles>
  eventTrigger$: Subject<EventData<'tree'>>
}

interface LabelLine {
  text: string
  y: number // hanging 基線位置（方塊座標）
  width: number
  top: number // 文字框上緣（命中判斷用）
  bottom: number // 文字框下緣（命中判斷用）
}

// 每個方塊在「layer 群組座標」中的狀態
interface CellState {
  id: string
  tx: number
  ty: number
  width: number
  height: number
  color: string
  labelColor: string
  labelX: number
  lines: LabelLine[]
  // 方塊 + 文字的範圍（方塊座標），離屏合成時使用
  bounds: { x0: number, y0: number, x1: number, y1: number }
  datum: ComputedDatumTree
}

// 清除 highlight 時淡回的時間（同 SVG 版）
const HIGHLIGHT_CLEAR_DURATION = 200

// 取得與 SVG 文字相同的字型（canvas 元素與 SVG 文字繼承相同的 CSS 字型設定）
function getFont (canvas: HTMLCanvasElement, fontSizePx: number) {
  const style = getComputedStyle(canvas)
  return `${style.fontStyle || 'normal'} ${style.fontWeight || 'normal'} ${fontSizePx}px ${style.fontFamily || 'sans-serif'}`
}

export function createTreeMapCanvas ({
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
}: TreeMapCanvasContext) {
  const destroy$ = new Subject<void>()

  let size: Size = { width: 0, height: 0 }
  let layout: Layout | null = null
  let cells: CellState[] = []
  let font = ''

  // 離屏 canvas：透明度小於 1 時，先把「方塊 + 文字」畫在這裡再整組以透明度合成（同 SVG 群組 opacity）
  const scratch = document.createElement('canvas')

  // -- highlight --

  let highlightIds = new Set<string>()
  let unhighlightedOpacity = 1
  let fadeFrom: Map<string, number> | null = null // 清除 highlight 時各方塊的起始透明度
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
      ctx.fontKerning = 'normal' // 同 SVG 文字套用字距調整（canvas 預設 'auto' 在小字級時不套用，寬度會與 SVG 不同）
      ctx.fillStyle = cell.labelColor
      for (const line of cell.lines) {
        if (line.text) {
          ctx.fillText(line.text, cell.labelX, line.y)
        }
      }
    }
  }

  const draw = () => {
    const ctx = prepareCanvasContext(canvas, size)
    if (!ctx || !layout) return
    const dpr = window.devicePixelRatio || 1
    let scratchCtx: CanvasRenderingContext2D | null = null

    for (const cell of cells) {
      const opacity = getOpacity(cell.id)
      if (opacity <= 0) continue
      const cellMatrix = new DOMMatrix()
        .scale(dpr, dpr)
        .translate(layout.left + cell.tx, layout.top + cell.ty)
      if (opacity >= 1) {
        ctx.setTransform(cellMatrix)
        drawCell(ctx, cell)
        continue
      }
      // 整組透明度：在離屏 canvas 上不透明地繪製，再以 globalAlpha 合成這個區域
      if (!scratchCtx) {
        if (scratch.width !== canvas.width || scratch.height !== canvas.height) {
          scratch.width = canvas.width
          scratch.height = canvas.height
        }
        scratchCtx = scratch.getContext('2d')
        if (!scratchCtx) return
      }
      // 區域換算為裝置像素（外擴 2px 包含反鋸齒）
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
  }

  // -- 資料：計算方塊與文字（斷行規則同 SVG 版） --

  combineLatest({
    size: size$,
    layout: layout$,
    visibleComputedData: visibleComputedData$,
    layerParams: layerParams$,
    theme: theme$,
    fontSizePx: fontSizePx$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0)
  ).subscribe(data => {
    size = data.size
    layout = data.layout
    font = getFont(canvas, data.fontSizePx)

    const padding = data.fontSizePx / 2
    const lineHeight = data.fontSizePx // 行高

    const measureCtx = canvas.getContext('2d')
    if (!measureCtx) return
    measureCtx.save()
    measureCtx.font = font
    measureCtx.textBaseline = 'hanging'
    measureCtx.fontKerning = 'normal'

    const leaves = computeTreeMapLeaves({
      layout: data.layout,
      visibleComputedData: data.visibleComputedData,
      layerParams: data.layerParams
    })

    cells = leaves.map(d => {
      const [tx, ty] = getTreeMapCellTranslate(d)
      const width = d.x1 - d.x0
      const height = d.y1 - d.y0
      const lines: LabelLine[] = wrapTreeMapLabel(
        d.data.name,
        width - padding,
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
      const bounds = { x0: 0, y0: 0, x1: width, y1: height }
      for (const line of lines) {
        if (!line.text) continue
        bounds.x0 = Math.min(bounds.x0, padding)
        bounds.y0 = Math.min(bounds.y0, line.top)
        bounds.x1 = Math.max(bounds.x1, padding + line.width)
        bounds.y1 = Math.max(bounds.y1, line.bottom)
      }
      return {
        id: d.data.id,
        tx,
        ty,
        width,
        height,
        color: d.data.color,
        labelColor: getDatumColor({
          colorType: data.layerParams.labelColorType,
          datum: d.data,
          theme: data.theme
        }),
        labelX: padding,
        lines,
        bounds,
        datum: d.data
      }
    })
    measureCtx.restore()

    draw()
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
      draw()
      return
    }
    // 清除 highlight：各方塊從目前的透明度以 200ms 淡回 1（同 SVG 版 transition('highlight')）
    fadeFrom = new Map(cells.map(cell => [cell.id, getOpacity(cell.id)]))
    highlightIds = new Set()
    unhighlightedOpacity = data.styles.unhighlightedOpacity
    if (!Array.from(fadeFrom.values()).some(v => v < 1)) {
      fadeFrom = null
      fadeT = 1
      draw()
      return
    }
    fadeT = 0
    highlightTimer = d3.timer(elapsed => {
      fadeT = Math.min(1, elapsed / HIGHLIGHT_CLEAR_DURATION)
      draw()
      if (fadeT >= 1) {
        highlightTimer?.stop()
        highlightTimer = null
        fadeFrom = null
      }
    })
  })

  // -- 事件：以座標判斷命中的方塊或文字（同 SVG 版事件綁在包含方塊與文字的群組上） --

  const hitTest = (mouseX: number, mouseY: number): CellState | null => {
    if (!layout) return null
    // 由後往前找（後畫的在上層）
    for (let i = cells.length - 1; i >= 0; i--) {
      const cell = cells[i]
      const x = mouseX - layout.left - cell.tx
      const y = mouseY - layout.top - cell.ty
      if (x >= 0 && x <= cell.width && y >= 0 && y <= cell.height) {
        return cell
      }
      for (const line of cell.lines) {
        if (line.text && x >= cell.labelX && x <= cell.labelX + line.width && y >= line.top && y <= line.bottom) {
          return cell
        }
      }
    }
    return null
  }

  // 滑鼠事件由 core 統一分派（canvas 不直接接收，多個 canvas layer 不互相遮擋）
  const events = bindCanvasHoverEvents<CellState>({
    canvas,
    hitTest,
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
    stopPropagation: true // 同 SVG 版：命中方塊時不往上傳遞
  })

  return () => {
    destroy$.next()
    highlightTimer?.stop()
    events.destroy()
  }
}

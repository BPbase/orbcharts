import * as d3 from 'd3'
import { createForceBubbles } from '../../../utils/createForceBubbles'
import { bindCanvasHoverEvents } from '../../../utils/canvasHoverEvents'
import {
  combineLatest,
  map,
  first,
  switchMap,
  debounceTime,
  takeUntil,
  distinctUntilChanged,
  iif,
  EMPTY,
  Observable,
  Subject,
  BehaviorSubject
} from 'rxjs'
import type { Theme, EventData, Size } from '@orbcharts/core'
import { prepareCanvasContext } from '@orbcharts/core'
import type { ComputedDatumGraphNode, ComputedDatumGraphEdge } from '../../../types/ComputedData'
import type { GraphicStyles, Layout } from '../../../types/PluginParams'
import type { NetworkPlotExtendContext, NetworkPlotPluginParams, NetworkForceLayout } from '../types'
import type { ChartContext } from '@orbcharts/core'
import { applyForceLayoutForces, seedNetworkPositions } from '../networkLayout'

/**
 * NetworkPlot 力導向圖的 canvas 繪製引擎（ForceDirected、ForceDirectedBubble 共用）
 * - d3-force 模擬與 svg 版相同（由各 Layer 提供 createSimulation），每個 tick 重畫整張 canvas
 * - 縮放：d3.zoom 同 svg 版掛在根 svg（context.svg），transform 套用到 ctx.setTransform
 * - 拖曳：d3.drag 掛在 canvas，以 subject() 依座標找出滑鼠下的節點，行為（alphaTarget、restart、fx/fy）同 svg 版
 * - 箭頭：依連線角度自行繪製，尺寸與位置同 svg 的 marker（markerUnits = strokeWidth）
 * - highlight 與滑鼠事件：以座標命中判斷，發出與 svg 版相同的事件（拖曳中不發出）
 */

// d3 forceSimulation 使用的 node 資料
export type ForceNetworkNode = d3.SimulationNodeDatum & ComputedDatumGraphNode

// d3 forceSimulation 使用的 edge 資料
export interface ForceNetworkEdge extends ComputedDatumGraphEdge {
  _source: ForceNetworkNode
  _target: ForceNetworkNode
}

export interface ForceNetworkRenderData<N extends ForceNetworkNode, E extends ForceNetworkEdge> {
  nodes: N[]
  edges: E[]
}

// 文字的繪製設定
export interface CanvasTextPaint {
  text: string
  color: string
  font: string
  opacity: number
}

// 每條連線（含箭頭與文字）的繪製設定
export interface CanvasEdgePaint {
  color: string
  width: number
  dash: number[] | null
  opacity: number // styleFn 的 opacity（與 highlight 的透明度相乘）
  arrowColor: string
  arrowWidth: number // 箭頭的實際寬度（px，已乘上 strokeWidth）
  arrowHeight: number // 箭頭的實際高度（px，已乘上 strokeWidth）
  arrowOffset: number // 箭頭尖端與終點節點中心的距離
  label: CanvasTextPaint | null
}

// 各 Layer 依資料與參數準備的繪製器
export interface ForceNetworkPainter<N extends ForceNetworkNode, E extends ForceNetworkEdge> {
  edgePaint: (edge: E) => CanvasEdgePaint
  arrowLabelSizeFixed: boolean
  // 繪製單一節點（ctx 已套用縮放與節點透明度）；k 為目前縮放比例
  drawNode: (ctx: CanvasRenderingContext2D, node: N, k: number) => void
  // 命中判斷的半徑（同 svg circle 含 stroke 一半的範圍）
  hitRadius: (node: N) => number
}

interface ForceNetworkLayerParamsBase {
  layout?: NetworkForceLayout
  focusNode?: string | null
  zoomable: boolean
  transform: {
    x: number
    y: number
    scale: number
  }
  scaleExtent: {
    min: number
    max: number
  }
}

type DragStatus = 'start' | 'drag' | 'end'

// svg 版清除 highlight 時的 transition（d3 預設 250ms、easeCubic）
const HIGHLIGHT_CLEAR_DURATION = 250

// -- 共用工具 --

// 解析 styleFn 回傳的 inline style 字串（canvas 只支援部分屬性，見 applyFillStrokeStyle 等）
export function parseStyleText (styleText: string | undefined | null): Record<string, string> {
  const result: Record<string, string> = {}
  if (!styleText) return result
  styleText.split(';').forEach(item => {
    const index = item.indexOf(':')
    if (index <= 0) return
    const key = item.slice(0, index).trim().toLowerCase()
    const value = item.slice(index + 1).trim().replace(/\s*!important$/, '')
    if (key && value) result[key] = value
  })
  return result
}

export function styleNumber (value: string | undefined, fallback: number): number {
  if (value == null) return fallback
  const num = parseFloat(value)
  return Number.isFinite(num) ? num : fallback
}

export function styleDash (value: string | undefined): number[] | null {
  if (!value || value === 'none') return null
  const list = value.split(/[\s,]+/).map(v => parseFloat(v)).filter(v => Number.isFinite(v))
  return list.length ? list : null
}

// 是否為需要繪製的顏色（'none' 不繪製）
export function isPaintColor (color: string | undefined | null): color is string {
  return !!color && color !== 'none' && color !== 'transparent'
}

// 組合 canvas 的 font 字串
export function makeCanvasFont ({ fontSize, fontFamily, fontWeight = 'normal', fontStyle = 'normal' }: {
  fontSize: number
  fontFamily: string
  fontWeight?: string
  fontStyle?: string
}) {
  return `${fontStyle} ${fontWeight} ${fontSize}px ${fontFamily || 'sans-serif'}`
}

// 文字設定（含 styleFn 支援的 fill、opacity、font-size、font-weight、font-style）
export function makeTextPaint ({ text, color, fontSize, fontFamily, styleText }: {
  text: string
  color: string
  fontSize: number
  fontFamily: string
  styleText: string
}): CanvasTextPaint {
  const style = parseStyleText(styleText)
  const size = style['font-size'] ? styleNumber(style['font-size'], fontSize) : fontSize
  return {
    text,
    color: style['fill'] ?? color,
    font: makeCanvasFont({
      fontSize: size,
      fontFamily: style['font-family'] ?? fontFamily,
      fontWeight: style['font-weight'],
      fontStyle: style['font-style']
    }),
    opacity: styleNumber(style['opacity'], 1) * styleNumber(style['fill-opacity'], 1)
  }
}

// 取得 edge 起訖節點的 id（d3.forceLink 會把 source/target 由 id 改為節點物件，切換繪圖類型後可能已被改寫）
export function getEdgeNodeId (value: unknown): string {
  return value != null && typeof value === 'object' ? (value as { id: string }).id : value as string
}

// -- 引擎 --

export function createForceNetworkCanvas<
  N extends ForceNetworkNode,
  E extends ForceNetworkEdge,
  LayerParams extends ForceNetworkLayerParamsBase
> ({
  canvas,
  pluginName,
  layerName,
  context,
  pluginParams$,
  layerParams$,
  renderData$,
  createSimulation,
  createPainter
}: {
  canvas: HTMLCanvasElement
  pluginName: string
  layerName: string
  context: ChartContext<NetworkPlotExtendContext>
  pluginParams$: Observable<NetworkPlotPluginParams>
  layerParams$: Observable<LayerParams>
  renderData$: Observable<ForceNetworkRenderData<N, E>>
  createSimulation: (layout: Layout, layerParams: LayerParams) => d3.Simulation<d3.SimulationNodeDatum, undefined>
  createPainter: (data: {
    renderData: ForceNetworkRenderData<N, E>
    layerParams: LayerParams
    theme: Theme
    fontSizePx: number
    fontFamily: string
  }) => ForceNetworkPainter<N, E>
}) {
  const destroy$ = new Subject<void>()
  let destroyed = false

  let size: Size = { width: 0, height: 0 }
  let layout: Layout | null = null
  let zoomTransform: d3.ZoomTransform = d3.zoomIdentity
  let renderData: ForceNetworkRenderData<N, E> = { nodes: [], edges: [] }
  let painter: ForceNetworkPainter<N, E> | null = null
  const bubbles = createForceBubbles<N>('hold')

  const getFontFamily = () => {
    try {
      return getComputedStyle(canvas).fontFamily || 'sans-serif'
    } catch (e) {
      return 'sans-serif'
    }
  }

  // -- highlight（同 svg 版：有 highlight 時立即套用；清除時以 250ms easeCubic 淡回 1） --

  let highlightIds = new Set<string>()
  let unhighlightedOpacity = 1
  let fadeT = 1 // 清除 highlight 的淡回進度
  let fadeFromIds: Set<string> | null = null // 淡回前 highlight 的節點
  let fadeFromUnhighlightedOpacity = 1
  let highlightTimer: d3.Timer | null = null

  const getNodeOpacity = (id: string) => {
    if (highlightIds.size) {
      return highlightIds.has(id) ? 1 : unhighlightedOpacity
    }
    if (fadeT < 1 && fadeFromIds) {
      const from = fadeFromIds.has(id) ? 1 : fadeFromUnhighlightedOpacity
      return from + (1 - from) * d3.easeCubic(fadeT)
    }
    return 1
  }
  const getEdgeOpacity = () => {
    if (highlightIds.size) {
      return unhighlightedOpacity
    }
    if (fadeT < 1 && fadeFromIds) {
      const from = fadeFromUnhighlightedOpacity
      return from + (1 - from) * d3.easeCubic(fadeT)
    }
    return 1
  }

  // -- 座標轉換 --

  // canvas（CSS px）座標 → 模擬座標
  const toSimPoint = (x: number, y: number): [number, number] => {
    const left = layout ? layout.left : 0
    const top = layout ? layout.top : 0
    return zoomTransform.invert([x - left, y - top])
  }
  // 模擬座標 → canvas（CSS px）座標
  const toCanvasPoint = (x: number, y: number): [number, number] => {
    const left = layout ? layout.left : 0
    const top = layout ? layout.top : 0
    const p = zoomTransform.apply([x, y])
    return [p[0] + left, p[1] + top]
  }

  // -- 繪製 --

  const draw = () => {
    if (destroyed) return
    const ctx = prepareCanvasContext(canvas, size)
    if (!ctx || !painter || !layout) return
    // 同步節點座標與縮放狀態供 GroupHull 繪製
    if (renderData.nodes.length > 0) {
      context.publishForceScene({
        nodes: renderData.nodes.map(n => ({
          id: n.id,
          series: n.series,
          color: n.color,
          x: n.x ?? 0,
          y: n.y ?? 0,
          radius: painter!.hitRadius(n)
        })),
        transform: { x: zoomTransform.x, y: zoomTransform.y, k: zoomTransform.k }
      })
    }
    const dpr = window.devicePixelRatio || 1
    const k = zoomTransform.k
    ctx.setTransform(
      dpr * k, 0, 0, dpr * k,
      dpr * (layout.left + zoomTransform.x),
      dpr * (layout.top + zoomTransform.y)
    )
    ctx.textAlign = 'center' // 同 svg 的 text-anchor: middle
    ctx.textBaseline = 'alphabetic'

    const edgeOpacity = getEdgeOpacity()
    const edges = renderData.edges.filter(edge => edge._source && edge._target
      && edge._source.x != null && edge._target.x != null)
    const paints = edges.map(edge => painter!.edgePaint(edge))

    // 連線：依顏色、線寬、虛線、透明度分批
    const lineBatches = new Map<string, number[]>()
    paints.forEach((paint, i) => {
      if (!isPaintColor(paint.color) || paint.width <= 0) return
      const key = `${paint.color}|${paint.width}|${paint.dash ? paint.dash.join(',') : ''}|${paint.opacity}`
      const list = lineBatches.get(key)
      list ? list.push(i) : lineBatches.set(key, [i])
    })
    ctx.lineCap = 'butt'
    lineBatches.forEach(list => {
      const paint = paints[list[0]]
      ctx.globalAlpha = edgeOpacity * paint.opacity
      ctx.strokeStyle = paint.color
      ctx.lineWidth = paint.width
      ctx.setLineDash(paint.dash ?? [])
      ctx.beginPath()
      for (const i of list) {
        const edge = edges[i]
        ctx.moveTo(edge._source.x!, edge._source.y!)
        ctx.lineTo(edge._target.x!, edge._target.y!)
      }
      ctx.stroke()
    })
    ctx.setLineDash([])

    // 箭頭：同 svg marker（orient="auto"，尖端位於終點節點邊緣），依顏色與透明度分批
    const arrowBatches = new Map<string, number[]>()
    paints.forEach((paint, i) => {
      if (!isPaintColor(paint.arrowColor) || paint.arrowWidth <= 0 || paint.arrowHeight <= 0) return
      const key = `${paint.arrowColor}|${paint.opacity}`
      const list = arrowBatches.get(key)
      list ? list.push(i) : arrowBatches.set(key, [i])
    })
    arrowBatches.forEach(list => {
      const first = paints[list[0]]
      ctx.globalAlpha = edgeOpacity * first.opacity
      ctx.fillStyle = first.arrowColor
      ctx.beginPath()
      for (const i of list) {
        const edge = edges[i]
        const paint = paints[i]
        const sx = edge._source.x!, sy = edge._source.y!
        const tx = edge._target.x!, ty = edge._target.y!
        const dx = tx - sx, dy = ty - sy
        const len = Math.sqrt(dx * dx + dy * dy)
        if (!len) continue
        const ux = dx / len, uy = dy / len // 連線方向
        const nx = -uy, ny = ux // 法線方向
        const tipX = tx - ux * paint.arrowOffset
        const tipY = ty - uy * paint.arrowOffset
        const baseX = tipX - ux * paint.arrowWidth
        const baseY = tipY - uy * paint.arrowWidth
        const halfH = paint.arrowHeight / 2
        ctx.moveTo(baseX + nx * halfH, baseY + ny * halfH)
        ctx.lineTo(tipX, tipY)
        ctx.lineTo(baseX - nx * halfH, baseY - ny * halfH)
        ctx.closePath()
      }
      ctx.fill()
    })

    // 連線文字（置於連線中點）
    const labelScale = painter.arrowLabelSizeFixed ? 1 / k : 1
    paints.forEach((paint, i) => {
      const label = paint.label
      if (!label || !label.text || !isPaintColor(label.color)) return
      const edge = edges[i]
      const x = edge._source.x! + (edge._target.x! - edge._source.x!) / 2
      const y = edge._source.y! + (edge._target.y! - edge._source.y!) / 2
      ctx.globalAlpha = edgeOpacity * label.opacity
      ctx.fillStyle = label.color
      ctx.font = label.font
      if (labelScale !== 1) {
        ctx.save()
        ctx.translate(x, y)
        ctx.scale(labelScale, labelScale)
        ctx.fillText(label.text, 0, 0)
        ctx.restore()
      } else {
        ctx.fillText(label.text, x, y)
      }
    })

    // 節點（依資料順序逐一繪製圓與文字，重疊順序同 svg）
    for (const node of renderData.nodes) {
      if (node.x == null || node.y == null) continue
      ctx.globalAlpha = getNodeOpacity(node.id)
      painter.drawNode(ctx, node, k)
    }
    ctx.globalAlpha = 1
  }

  // 非 tick 的重繪（參數、尺寸、縮放、highlight）以 requestAnimationFrame 合併
  let rafId: number | null = null
  const scheduleDraw = () => {
    if (destroyed || rafId != null) return
    rafId = requestAnimationFrame(() => {
      rafId = null
      draw()
    })
  }
  // tick 本身已由 d3.timer 依影格觸發，直接重繪並取消已排程的重繪
  const drawNow = () => {
    if (rafId != null) {
      cancelAnimationFrame(rafId)
      rafId = null
    }
    draw()
  }

  // -- 尺寸與版面 --

  combineLatest({
    size: context.size$,
    layout: context.layout$
  }).pipe(
    takeUntil(destroy$)
  ).subscribe(data => {
    size = data.size
    layout = data.layout
    scheduleDraw()
  })

  // -- 縮放（同 svg 版：掛在根 svg 上） --

  const rootSelection = context.svg ? d3.select(context.svg as SVGSVGElement) : null
  const d3Zoom$ = layerParams$.pipe(
    takeUntil(destroy$),
    map(data => {
      const d3Zoom = data.zoomable
        ? d3.zoom<any, any>().on('zoom', (event) => {
          if (destroyed) return
          zoomTransform = event.transform
          scheduleDraw()
        })
        : d3.zoom<any, any>().on('zoom', null)
      if (data.scaleExtent) {
        d3Zoom.scaleExtent([data.scaleExtent.min, data.scaleExtent.max])
      }
      if (rootSelection) {
        rootSelection.call(d3Zoom)
      }
      return d3Zoom
    })
  )

  // 參數的 transform（同 svg 版：對 layer 自身元素呼叫 zoom.transform）
  combineLatest({
    d3Zoom: d3Zoom$,
    transform: layerParams$.pipe(
      takeUntil(destroy$),
      map(d => d.transform),
    )
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0)
  ).subscribe(data => {
    d3.select(canvas as any).call(
      data.d3Zoom.transform as any, d3.zoomIdentity
        .translate(data.transform.x, data.transform.y)
        .scale(data.transform.scale)
    )
  })

  // -- 模擬 --

  let simLayout: Layout | null = null

  const simulation$ = combineLatest({
    layout: context.layout$.pipe(
      first() // 只使用第一次的尺寸（置中），同 svg 版
    ),
    layerParams: layerParams$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0),
    map(data => {
      simLayout = data.layout
      // 參數改變時重建模擬；rebuild 會先停止前一個模擬（避免兩個模擬同時移動節點）
      return bubbles.rebuild(() => createSimulation(data.layout, data.layerParams))
    })
  )

  combineLatest({
    renderData: renderData$,
    simulation: simulation$,
    layerParams: layerParams$,
    theme: context.theme$,
    fontSizePx: context.fontSizePx$,
    clusterStrength: context.groupClusterStrength$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0)
  ).subscribe(data => {
    renderData = data.renderData
    painter = createPainter({
      renderData: data.renderData,
      layerParams: data.layerParams,
      theme: data.theme,
      fontSizePx: data.fontSizePx,
      fontFamily: getFontFamily()
    })
    const layoutMode = data.layerParams.layout ?? 'force'
    // 放射／環形版面、聚焦節點或群組聚集需要較高的初始溫度，才能讓節點移到目標位置
    const initAlpha = layoutMode !== 'force' || data.layerParams.focusNode || data.clusterStrength > 0 ? 0.8 : 0.3
    if (simLayout) seedNetworkPositions(renderData.nodes, renderData.edges, simLayout,
      layoutMode, data.layerParams.focusNode ?? null, data.clusterStrength)
    bubbles.update(renderData.nodes, drawNow, initAlpha, simulation => {
      simulation.force<d3.ForceLink<N, d3.SimulationLinkDatum<N>>>('link').links(renderData.edges)
      // 依 layout（force / radial / circular）、focusNode 與 clusterStrength 加上額外的定位力
      if (simLayout) {
        applyForceLayoutForces(simulation, {
          nodes: renderData.nodes,
          edges: renderData.edges,
          layout: simLayout,
          layoutMode,
          focusNode: data.layerParams.focusNode ?? null,
          clusterStrength: data.clusterStrength
        })
      }
    })
    scheduleDraw()
  })

  // -- 命中判斷 --

  const hitTest = (canvasX: number, canvasY: number): N | null => {
    if (!painter) return null
    const [x, y] = toSimPoint(canvasX, canvasY)
    const nodes = renderData.nodes
    // 由後往前找（後畫的在上層）
    for (let i = nodes.length - 1; i >= 0; i--) {
      const node = nodes[i]
      if (node.x == null || node.y == null) continue
      const r = painter.hitRadius(node)
      const dx = x - node.x
      const dy = y - node.y
      if (dx * dx + dy * dy <= r * r) {
        return node
      }
    }
    return null
  }

  // -- 拖曳（同 svg 版） --

  const dragStatus$ = new BehaviorSubject<DragStatus>('end')
  const mouseEvent$ = new Subject<EventData>()

  // subject 的 x/y 為節點中心在 canvas 上的座標，拖曳時再換算回模擬座標（保留按下位置與中心的偏移，同 svg 版）
  type DragSubject = { node: N, x: number, y: number }
  const drag = d3.drag<HTMLCanvasElement, unknown, DragSubject>()
    .container(canvas as any)
    .subject((event) => {
      const node = hitTest(event.x, event.y)
      if (!node) return null as any
      const [x, y] = toCanvasPoint(node.x!, node.y!)
      return { node, x, y }
    })
    .on('start', (event) => {
      const [x, y] = toSimPoint(event.x, event.y)
      bubbles.drag('start', event.subject.node, event.active, x, y)
      dragStatus$.next('start')
    })
    .on('drag', (event) => {
      const [x, y] = toSimPoint(event.x, event.y)
      bubbles.drag('drag', event.subject.node, event.active, x, y)
      dragStatus$.next('drag')
    })
    .on('end', (event) => {
      bubbles.drag('end', event.subject.node, event.active, event.x, event.y)
      dragStatus$.next('end')
    })
  d3.select(canvas).call(drag)

  // 只有沒有拖曳時才發出事件（同 svg 版）
  dragStatus$.pipe(
    takeUntil(destroy$),
    distinctUntilChanged((a, b) => a === b),
    switchMap(d => iif(() => d === 'end', mouseEvent$, EMPTY))
  ).subscribe(data => {
    context.eventTrigger$.next(data)
  })

  // -- 滑鼠事件 --

  // 滑鼠事件由 core 統一分派（canvas 不直接接收，多個 canvas layer 不互相遮擋）；
  // 命中節點時 canvas 暫時接收原生事件，讓 d3.drag 能在節點上開始拖曳，空白處的拖曳則由根 svg 的 zoom 平移
  const events = bindCanvasHoverEvents<N>({
    canvas,
    hitTest,
    emit: (eventName, node, event) => {
      mouseEvent$.next({
        eventName,
        pluginName,
        layerName,
        target: node,
        event
      } as EventData)
    },
    stopPropagation: true, // 同 svg 版：命中節點時不往上傳遞
    nativeEventsOnHit: true
  })

  // -- highlight --

  combineLatest({
    highlightNodes: context.graphHighlightNodes$.pipe(
      map(data => data.map(d => d.id))
    ),
    styles: pluginParams$.pipe(
      map(d => d.styles)
    ) as Observable<GraphicStyles>,
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0)
  ).subscribe(data => {
    highlightTimer?.stop()
    highlightTimer = null
    if (data.highlightNodes.length) {
      unhighlightedOpacity = data.styles.unhighlightedOpacity
      highlightIds = new Set(data.highlightNodes)
      fadeT = 1
      fadeFromIds = null
      scheduleDraw()
      return
    }
    if (!highlightIds.size) {
      // 原本就沒有 highlight（或仍在淡回中）
      unhighlightedOpacity = data.styles.unhighlightedOpacity
      if (fadeT >= 1) {
        scheduleDraw()
        return
      }
    } else {
      fadeFromIds = highlightIds
      fadeFromUnhighlightedOpacity = unhighlightedOpacity
      highlightIds = new Set()
      fadeT = 0
    }
    // 清除 highlight：以 250ms 淡回
    const startT = fadeT
    highlightTimer = d3.timer(elapsed => {
      fadeT = Math.min(1, startT + elapsed / HIGHLIGHT_CLEAR_DURATION)
      draw()
      if (fadeT >= 1) {
        highlightTimer?.stop()
        highlightTimer = null
        fadeFromIds = null
      }
    })
  })

  return () => {
    destroyed = true
    destroy$.next()
    bubbles.destroy()
    if (rafId != null) {
      cancelAnimationFrame(rafId)
      rafId = null
    }
    highlightTimer?.stop()
    d3.select(canvas).on('.drag', null)
    events.destroy()
  }
}

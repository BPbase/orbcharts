import * as d3 from 'd3'
import { Observable, Subject } from 'rxjs'
import type { ChartContext } from '@orbcharts/core'
import type { NetworkPlotPluginParams, NetworkPlotExtendContext, ForceDirectedBubbleParams } from '../types'
import type { Layout } from '../../../types/PluginParams'
import { getColor, getDatumColor } from '../../../utils/orbchartsUtils'
import {
  createForceNetworkCanvas,
  parseStyleText,
  styleNumber,
  styleDash,
  isPaintColor,
  makeTextPaint
} from './forceNetworkCanvas'
import type {
  ForceNetworkNode,
  ForceNetworkEdge,
  ForceNetworkRenderData,
  CanvasEdgePaint,
  CanvasTextPaint
} from './forceNetworkCanvas'

const pluginName = 'NetworkPlot'
const layerName = 'ForceDirectedBubble'

const baseLineHeight = 12 // 同 svg 版：未變形前的字體大小

type BubbleNode = ForceNetworkNode & { r: number }
interface BubbleEdge extends ForceNetworkEdge {
  _source: BubbleNode
  _target: BubbleNode
  strokeWidth: number
}

interface CircleTextLayout {
  lines: string[]
  scale: number // 同 svg 版 text 的 scale(radius / textRadius)
  lineHeight: number
}

interface NodePaint {
  fill: string
  stroke: string
  strokeWidth: number
  opacity: number
  fillOpacity: number
  strokeOpacity: number
  label: CanvasTextPaint | null
  textLayout: CircleTextLayout | null
}

// -- 圓內文字排版（與 utils/d3Graphics 的 renderCircleText 相同的演算法，回傳行與縮放比例） --

let measureContext: CanvasRenderingContext2D | null = null
// 同 renderCircleText：以新建 canvas 的預設字型量測（不受實際字型影響，確保排版結果與 svg 版一致）
function measureWidth (text: string) {
  if (!measureContext) {
    measureContext = document.createElement('canvas').getContext('2d')
  }
  return measureContext?.measureText(text)?.width ?? 0
}

export function layoutCircleText ({ text, radius, lineHeight, isBreakAll }: {
  text: string
  radius: number
  lineHeight: number
  isBreakAll: boolean
}): CircleTextLayout | null {
  if (text == null) return null
  let words: string[] = isBreakAll ? text.split('') : text.split(/\s+/g)
  if (!words[words.length - 1]) words.pop()
  if (!words[0]) words.shift()

  const targetWidth = Math.sqrt(measureWidth(text.trim()) * lineHeight)

  const lines: { width: number, text: string }[] = []
  let line = { width: 0, text: '' }
  let lineWidth0 = Infinity
  const space = isBreakAll ? '' : ' '
  for (let i = 0, n = words.length; i < n; ++i) {
    const lineText1 = (line.text ? line.text + space : '') + words[i]
    const lineWidth1 = measureWidth(lineText1)
    if ((lineWidth0 + lineWidth1) / 2 < targetWidth) {
      line.width = lineWidth0 = lineWidth1
      line.text = lineText1
    } else {
      lineWidth0 = measureWidth(words[i])
      line = { width: lineWidth0, text: words[i] }
      lines.push(line)
    }
  }

  let textRadius = 0
  for (let i = 0, n = lines.length; i < n; ++i) {
    const dy = (Math.abs(i - n / 2 + 0.5) + 0.5) * lineHeight
    const dx = lines[i].width / 2
    textRadius = Math.max(textRadius, Math.sqrt(dx ** 2 + dy ** 2))
  }
  const scale = radius / textRadius
  if (!lines.length || !Number.isFinite(scale)) return null
  return { lines: lines.map(d => d.text), scale, lineHeight }
}

/**
 * ForceDirectedBubble 的 canvas 版本：模擬、拖曳、縮放、highlight、事件同 svg 版（見 forceNetworkCanvas）
 * - 節點：依數值計算半徑的圓＋圓內多行文字（排版同 svg 版的 renderCircleText）
 * - 連線：依數值計算寬度的直線＋箭頭（尖端位於終點節點邊緣）＋中點文字
 * - styleFn 回傳的 inline style 在 canvas 只支援部分屬性（同 ForceDirected 的 canvas 版）
 */
export function createForceDirectedBubbleCanvas ({ canvas, pluginParams$, layerParams$, context, createSimulation, renderDataObservables }: {
  canvas: HTMLCanvasElement
  pluginParams$: Observable<NetworkPlotPluginParams>
  layerParams$: Observable<ForceDirectedBubbleParams>
  context: ChartContext<NetworkPlotExtendContext>
  createSimulation: (layout: Layout, layerParams: ForceDirectedBubbleParams) => d3.Simulation<d3.SimulationNodeDatum, undefined>
  renderDataObservables: (props: {
    computedData$: NetworkPlotExtendContext['computedData$']
    visibleComputedData$: NetworkPlotExtendContext['visibleComputedData$']
    layerParams$: Observable<ForceDirectedBubbleParams>
    destroy$: Subject<unknown>
  }) => { renderData$: Observable<{ nodes: any[], edges: any[] }> }
}) {
  const destroy$ = new Subject<unknown>()

  const { renderData$ } = renderDataObservables({
    computedData$: context.computedData$,
    visibleComputedData$: context.visibleComputedData$,
    layerParams$,
    destroy$
  })

  const cleanup = createForceNetworkCanvas<BubbleNode, BubbleEdge, ForceDirectedBubbleParams>({
    canvas,
    pluginName,
    layerName,
    context,
    pluginParams$,
    layerParams$,
    renderData$: renderData$ as Observable<ForceNetworkRenderData<BubbleNode, BubbleEdge>>,
    createSimulation,
    createPainter: ({ renderData, layerParams, theme, fontSizePx, fontFamily }) => {
      const lineHeight = baseLineHeight * layerParams.bubbleLabel.lineHeight

      // 節點的繪製設定（資料或參數改變時才重新計算）
      const nodePaints = new Map<string, NodePaint>()
      renderData.nodes.forEach(node => {
        const style = parseStyleText(layerParams.bubble.styleFn(node))
        const text = node.name == null ? '' : String(node.name)
        nodePaints.set(node.id, {
          fill: style['fill'] ?? getDatumColor({ datum: node, colorType: layerParams.bubble.fillColorType, theme }),
          stroke: style['stroke'] ?? getDatumColor({ datum: node, colorType: layerParams.bubble.strokeColorType, theme }),
          strokeWidth: styleNumber(style['stroke-width'], layerParams.bubble.strokeWidth),
          opacity: styleNumber(style['opacity'], 1),
          fillOpacity: styleNumber(style['fill-opacity'], 1),
          strokeOpacity: styleNumber(style['stroke-opacity'], 1),
          label: text
            ? makeTextPaint({
              text,
              color: getDatumColor({ datum: node, colorType: layerParams.bubbleLabel.colorType, theme }),
              fontSize: baseLineHeight, // 同 svg 版：字體大小固定為 baseLineHeight，再依圓的大小縮放
              fontFamily,
              styleText: layerParams.bubbleLabel.styleFn(node)
            })
            : null,
          textLayout: text
            ? layoutCircleText({
              text,
              radius: node.r * layerParams.bubbleLabel.fillRate,
              lineHeight,
              isBreakAll: text.length <= layerParams.bubbleLabel.maxLineLength
                ? false
                : layerParams.bubbleLabel.wordBreakAll
            })
            : null
        })
      })

      // 連線的繪製設定
      const arrowColor = getColor(layerParams.arrow.colorType, theme) // 同 svg marker 的 fill
      const edgePaints = new Map<string, CanvasEdgePaint>()
      renderData.edges.forEach(edge => {
        const style = parseStyleText(layerParams.arrow.styleFn(edge))
        const width = styleNumber(style['stroke-width'], edge.strokeWidth)
        // 同 svg marker 的 refX（以 edge 的 strokeWidth 計算），marker 再依實際線寬縮放
        const endR = edge._target ? edge._target.r : 0
        const refX = ((endR + (layerParams.bubble.strokeWidth / 2)) / edge.strokeWidth) - 1
        const text = edge.name == null ? '' : String(edge.name)
        edgePaints.set(edge.id, {
          color: style['stroke'] ?? getDatumColor({ datum: edge.data as any, colorType: layerParams.arrow.colorType, theme }),
          width,
          dash: styleDash(style['stroke-dasharray']),
          opacity: styleNumber(style['opacity'], 1),
          arrowColor,
          arrowWidth: layerParams.arrow.pointerWidth * width,
          arrowHeight: layerParams.arrow.pointerHeight * width,
          arrowOffset: refX * width,
          label: text
            ? makeTextPaint({
              text,
              color: getDatumColor({ datum: edge as any, colorType: layerParams.arrowLabel.colorType, theme }),
              fontSize: fontSizePx,
              fontFamily,
              styleText: layerParams.arrowLabel.styleFn(edge)
            })
            : null
        })
      })
      const emptyEdgePaint: CanvasEdgePaint = {
        color: 'none', width: 0, dash: null, opacity: 1, arrowColor: 'none', arrowWidth: 0, arrowHeight: 0, arrowOffset: 0, label: null
      }

      return {
        edgePaint: edge => edgePaints.get(edge.id) ?? emptyEdgePaint,
        arrowLabelSizeFixed: layerParams.arrowLabel.sizeFixed,
        hitRadius: node => {
          const paint = nodePaints.get(node.id)
          return node.r + (paint && isPaintColor(paint.stroke) ? paint.strokeWidth / 2 : 0)
        },
        drawNode: (ctx, node) => {
          const paint = nodePaints.get(node.id)
          if (!paint) return
          const baseAlpha = ctx.globalAlpha
          const x = node.x!
          const y = node.y!
          ctx.beginPath()
          ctx.arc(x, y, node.r, 0, Math.PI * 2)
          if (isPaintColor(paint.fill)) {
            ctx.globalAlpha = baseAlpha * paint.opacity * paint.fillOpacity
            ctx.fillStyle = paint.fill
            ctx.fill()
          }
          if (isPaintColor(paint.stroke) && paint.strokeWidth > 0) {
            ctx.globalAlpha = baseAlpha * paint.opacity * paint.strokeOpacity
            ctx.strokeStyle = paint.stroke
            ctx.lineWidth = paint.strokeWidth
            ctx.stroke()
          }
          const label = paint.label
          const layout = paint.textLayout
          if (label && layout && isPaintColor(label.color)) {
            // 同 svg：text 以 scale(radius / textRadius) 縮放，每行 y = (i - n / 2 + 0.8) * lineHeight
            ctx.globalAlpha = baseAlpha * label.opacity
            ctx.fillStyle = label.color
            ctx.font = label.font
            ctx.save()
            ctx.translate(x, y)
            ctx.scale(layout.scale, layout.scale)
            const n = layout.lines.length
            for (let i = 0; i < n; i++) {
              ctx.fillText(layout.lines[i], 0, (i - n / 2 + 0.8) * layout.lineHeight)
            }
            ctx.restore()
          }
          ctx.globalAlpha = baseAlpha
        }
      }
    }
  })

  return () => {
    destroy$.next(undefined)
    cleanup()
  }
}

import { POINT_RADIUS_INCREASE, highlightStrokeWidth } from '../../../../../../shared/highlight'
import * as d3 from 'd3'
import { Observable, Subject } from 'rxjs'
import type { ChartContext } from '@orbcharts/core'
import type { NetworkPlotPluginParams, NetworkPlotExtendContext, ForceDirectedParams } from '../types'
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
const layerName = 'ForceDirected'

interface NodePaint {
  fill: string
  stroke: string
  strokeWidth: number
  opacity: number
  fillOpacity: number
  strokeOpacity: number
  label: CanvasTextPaint | null
}

/**
 * ForceDirected 的 canvas 版本：模擬、拖曳、縮放、highlight、事件同 svg 版（見 forceNetworkCanvas）
 * - 節點：圓（point.radius、fill、stroke）＋上方文字（距圓頂 10px，sizeFixed 時不隨縮放改變大小）
 * - 連線：直線＋箭頭（尖端位於終點節點邊緣）＋中點文字
 * - styleFn 回傳的 inline style 在 canvas 只支援部分屬性：
 *   圓（fill、stroke、stroke-width、opacity、fill-opacity、stroke-opacity）、
 *   連線（stroke、stroke-width、stroke-dasharray、opacity）、
 *   文字（fill、opacity、fill-opacity、font-size、font-weight、font-style、font-family）
 */
export function createForceDirectedCanvas ({ canvas, pluginParams$, layerParams$, context, createSimulation, renderDataObservable }: {
  canvas: HTMLCanvasElement
  pluginParams$: Observable<NetworkPlotPluginParams>
  layerParams$: Observable<ForceDirectedParams>
  context: ChartContext<NetworkPlotExtendContext>
  createSimulation: (layout: Layout, layerParams: ForceDirectedParams) => d3.Simulation<ForceNetworkNode, undefined>
  renderDataObservable: (props: {
    visibleComputedData$: NetworkPlotExtendContext['visibleComputedData$']
    NodeMap$: NetworkPlotExtendContext['NodeMap$']
    destroy$: Subject<unknown>
  }) => Observable<{ nodes: any[], edges: any[] }>
}) {
  const destroy$ = new Subject<unknown>()

  const renderData$ = renderDataObservable({
    visibleComputedData$: context.visibleComputedData$,
    NodeMap$: context.NodeMap$,
    destroy$
  }) as Observable<ForceNetworkRenderData<ForceNetworkNode, ForceNetworkEdge>>

  const cleanup = createForceNetworkCanvas<ForceNetworkNode, ForceNetworkEdge, ForceDirectedParams>({
    canvas,
    pluginName,
    layerName,
    context,
    pluginParams$,
    layerParams$,
    renderData$,
    createSimulation,
    createPainter: ({ renderData, layerParams, theme, fontSizePx, fontFamily }) => {
      // 節點的繪製設定（資料或參數改變時才重新計算）
      const nodePaints = new Map<string, NodePaint>()
      renderData.nodes.forEach(node => {
        const style = parseStyleText(layerParams.point.styleFn(node))
        const text = node.name == null ? '' : String(node.name)
        nodePaints.set(node.id, {
          fill: style['fill'] ?? getDatumColor({ datum: node, colorType: layerParams.point.fillColorType, theme }),
          stroke: style['stroke'] ?? getDatumColor({ datum: node, colorType: layerParams.point.strokeColorType, theme }),
          strokeWidth: styleNumber(style['stroke-width'], layerParams.point.strokeWidth),
          opacity: styleNumber(style['opacity'], 1),
          fillOpacity: styleNumber(style['fill-opacity'], 1),
          strokeOpacity: styleNumber(style['stroke-opacity'], 1),
          label: text
            ? makeTextPaint({
              text,
              color: getDatumColor({ datum: node, colorType: layerParams.pointLabel.colorType, theme }),
              fontSize: fontSizePx,
              fontFamily,
              styleText: layerParams.pointLabel.styleFn(node)
            })
            : null
        })
      })

      // 連線的繪製設定
      const arrowColor = getColor(layerParams.arrow.colorType, theme) // 同 svg marker 的 fill
      const edgePaints = new Map<string, CanvasEdgePaint>()
      renderData.edges.forEach(edge => {
        const style = parseStyleText(layerParams.arrow.styleFn(edge))
        const width = styleNumber(style['stroke-width'], layerParams.arrow.strokeWidth)
        // 同 svg marker 的 refX（以參數的 strokeWidth 計算），marker 再依實際線寬縮放
        const refX = ((layerParams.point.radius + (layerParams.point.strokeWidth / 2)) / layerParams.arrow.strokeWidth) - 1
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

      const radius = layerParams.point.radius
      const labelOffset = radius + 10 // 同 svg：文字群組 translate(0, -radius - 10)
      const pointLabelSizeFixed = layerParams.pointLabel.sizeFixed

      return {
        edgePaint: edge => edgePaints.get(edge.id) ?? emptyEdgePaint,
        arrowLabelSizeFixed: layerParams.arrowLabel.sizeFixed,
        hitRadius: node => {
          const paint = nodePaints.get(node.id)
          return radius + (paint && isPaintColor(paint.stroke) ? paint.strokeWidth / 2 : 0)
        },
        drawNode: (ctx, node, k, emphasis, alpha) => {
          const paint = nodePaints.get(node.id)
          if (!paint) return
          const baseAlpha = alpha(node.id, paint.opacity)
          const x = node.x!
          const y = node.y!
          ctx.beginPath()
          ctx.arc(x, y, radius + POINT_RADIUS_INCREASE * emphasis, 0, Math.PI * 2)
          if (isPaintColor(paint.fill)) {
            ctx.globalAlpha = baseAlpha * paint.fillOpacity
            ctx.fillStyle = paint.fill
            ctx.fill()
          }
          if (isPaintColor(paint.stroke) && paint.strokeWidth > 0) {
            ctx.globalAlpha = baseAlpha * paint.strokeOpacity
            ctx.strokeStyle = paint.stroke
            ctx.lineWidth = highlightStrokeWidth(paint.strokeWidth, emphasis)
            ctx.stroke()
          }
          const label = paint.label
          if (label && isPaintColor(label.color)) {
            ctx.globalAlpha = alpha(node.id, label.opacity, true)
            ctx.fillStyle = label.color
            ctx.font = label.font
            if (pointLabelSizeFixed && k !== 1) {
              // 反向 scale 抵消掉放大縮小（同 svg 版）
              ctx.save()
              ctx.translate(x, y - labelOffset)
              ctx.scale(1 / k, 1 / k)
              ctx.fillText(label.text, 0, 0)
              ctx.restore()
            } else {
              ctx.fillText(label.text, x, y - labelOffset)
            }
          }
          ctx.globalAlpha = 1
        }
      }
    }
  })

  return () => {
    destroy$.next(undefined)
    cleanup()
  }
}

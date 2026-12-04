import * as d3 from 'd3'
import { combineLatest, debounceTime, Subject, takeUntil } from 'rxjs'
import { defineLayer, prepareCanvasContext, validateObject } from '@orbcharts/core'
import type { LayerSetupProps, Theme } from '@orbcharts/core'
import type { OrbitPlotExtendContext as Context, OrbitPlotPluginParams as Plugin, OrbitPlotOrbitBubbleParams } from '../types'
import type { ComputedDatumSeries } from '../../../types/ComputedData'
import { DEFAULT_ORBIT_BUBBLE_PARAMS } from '../defaults'
import { LAYER_INDEX_OF_GRAPHIC } from '../../../const/layerIndex'
import { createForceBubbles, bubbleSimulation } from '../../../utils/createForceBubbles'
import { bindCanvasHoverEvents, type CanvasHoverEventName } from '../../../utils/canvasHoverEvents'
import { getDatumColor, createClassName } from '../../../utils/orbchartsUtils'
import type { OrbitLayout } from '../orbitLayout'

const pluginName = 'OrbitPlot'
const layerName = 'OrbitBubble'
// 文字小於此大小（像素）時不顯示
const MIN_LABEL_FONT_SIZE = 6
// 泡泡進場、大小改變的動畫時間（同 PartitionPlot 的 Bubble）
const RADIUS_DURATION = 200

interface OrbitNode extends d3.SimulationNodeDatum {
  id: string
  datum: ComputedDatumSeries
  r: number
  targetRadius: number
  label: string
  fontSize: number
  color: string
  labelColor: string
  opacity: number
}

// 量測文字寬度用的 canvas（第一次使用時才建立，避免模組載入時的副作用）
let measureContext: CanvasRenderingContext2D | null = null
function measureTextWidth (text: string, fontSize: number): number {
  if (!measureContext && typeof document !== 'undefined') {
    measureContext = document.createElement('canvas').getContext('2d')
  }
  if (!measureContext) return text.length * fontSize * 0.6
  measureContext.font = `${fontSize}px sans-serif`
  return measureContext.measureText(text).width
}

/** 單行文字放進泡泡的字體大小：寬度為直徑的 fillRate、高度不超過半徑；svg 與 canvas 版共用 */
export function fitLabelFontSize (text: string, radius: number, fillRate: number): number {
  if (!text || radius <= 0) return 0
  const widthAt100 = measureTextWidth(text, 100)
  const byWidth = widthAt100 > 0 ? (2 * radius * fillRate) / widthAt100 * 100 : Infinity
  const size = Math.min(byWidth, radius * fillRate)
  return size >= MIN_LABEL_FONT_SIZE ? size : 0
}

function createSimulation (params: OrbitPlotOrbitBubbleParams, layout: OrbitLayout) {
  const { velocityDecay, collisionSpacing, strength } = params.force
  return bubbleSimulation(velocityDecay, {
    collision: d3.forceCollide<OrbitNode>().radius(d => d.r + collisionSpacing),
    radial: d3.forceRadial<OrbitNode>(d => d.targetRadius, layout.cx, layout.cy).strength(strength)
  } as any)
}

/**
 * 軌道泡泡：每個泡泡以 forceRadial 拉向所在軌道（由 OrbitPlot 的 radiusBy 決定），以 forceCollide 避免重疊。
 * svg 與 canvas 版共用同一個模擬、半徑動畫、文字大小與事件
 */
export const OrbitBubble = defineLayer<Context, Plugin, OrbitPlotOrbitBubbleParams>({
  name: layerName,
  defaultParams: DEFAULT_ORBIT_BUBBLE_PARAMS,
  layerIndex: LAYER_INDEX_OF_GRAPHIC,
  initShow: true,
  validator: params => {
    const result = validateObject(params, {
      force: { toBeTypes: ['object'] },
      bubbleLabel: { toBeTypes: ['object'] }
    })
    if (result.status === 'error') return result
    if (params.force) {
      const forceResult = validateObject(params.force, {
        strength: { toBeTypes: ['number'] },
        velocityDecay: { toBeTypes: ['number'] },
        collisionSpacing: { toBeTypes: ['number'] }
      })
      if (forceResult.status === 'error') return forceResult
    }
    if (params.bubbleLabel) {
      return validateObject(params.bubbleLabel, {
        labelFn: { toBeTypes: ['Function'] },
        colorType: { toBeOption: 'ColorType' },
        fillRate: { toBeTypes: ['number'] }
      })
    }
    return result
  },
  setup: { svg: setup, canvas: setup }
})

function setup (props: LayerSetupProps<'svg' | 'canvas', Context, Plugin, OrbitPlotOrbitBubbleParams>) {
  const { context } = props
  const svg = 'svgG' in props ? d3.select(props.svgG).append('g') : null
  const canvas = 'canvas' in props ? props.canvas : null
  const destroy$ = new Subject<void>()
  const bubbleClassName = createClassName(pluginName, layerName, 'bubble')
  const bubbles = createForceBubbles<OrbitNode>('reheat')

  let size = { width: 0, height: 0 }
  let nodes: OrbitNode[] = []
  // 繪製用的半徑（含進出場動畫）
  let radii = new Map<string, number>()
  // 依 id 保留泡泡的位置，資料更新時從原位置接續移動
  const nodeMap = new Map<string, OrbitNode>()

  const emit = (eventName: CanvasHoverEventName, node: OrbitNode, event: MouseEvent) => {
    context.eventTrigger$.next({ eventName, pluginName, layerName, target: node.datum, event })
  }

  function draw () {
    if (svg) {
      const groups = svg.selectAll<SVGGElement, OrbitNode>(`g.${bubbleClassName}`)
        .data(nodes, d => d.id)
        .join(enter => {
          const g = enter.append('g').classed(bubbleClassName, true).style('cursor', 'pointer')
          g.append('circle')
          g.append('text').attr('text-anchor', 'middle').attr('dominant-baseline', 'central')
            .attr('font-family', 'sans-serif').style('pointer-events', 'none')
          return g
        })
        .attr('transform', d => `translate(${d.x ?? 0},${d.y ?? 0})`)
        .attr('opacity', d => d.opacity)
      groups.select('circle').attr('r', d => radii.get(d.id) ?? 0).attr('fill', d => d.color)
      groups.select('text')
        .text(d => d.fontSize ? d.label : '')
        .attr('font-size', d => d.fontSize * ((radii.get(d.id) ?? 0) / (d.r || 1)))
        .attr('fill', d => d.labelColor)
      groups.on('mouseover mousemove mouseout click', (event: MouseEvent, d) => emit(event.type as CanvasHoverEventName, d, event))
    } else if (canvas) {
      const ctx = prepareCanvasContext(canvas, size)
      if (!ctx) return
      for (const d of nodes) {
        const radius = radii.get(d.id) ?? 0
        if (radius <= 0) continue
        ctx.save()
        ctx.globalAlpha = d.opacity
        ctx.translate(d.x ?? 0, d.y ?? 0)
        ctx.beginPath()
        ctx.arc(0, 0, radius, 0, Math.PI * 2)
        ctx.fillStyle = d.color
        ctx.fill()
        if (d.fontSize) {
          // 文字隨半徑動畫等比例縮放（同 svg 版）
          ctx.font = `${d.fontSize * (radius / (d.r || 1))}px sans-serif`
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillStyle = d.labelColor
          ctx.fillText(d.label, 0, 0)
        }
        ctx.restore()
      }
    }
  }

  const events = canvas && bindCanvasHoverEvents<OrbitNode>({
    canvas, emit, isSameTarget: (a, b) => a.id === b.id,
    // 由後往前找（後畫的在上層）
    hitTest: (x, y) => nodes.slice().reverse().find(d => Math.hypot(x - (d.x ?? 0), y - (d.y ?? 0)) <= (radii.get(d.id) ?? 0)) ?? null
  })

  combineLatest({
    computedData: context.computedData$,
    orbitLayout: context.orbitLayout$,
    params: props.layerParams$,
    size: context.size$,
    theme: context.theme$
  }).pipe(
    debounceTime(0),
    takeUntil(destroy$)
  ).subscribe(({ computedData, orbitLayout, params, size: _size, theme }) => {
    size = _size
    const activeIds = new Set<string>()
    nodes = computedData
      .filter(datum => orbitLayout.bubbleRadius.has(datum.id))
      .map(datum => {
        activeIds.add(datum.id)
        const r = orbitLayout.bubbleRadius.get(datum.id)!
        const targetRadius = orbitLayout.targetRadius.get(datum.id) ?? orbitLayout.orbitRadius
        const label = params.bubbleLabel.labelFn(datum)
        const existing = nodeMap.get(datum.id)
        // 新的泡泡從所在軌道上的隨機角度開始
        const angle = Math.random() * Math.PI * 2
        const node: OrbitNode = existing ?? {
          id: datum.id,
          x: orbitLayout.cx + Math.cos(angle) * targetRadius,
          y: orbitLayout.cy + Math.sin(angle) * targetRadius
        } as OrbitNode
        Object.assign(node, {
          datum,
          r,
          targetRadius,
          label,
          fontSize: fitLabelFontSize(label, r, params.bubbleLabel.fillRate),
          color: datum.color,
          labelColor: getDatumColor({ datum, colorType: params.bubbleLabel.colorType, theme: theme as Theme }),
          opacity: node.opacity ?? 1
        })
        nodeMap.set(datum.id, node)
        return node
      })
    nodeMap.forEach((_, id) => { if (!activeIds.has(id)) nodeMap.delete(id) })

    bubbles.rebuild(() => createSimulation(params, orbitLayout))
    bubbles.animateRadii(nodes, d => d.r, RADIUS_DURATION, 0, frames => {
      radii = new Map(frames.map(({ node, radius }) => [node.id, radius]))
      draw()
    })
    bubbles.update(nodes, draw, 1)
  })

  // highlight：未 highlight 的泡泡降低透明度
  combineLatest({
    highlight: context.seriesHighlight$,
    plugin: props.pluginParams$
  }).pipe(
    debounceTime(0),
    takeUntil(destroy$)
  ).subscribe(({ highlight, plugin }) => {
    const ids = new Set(highlight.map(d => d.id))
    nodes.forEach(node => {
      node.opacity = !ids.size || ids.has(node.id) ? 1 : plugin.styles.unhighlightedOpacity
    })
    draw()
  })

  return () => {
    destroy$.next()
    bubbles.destroy()
    events?.destroy()
    svg?.remove()
  }
}

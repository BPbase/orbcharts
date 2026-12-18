import { createTreeHighlight } from '../treeHighlight'
import * as d3 from 'd3'
import { combineLatest, debounceTime, distinctUntilChanged, map, Subject, takeUntil } from 'rxjs'
import { defineLayer, prepareCanvasContext, validateObject } from '@orbcharts/core'
import type { LayerSetupProps, Theme } from '@orbcharts/core'
import type { HierarchyPlotExtendContext as Context, HierarchyPlotPluginParams as Plugin, HierarchyPlotForceTreeParams } from '../types'
import type { ComputedDatumTree } from '../../../types/ComputedData'
import { DEFAULT_HIERARCHY_PLOT_FORCE_TREE_PARAMS } from '../defaults'
import { LAYER_INDEX_OF_GRAPHIC } from '../../../const/layerIndex'
import { createForceBubbles, bubbleSimulation } from '../../../utils/createForceBubbles'
import { bindCanvasHoverEvents, type CanvasHoverEventName } from '../../../utils/canvasHoverEvents'
import { getColor, createClassName } from '../../../utils/orbchartsUtils'
import { buildForceTreeGraph, initialCollapsedIds, toggleCollapsed, type ForceTreeLink } from '../forceTree'

const pluginName = 'HierarchyPlot'
const layerName = 'ForceTree'
// 拉向繪圖區中心的強度（避免沒有連線的節點飄走）
const CENTER_STRENGTH = 0.06
// 收合或展開後重新排列的溫度
const REHEAT_ALPHA = 0.6

interface TreeNode extends d3.SimulationNodeDatum {
  id: string
  datum: ComputedDatumTree
  depth: number
  parentId: string | null
  childCount: number
  collapsed: boolean
}

interface TreeLink extends d3.SimulationLinkDatum<TreeNode> {
  source: TreeNode
  target: TreeNode
}

/**
 * 力導向樹：tree 資料轉為節點與連線，以 forceLink、forceManyBody、forceCollide 排列。
 * collapsible 時點擊有子節點的節點可收合或展開子節點（收合中的節點畫成空心圈）。
 * svg 與 canvas 版共用同一個模擬、收合狀態與事件
 */
export const ForceTree = defineLayer<Context, Plugin, HierarchyPlotForceTreeParams>({
  name: layerName,
  defaultParams: DEFAULT_HIERARCHY_PLOT_FORCE_TREE_PARAMS,
  layerIndex: LAYER_INDEX_OF_GRAPHIC,
  initShow: false,
  validator: params => {
    const result = validateObject(params, {
      nodeRadius: { toBeTypes: ['number'] },
      nodeStrokeColorType: { toBeOption: 'ColorType' },
      nodeStrokeWidth: { toBeTypes: ['number'] },
      linkColorType: { toBeOption: 'ColorType' },
      linkWidth: { toBeTypes: ['number'] },
      linkOpacity: { toBeTypes: ['number'] },
      labelVisible: { toBeTypes: ['boolean'] },
      labelColorType: { toBeOption: 'ColorType' },
      labelOffset: { toBeTypes: ['number'] },
      collapsible: { toBeTypes: ['boolean'] },
      expandDepth: { toBe: 'number | "all"', test: (v: any) => v === 'all' || (Number.isInteger(v) && v >= 0) },
      force: { toBeTypes: ['object'] }
    })
    if (result.status === 'error' || !params.force) return result
    return validateObject(params.force, {
      linkDistance: { toBeTypes: ['number'] },
      chargeStrength: { toBeTypes: ['number'] },
      velocityDecay: { toBeTypes: ['number'] },
      collisionSpacing: { toBeTypes: ['number'] }
    })
  },
  setup: { svg: setup, canvas: setup }
})

function setup (props: LayerSetupProps<'svg' | 'canvas', Context, Plugin, HierarchyPlotForceTreeParams>) {
  const { context } = props
  const svg = 'svgG' in props ? d3.select(props.svgG).append('g') : null
  const canvas = 'canvas' in props ? props.canvas : null
  const destroy$ = new Subject<void>()
  const linkClassName = createClassName(pluginName, layerName, 'link')
  const nodeClassName = createClassName(pluginName, layerName, 'node')
  const simulation = createForceBubbles<TreeNode>('reheat')
  const linksG = svg?.append('g')
  const nodesG = svg?.append('g')

  let size = { width: 0, height: 0 }
  let nodes: TreeNode[] = []
  let links: TreeLink[] = []
  let params: HierarchyPlotForceTreeParams = DEFAULT_HIERARCHY_PLOT_FORCE_TREE_PARAMS
  let colors = { link: '#000', stroke: '#fff', label: '#000', background: '#fff' }
  let fontSize = 12
  let root: ComputedDatumTree | null = null
  let collapsedIds = new Set<string>()
  let center = { x: 0, y: 0 }
  // 依 id 保留節點的位置：收合或展開、資料更新時從原位置接續移動
  const nodeMap = new Map<string, TreeNode>()
  // 收合狀態改變時觸發重新排列
  const rebuild$ = new Subject<void>()

  const emit = (eventName: CanvasHoverEventName, node: TreeNode, event: MouseEvent) => {
    context.eventTrigger$.next({ eventName, pluginName, layerName, target: node.datum, event })
    if (eventName === 'click' && params.collapsible && node.childCount > 0) {
      collapsedIds = toggleCollapsed(collapsedIds, node.id)
      rebuild$.next()
    }
  }

  const motion = createTreeHighlight(draw)
  const strokeWidth = (d: TreeNode) => d.collapsed ? Math.max(2, params.nodeStrokeWidth) : params.nodeStrokeWidth
  function draw () {
    if (svg && linksG && nodesG) {
      linksG.selectAll<SVGLineElement, TreeLink>(`line.${linkClassName}`)
        .data(links, d => `${d.source.id}->${d.target.id}`)
        .join('line')
        .classed(linkClassName, true)
        .attr('x1', d => d.source.x ?? 0)
        .attr('y1', d => d.source.y ?? 0)
        .attr('x2', d => d.target.x ?? 0)
        .attr('y2', d => d.target.y ?? 0)
        .attr('stroke', colors.link)
        .attr('stroke-width', params.linkWidth)
        .attr('stroke-opacity', d => motion.linkOpacity(d.source.id, d.target.id, params.linkOpacity))
      const groups = nodesG.selectAll<SVGGElement, TreeNode>(`g.${nodeClassName}`)
        .data(nodes, d => d.id)
        .join(enter => {
          const g = enter.append('g').classed(nodeClassName, true)
          g.append('circle').attr('pointer-events', 'none')
          g.append('ellipse').attr('fill', 'transparent')
          g.append('text').attr('dominant-baseline', 'central').attr('font-family', 'sans-serif')
            .style('pointer-events', 'none')
          return g
        })
        .attr('transform', d => `translate(${d.x ?? 0},${d.y ?? 0})`)
        .attr('opacity', d => motion.nodeOpacity(d.id))
        .style('cursor', d => params.collapsible && d.childCount > 0 ? 'pointer' : 'default')
      groups.select('circle')
        .attr('r', d => motion.radius(d.id, params.nodeRadius))
        .attr('fill', d => d.collapsed ? colors.background : d.datum.color)
        .attr('stroke', d => d.collapsed ? d.datum.color : colors.stroke)
        .attr('stroke-width', d => motion.strokeWidth(d.id, strokeWidth(d)))
      groups.select('ellipse')
        .attr('rx', params.nodeRadius).attr('ry', params.nodeRadius)
        .attr('stroke', colors.stroke === 'none' ? 'none' : 'transparent')
        .attr('stroke-width', strokeWidth)
      groups.select('text')
        .text(d => params.labelVisible ? d.datum.name : '')
        .attr('x', params.nodeRadius + params.labelOffset)
        .attr('font-size', fontSize)
        .attr('fill', colors.label)
      groups.on('mouseover mousemove mouseout click', (event: MouseEvent, d) => emit(event.type as CanvasHoverEventName, d, event))
    } else if (canvas) {
      const ctx = prepareCanvasContext(canvas, size)
      if (!ctx) return
      ctx.lineWidth = params.linkWidth
      ctx.strokeStyle = colors.link
      for (const link of links) {
        ctx.globalAlpha = motion.linkOpacity(link.source.id, link.target.id, params.linkOpacity)
        ctx.beginPath()
        ctx.moveTo(link.source.x ?? 0, link.source.y ?? 0)
        ctx.lineTo(link.target.x ?? 0, link.target.y ?? 0)
        ctx.stroke()
      }
      ctx.font = `${fontSize}px sans-serif`
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'left'
      for (const node of nodes) {
        ctx.globalAlpha = motion.nodeOpacity(node.id)
        ctx.beginPath()
        ctx.arc(node.x ?? 0, node.y ?? 0, motion.radius(node.id, params.nodeRadius), 0, Math.PI * 2)
        ctx.fillStyle = node.collapsed ? colors.background : node.datum.color
        ctx.fill()
        const width = motion.strokeWidth(node.id, strokeWidth(node))
        if (width > 0 && (node.collapsed || colors.stroke !== 'none')) {
          ctx.lineWidth = width
          ctx.strokeStyle = node.collapsed ? node.datum.color : colors.stroke
          ctx.stroke()
        }
        if (params.labelVisible && node.datum.name) {
          ctx.fillStyle = colors.label
          ctx.fillText(node.datum.name, (node.x ?? 0) + params.nodeRadius + params.labelOffset, node.y ?? 0)
        }
      }
      ctx.globalAlpha = 1
    }
  }

  // 依收合狀態重建節點與連線，並重新啟動模擬
  function rebuild (alpha: number) {
    const graph = buildForceTreeGraph(root, collapsedIds)
    const activeIds = new Set(graph.nodes.map(n => n.id))
    nodes = graph.nodes.map(n => {
      const existing = nodeMap.get(n.id)
      // 新出現的節點從父節點的位置附近開始（第一次繪製時從中心開始）
      const parent = n.parentId ? nodeMap.get(n.parentId) : undefined
      const start = parent ?? { x: center.x, y: center.y }
      const node: TreeNode = existing ?? {
        id: n.id,
        x: (start.x ?? center.x) + (Math.random() - 0.5) * 10,
        y: (start.y ?? center.y) + (Math.random() - 0.5) * 10
      } as TreeNode
      Object.assign(node, { datum: n.datum, depth: n.depth, parentId: n.parentId, childCount: n.childCount, collapsed: n.collapsed })
      nodeMap.set(n.id, node)
      return node
    })
    nodeMap.forEach((_, id) => { if (!activeIds.has(id)) nodeMap.delete(id) })
    links = graph.links
      .map((l: ForceTreeLink) => ({ source: nodeMap.get(l.sourceId)!, target: nodeMap.get(l.targetId)! }))
      .filter(l => l.source && l.target)

    const { linkDistance, chargeStrength, velocityDecay, collisionSpacing } = params.force
    simulation.rebuild(() => bubbleSimulation(velocityDecay, {
      collision: d3.forceCollide<TreeNode>().radius(params.nodeRadius + collisionSpacing),
      link: d3.forceLink<TreeNode, TreeLink>(links).id(d => d.id).distance(linkDistance).strength(1),
      charge: d3.forceManyBody<TreeNode>().strength(chargeStrength),
      x: d3.forceX<TreeNode>(center.x).strength(CENTER_STRENGTH),
      y: d3.forceY<TreeNode>(center.y).strength(CENTER_STRENGTH)
    } as any))
    simulation.update(nodes, draw, alpha)
  }

  const events = canvas && bindCanvasHoverEvents<TreeNode>({
    canvas, emit, isSameTarget: (a, b) => a.id === b.id,
    // 由後往前找（後畫的在上層）
    hitTest: (x, y) => nodes.slice().reverse()
      .find(d => Math.hypot(x - (d.x ?? 0), y - (d.y ?? 0)) <= params.nodeRadius + 2) ?? null
  })

  // 資料或 expandDepth 改變時重設收合狀態
  combineLatest({
    data: context.visibleComputedData$,
    expandDepth: props.layerParams$.pipe(map(p => p.expandDepth), distinctUntilChanged())
  }).pipe(
    debounceTime(0),
    takeUntil(destroy$)
  ).subscribe(({ data, expandDepth }) => {
    root = data
    collapsedIds = initialCollapsedIds(root, expandDepth)
    rebuild$.next()
  })

  combineLatest({
    rebuild: rebuild$,
    layout: context.layout$,
    params: props.layerParams$,
    size: context.size$,
    theme: context.theme$,
    fontSizePx: context.fontSizePx$
  }).pipe(
    debounceTime(0),
    takeUntil(destroy$)
  ).subscribe(state => {
    size = state.size
    params = state.params
    fontSize = state.fontSizePx
    center = { x: state.layout.left + state.layout.width / 2, y: state.layout.top + state.layout.height / 2 }
    const theme = state.theme as Theme
    colors = {
      link: getColor(params.linkColorType, theme),
      stroke: getColor(params.nodeStrokeColorType, theme),
      label: getColor(params.labelColorType, theme),
      background: getColor('background', theme)
    }
    rebuild(nodes.length ? REHEAT_ALPHA : 1)
  })

  // highlight：未 highlight 的節點與連線降低透明度
  combineLatest({
    highlight: context.treeHighlightState$,
    plugin: props.pluginParams$
  }).pipe(
    debounceTime(0),
    takeUntil(destroy$)
  ).subscribe(({ highlight, plugin }) => {
    motion.update(highlight, plugin.styles)
  })

  return () => {
    motion.stop()
    destroy$.next()
    simulation.destroy()
    events?.destroy()
    svg?.remove()
  }
}

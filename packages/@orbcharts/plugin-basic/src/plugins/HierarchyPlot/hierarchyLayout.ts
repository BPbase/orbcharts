import * as d3 from 'd3'
import type { ComputedData, ComputedDatumTree } from '../../types/ComputedData'
import type { Layout } from '../../types/PluginParams'
import type {
  HierarchyPlotTreeMapParams,
  HierarchyPlotSunburstParams,
  HierarchyPlotIcicleParams,
  HierarchyPlotTreeParams,
  HierarchyPlotCirclePackParams
} from './types'

/**
 * HierarchyPlot 各版面的共用計算函式（純函式，供 SVG 與 Canvas 版共用並支援單元測試）
 */

export interface BreadcrumbItem {
  id: string
  name: string
  x: number
  y: number
  width: number
  height: number
  isCurrent: boolean
  separatorX: number | null
}

export interface SunburstArcDatum {
  id: string
  startAngle: number
  endAngle: number
  innerRadius: number
  outerRadius: number
  depth: number
  value: number
  isLeaf: boolean
  hasChildren: boolean
  datum: ComputedDatumTree
}

export interface SunburstLayoutResult {
  cx: number
  cy: number
  maxRadius: number
  innerRadiusPx: number
  outerRadiusPx: number
  arcs: SunburstArcDatum[]
}

export interface IcicleCellDatum {
  id: string
  x: number
  y: number
  width: number
  height: number
  depth: number
  value: number
  isLeaf: boolean
  datum: ComputedDatumTree
}

export interface TreeNodeDatum {
  id: string
  x: number
  y: number
  /** d3.tree 原始座標（radial 模式下 angle = rawX, radius = rawY；連線繪製用） */
  rawX: number
  rawY: number
  depth: number
  value: number
  isRoot: boolean
  isLeaf: boolean
  /** 標籤文字對齊 */
  labelAnchor: 'start' | 'middle' | 'end'
  /** 標籤旋轉角度（弧度） */
  labelRotation: number
  /** 標籤在旋轉後座標系中的偏移 */
  labelDx: number
  labelDy: number
  datum: ComputedDatumTree
}

export interface TreeLinkDatum {
  id: string
  source: TreeNodeDatum
  target: TreeNodeDatum
}

export interface TreeLayoutResult {
  layout: HierarchyPlotTreeParams['layout']
  centerX: number
  centerY: number
  radius: number
  nodes: TreeNodeDatum[]
  links: TreeLinkDatum[]
}

export interface CirclePackNodeDatum {
  id: string
  x: number
  y: number
  r: number
  depth: number
  value: number
  isRoot: boolean
  isLeaf: boolean
  parentId: string | null
  datum: ComputedDatumTree
}

export interface CirclePackLayoutResult {
  centerX: number
  centerY: number
  diameter: number
  root: d3.HierarchyCircularNode<ComputedDatumTree>
  nodes: CirclePackNodeDatum[]
}

export type CirclePackView = [number, number, number] // [vx, vy, vDiameter]

export interface ProjectedCirclePackNode extends CirclePackNodeDatum {
  screenX: number
  screenY: number
  screenR: number
}

export interface DrilldownTreeMapCell {
  id: string
  x: number
  y: number
  width: number
  height: number
  value: number
  hasChildren: boolean
  childCount: number
  datum: ComputedDatumTree
}

export interface DrilldownTreeMapResult {
  focusNode: d3.HierarchyNode<ComputedDatumTree>
  ancestors: d3.HierarchyNode<ComputedDatumTree>[]
  cells: DrilldownTreeMapCell[]
}

/**
 * 建立事件與 Tooltip 使用的樹狀資料目標：
 * 中間節點原始 value 常為 null，補上 d3.hierarchy 加總後的 subtree value，
 * 讓 Tooltip 與外部監聽器都能取得正確數值，同時保留原本的 id / series / color 供 highlight 使用。
 */
export function createTreeEventTarget (node: d3.HierarchyNode<ComputedDatumTree>): ComputedDatumTree {
  return {
    ...node.data,
    value: node.data.value ?? node.value ?? null
  }
}

/**
 * 建立標準化的 d3.hierarchy 根節點：
 * - 以非負葉／節點數值加總；若整棵樹加總為 0（例如純組織結構無數值）則退回 .count()
 * - 套用排序函式
 */
export function buildHierarchyRoot (
  visibleComputedData: ComputedData<'tree'>,
  sort?: (a: ComputedDatumTree, b: ComputedDatumTree) => number
): d3.HierarchyNode<ComputedDatumTree> {
  const root = d3.hierarchy<ComputedDatumTree>(visibleComputedData)
    .sum(d => Math.max(0, d.value ?? 0))

  if (!root.value) {
    root.count()
  }

  if (sort) {
    root.sort(sort as unknown as (a: d3.HierarchyNode<ComputedDatumTree>, b: d3.HierarchyNode<ComputedDatumTree>) => number)
  }

  return root
}

/** 在階層中依 id 尋找節點；找不到時回傳根節點 */
export function findHierarchyNodeById<T extends d3.HierarchyNode<ComputedDatumTree>> (
  root: T,
  id: string | null | undefined
): T {
  if (!id) return root
  const found = root.descendants().find(d => d.data.id === id)
  return (found as T | undefined) ?? root
}

/** 取得從根節點到目標節點的祖先路徑（由上而下） */
export function getAncestorPath<T extends d3.HierarchyNode<ComputedDatumTree>> (node: T): T[] {
  return node.ancestors().reverse() as T[]
}

/**
 * 單行文字截斷（SVG 與 Canvas 共用）：超出 maxWidth 時於尾端補上「…」
 */
export function truncateLabel (
  text: string,
  maxWidth: number,
  measure: (str: string) => number
): string {
  if (maxWidth <= 0 || !text) return ''
  if (measure(text) <= maxWidth) return text
  const ellipsis = '…'
  const ellipsisWidth = measure(ellipsis)
  if (ellipsisWidth > maxWidth) return ''

  let low = 0
  let high = text.length
  while (low < high) {
    const mid = Math.ceil((low + high) / 2)
    if (measure(text.slice(0, mid)) + ellipsisWidth <= maxWidth) {
      low = mid
    } else {
      high = mid - 1
    }
  }
  return low > 0 ? text.slice(0, low) + ellipsis : ''
}

/** 預估文字寬度（純函式，無需 DOM；用於版面留白計算以確保 SVG / Canvas 幾何一致） */
export function estimateTextWidth (text: string, fontSizePx: number): number {
  let units = 0
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    // CJK 字元約佔 1em，ASCII 約 0.6em
    units += code > 0x2e80 ? 1 : 0.6
  }
  return units * fontSizePx
}

/**
 * 麵包屑導覽列的版面計算（TreeMap drilldown 與 CirclePack zoomable 共用，SVG 與 Canvas 共用）
 */
export function computeBreadcrumbLayout ({ ancestors, width, fontSizePx, measure }: {
  ancestors: d3.HierarchyNode<ComputedDatumTree>[]
  width: number
  fontSizePx: number
  measure?: (text: string) => number
}): { height: number, items: BreadcrumbItem[] } {
  const height = Math.round(fontSizePx + 14)
  const measureFn = measure ?? ((s: string) => estimateTextWidth(s, fontSizePx))
  const sepText = '/'
  const sepWidth = measureFn(sepText)
  const sepGap = 8
  const padX = 6
  const itemHeight = Math.round(fontSizePx + 6)
  const itemY = Math.round((height - itemHeight) / 2)

  let cursorX = 0
  const items: BreadcrumbItem[] = []
  ancestors.forEach((node, index) => {
    const isCurrent = index === ancestors.length - 1
    let separatorX: number | null = null
    if (index > 0) {
      separatorX = cursorX + sepGap / 2
      cursorX += sepGap + sepWidth + sepGap / 2
    }
    const maxItemWidth = Math.max(40, width - cursorX - padX * 2)
    const label = truncateLabel(node.data.name, maxItemWidth, measureFn)
    const textWidth = measureFn(label)
    const itemWidth = textWidth + padX * 2
    items.push({
      id: node.data.id,
      name: label,
      x: cursorX,
      y: itemY,
      width: itemWidth,
      height: itemHeight,
      isCurrent,
      separatorX
    })
    cursorX += itemWidth
  })

  return { height, items }
}

/**
 * 共用的 d3.partition 版面計算（Sunburst 與 Icicle 共用）
 */
export function computePartitionLayout ({ visibleComputedData, size, padding = 0, sort }: {
  visibleComputedData: ComputedData<'tree'>
  size: [number, number]
  padding?: number
  sort?: (a: ComputedDatumTree, b: ComputedDatumTree) => number
}): {
  root: d3.HierarchyRectangularNode<ComputedDatumTree>
  nodes: d3.HierarchyRectangularNode<ComputedDatumTree>[]
} {
  const root = buildHierarchyRoot(visibleComputedData, sort)
  const partition = d3.partition<ComputedDatumTree>()
    .size(size)
    .padding(padding)

  const partitionedRoot = partition(root)
  return {
    root: partitionedRoot,
    nodes: partitionedRoot.descendants()
  }
}

/**
 * Sunburst 版面計算（基於共用的 computePartitionLayout）
 */
export function computeSunburstLayout ({ layout, visibleComputedData, layerParams }: {
  layout: Layout
  visibleComputedData: ComputedData<'tree'>
  layerParams: HierarchyPlotSunburstParams
}): SunburstLayoutResult {
  const cx = layout.width / 2
  const cy = layout.height / 2
  const maxRadius = Math.max(0, Math.min(layout.width, layout.height) / 2)
  const outerRadiusPx = maxRadius * Math.max(0, Math.min(1, layerParams.outerRadius))
  const innerRadiusPx = Math.min(
    outerRadiusPx * 0.95,
    maxRadius * Math.max(0, Math.min(1, layerParams.innerRadius))
  )

  const { root, nodes } = computePartitionLayout({
    visibleComputedData,
    size: [2 * Math.PI, 1],
    padding: 0,
    sort: layerParams.sort
  })

  const maxDepth = nodes.reduce((max, d) => Math.max(max, d.depth), 0)

  if (maxDepth === 0) {
    return {
      cx,
      cy,
      maxRadius,
      innerRadiusPx,
      outerRadiusPx,
      arcs: [{
        id: root.data.id,
        startAngle: 0,
        endAngle: 2 * Math.PI,
        innerRadius: innerRadiusPx,
        outerRadius: outerRadiusPx,
        depth: 0,
        value: root.value ?? 0,
        isLeaf: true,
        hasChildren: false,
        datum: createTreeEventTarget(root)
      }]
    }
  }

  // d3.partition 將 depth 0..maxDepth 等分到 [0, 1]，忽略 depth 0（中心留白）後將 [1/(maxDepth+1), 1] 對應到 [innerRadiusPx, outerRadiusPx]
  const yStart = 1 / (maxDepth + 1)
  const ySpan = 1 - yStart
  const rSpan = Math.max(0, outerRadiusPx - innerRadiusPx)
  const mapRadius = (y: number) => innerRadiusPx + ((y - yStart) / ySpan) * rSpan

  const arcs: SunburstArcDatum[] = nodes
    .filter(d => d.depth > 0 && d.x1 > d.x0)
    .map(d => ({
      id: d.data.id,
      startAngle: d.x0,
      endAngle: d.x1,
      innerRadius: mapRadius(d.y0),
      outerRadius: mapRadius(d.y1),
      depth: d.depth,
      value: d.value ?? 0,
      isLeaf: !d.children || d.children.length === 0,
      hasChildren: Boolean(d.children && d.children.length > 0),
      datum: createTreeEventTarget(d)
    }))

  return {
    cx,
    cy,
    maxRadius,
    innerRadiusPx,
    outerRadiusPx,
    arcs
  }
}

/**
 * Sunburst 極座標命中判斷（供 Canvas 版與單元測試使用）
 * x, y 為相對於繪圖區左上角（layout.left, layout.top）的座標
 */
export function hitTestSunburstArc (
  arcs: SunburstArcDatum[],
  cx: number,
  cy: number,
  x: number,
  y: number
): SunburstArcDatum | null {
  const dx = x - cx
  const dy = y - cy
  const r = Math.hypot(dx, dy)
  // d3.arc 的 0 弧度在 12 點鐘方向，順時針遞增
  let angle = Math.atan2(dy, dx) + Math.PI / 2
  if (angle < 0) angle += 2 * Math.PI

  for (let i = arcs.length - 1; i >= 0; i--) {
    const arc = arcs[i]
    if (r >= arc.innerRadius && r <= arc.outerRadius && angle >= arc.startAngle && angle <= arc.endAngle) {
      return arc
    }
  }
  return null
}

/**
 * Icicle 版面計算（與 Sunburst 共用 computePartitionLayout）
 */
export function computeIcicleLayout ({ layout, visibleComputedData, layerParams }: {
  layout: Layout
  visibleComputedData: ComputedData<'tree'>
  layerParams: HierarchyPlotIcicleParams
}): IcicleCellDatum[] {
  const isHorizontal = layerParams.direction === 'left-right'
  const size: [number, number] = isHorizontal
    ? [Math.max(0, layout.height), Math.max(0, layout.width)]
    : [Math.max(0, layout.width), Math.max(0, layout.height)]

  const { nodes } = computePartitionLayout({
    visibleComputedData,
    size,
    padding: layerParams.padding,
    sort: layerParams.sort
  })

  return nodes.map(d => {
    const x = isHorizontal ? d.y0 : d.x0
    const y = isHorizontal ? d.x0 : d.y0
    const width = Math.max(0, isHorizontal ? d.y1 - d.y0 : d.x1 - d.x0)
    const height = Math.max(0, isHorizontal ? d.x1 - d.x0 : d.y1 - d.y0)
    return {
      id: d.data.id,
      x,
      y,
      width,
      height,
      depth: d.depth,
      value: d.value ?? 0,
      isLeaf: !d.children || d.children.length === 0,
      datum: createTreeEventTarget(d)
    }
  })
}

/**
 * Tree 版面計算（支援 horizontal / vertical / radial 三種版面）
 */
export function computeTreeLayout ({ layout, visibleComputedData, layerParams, fontSizePx }: {
  layout: Layout
  visibleComputedData: ComputedData<'tree'>
  layerParams: HierarchyPlotTreeParams
  fontSizePx: number
}): TreeLayoutResult {
  const root = buildHierarchyRoot(visibleComputedData, layerParams.sort)
  const descendants = root.descendants()
  const leaves = root.leaves()
  const labelGap = layerParams.nodeRadius + layerParams.labelOffset

  if (layerParams.layout === 'radial') {
    const centerX = layout.width / 2
    const centerY = layout.height / 2
    const maxLeafLabelWidth = layerParams.labelVisible
      ? leaves.reduce((max, d) => Math.max(max, estimateTextWidth(d.data.name, fontSizePx)), 0)
      : 0
    const minSide = Math.min(layout.width, layout.height)
    const labelMargin = layerParams.labelVisible
      ? Math.min(minSide * 0.24, maxLeafLabelWidth + labelGap + 6)
      : layerParams.nodeRadius + 6
    const radius = Math.max(10, minSide / 2 - labelMargin)

    const tree = d3.tree<ComputedDatumTree>()
      .size([2 * Math.PI, radius])
      .separation((a, b) => (a.parent === b.parent ? 1 : 2) / Math.max(1, a.depth))

    const treeRoot = tree(root)
    const nodeMap = new Map<string, TreeNodeDatum>()

    const nodes: TreeNodeDatum[] = treeRoot.descendants().map(d => {
      const isRoot = d.depth === 0
      const isLeaf = !d.children || d.children.length === 0
      const angle = d.x
      const r = d.y
      const x = centerX + r * Math.sin(angle)
      const y = centerY - r * Math.cos(angle)

      let labelAnchor: 'start' | 'middle' | 'end' = 'middle'
      let labelRotation = 0
      let labelDx = 0
      let labelDy = 0

      if (isRoot) {
        labelAnchor = 'middle'
        labelRotation = 0
        labelDx = 0
        labelDy = -labelGap
      } else if (isLeaf) {
        const isRightSide = angle < Math.PI
        labelRotation = isRightSide ? angle - Math.PI / 2 : angle + Math.PI / 2
        labelAnchor = isRightSide ? 'start' : 'end'
        labelDx = isRightSide ? labelGap : -labelGap
      } else {
        // 中間節點標籤置於圓點正上方（水平顯示），避免沿徑向伸向圓心與根節點重疊
        labelAnchor = 'middle'
        labelRotation = 0
        labelDx = 0
        labelDy = -(layerParams.nodeRadius + Math.max(8, fontSizePx * 0.65))
      }

      const item: TreeNodeDatum = {
        id: d.data.id,
        x,
        y,
        rawX: angle,
        rawY: r,
        depth: d.depth,
        value: d.value ?? 0,
        isRoot,
        isLeaf,
        labelAnchor,
        labelRotation,
        labelDx,
        labelDy,
        datum: createTreeEventTarget(d)
      }
      nodeMap.set(item.id, item)
      return item
    })

    const links: TreeLinkDatum[] = treeRoot.links().map(link => {
      const source = nodeMap.get(link.source.data.id)!
      const target = nodeMap.get(link.target.data.id)!
      return {
        id: `${source.id}->${target.id}`,
        source,
        target
      }
    })

    return {
      layout: 'radial',
      centerX,
      centerY,
      radius,
      nodes,
      links
    }
  }

  if (layerParams.layout === 'vertical') {
    const topMargin = layerParams.labelVisible
      ? fontSizePx + labelGap + 6
      : layerParams.nodeRadius + 6
    const avgLeafSpacing = leaves.length > 1 ? layout.width / leaves.length : layout.width
    const rotateLeaves = layerParams.labelVisible && avgLeafSpacing < 72
    const maxLeafLabelWidth = layerParams.labelVisible
      ? leaves.reduce((max, d) => Math.max(max, estimateTextWidth(d.data.name, fontSizePx)), 0)
      : 0
    const bottomMargin = layerParams.labelVisible
      ? (rotateLeaves ? Math.min(layout.height * 0.28, maxLeafLabelWidth * 0.65 + labelGap + 8) : fontSizePx + labelGap + 8)
      : layerParams.nodeRadius + 6
    const sidePad = Math.min(layout.width * 0.08, 40)

    const treeWidth = Math.max(1, layout.width - sidePad * 2)
    const treeHeight = Math.max(1, layout.height - topMargin - bottomMargin)

    const tree = d3.tree<ComputedDatumTree>().size([treeWidth, treeHeight])
    const treeRoot = tree(root)
    const nodeMap = new Map<string, TreeNodeDatum>()

    const nodes: TreeNodeDatum[] = treeRoot.descendants().map(d => {
      const isRoot = d.depth === 0
      const isLeaf = !d.children || d.children.length === 0
      const x = sidePad + d.x
      const y = topMargin + d.y

      let labelAnchor: 'start' | 'middle' | 'end' = 'middle'
      let labelRotation = 0
      let labelDx = 0
      let labelDy = 0

      if (isLeaf) {
        if (rotateLeaves) {
          labelAnchor = 'start'
          labelRotation = Math.PI / 5 // 36 度斜放避免重疊
          labelDx = labelGap
          labelDy = 0
        } else {
          labelAnchor = 'middle'
          labelDy = labelGap + fontSizePx * 0.4
        }
      } else if (isRoot) {
        labelAnchor = 'middle'
        labelDy = -labelGap
      } else {
        labelAnchor = 'end'
        labelDx = -labelGap
        labelDy = 0
      }

      const item: TreeNodeDatum = {
        id: d.data.id,
        x,
        y,
        rawX: x,
        rawY: y,
        depth: d.depth,
        value: d.value ?? 0,
        isRoot,
        isLeaf,
        labelAnchor,
        labelRotation,
        labelDx,
        labelDy,
        datum: createTreeEventTarget(d)
      }
      nodeMap.set(item.id, item)
      return item
    })

    const links: TreeLinkDatum[] = treeRoot.links().map(link => {
      const source = nodeMap.get(link.source.data.id)!
      const target = nodeMap.get(link.target.data.id)!
      return {
        id: `${source.id}->${target.id}`,
        source,
        target
      }
    })

    return {
      layout: 'vertical',
      centerX: layout.width / 2,
      centerY: layout.height / 2,
      radius: 0,
      nodes,
      links
    }
  }

  // horizontal（由左至右）
  const rootLabelWidth = layerParams.labelVisible
    ? estimateTextWidth(root.data.name, fontSizePx)
    : 0
  const maxLeafLabelWidth = layerParams.labelVisible
    ? leaves.reduce((max, d) => Math.max(max, estimateTextWidth(d.data.name, fontSizePx)), 0)
    : 0
  const leftMargin = layerParams.labelVisible
    ? Math.min(layout.width * 0.22, rootLabelWidth + labelGap + 8)
    : layerParams.nodeRadius + 8
  const rightMargin = layerParams.labelVisible
    ? Math.min(layout.width * 0.28, maxLeafLabelWidth + labelGap + 8)
    : layerParams.nodeRadius + 8
  const vPad = Math.max(layerParams.nodeRadius + 6, fontSizePx * 0.8)

  const treeHeight = Math.max(1, layout.height - vPad * 2)
  const treeWidth = Math.max(1, layout.width - leftMargin - rightMargin)

  const tree = d3.tree<ComputedDatumTree>().size([treeHeight, treeWidth])
  const treeRoot = tree(root)
  const nodeMap = new Map<string, TreeNodeDatum>()

  const nodes: TreeNodeDatum[] = treeRoot.descendants().map(d => {
    const isRoot = d.depth === 0
    const isLeaf = !d.children || d.children.length === 0
    const x = leftMargin + d.y
    const y = vPad + d.x

    const labelAnchor: 'start' | 'middle' | 'end' = isLeaf ? 'start' : (isRoot ? 'end' : 'middle')
    const labelDx = isLeaf ? labelGap : (isRoot ? -labelGap : 0)
    const labelDy = isLeaf || isRoot ? 0 : -(layerParams.nodeRadius + Math.max(8, fontSizePx * 0.65))

    const item: TreeNodeDatum = {
      id: d.data.id,
      x,
      y,
      rawX: x,
      rawY: y,
      depth: d.depth,
      value: d.value ?? 0,
      isRoot,
      isLeaf,
      labelAnchor,
      labelRotation: 0,
      labelDx,
      labelDy,
      datum: createTreeEventTarget(d)
    }
    nodeMap.set(item.id, item)
    return item
  })

  const links: TreeLinkDatum[] = treeRoot.links().map(link => {
    const source = nodeMap.get(link.source.data.id)!
    const target = nodeMap.get(link.target.data.id)!
    return {
      id: `${source.id}->${target.id}`,
      source,
      target
    }
  })

  return {
    layout: 'horizontal',
    centerX: layout.width / 2,
    centerY: layout.height / 2,
    radius: 0,
    nodes,
    links
  }
}

/**
 * CirclePack 版面計算（d3.pack）
 */
export function computeCirclePackLayout ({ layout, visibleComputedData, layerParams, headerHeight = 0 }: {
  layout: Layout
  visibleComputedData: ComputedData<'tree'>
  layerParams: HierarchyPlotCirclePackParams
  headerHeight?: number
}): CirclePackLayoutResult {
  const availWidth = Math.max(0, layout.width)
  const availHeight = Math.max(0, layout.height - headerHeight)
  const diameter = Math.max(0, Math.min(availWidth, availHeight))
  const centerX = availWidth / 2
  const centerY = headerHeight + availHeight / 2

  const root = buildHierarchyRoot(visibleComputedData, layerParams.sort)
  const pack = d3.pack<ComputedDatumTree>()
    .size([diameter, diameter])
    .padding(layerParams.padding)

  const packedRoot = pack(root)
  const nodes: CirclePackNodeDatum[] = packedRoot.descendants().map(d => ({
    id: d.data.id,
    x: d.x,
    y: d.y,
    r: d.r,
    depth: d.depth,
    value: d.value ?? 0,
    isRoot: d.depth === 0,
    isLeaf: !d.children || d.children.length === 0,
    parentId: d.parent ? d.parent.data.id : null,
    datum: createTreeEventTarget(d)
  }))

  return {
    centerX,
    centerY,
    diameter,
    root: packedRoot,
    nodes
  }
}

/**
 * 將 CirclePack 節點依目前縮放視窗 view = [vx, vy, vDiameter] 投影到繪圖區座標
 */
export function projectCirclePackNodes (
  nodes: CirclePackNodeDatum[],
  view: CirclePackView,
  centerX: number,
  centerY: number,
  diameter: number
): ProjectedCirclePackNode[] {
  const [vx, vy, vd] = view
  const k = vd > 0 ? diameter / vd : 1
  return nodes.map(node => ({
    ...node,
    screenX: centerX + (node.x - vx) * k,
    screenY: centerY + (node.y - vy) * k,
    screenR: node.r * k
  }))
}

/**
 * CirclePack 圓形命中判斷（由最上層／最深層往回找，供 Canvas 版與單元測試使用）
 */
export function hitTestCirclePack (
  nodes: ProjectedCirclePackNode[],
  x: number,
  y: number
): ProjectedCirclePackNode | null {
  for (let i = nodes.length - 1; i >= 0; i--) {
    const node = nodes[i]
    if (node.screenR <= 0) continue
    const dx = x - node.screenX
    const dy = y - node.screenY
    if (dx * dx + dy * dy <= node.screenR * node.screenR) {
      return node
    }
  }
  return null
}

/**
 * TreeMap 下鑽模式的版面計算：
 * 顯示 focusNode 的直接子節點（各自以子樹加總作為面積），填滿 [0, headerHeight, layout.width, layout.height]
 */
export function computeDrilldownTreeMap ({ layout, visibleComputedData, layerParams, focusId, headerHeight }: {
  layout: Layout
  visibleComputedData: ComputedData<'tree'>
  layerParams: HierarchyPlotTreeMapParams
  focusId: string | null
  headerHeight: number
}): DrilldownTreeMapResult {
  const fullRoot = buildHierarchyRoot(visibleComputedData, layerParams.sort)
  const focusNode = findHierarchyNodeById(fullRoot, focusId)
  const ancestors = getAncestorPath(focusNode)

  const availWidth = Math.max(0, layout.width)
  const availHeight = Math.max(0, layout.height - headerHeight)

  const directChildren = focusNode.children && focusNode.children.length > 0
    ? focusNode.children
    : [focusNode]

  // 建立一層淺層虛擬根節點，讓 d3.treemap 只排佈當前焦點的直接子節點
  const shallowData = {
    id: '__drilldown_root__',
    children: directChildren.map(child => ({
      node: child,
      value: child.value ?? 0
    }))
  }

  const shallowRoot = d3.hierarchy<any>(shallowData)
    .sum(d => (d.children ? 0 : Math.max(0, d.value ?? 0)))

  const treemap = d3.treemap<any>()
    .size([availWidth, availHeight])
    .paddingInner(layerParams.paddingInner)
    .paddingOuter(layerParams.paddingOuter)
    .round(true)
    .tile(d3.treemapSquarify.ratio(layerParams.squarifyRatio))

  const rectRoot = treemap(shallowRoot)

  const cells: DrilldownTreeMapCell[] = (rectRoot.children ?? []).map(leaf => {
    const targetNode = leaf.data.node as d3.HierarchyNode<ComputedDatumTree>
    const childCount = targetNode.children ? targetNode.children.length : 0
    return {
      id: targetNode.data.id,
      x: leaf.x0,
      y: headerHeight + leaf.y0,
      width: Math.max(0, leaf.x1 - leaf.x0),
      height: Math.max(0, leaf.y1 - leaf.y0),
      value: targetNode.value ?? 0,
      hasChildren: childCount > 0,
      childCount,
      datum: createTreeEventTarget(targetNode)
    }
  })

  return {
    focusNode,
    ancestors,
    cells
  }
}

import { describe, expect, it } from 'vitest'
import type { ComputedDatumTree } from '../types/ComputedData'
import type { Layout } from '../types/PluginParams'
import {
  DEFAULT_HIERARCHY_PLOT_TREE_MAP_PARAMS,
  DEFAULT_HIERARCHY_PLOT_SUNBURST_PARAMS,
  DEFAULT_HIERARCHY_PLOT_ICICLE_PARAMS,
  DEFAULT_HIERARCHY_PLOT_TREE_PARAMS,
  DEFAULT_HIERARCHY_PLOT_CIRCLE_PACK_PARAMS
} from '../plugins/HierarchyPlot/defaults'
import {
  buildHierarchyRoot,
  findHierarchyNodeById,
  getAncestorPath,
  truncateLabel,
  computeBreadcrumbLayout,
  computePartitionLayout,
  computeSunburstLayout,
  hitTestSunburstArc,
  computeIcicleLayout,
  computeTreeLayout,
  computeCirclePackLayout,
  projectCirclePackNodes,
  hitTestCirclePack,
  computeDrilldownTreeMap
} from '../plugins/HierarchyPlot/hierarchyLayout'

function makeNode (
  id: string,
  name: string,
  value: number | null,
  parent: string | null,
  depth: number,
  children: ComputedDatumTree[] = []
): ComputedDatumTree {
  return {
    id,
    index: 0,
    modelType: 'tree',
    name,
    data: {},
    value,
    color: '#3b82f6',
    parent,
    parentIndex: null,
    depth,
    seq: 0,
    children,
    series: parent ?? '',
    seriesIndex: 0,
    category: '',
    categoryIndex: 0,
    visible: true
  }
}

const sampleTree: ComputedDatumTree = makeNode('root', 'Acme Corp', null, null, 0, [
  makeNode('sw', 'Software', null, 'root', 1, [
    makeNode('crm', 'CRM', 60, 'sw', 2),
    makeNode('bi', 'BI', 40, 'sw', 2)
  ]),
  makeNode('hw', 'Hardware', null, 'root', 1, [
    makeNode('srv', 'Server', 100, 'hw', 2)
  ])
])

const layout: Layout = {
  rootWidth: 600,
  rootHeight: 400,
  width: 560,
  height: 360,
  left: 20,
  right: 20,
  top: 20,
  bottom: 20
}

describe('hierarchyLayout', () => {
  it('buildHierarchyRoot 加總子樹並支援零值樹退回 count', () => {
    const root = buildHierarchyRoot(sampleTree, (a, b) => (b.value ?? 0) - (a.value ?? 0))
    expect(root.value).toBe(200)
    expect(root.children?.map(c => c.data.id)).toEqual(['sw', 'hw'])

    const zeroTree = makeNode('z', 'Zero', null, null, 0, [
      makeNode('z1', 'Z1', null, 'z', 1),
      makeNode('z2', 'Z2', null, 'z', 1)
    ])
    const zeroRoot = buildHierarchyRoot(zeroTree)
    expect(zeroRoot.value).toBe(2)
  })

  it('findHierarchyNodeById 與 getAncestorPath 正確回傳祖先路徑與找不到時退回根節點', () => {
    const root = buildHierarchyRoot(sampleTree)
    const crm = findHierarchyNodeById(root, 'crm')
    expect(crm.data.id).toBe('crm')
    expect(getAncestorPath(crm).map(n => n.data.id)).toEqual(['root', 'sw', 'crm'])

    const fallback = findHierarchyNodeById(root, 'non-existent')
    expect(fallback.data.id).toBe('root')
  })

  it('truncateLabel 在寬度不足時補上省略號', () => {
    const measure = (s: string) => s.length * 10
    expect(truncateLabel('Hello', 60, measure)).toBe('Hello')
    expect(truncateLabel('Analytics Platform', 60, measure)).toBe('Analy…')
    expect(truncateLabel('Hi', 5, measure)).toBe('')
  })

  it('computePartitionLayout 產生標準 partition 範圍', () => {
    const { root, nodes } = computePartitionLayout({
      visibleComputedData: sampleTree,
      size: [100, 300],
      padding: 0,
      sort: DEFAULT_HIERARCHY_PLOT_ICICLE_PARAMS.sort
    })
    expect(root.x0).toBe(0)
    expect(root.x1).toBe(100)
    expect(nodes.length).toBe(6)
    // sw (100) 與 hw (100) 各佔一半
    const sw = nodes.find(d => d.data.id === 'sw')!
    const hw = nodes.find(d => d.data.id === 'hw')!
    expect(sw.x1 - sw.x0).toBeCloseTo(50, 5)
    expect(hw.x1 - hw.x0).toBeCloseTo(50, 5)
  })

  it('computeSunburstLayout 略過根節點、半徑對齊內外半徑，且極座標 hitTest 正確', () => {
    const res = computeSunburstLayout({
      layout,
      visibleComputedData: sampleTree,
      layerParams: DEFAULT_HIERARCHY_PLOT_SUNBURST_PARAMS
    })
    expect(res.cx).toBe(280)
    expect(res.cy).toBe(180)
    expect(res.arcs.every(a => a.depth >= 1)).toBe(true)
    expect(res.arcs.length).toBe(5)

    // 第一層弧的內半徑應等於 innerRadiusPx，第二層的外半徑應等於 outerRadiusPx
    const depth1 = res.arcs.filter(a => a.depth === 1)
    const depth2 = res.arcs.filter(a => a.depth === 2)
    expect(depth1[0].innerRadius).toBeCloseTo(res.innerRadiusPx, 5)
    expect(depth2[0].outerRadius).toBeCloseTo(res.outerRadiusPx, 5)

    // 命中第一個弧的中點
    const target = depth1[0]
    const midAngle = (target.startAngle + target.endAngle) / 2
    const midR = (target.innerRadius + target.outerRadius) / 2
    const px = res.cx + midR * Math.sin(midAngle)
    const py = res.cy - midR * Math.cos(midAngle)
    expect(hitTestSunburstArc(res.arcs, res.cx, res.cy, px, py)?.id).toBe(target.id)
    // 中心洞內不應命中
    expect(hitTestSunburstArc(res.arcs, res.cx, res.cy, res.cx, res.cy)).toBeNull()
  })

  it('computeIcicleLayout 支援 left-right 與 top-bottom 方向', () => {
    const lrCells = computeIcicleLayout({
      layout,
      visibleComputedData: sampleTree,
      layerParams: { ...DEFAULT_HIERARCHY_PLOT_ICICLE_PARAMS, direction: 'left-right' }
    })
    const rootLR = lrCells.find(c => c.id === 'root')!
    const swLR = lrCells.find(c => c.id === 'sw')!
    expect(rootLR.x).toBe(DEFAULT_HIERARCHY_PLOT_ICICLE_PARAMS.padding)
    expect(swLR.x).toBeGreaterThan(rootLR.x)

    const tbCells = computeIcicleLayout({
      layout,
      visibleComputedData: sampleTree,
      layerParams: { ...DEFAULT_HIERARCHY_PLOT_ICICLE_PARAMS, direction: 'top-bottom' }
    })
    const rootTB = tbCells.find(c => c.id === 'root')!
    const swTB = tbCells.find(c => c.id === 'sw')!
    expect(rootTB.y).toBe(DEFAULT_HIERARCHY_PLOT_ICICLE_PARAMS.padding)
    expect(swTB.y).toBeGreaterThan(rootTB.y)
  })

  it('computeTreeLayout 支援 horizontal / vertical / radial 三種版面', () => {
    const horiz = computeTreeLayout({
      layout,
      visibleComputedData: sampleTree,
      layerParams: { ...DEFAULT_HIERARCHY_PLOT_TREE_PARAMS, layout: 'horizontal' },
      fontSizePx: 14
    })
    expect(horiz.nodes.length).toBe(6)
    expect(horiz.links.length).toBe(5)
    const hRoot = horiz.nodes.find(n => n.isRoot)!
    const hLeaf = horiz.nodes.find(n => n.isLeaf)!
    expect(hLeaf.x).toBeGreaterThan(hRoot.x)

    const vert = computeTreeLayout({
      layout,
      visibleComputedData: sampleTree,
      layerParams: { ...DEFAULT_HIERARCHY_PLOT_TREE_PARAMS, layout: 'vertical' },
      fontSizePx: 14
    })
    const vRoot = vert.nodes.find(n => n.isRoot)!
    const vLeaf = vert.nodes.find(n => n.isLeaf)!
    expect(vLeaf.y).toBeGreaterThan(vRoot.y)

    const rad = computeTreeLayout({
      layout,
      visibleComputedData: sampleTree,
      layerParams: { ...DEFAULT_HIERARCHY_PLOT_TREE_PARAMS, layout: 'radial' },
      fontSizePx: 14
    })
    const rRoot = rad.nodes.find(n => n.isRoot)!
    expect(rRoot.x).toBeCloseTo(rad.centerX, 5)
    expect(rRoot.y).toBeCloseTo(rad.centerY, 5)
    expect(rad.radius).toBeGreaterThan(0)
  })

  it('computeCirclePackLayout、projectCirclePackNodes 與 hitTestCirclePack 縮放後命中正確', () => {
    const pack = computeCirclePackLayout({
      layout,
      visibleComputedData: sampleTree,
      layerParams: DEFAULT_HIERARCHY_PLOT_CIRCLE_PACK_PARAMS
    })
    expect(pack.nodes.length).toBe(6)
    const sw = pack.nodes.find(n => n.id === 'sw')!
    const crm = pack.nodes.find(n => n.id === 'crm')!

    // 縮放聚焦到 sw 節點後，sw 應該位於畫布中心且半徑等於 diameter / 2
    const zoomed = projectCirclePackNodes(
      pack.nodes,
      [sw.x, sw.y, sw.r * 2],
      pack.centerX,
      pack.centerY,
      pack.diameter
    )
    const zoomedSw = zoomed.find(n => n.id === 'sw')!
    const zoomedCrm = zoomed.find(n => n.id === 'crm')!
    expect(zoomedSw.screenX).toBeCloseTo(pack.centerX, 5)
    expect(zoomedSw.screenY).toBeCloseTo(pack.centerY, 5)
    expect(zoomedSw.screenR).toBeCloseTo(pack.diameter / 2, 5)

    // 點擊 crm 圓心應命中深層的 crm，而非外層的 sw
    expect(hitTestCirclePack(zoomed, zoomedCrm.screenX, zoomedCrm.screenY)?.id).toBe('crm')
  })

  it('computeDrilldownTreeMap 顯示當前焦點的直接子節點並支援下鑽與麵包屑計算', () => {
    const headerHeight = 28
    const atRoot = computeDrilldownTreeMap({
      layout,
      visibleComputedData: sampleTree,
      layerParams: { ...DEFAULT_HIERARCHY_PLOT_TREE_MAP_PARAMS, drilldown: true },
      focusId: null,
      headerHeight
    })
    expect(atRoot.ancestors.map(a => a.data.id)).toEqual(['root'])
    expect(atRoot.cells.map(c => c.id)).toEqual(['sw', 'hw'])
    expect(atRoot.cells[0].hasChildren).toBe(true)
    expect(atRoot.cells[0].datum.value).toBe(100)
    expect(atRoot.cells[0].y).toBeGreaterThanOrEqual(headerHeight)

    const atSw = computeDrilldownTreeMap({
      layout,
      visibleComputedData: sampleTree,
      layerParams: { ...DEFAULT_HIERARCHY_PLOT_TREE_MAP_PARAMS, drilldown: true },
      focusId: 'sw',
      headerHeight
    })
    expect(atSw.ancestors.map(a => a.data.id)).toEqual(['root', 'sw'])
    expect(atSw.cells.map(c => c.id)).toEqual(['crm', 'bi'])
    expect(atSw.cells[0].hasChildren).toBe(false)

    const breadcrumb = computeBreadcrumbLayout({
      ancestors: atSw.ancestors,
      width: layout.width,
      fontSizePx: 14
    })
    expect(breadcrumb.items.length).toBe(2)
    expect(breadcrumb.items[0].isCurrent).toBe(false)
    expect(breadcrumb.items[1].isCurrent).toBe(true)
    expect(breadcrumb.items[1].separatorX).not.toBeNull()
  })
})

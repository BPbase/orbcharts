import { describe, expect, it } from 'vitest'
import { buildForceTreeGraph, initialCollapsedIds, toggleCollapsed } from '../plugins/HierarchyPlot/forceTree'

type N = { id: string, visible?: boolean, children?: N[] }

// root
// ├─ a
// │  ├─ a1
// │  └─ a2
// │     └─ a2x
// ├─ b（隱藏）
// │  └─ b1
// └─ c
const tree: N = {
  id: 'root',
  children: [
    { id: 'a', children: [{ id: 'a1' }, { id: 'a2', children: [{ id: 'a2x' }] }] },
    { id: 'b', visible: false, children: [{ id: 'b1' }] },
    { id: 'c' }
  ]
}

describe('buildForceTreeGraph', () => {
  it('全部展開：隱藏的節點與其子節點不顯示，連線由父節點指向子節點', () => {
    const { nodes, links } = buildForceTreeGraph(tree, new Set())
    expect(nodes.map(n => n.id)).toEqual(['root', 'a', 'a1', 'a2', 'a2x', 'c'])
    expect(links).toContainEqual({ sourceId: 'a', targetId: 'a2' })
    expect(links).toHaveLength(nodes.length - 1)
    const root = nodes.find(n => n.id === 'root')!
    expect(root.childCount).toBe(2) // b 隱藏，不計
    expect(nodes.find(n => n.id === 'a2x')!.depth).toBe(3)
  })

  it('收合的節點不展開子節點並標記為收合；沒有子節點的節點不會是收合狀態', () => {
    const { nodes } = buildForceTreeGraph(tree, new Set(['a', 'c']))
    expect(nodes.map(n => n.id)).toEqual(['root', 'a', 'c'])
    expect(nodes.find(n => n.id === 'a')!.collapsed).toBe(true)
    expect(nodes.find(n => n.id === 'c')!.collapsed).toBe(false)
  })

  it('沒有資料或根節點隱藏時為空', () => {
    expect(buildForceTreeGraph(null, new Set()).nodes).toEqual([])
    expect(buildForceTreeGraph({ id: 'r', visible: false }, new Set()).nodes).toEqual([])
  })
})

describe('initialCollapsedIds', () => {
  it("'all' 全部展開", () => {
    expect(initialCollapsedIds(tree, 'all').size).toBe(0)
  })

  it('展開到指定深度：更深的父節點也收合，展開一層後仍一層一層顯示', () => {
    expect([...initialCollapsedIds(tree, 0)].sort()).toEqual(['a', 'a2', 'root'])
    expect([...initialCollapsedIds(tree, 1)].sort()).toEqual(['a', 'a2'])
    expect([...initialCollapsedIds(tree, 2)].sort()).toEqual(['a2'])
    const { nodes } = buildForceTreeGraph(tree, initialCollapsedIds(tree, 1))
    expect(nodes.map(n => n.id)).toEqual(['root', 'a', 'c'])
  })
})

describe('toggleCollapsed', () => {
  it('切換並回傳新的集合', () => {
    const a = new Set(['x'])
    const b = toggleCollapsed(a, 'x')
    expect(b.has('x')).toBe(false)
    expect(a.has('x')).toBe(true)
    expect(toggleCollapsed(b, 'y').has('y')).toBe(true)
  })
})

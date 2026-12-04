import { describe, expect, it } from 'vitest'
import { createTreeData } from '../chart/createTreeData'
import type { ModelDatumTree } from '../types'
import { createEncoding, testTheme } from './fixtures'

describe('createTreeData', () => {
  const rawData = [
    { id: 'root', name: 'Root', value: 0 },
    { id: 'a', name: 'A', parent: 'root', value: 30 },
    { id: 'b', name: 'B', parent: 'root', value: 10 },
    { id: 'a1', name: 'A1', parent: 'a', value: 20 }
  ]

  it('依 parent 建立樹狀結構並計算 depth', () => {
    const [root] = createTreeData(rawData, createEncoding(), testTheme)
    expect(root.id).toBe('root')
    expect(root.depth).toBe(0)
    const a = root.children.find(child => child.id === 'a') as ModelDatumTree
    expect(a.depth).toBe(1)
    expect(a.children.map(child => [child.id, child.depth])).toEqual([['a1', 2]])
  })

  it('同層節點的 seq 為 0 起算的連續序號', () => {
    const [root] = createTreeData(rawData, createEncoding(), testTheme)
    expect(root.children.map(child => child.seq).sort()).toEqual([0, 1])
  })

  it('多個根節點時以虛擬根節點包住', () => {
    const data = [
      { id: 'r1', name: 'R1', value: 1 },
      { id: 'r2', name: 'R2', value: 2 }
    ]
    const [root] = createTreeData(data, createEncoding(), testTheme)
    expect(root.children.map(child => child.id)).toEqual(['r1', 'r2'])
  })
})

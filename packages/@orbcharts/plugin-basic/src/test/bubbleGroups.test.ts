import { describe, expect, it } from 'vitest'
import { calcBubbleGridCenters, calcBubbleGroupCenters, calcBubbleGroupRadiusScale } from '../plugins/PartitionPlot/bubbleGroups'

describe('calcBubbleGroupRadiusScale', () => {
  it('群放得下時不縮放', () => {
    expect(calcBubbleGroupRadiusScale([{ radii: [10, 10], groupRadius: 100 }])).toBe(1)
  })
  it('取各群中最小的比例，縮放後每群需要的半徑不超過群的半徑', () => {
    const groups = [
      { radii: [40, 30, 20], groupRadius: 60 },
      { radii: [50, 50], groupRadius: 70 }
    ]
    const scale = calcBubbleGroupRadiusScale(groups, 0, 0.7)
    expect(scale).toBeLessThan(1)
    groups.forEach(({ radii, groupRadius }) => {
      const needed = Math.sqrt(radii.reduce((s, r) => s + (r * scale) ** 2, 0) / 0.7)
      expect(needed).toBeLessThanOrEqual(groupRadius + 1e-6)
    })
  })
  it('沒有泡泡的群不影響結果', () => {
    expect(calcBubbleGroupRadiusScale([{ radii: [], groupRadius: 10 }, { radii: [1], groupRadius: 100 }])).toBe(1)
  })
})

const box = { startX: 10, startY: 20, width: 400, height: 300 }

describe('calcBubbleGroupCenters', () => {
  it('沒有 series 時為空', () => {
    expect(calcBubbleGroupCenters([], box).size).toBe(0)
  })

  it('只有一個 series 時為容器中心', () => {
    expect(calcBubbleGroupCenters([{ series: 'A', area: 10 }], box).get('A')).toEqual({ x: 210, y: 170, r: 150 })
  })

  it('每個 series 都有群中心，且都在容器內、彼此不重疊', () => {
    const groups = [
      { series: 'A', area: 400 },
      { series: 'B', area: 100 },
      { series: 'C', area: 250 },
      { series: 'D', area: 0 }
    ]
    const centers = calcBubbleGroupCenters(groups, box, 4)
    expect(Array.from(centers.keys()).sort()).toEqual(['A', 'B', 'C', 'D'])
    const list = Array.from(centers.values())
    list.forEach(c => {
      expect(c.x - c.r).toBeGreaterThanOrEqual(box.startX - 1e-6)
      expect(c.x + c.r).toBeLessThanOrEqual(box.startX + box.width + 1e-6)
      expect(c.y - c.r).toBeGreaterThanOrEqual(box.startY - 1e-6)
      expect(c.y + c.r).toBeLessThanOrEqual(box.startY + box.height + 1e-6)
    })
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const distance = Math.hypot(list[i].x - list[j].x, list[i].y - list[j].y)
        expect(distance).toBeGreaterThanOrEqual(list[i].r + list[j].r - 1e-6)
      }
    }
  })

  it('面積較大的 series 群也較大', () => {
    const centers = calcBubbleGroupCenters([{ series: 'A', area: 400 }, { series: 'B', area: 100 }], box)
    expect(centers.get('A')!.r).toBeGreaterThan(centers.get('B')!.r)
  })
})

describe('calcBubbleGridCenters', () => {
  const groups = [{ key: 'A', value: 4 }, { key: 'B', value: 1 }, { key: 'C', value: 4 }]
  it('fills from the left in value order and preserves ties', () => {
    const asc = calcBubbleGridCenters(groups, box, 2, 'asc', 10)
    expect([...asc]).toEqual([
      ['B', { x: 110, y: 95, r: 70 }], ['A', { x: 310, y: 95, r: 70 }],
      ['C', { x: 110, y: 245, r: 70 }]
    ])
    // Explicit columns align smaller panels with larger ones.
    expect(calcBubbleGridCenters(groups.slice(0, 1), box, 2, 'asc', 0).get('A')!.x).toBe(110)
    expect([...calcBubbleGridCenters(groups, box, 2, 'desc', 10).keys()]).toEqual(['A', 'C', 'B'])
  })
  it('fits automatic columns to wide and narrow panels, including empty data', () => {
    const row = calcBubbleGridCenters(groups, { ...box, width: 900, height: 100 }, 'auto', 'asc', 0)
    expect(new Set([...row.values()].map(d => d.y)).size).toBe(1)
    const column = calcBubbleGridCenters(groups, { ...box, width: 100, height: 900 }, 'auto', 'asc', 0)
    expect(new Set([...column.values()].map(d => d.x)).size).toBe(1)
    expect(calcBubbleGridCenters([], box, 'auto', 'asc', 0).size).toBe(0)
  })
})

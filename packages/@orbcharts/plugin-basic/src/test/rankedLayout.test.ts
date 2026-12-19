import { describe, it, expect } from 'vitest'
import * as d3 from 'd3'
import type { ComputedDatumGrid } from '../types/ComputedData'
import {
  makeCategoryRankKey,
  getRankSlotY,
  computeCategoryRankMap,
  computeRankLineSeries,
  findNearestRankLinePoint
} from '../plugins/RankPlot/rankedLayout'

function makeDatum (
  series: string,
  seriesIndex: number,
  categoryIndex: number,
  value: number | null
): ComputedDatumGrid {
  return {
    id: `${series}-${categoryIndex}`,
    index: categoryIndex,
    name: `${series}-c${categoryIndex}`,
    series,
    seriesIndex,
    category: `c${categoryIndex}`,
    categoryIndex,
    value,
    color: series === 'A' ? '#1f77b4' : series === 'B' ? '#ff7f0e' : '#2ca02c',
    modelType: 'grid',
    visible: true
  } as ComputedDatumGrid
}

describe('rankedLayout', () => {
  it('computes per-category descending ranks with deterministic tie-breaking', () => {
    // rankedSeriesData 順序為 B（總和最高）、A、C
    const seriesB = [makeDatum('B', 1, 0, 100), makeDatum('B', 1, 1, 40), makeDatum('B', 1, 2, 50)]
    const seriesA = [makeDatum('A', 0, 0, 60), makeDatum('A', 0, 1, 90), makeDatum('A', 0, 2, 50)]
    const seriesC = [makeDatum('C', 2, 0, 80), makeDatum('C', 2, 1, null), makeDatum('C', 2, 2, 120)]

    const rankMap = computeCategoryRankMap([seriesB, seriesA, seriesC])

    // category 0: B(100) -> 0, C(80) -> 1, A(60) -> 2
    expect(rankMap.get(makeCategoryRankKey('B', 0))).toBe(0)
    expect(rankMap.get(makeCategoryRankKey('C', 0))).toBe(1)
    expect(rankMap.get(makeCategoryRankKey('A', 0))).toBe(2)

    // category 1: A(90) -> 0, B(40) -> 1, C(null) -> undefined
    expect(rankMap.get(makeCategoryRankKey('A', 1))).toBe(0)
    expect(rankMap.get(makeCategoryRankKey('B', 1))).toBe(1)
    expect(rankMap.get(makeCategoryRankKey('C', 1))).toBeUndefined()

    // category 2: C(120) -> 0; B(50) 與 A(50) 同分，依 rankedSeriesData 順序 B 在前
    expect(rankMap.get(makeCategoryRankKey('C', 2))).toBe(0)
    expect(rankMap.get(makeCategoryRankKey('B', 2))).toBe(1)
    expect(rankMap.get(makeCategoryRankKey('A', 2))).toBe(2)
  })

  it('builds bump-chart line segments with rank-based Y and splits on null/zero gaps', () => {
    const seriesB = [makeDatum('B', 1, 0, 100), makeDatum('B', 1, 1, 0), makeDatum('B', 1, 2, 80)]
    const seriesA = [makeDatum('A', 0, 0, 50), makeDatum('A', 0, 1, 90), makeDatum('A', 0, 2, 40)]
    const ranked = [seriesB, seriesA]
    const rankMap = computeCategoryRankMap(ranked)
    const ordinalScale = d3.scaleLinear().domain([0, 2]).range([0, 200])
    const itemHeight = 40

    const resultHideZero = computeRankLineSeries({
      rankedSeriesData: ranked,
      rankMode: 'category',
      categoryRankMap: rankMap,
      rankingScale: undefined,
      rankingItemHeight: itemHeight,
      ordinalScale,
      showZeroValue: false
    })

    const lineB = resultHideZero.find(s => s.series === 'B')!
    const lineA = resultHideZero.find(s => s.series === 'A')!

    // B 在 category 1 為 0，隱藏零值時應拆為 2 段
    expect(lineB.segments).toHaveLength(2)
    expect(lineB.segments[0][0].y).toBe(getRankSlotY(0, itemHeight))
    expect(lineB.segments[1][0].y).toBe(getRankSlotY(0, itemHeight))

    // A 在 category 0 為第 2 名 (rank 1)、category 1 升為第 1 名 (rank 0)、category 2 回第 2 名 (rank 1)
    expect(lineA.segments).toHaveLength(1)
    expect(lineA.segments[0].map(p => p.rank)).toEqual([1, 0, 1])
    expect(lineA.segments[0].map(p => p.y)).toEqual([60, 20, 60])

    // showZeroValue: true 時 B 不應拆段
    const resultShowZero = computeRankLineSeries({
      rankedSeriesData: ranked,
      rankMode: 'category',
      categoryRankMap: rankMap,
      rankingScale: undefined,
      rankingItemHeight: itemHeight,
      ordinalScale,
      showZeroValue: true
    })
    expect(resultShowZero.find(s => s.series === 'B')!.segments).toHaveLength(1)
  })

  it('keeps constant row Y in total mode matching scalePoint', () => {
    const seriesB = [makeDatum('B', 1, 0, 100), makeDatum('B', 1, 1, 20)]
    const seriesA = [makeDatum('A', 0, 0, 50), makeDatum('A', 0, 1, 90)]
    const ranked = [seriesB, seriesA]
    const scale = d3.scalePoint().domain(['B', 'A']).range([0, 100]).padding(0.5)
    const ordinalScale = d3.scaleLinear().domain([0, 1]).range([0, 100])

    const lines = computeRankLineSeries({
      rankedSeriesData: ranked,
      rankMode: 'total',
      categoryRankMap: new Map(),
      rankingScale: scale,
      rankingItemHeight: 50,
      ordinalScale,
      showZeroValue: false
    })

    // total 模式下同一 series 兩點 Y 相同且對齊 scalePoint
    expect(lines[0].segments[0].map(p => p.y)).toEqual([scale('B'), scale('B')])
    expect(lines[1].segments[0].map(p => p.y)).toEqual([scale('A'), scale('A')])
  })

  it('finds nearest point by horizontal distance on a segment', () => {
    const d0 = makeDatum('A', 0, 0, 10)
    const d1 = makeDatum('A', 0, 1, 20)
    const d2 = makeDatum('A', 0, 2, 30)
    const pts = [
      { x: 0, y: 20, rank: 0, categoryIndex: 0, datum: d0, id: d0.id },
      { x: 100, y: 60, rank: 1, categoryIndex: 1, datum: d1, id: d1.id },
      { x: 200, y: 20, rank: 0, categoryIndex: 2, datum: d2, id: d2.id }
    ]

    expect(findNearestRankLinePoint(pts, 12)?.datum.id).toBe(d0.id)
    expect(findNearestRankLinePoint(pts, 88)?.datum.id).toBe(d1.id)
    expect(findNearestRankLinePoint(pts, 180)?.datum.id).toBe(d2.id)
    expect(findNearestRankLinePoint([], 50)).toBeNull()
  })
})

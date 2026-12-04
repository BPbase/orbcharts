import { describe, expect, it } from 'vitest'
import {
  calcStackLayout,
  calcUnstackedLayout,
  getStackExtent,
  resolveStackGroups,
  toSymmetricExtent
} from '../utils/stackLayout'
import { toSymmetricAxisExtent } from '../plugins/GridPlot/contextObservables'
import { createValueToAxisScale } from '../utils/d3Scale'

type D = { series: string, value: number | null, visible: boolean }

// rows：[series][category]
const make = (rows: Record<string, (number | null)[]>, hidden: string[] = []): D[][] => {
  return Object.entries(rows).map(([series, values]) => values.map(value => ({
    series,
    value,
    visible: !hidden.includes(series)
  })))
}

const pick = (layout: ReturnType<typeof calcStackLayout>) =>
  layout.data.map(series => series.map(d => [d.stackStart, d.stackEnd]))

describe('resolveStackGroups', () => {
  it("'all'：全部 series 一組", () => {
    expect(resolveStackGroups(['A', 'B', 'C'], 'all')).toEqual([['A', 'B', 'C']])
  })

  it('依參數分組，未列出的 series 各自一組，忽略不存在與重複的名稱', () => {
    expect(resolveStackGroups(['A', 'B', 'C', 'D'], [['B', 'A', 'X'], ['A', 'C']]))
      .toEqual([['B', 'A'], ['C'], ['D']])
  })

  it('沒有 series 時為空', () => {
    expect(resolveStackGroups([], 'all')).toEqual([])
  })
})

describe('calcStackLayout', () => {
  const base = { normalize: false, offset: 'none' as const, groups: 'all' as const }

  it("'none'：依 series 順序累加", () => {
    const data = make({ A: [1, 2], B: [3, 4], C: [5, 6] })
    expect(pick(calcStackLayout(data, base))).toEqual([
      [[0, 1], [0, 2]],
      [[1, 4], [2, 6]],
      [[4, 9], [6, 12]]
    ])
  })

  it("'none'：負值往下、正值往上分開累加", () => {
    const data = make({ A: [3], B: [-2], C: [4], D: [-1] })
    expect(pick(calcStackLayout(data, base))).toEqual([
      [[0, 3]],
      [[0, -2]],
      [[3, 7]],
      [[-2, -3]]
    ])
  })

  it('隱藏或無值的資料不佔高度', () => {
    const data = make({ A: [1, null], B: [2, 2], C: [3, 3] }, ['B'])
    expect(pick(calcStackLayout(data, base))).toEqual([
      [[0, 1], [0, 0]],
      [[1, 1], [0, 0]],
      [[1, 4], [0, 3]]
    ])
  })

  it('normalize：每個類別加總 100%（負值以絕對值計算）', () => {
    const data = make({ A: [1, 30], B: [3, -10], C: [0, 60] })
    const layout = calcStackLayout(data, { ...base, normalize: true })
    const result = pick(layout)
    expect(result[0][0]).toEqual([0, 0.25])
    expect(result[1][0]).toEqual([0.25, 1])
    expect(result[2][0]).toEqual([1, 1])
    expect(result[0][1]).toEqual([0, 0.3])
    expect(result[1][1]).toEqual([0, -0.1])
    expect(result[2][1][1]).toBeCloseTo(0.9)
    // 每個類別的總長度為 1
    expect(getStackExtent(data, layout.data, [0, 0])).toEqual([0, 1])
    const extent1 = getStackExtent(data, layout.data, [1, 1])
    expect(extent1[1] - extent1[0]).toBeCloseTo(1)
  })

  it("'expand' 等同 normalize", () => {
    const data = make({ A: [1, 2], B: [3, 6] })
    expect(pick(calcStackLayout(data, { ...base, offset: 'expand' })))
      .toEqual(pick(calcStackLayout(data, { ...base, normalize: true })))
  })

  it("'silhouette'：以 0 為中心上下對稱", () => {
    const data = make({ A: [2, 1], B: [4, 3] })
    expect(pick(calcStackLayout(data, { ...base, offset: 'silhouette' }))).toEqual([
      [[-3, -1], [-2, -1]],
      [[-1, 3], [-1, 2]]
    ])
  })

  it("'wiggle'：每層厚度等於數值，第一個類別從 0 開始", () => {
    const data = make({ A: [1, 2, 3], B: [2, 2, 1] })
    const result = pick(calcStackLayout(data, { ...base, offset: 'wiggle' }))
    result.forEach((series, k) => {
      series.forEach(([start, end], c) => {
        expect(end - start).toBeCloseTo(data[k][c].value as number)
      })
    })
    // 同一類別的各層相連
    result[0].forEach(([, end], c) => expect(result[1][c][0]).toBeCloseTo(end))
    expect(result[0][0][0]).toBe(0)
  })

  it('stackGroups：各組分開堆疊並標記所屬的堆疊', () => {
    const data = make({ A: [1], B: [2], C: [3], D: [4] })
    const layout = calcStackLayout(data, { ...base, groups: [['A', 'C'], ['B', 'D']] })
    expect(layout.groupAmount).toBe(2)
    expect(layout.data.map(s => s[0].stackGroupIndex)).toEqual([0, 1, 0, 1])
    expect(pick(layout)).toEqual([
      [[0, 1]],
      [[0, 2]],
      [[1, 4]],
      [[2, 6]]
    ])
  })

  it('stackGroups：隱藏整個 series 時不佔並排位置', () => {
    const data = make({ A: [1], B: [2], C: [3] }, ['B'])
    const layout = calcStackLayout(data, { ...base, groups: [['A'], ['B'], ['C']] })
    expect(layout.groupAmount).toBe(2)
    expect(layout.data[2][0].stackGroupIndex).toBe(1)
  })

  it('getValue：往反方向繪製的 series', () => {
    const data = make({ 男: [5], 女: [3] })
    const layout = calcStackLayout(data, {
      ...base,
      groups: [['男'], ['女']],
      getValue: d => d.series === '女' ? -(d.value as number) : d.value as number
    })
    expect(pick(layout)).toEqual([[[0, 5]], [[0, -3]]])
  })
})

describe('calcUnstackedLayout', () => {
  it('起點為 0、終點為數值', () => {
    const data = make({ A: [1, null], B: [-2, 3] })
    expect(calcUnstackedLayout(data).data.map(s => s.map(d => [d.stackStart, d.stackEnd])))
      .toEqual([[[0, 1], [0, 0]], [[0, -2], [0, 3]]])
  })
})

describe('getStackExtent', () => {
  it('包含起點與終點，只計算類別範圍內的資料', () => {
    const data = make({ A: [2, 10], B: [-3, 1] })
    const layout = calcStackLayout(data, { normalize: false, offset: 'none', groups: 'all' })
    expect(getStackExtent(data, layout.data)).toEqual([-3, 11])
    expect(getStackExtent(data, layout.data, [0, 0])).toEqual([-3, 2])
  })

  it('沒有資料時為 [0, 0]', () => {
    expect(getStackExtent([], [])).toEqual([0, 0])
  })
})

describe('toSymmetricExtent', () => {
  it('以絕對值最大者對稱', () => {
    expect(toSymmetricExtent([-3, 8])).toEqual([-8, 8])
    expect(toSymmetricExtent([-5, 2])).toEqual([-5, 5])
  })
})

describe('toSymmetricAxisExtent（mirrorSeries 的數值軸）', () => {
  // 換算後的數值軸範圍應以 0 對稱（0 在軸的正中央）
  const axisDomain = (extent: [number, number], scaleRange: [number, number]) => createValueToAxisScale({
    minValue: extent[0],
    maxValue: extent[1],
    axisWidth: 100,
    scaleDomain: ['auto', 'auto'],
    scaleRange
  }).domain()

  it.each([
    [[0, 0.9]],
    [[0, 1]],
    [[0.1, 0.9]],
    [[0.2, 0.8]]
  ] as [[number, number]][])('scaleRange %j', (scaleRange) => {
    const [min, max] = axisDomain(toSymmetricAxisExtent([-1930, 1870], scaleRange), scaleRange)
    expect(min).toBeCloseTo(-max)
    expect(max).toBeGreaterThanOrEqual(1930)
  })

  it('沒有資料時為 [0, 0]', () => {
    expect(toSymmetricAxisExtent([0, 0], [0, 0.9])).toEqual([-0, 0])
  })
})

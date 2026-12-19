import { describe, expect, it } from 'vitest'
import { createGridData } from '../chart/createGridData'
import { createSeriesData } from '../chart/createSeriesData'
import { createMultivariateData } from '../chart/createMultivariateData'
import { createTreeData } from '../chart/createTreeData'
import { DEFAULT_DATA_ENCODING } from '../chart/defaults'
import { applyValueFold, resolveSeriesColorKeys } from '../utils/encodingUtils'
import { resolveNamedColor } from '../utils/colorUtils'
import { createEncoding, testTheme } from './fixtures'
import type { Encoding, RawDatum } from '../types'

const C = testTheme.colors.light.data

// 寬表格：一列有多個數值
const wideData = [
  { category: '2026-01', revenue: 120, growthRate: 0.05 },
  { category: '2026-02', revenue: 135, growthRate: 0.12 },
  { category: '2026-03', revenue: 128, growthRate: 'n/a' }
]

type FinancialRow = RawDatum<{ revenue: number, growthRate: number }>

const foldEncoding = (patch: Partial<Encoding> = {}) => createEncoding({
  value: {
    ...DEFAULT_DATA_ENCODING.value,
    fold: [
      { from: 'revenue', name: '營收' },
      { from: 'growthRate', name: '成長率' }
    ]
  },
  ...patch
})

describe('applyValueFold', () => {
  it("fold 為 'none' 時原樣回傳", () => {
    const encoding = createEncoding()
    const result = applyValueFold(wideData, encoding)
    expect(result.rawData).toBe(wideData)
    expect(result.encoding).toBe(encoding)
  })

  it('原始資料有 id 時展開後加上名稱，避免重複', () => {
    const rows: FinancialRow[] = [{ id: 'r1', revenue: 1, growthRate: 2 }]
    const { rawData } = applyValueFold(rows, foldEncoding())
    expect((rawData as any[]).map(d => d.id)).toEqual(['r1-營收', 'r1-成長率'])
  })

  it('二維陣列（多個 dataset）逐一展開', () => {
    const datasets: FinancialRow[][] = [[{ revenue: 1, growthRate: 2 }], [{ revenue: 3, growthRate: 4 }]]
    const { rawData } = applyValueFold(datasets, foldEncoding())
    expect((rawData as any[][]).map(rows => rows.length)).toEqual([2, 2])
  })
})

describe('createGridData + fold', () => {
  it('每一列展開成多筆，series 為 fold 的 name，value 為各欄位的值', () => {
    const [dataset] = createGridData(wideData, foldEncoding(), testTheme)
    expect(dataset.map(series => series[0].series)).toEqual(['營收', '成長率'])
    expect(dataset[0].map(d => d.value)).toEqual([120, 135, 128])
    // 非數字為 null
    expect(dataset[1].map(d => d.value)).toEqual([0.05, 0.12, null])
    expect(dataset[0].map(d => d.category)).toEqual(['2026-01', '2026-02', '2026-03'])
  })

  it('依 fold 的 name 上色（從第一個顏色開始）', () => {
    const [dataset] = createGridData(wideData, foldEncoding(), testTheme)
    expect(dataset.map(series => series[0].color)).toEqual([C[0], C[1]])
  })

  it('資料本身有 series 欄位時，series 名稱為「原本的 series + 空白 + name」', () => {
    const data = [
      { series: '2330', category: 'd1', revenue: 1, growthRate: 2 },
      { series: '2454', category: 'd1', revenue: 3, growthRate: 4 }
    ]
    const [dataset] = createGridData(data, foldEncoding(), testTheme)
    expect(dataset.map(series => series[0].series)).toEqual(['2330 營收', '2330 成長率', '2454 營收', '2454 成長率'])
    expect(dataset.map(series => series[0].value)).toEqual([1, 2, 3, 4])
  })

  it('series.ignore 為 true 時只用 name', () => {
    const data = [{ series: '2330', category: 'd1', revenue: 1, growthRate: 2 }]
    const encoding = foldEncoding({ series: { ...DEFAULT_DATA_ENCODING.series, ignore: true } })
    const [dataset] = createGridData(data, encoding, testTheme)
    expect(dataset.map(series => series[0].series)).toEqual(['營收', '成長率'])
  })

  it('series.sort 以 fold 的 name 指定順序', () => {
    const encoding = foldEncoding({ series: { ...DEFAULT_DATA_ENCODING.series, sort: ['成長率', '營收'] } })
    const [dataset] = createGridData(wideData, encoding, testTheme)
    expect(dataset.map(series => series[0].series)).toEqual(['成長率', '營收'])
  })

  it('value.aggregate 在各 series 中計算', () => {
    const data = [
      { category: 'c1', revenue: 1, growthRate: 10 },
      { category: 'c1', revenue: 2, growthRate: 20 }
    ]
    const encoding = foldEncoding()
    encoding.value = { ...encoding.value, aggregate: 'sum' }
    const [dataset] = createGridData(data, encoding, testTheme)
    expect(dataset.map(series => series[0].value)).toEqual([3, 30])
  })
})

describe('createSeriesData + fold', () => {
  it('series 為 fold 的 name', () => {
    const [dataset] = createSeriesData(wideData, foldEncoding(), testTheme)
    expect(dataset.map(series => series[0].series)).toEqual(['營收', '成長率'])
    expect(dataset[0].map(d => d.value)).toEqual([120, 135, 128])
  })
})

describe('fold 欄位', () => {
  const emotionEncoding = (patch: Partial<Encoding> = {}) => createEncoding({
    value: {
      ...DEFAULT_DATA_ENCODING.value,
      fold: [
        { from: '正面', name: 'positive' },
        { from: '負面', name: 'negative' }
      ]
    },
    ...patch
  })
  const rows = [
    { id: 'a', series: '旅遊 國內', category: '露營', 正面: 5, 負面: 1 },
    { id: 'b', series: '美食', category: '露營', 正面: 3, 負面: 2 }
  ]

  it('series 資料保留展開項目與展開前的 series，series 名稱含空白也能取得', () => {
    const [dataset] = createSeriesData(rows, emotionEncoding(), testTheme)
    expect(dataset.flat().map(d => [d.series, d.fold])).toEqual([
      ['旅遊 國內 positive', { name: 'positive', from: '正面', series: '旅遊 國內' }],
      ['旅遊 國內 negative', { name: 'negative', from: '負面', series: '旅遊 國內' }],
      ['美食 positive', { name: 'positive', from: '正面', series: '美食' }],
      ['美食 negative', { name: 'negative', from: '負面', series: '美食' }]
    ])
    expect(dataset.flat().map(d => d.id)).toEqual(['a-positive', 'a-negative', 'b-positive', 'b-negative'])
  })

  it('grid 資料保留展開項目，series.ignore 為 true 時展開前的 series 為空字串', () => {
    const encoding = emotionEncoding({ series: { ...DEFAULT_DATA_ENCODING.series, ignore: true } })
    const [dataset] = createGridData([rows[0]], encoding, testTheme)
    expect(dataset.map(series => series[0].fold)).toEqual([
      { name: 'positive', from: '正面', series: '' },
      { name: 'negative', from: '負面', series: '' }
    ])
  })

  it('value.aggregate 合併後仍保留展開項目', () => {
    const data = [
      { category: 'c1', 正面: 1, 負面: 10 },
      { category: 'c1', 正面: 2, 負面: 20 }
    ]
    const encoding = emotionEncoding()
    encoding.value = { ...encoding.value, aggregate: 'sum' }
    for (const create of [createSeriesData, createGridData]) {
      const [dataset] = create(data, encoding, testTheme)
      expect(dataset.map(series => [series[0].value, series[0].fold?.name])).toEqual([[3, 'positive'], [30, 'negative']])
    }
  })

  it('series 資料依類別排序時保留展開項目', () => {
    const encoding = emotionEncoding({ category: { ...DEFAULT_DATA_ENCODING.category, sort: 'alphabetical' } })
    const [dataset] = createSeriesData(rows, encoding, testTheme)
    expect(dataset.flat().map(d => d.fold && `${d.fold.series} ${d.fold.name}` === d.series)).toEqual([true, true, true, true])
  })

  it('grid 補上缺少的類別時沿用該 series 的展開項目', () => {
    const data = [
      { series: 'A', category: 'c1', 正面: 1, 負面: 2 },
      { series: 'B', category: 'c2', 正面: 3, 負面: 4 }
    ]
    const [dataset] = createGridData(data, emotionEncoding(), testTheme)
    const filler = dataset[0].find(d => d.category === 'c2')!
    expect(filler.value).toBeNull()
    expect(filler.fold).toEqual({ name: 'positive', from: '正面', series: 'A' })
  })

  it('未使用 fold 時資料不含 fold 欄位', () => {
    const [series] = createSeriesData(rows, createEncoding(), testTheme)
    const [grid] = createGridData(rows, createEncoding(), testTheme)
    expect([...series.flat(), ...grid.flat()].some(d => 'fold' in d)).toBe(false)
  })
})

describe('createTreeData 不受 fold 影響', () => {
  it('value 仍取自 value.from', () => {
    const data = [{ id: 'root', value: 5, revenue: 1, growthRate: 2 }]
    const [tree] = createTreeData(data, foldEncoding(), testTheme)
    expect(tree.value).toBe(5)
  })
})

describe('resolveSeriesColorKeys', () => {
  it('沒有 fold 時與 series 的順序相同', () => {
    const data = [
      { series: 'B', category: 'c1', value: 1 },
      { series: 'A', category: 'c1', value: 2 }
    ]
    expect(resolveSeriesColorKeys(data, createEncoding())).toEqual(['B', 'A'])
  })

  it('fold 的名稱在前，multivariate 那一側的 series 接在後面', () => {
    expect(resolveSeriesColorKeys(wideData, foldEncoding())).toEqual(['營收', '成長率', ''])
  })

  it('不同 dataset 接續取色，同名系列共用位置', () => {
    const rows = [[{ series: 'A', value: 1 }], [{ series: 'X', value: 2 }, { series: 'A', value: 3 }]]
    const encoding = createEncoding()
    expect(resolveSeriesColorKeys(rows, encoding)).toEqual(['A', 'X'])
    for (const createData of [createSeriesData, createGridData]) {
      const [first, second] = createData(rows, encoding, testTheme)
      expect(first.flat()[0].color).toBe(C[0])
      expect(second.flat().find(d => d.series === 'X')?.color).toBe(C[1])
      expect(second.flat().find(d => d.series === 'A')?.color).toBe(C[0])
    }
  })
})

describe('fold 與 multivariate 並存時不撞色', () => {
  it('multivariate 的 series 取 fold 名稱之後的顏色', () => {
    const data = [
      { category: 'd1', x: 1, y: 2, volume: 100, ma20: 1.5 },
      { category: 'd2', x: 2, y: 3, volume: 200, ma20: 2.5 }
    ]
    const encoding = createEncoding({
      value: {
        ...DEFAULT_DATA_ENCODING.value,
        fold: [{ from: 'volume', name: '成交量' }, { from: 'ma20', name: 'MA20' }]
      }
    })
    const [grid] = createGridData(data, encoding, testTheme)
    const [multivariate] = createMultivariateData(data, encoding, testTheme)
    expect(grid.map(series => series[0].color)).toEqual([C[0], C[1]])
    expect(multivariate[0][0].color).toBe(C[2])
  })

  it('沒有 fold 時 multivariate 與 grid 的顏色相同（既有行為）', () => {
    const data = [
      { series: 'A', category: 'c1', value: 1, x: 1, y: 1 },
      { series: 'B', category: 'c1', value: 2, x: 2, y: 2 }
    ]
    const [grid] = createGridData(data, createEncoding(), testTheme)
    const [multivariate] = createMultivariateData(data, createEncoding(), testTheme)
    expect(grid.map(series => series[0].color)).toEqual([C[0], C[1]])
    expect(multivariate.map(series => series[0].color)).toEqual([C[0], C[1]])
  })
})

describe('encoding.color.assign', () => {
  it('色票索引、色碼；未指定的名稱略過已被指定的色票索引', () => {
    const encoding = foldEncoding({
      color: { ...DEFAULT_DATA_ENCODING.color, assign: { '成長率': 0 } }
    })
    const [dataset] = createGridData(wideData, encoding, testTheme)
    // 營收的位置為 0，略過已被指定的 0 → C[1]
    expect(dataset.map(series => series[0].color)).toEqual([C[1], C[0]])
  })

  it('色碼固定使用，不列入略過', () => {
    expect(resolveNamedColor('a', 0, { a: '#abcdef' }, testTheme)).toBe('#abcdef')
    expect(resolveNamedColor('b', 0, { a: '#abcdef' }, testTheme)).toBe(C[0])
  })

  it('色票索引超出長度時取餘數', () => {
    expect(resolveNamedColor('a', 0, { a: C.length + 2 }, testTheme)).toBe(C[2])
  })

  it('不存在的名稱不影響其他名稱以外的取色', () => {
    expect(resolveNamedColor('b', 1, { notExist: 3 }, testTheme)).toBe(C[1])
  })

  it('by 為 category 時依類別名稱指定', () => {
    const data = [
      { series: 'A', category: 'c1', value: 1 },
      { series: 'A', category: 'c2', value: 2 }
    ]
    const encoding = createEncoding({ color: { ...DEFAULT_DATA_ENCODING.color, by: 'category', assign: { c2: 4 } } })
    const [dataset] = createGridData(data, encoding, testTheme)
    expect(dataset[0].map(d => d.color)).toEqual([C[0], C[4]])
  })

  it("'auto' 時與既有行為相同", () => {
    expect(resolveNamedColor('a', 7, 'auto', testTheme)).toBe(C[7 % C.length])
  })
})

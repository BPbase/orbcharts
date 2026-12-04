import * as d3 from 'd3'

// 堆疊計算：StackedBar、StackedLineArea、StackedValueAxis 共用（svg 與 canvas 版共用），與 Plugin 無關
// 輸入為 [series][category] 的資料，輸出每筆資料堆疊後的起點與終點（數值單位）

/**
 * 堆疊的基準線：
 * - 'none'：從 0 開始堆疊，正值往上、負值往下分開堆疊
 * - 'expand'：同 'none'，並將每個類別正規化為加總 100%（等同 stackNormalize: true）
 * - 'wiggle'：串流圖，調整基準線讓各層的起伏最小（d3.stackOffsetWiggle；適合非負數值）
 * - 'silhouette'：以 0 為中心上下對稱（d3.stackOffsetSilhouette；適合非負數值）
 */
export type StackOffset = 'none' | 'expand' | 'wiggle' | 'silhouette'

/**
 * 哪些 series 堆在同一根（同一個堆疊）：
 * - 'all'：所有 series 堆在同一根
 * - string[][]：每個陣列為一組 series 名稱，各自堆成一根，並排在同一個類別；未列出的 series 各自成為一根
 */
export type StackGroups = 'all' | string[][]

export interface StackLayoutDatum {
  /** 堆疊起點（靠近基準線的一端，數值單位） */
  stackStart: number
  /** 堆疊終點（遠離基準線的一端，數值單位） */
  stackEnd: number
  /** 所屬堆疊（同一個類別中第幾根） */
  stackGroupIndex: number
}

export interface StackLayout {
  data: StackLayoutDatum[][]
  /** 每個類別並排的堆疊數量 */
  groupAmount: number
}

export interface StackSourceDatum {
  series: string
  value: number | null
  visible: boolean
}

export interface StackLayoutOptions {
  normalize: boolean
  offset: StackOffset
  groups: StackGroups
  /** 取得用於堆疊的數值（預設為 datum.value；例如往反方向繪製的 series 傳回負值） */
  getValue?: (datum: StackSourceDatum) => number
}

/**
 * 依 stackGroups 參數分組，回傳每組的 series 名稱（依參數中的順序，未列出的 series 依原順序各自一組）
 * 不存在的 series 名稱會被忽略；重複列出的 series 以第一次出現的組別為準
 */
export function resolveStackGroups (seriesLabels: string[], groups: StackGroups): string[][] {
  if (groups === 'all' || !Array.isArray(groups)) {
    return seriesLabels.length ? [seriesLabels.slice()] : []
  }
  const existing = new Set(seriesLabels)
  const assigned = new Set<string>()
  const result: string[][] = []
  groups.forEach(group => {
    if (!Array.isArray(group)) return
    const members = group.filter(label => existing.has(label) && !assigned.has(label))
    members.forEach(label => assigned.add(label))
    if (members.length) {
      result.push(members)
    }
  })
  seriesLabels.forEach(label => {
    if (!assigned.has(label)) {
      result.push([label])
    }
  })
  return result
}

function isValidDatum (datum: StackSourceDatum | undefined): datum is StackSourceDatum {
  return !!datum && datum.visible !== false && datum.value != null && Number.isFinite(datum.value)
}

/** 不堆疊（例如 separateSeries）：起點為 0、終點為數值 */
export function calcUnstackedLayout<T extends StackSourceDatum> (data: T[][], getValue?: (datum: T) => number): StackLayout {
  return {
    data: data.map(series => series.map(datum => ({
      stackStart: 0,
      stackEnd: isValidDatum(datum) ? (getValue ? getValue(datum) : datum.value as number) : 0,
      stackGroupIndex: 0
    }))),
    groupAmount: 1
  }
}

/**
 * 計算堆疊：每個類別、每組 series 依 series 順序逐一累加
 * - 隱藏（visible: false）或無值的資料不佔高度（起點等於終點）
 * - normalize 時每個類別、每組的數值除以絕對值總和（正負值合計佔 100%）
 * - 只有含顯示中資料的組佔並排位置（隱藏整個 series 時不佔位置）
 */
export function calcStackLayout<T extends StackSourceDatum> (data: T[][], options: StackLayoutOptions): StackLayout {
  const getValue = (datum: T | undefined): number => {
    if (!isValidDatum(datum)) return 0
    return options.getValue ? options.getValue(datum) : datum.value as number
  }
  const offset: StackOffset = options.offset
  const normalize = options.normalize || offset === 'expand'
  const categoryAmount = data.reduce((max, series) => Math.max(max, series.length), 0)

  const seriesLabelOf = (series: T[]) => series[0] ? series[0].series : ''
  const seriesLabels = data.map(seriesLabelOf)
  const visibleLabelSet = new Set(data
    .filter(series => series.some(isValidDatum))
    .map(seriesLabelOf))
  const groups = resolveStackGroups(Array.from(new Set(seriesLabels)), options.groups)
  // 並排位置只計算有顯示中資料的組（隱藏的 series 仍計算位置，讓動畫收合在正確的地方）
  const visibleGroupIndexes: number[] = []
  let visibleGroupAmount = 0
  groups.forEach((group, groupIndex) => {
    if (group.some(label => visibleLabelSet.has(label))) {
      visibleGroupIndexes[groupIndex] = visibleGroupAmount
      visibleGroupAmount++
    } else {
      visibleGroupIndexes[groupIndex] = 0
    }
  })

  const result: StackLayoutDatum[][] = data.map(series => series.map(() => ({
    stackStart: 0,
    stackEnd: 0,
    stackGroupIndex: 0
  })))

  groups.forEach((group, groupIndex) => {
    // 組內的 series（依原本的 series 順序）
    const groupSet = new Set(group)
    const seriesIndexes = seriesLabels
      .map((label, i) => groupSet.has(label) ? i : -1)
      .filter(i => i >= 0)

    // values[k][c]：第 k 個 series、第 c 個類別的數值
    const values: number[][] = seriesIndexes.map(seriesIndex => {
      return Array.from({ length: categoryAmount }, (_, c) => getValue(data[seriesIndex][c]))
    })

    if (normalize) {
      for (let c = 0; c < categoryAmount; c++) {
        const total = values.reduce((sum, row) => sum + Math.abs(row[c]), 0)
        values.forEach(row => {
          row[c] = total > 0 ? row[c] / total : 0
        })
      }
    }

    const positions: [number, number][][] = values.map(row => row.map(() => [0, 0] as [number, number]))

    if (offset === 'none' || offset === 'expand') {
      // 正值往上、負值往下分開累加（起點為靠近 0 的一端）
      for (let c = 0; c < categoryAmount; c++) {
        let positive = 0
        let negative = 0
        values.forEach((row, k) => {
          const v = row[c]
          if (v < 0) {
            positions[k][c] = [negative, negative + v]
            negative += v
          } else {
            positions[k][c] = [positive, positive + v]
            positive += v
          }
        })
      }
    } else {
      // 同 d3.stack：offset 前每個點為 [0, 數值]，由 d3 的 offset 依序累加並調整基準線
      const stackSeries: any[] = values.map(row => row.map(v => [0, v]))
      const order = values.map((_, k) => k)
      if (values.length && categoryAmount) {
        if (offset === 'wiggle') {
          d3.stackOffsetWiggle(stackSeries as any, order)
        } else {
          d3.stackOffsetSilhouette(stackSeries as any, order)
        }
      }
      values.forEach((row, k) => {
        row.forEach((_, c) => {
          positions[k][c] = [stackSeries[k][c][0], stackSeries[k][c][1]]
        })
      })
    }

    seriesIndexes.forEach((seriesIndex, k) => {
      data[seriesIndex].forEach((_, c) => {
        result[seriesIndex][c] = {
          stackStart: positions[k][c][0],
          stackEnd: positions[k][c][1],
          stackGroupIndex: visibleGroupIndexes[groupIndex]
        }
      })
    })
  })

  return {
    data: result,
    groupAmount: Math.max(visibleGroupAmount, 1)
  }
}

/**
 * 堆疊後的數值範圍 [min, max]（起點與終點皆計入），只計算顯示中、有值且在類別範圍內的資料
 * 沒有資料時為 [0, 0]
 */
export function getStackExtent<T extends StackSourceDatum> (
  data: T[][],
  layout: StackLayoutDatum[][],
  categoryRange: [number, number] = [-Infinity, Infinity]
): [number, number] {
  let min = Infinity
  let max = -Infinity
  data.forEach((series, seriesIndex) => {
    series.forEach((datum, categoryIndex) => {
      if (categoryIndex < categoryRange[0] || categoryIndex > categoryRange[1]) return
      if (!isValidDatum(datum)) return
      const position = layout[seriesIndex]?.[categoryIndex]
      if (!position) return
      min = Math.min(min, position.stackStart, position.stackEnd)
      max = Math.max(max, position.stackStart, position.stackEnd)
    })
  })
  if (min === Infinity) {
    return [0, 0]
  }
  return [min, max]
}

/** 數值範圍改為以 0 對稱（[-M, M]，M 為絕對值的最大值），用於有往反方向繪製的 series 時 */
export function toSymmetricExtent ([min, max]: [number, number]): [number, number] {
  const m = Math.max(Math.abs(min), Math.abs(max))
  return [-m, m]
}

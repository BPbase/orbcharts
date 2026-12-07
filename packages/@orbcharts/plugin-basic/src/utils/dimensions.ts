// multivariate 資料的維度對應（xxxDimensions 參數，例如 rangeDimensions、ohlcDimensions）
// 參數值為 'auto'（依維度順序取前幾個）或維度的 name／索引陣列

/** 維度參數：'auto' 或維度的 name（encoding.multivariate 的 name）／索引陣列 */
export type DimensionsParam = 'auto' | Array<string | number>

interface MultivariateDatumLike {
  multivariate: Array<{ index: number, name: string, value: number | null }>
}

/**
 * 解析維度參數為維度索引陣列（長度為 count）
 * - 'auto'：前 count 個維度
 * - 陣列：依 name 或索引找出維度；找不到的維度索引為 -1（取值時為 null）
 */
export function resolveDimensionIndexes (dimensions: DimensionsParam, dimensionNames: string[], count: number): number[] {
  if (dimensions === 'auto') {
    return Array.from({ length: count }, (_, i) => i < dimensionNames.length ? i : -1)
  }
  return Array.from({ length: count }, (_, i) => {
    const dimension = dimensions[i]
    if (typeof dimension === 'number') {
      return Number.isInteger(dimension) && dimension >= 0 && dimension < dimensionNames.length ? dimension : -1
    }
    // 依 name 找；name 剛好是數字字串時也依 name 比對
    return typeof dimension === 'string' ? dimensionNames.indexOf(dimension) : -1
  })
}

/** 依維度索引取出一筆資料的數值；找不到的維度為 null */
export function getDimensionValues (datum: MultivariateDatumLike, indexes: number[]): Array<number | null> {
  return indexes.map(index => index >= 0 ? (datum.multivariate[index]?.value ?? null) : null)
}

/** 資料的維度名稱（依 encoding.multivariate 的順序），取第一筆資料的 multivariate */
export function getDimensionNames (data: MultivariateDatumLike[][]): string[] {
  for (const series of data) {
    for (const datum of series) {
      if (datum.multivariate) {
        return datum.multivariate.map(d => d.name)
      }
    }
  }
  return []
}

/** 驗證維度參數（給 Layer 的 validator 使用） */
export function isDimensionsParam (value: unknown, count: number): boolean {
  return value === 'auto'
    || (Array.isArray(value)
      && value.length === count
      && value.every(v => typeof v === 'string' || (typeof v === 'number' && Number.isInteger(v) && v >= 0)))
}

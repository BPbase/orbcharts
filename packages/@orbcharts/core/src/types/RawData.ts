/** 圖表原始資料。二維陣列預設依子陣列分組。 */
export type RawData = RawDatum[] | RawDatum[][]

/** 可透過 Encoding 對應其他來源欄位的預設欄位。 */
export type DefaultRawFields = {
  value?: number | null
  x?: number | null // multivariate
  y?: number | null // multivariate
  z?: number | null // multivariate
  dataset?: string
  series?: string
  category?: string
}

/** 固定名稱的識別、關係及附加資訊欄位。 */
export type RawDatumBase = {
  id?: string
  name?: string
  source?: string
  target?: string
  parent?: string
  data?: any
}

/** 一筆原始資料。Fields 可替換為自訂來源欄位。 */
export type RawDatum<Fields extends Record<string, any> = DefaultRawFields> = RawDatumBase & Fields

/** @deprecated 請改用 DefaultRawFields。 */
export type DynamicDefaultRawDataFields = DefaultRawFields

/** @deprecated 請改用 RawDatum。 */
export type RawDataColumn<Fields extends Record<string, any> = DefaultRawFields> = RawDatum<Fields>

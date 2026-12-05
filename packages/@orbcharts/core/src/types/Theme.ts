export interface Colors {
  data: string[],
  primary: string,
  secondary: string,
  dataContrast: string[],
  background: string
  /** 連續色階（低 → 高）的色票，2 個以上，中間的顏色以 OKLab 插值（`encoding.color.by: 'value'` 時使用） */
  sequential: string[]
  /** 發散色階（負 → 中點 → 正）的色票，奇數個，中間為中點的顏色 */
  diverging: string[]
  /** 由 trendColor 與語系決定漲跌方向時使用的兩色 */
  trendColors: { red: string; green: string }
  /** 語意色：正向（漲、增加、正值）；未設定時依 Theme 的 trendColor 取預設值 */
  positive?: string
  /** 語意色：負向（跌、減少、負值）；未設定時依 Theme 的 trendColor 取預設值 */
  negative?: string
}

export type ColorScheme = 'light' | 'dark'

/**
 * 漲跌色的習慣：
 * - 'redUp'：紅漲綠跌（台灣、中國等）
 * - 'greenUp'：綠漲紅跌（美國等）
 * - 'auto'：依語系判斷（語系設定完成前視為 'greenUp'）
 */
export type TrendColor = 'auto' | 'redUp' | 'greenUp'

export interface Theme {
  colorScheme: ColorScheme | 'auto'
  colors: {
    light: Colors,
    dark: Colors
  },
  fontSize: string | number
  /** 漲跌色的習慣，決定 colors 的 positive、negative 未設定時的預設值。預設 'auto' */
  trendColor?: TrendColor
}

/** Layer 參數中以名稱指定的顏色（如 `xxxColorType`） */
export type ColorType = 'none' | 'data' | 'primary' | 'secondary' | 'dataContrast' | 'background' | 'positive' | 'negative'

type DeepReadonly<T> = { readonly [K in keyof T]: DeepReadonly<T[K]> }

/** 建立或切換圖表時傳入的完整主題。色票與巢狀物件均以唯讀方式使用。 */
export type ThemePreset = DeepReadonly<Theme>

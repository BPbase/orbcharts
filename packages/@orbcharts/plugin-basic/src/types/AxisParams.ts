import type { ColorType } from '@orbcharts/core'

export interface AxisLineParams {
  /** 顯示繪圖區邊界的軸線。 */
  axisLineVisible: boolean
  /** 軸線的主題色。 */
  axisLineColorType: ColorType
}

export interface AxisTickParams {
  /** 顯示短刻度，'auto' 在次要數值軸與分箱區間軸開啟。可與格線並用。 */
  tickVisible: boolean | 'auto'
  /** 短刻度長度（px），預設 6。 */
  tickSize: number
  /** 短刻度的主題色。舊版完整格線模式下也作為未指定格線顏色時的相容值。 */
  tickColorType: ColorType
  /** 短刻度的 SVG 虛線樣式，'none' 為實線。 */
  tickDashArray: string
}

export interface AxisGridLineParams {
  /** 顯示格線，'auto' 在連續時間軸與一般主要數值軸開啟，分箱區間軸與離散軸關閉。 */
  gridLineVisible: boolean | 'auto'
  /** 格線的主題色。 */
  gridLineColorType: ColorType
  /** 格線的 SVG 虛線樣式，'none' 為實線。 */
  gridLineDashArray: string
}

export interface AxisZeroLineParams {
  /** 數值 0 在可見範圍內時顯示零值線，不受刻度抽樣影響。 */
  zeroLineVisible: boolean
  /** 零值線的主題色。 */
  zeroLineColorType: ColorType
}

export interface AxisTickTextParams {
  /** 顯示刻度文字。 */
  tickTextVisible: boolean
  /** 刻度文字的主題色。 */
  tickTextColorType: ColorType
  /** 從繪圖區邊界到刻度文字錨點的距離（px），不累加短刻度長度。 */
  tickPadding: number
}

export interface LegacyAxisParams {
  /** 不建議使用。舊版刻度線開關。
   * @deprecated 改用 tickVisible 和 gridLineVisible 分別控制短刻度和格線。 */
  tickLineVisible: boolean
  /** 不建議使用。舊版格線與短刻度切換。
   * @deprecated 改用 gridLineVisible 和 tickVisible。 */
  tickFullLine: boolean
  /** 不建議使用。舊版刻度線虛線樣式。
   * @deprecated 改用 tickDashArray 或 gridLineDashArray。 */
  tickLineDashArray: string
}

export interface CartesianAxisStyle extends AxisLineParams, AxisTickParams, AxisGridLineParams, AxisTickTextParams {}
export interface NumericAxisStyle extends CartesianAxisStyle, AxisZeroLineParams {}

/** Layout and rendering consume booleans only. Keep 'auto' in the public parameters. */
export type ResolvedAxisStyle = CartesianAxisStyle & { tickVisible: boolean, gridLineVisible: boolean }
export type ResolvedNumericAxisStyle = ResolvedAxisStyle & AxisZeroLineParams

import type { ModelType, ModelDatum } from '@orbcharts/core'
// import type { ComputedDatum } from './ComputedData'

export type AxisPosition = 'top' | 'bottom' | 'left' | 'right'

export type AxisDirection = 'bottom-up' | 'top-down' | 'left-right' | 'right-left'

export interface XYAxis {
  scaleDomain: [number | 'min' | 'auto', number | 'max' | 'auto'];
  scaleRange: [number, number];
  // valueIndex: number;
}
export interface ValueAxis {
  // position: AxisPosition;
  scaleDomain: [number | 'min' | 'auto', number | 'max' | 'auto'];
  scaleRange: [number, number];
}
export interface CategoryAxis {
  // position: AxisPosition;
  scaleDomain: [number, number | 'max'];
  scalePadding: number;
}

export interface ReversibleCategoryAxis {
  // position: AxisPosition;
  reverse: boolean
  scaleDomain: [number, number | 'max'];
  scalePadding: number;
}

export type VisibleFilter<T extends ModelType> = (datum: ModelDatum<T>) => boolean | null;

export interface Container {
  // gap: number
  columnAmount: number
  rowAmount: number
  columnGap: number | 'auto'
  rowGap: number | 'auto'
}

export interface ContainerPosition {
  slotIndex: number
  rowIndex: number
  columnIndex: number
  // translate: [number, number]
  startX: number
  startY: number
  centerX: number
  centerY: number
  width: number
  height: number
}

// container - 有縮放的
export interface ContainerPositionScaled {
  slotIndex: number
  rowIndex: number
  columnIndex: number
  translate: [number, number]
  scale: [number, number]
}

export interface Padding {
  top: number
  right: number
  bottom: number
  left: number
}

export interface Layout extends Padding {
  width: number;
  height: number;
  rootWidth: number;
  rootHeight: number;
}

export type HighlightTarget = 'series' | 'category' | 'datum' | 'none'

export interface GraphicStyles {
  padding: Padding,
  highlightTarget: HighlightTarget
  highlightDefault: string | null
  unhighlightedOpacity: number
  transitionDuration: number
  transitionEase: string
}


/**
 * 數字格式：
 * - 'auto'：依圖表語系的千分位與小數點，最多 2 位小數（小於 1 的小數保留 3 位有效數字）
 * - 'compact'：依語系的縮寫（zh-TW：1234.6萬；en-US：12.3M）
 * - 'percent'：百分比（0.256 → 25.6%）
 * - 'integer'：依語系的千分位，不顯示小數
 * - 其他字串：d3-format 格式字串（例如 ',.2f'，維持英文格式，不受語系影響）
 * - Intl.NumberFormatOptions：傳給 Intl.NumberFormat（依圖表語系），例如 { style: 'currency', currency: 'TWD' }
 * - 函式：自訂格式
 */
export type NumberFormat =
  | 'auto'
  | 'compact'
  | 'percent'
  | 'integer'
  | (string & {})
  | Intl.NumberFormatOptions
  | ((value: number) => string | number)

/**
 * 日期格式：
 * - 'auto'：依語系輸出日期（年、月、日；時間不是午夜時再加上時、分）。時間類別軸的刻度則依刻度單位選擇格式
 * - 其他字串：d3-time-format 格式字串（例如 '%Y-%m-%d'）
 * - Intl.DateTimeFormatOptions：傳給 Intl.DateTimeFormat（依圖表語系）
 * - 函式：自訂格式
 */
export type DateFormat =
  | 'auto'
  | (string & {})
  | Intl.DateTimeFormatOptions
  | ((date: Date) => string)

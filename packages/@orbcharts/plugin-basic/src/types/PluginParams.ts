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
  /** 面板容器的欄數。 */
  columns: number
  /** 面板容器的列數。 */
  rows: number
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

/** 留白的值：像素數值，或相對於圖表寬（左右）、高（上下）的百分比字串（例如 '30%'） */
export type PaddingValue = number | `${number}%`

/** 參數中的留白（styles.padding）：各邊可為像素或百分比，計算版面時換算為像素（Padding） */
export interface PaddingParam {
  top: PaddingValue
  right: PaddingValue
  bottom: PaddingValue
  left: PaddingValue
}

export interface Layout extends Padding {
  width: number;
  height: number;
  rootWidth: number;
  rootHeight: number;
}

export type HighlightTarget = 'series' | 'category' | 'datum' | 'none'

export interface HighlightSelection {
  ids: ReadonlySet<string>
  directId: string | null
}

export interface GraphicStyles {
  /** 留白：像素或百分比（例如 '30%'，相對於圖表的寬或高），可用來把多個 Plugin 排成不同的面板 */
  padding: PaddingParam,
  /** 選取範圍。datum 選單筆資料，series 選同系列，category 選同類別，none 關閉強調。 */
  highlightTarget: HighlightTarget
  /** 移出時，datum 依 ID 或名稱選取，series 或 category 依該維度名稱選取。預設 null 表示清除。 */
  highlightDefault: string | null
  /** 未選取圖形的不透明度上限（0–1），預設 0.3。原本較淡的圖形維持原值。 */
  unhighlightedOpacity: number
  /** 圖形進場與資料變化的動畫時間（毫秒），預設 500。 */
  transitionDuration: number
  /** 視窗縮放與平移的動畫時間（毫秒），預設 100。 */
  viewportTransitionDuration: number
  /** 進入或切換高亮目標的動畫時間（毫秒），預設 0。 */
  highlightEnterDuration: number
  /** 清除高亮、恢復原透明度的動畫時間（毫秒），預設 200。 */
  highlightLeaveDuration: number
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

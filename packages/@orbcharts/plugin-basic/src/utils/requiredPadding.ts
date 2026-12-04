import {
  Observable,
  combineLatest,
  of,
  map,
  debounceTime,
  switchMap,
  startWith,
  distinctUntilChanged
} from 'rxjs'
import type { AxisPosition, Layout, Padding, PaddingParam, PaddingValue } from '../types/PluginParams'
import { measureTextWidth } from './commonUtils'

// 軸刻度線的預設長度（與 BaseValueAxis / BaseCategoryAxis 的 defaultTickSize 一致）
const DEFAULT_TICK_SIZE = 6

export const ZERO_PADDING: Padding = { top: 0, right: 0, bottom: 0, left: 0 }

const PERCENT_PATTERN = /^-?\d+(\.\d+)?%$/

/** 留白的值是否合法：數字或百分比字串（例如 '30%'） */
export function isPaddingValue (value: unknown): value is PaddingValue {
  return (typeof value === 'number' && Number.isFinite(value))
    || (typeof value === 'string' && PERCENT_PATTERN.test(value))
}

/** 換算單邊的留白：百分比相對於 base（左右為圖表寬、上下為圖表高） */
export function resolvePaddingValue (value: PaddingValue | undefined, base: number): number {
  if (typeof value === 'number') {
    return value
  }
  if (typeof value === 'string' && PERCENT_PATTERN.test(value)) {
    return base * parseFloat(value) / 100
  }
  return 0
}

/** 換算留白參數（styles.padding）為像素 */
export function resolvePadding (padding: PaddingParam | Padding, size: { width: number, height: number }): Padding {
  return {
    top: resolvePaddingValue(padding.top, size.height),
    right: resolvePaddingValue(padding.right, size.width),
    bottom: resolvePaddingValue(padding.bottom, size.height),
    left: resolvePaddingValue(padding.left, size.width)
  }
}

/** styles.padding 的 validator 規則（各邊為數字或百分比字串） */
export const PADDING_VALIDATOR_RULES = {
  top: { toBe: "number | '<number>%'", test: isPaddingValue },
  right: { toBe: "number | '<number>%'", test: isPaddingValue },
  bottom: { toBe: "number | '<number>%'", test: isPaddingValue },
  left: { toBe: "number | '<number>%'", test: isPaddingValue }
}

export function isSamePadding (a: Padding, b: Padding) {
  return a.top === b.top && a.right === b.right && a.bottom === b.bottom && a.left === b.left
}

// 各邊取最大值
export function maxPadding (paddings: Padding[]): Padding {
  return paddings.reduce((prev, current) => ({
    top: Math.max(prev.top, current.top),
    right: Math.max(prev.right, current.right),
    bottom: Math.max(prev.bottom, current.bottom),
    left: Math.max(prev.left, current.left),
  }), ZERO_PADDING)
}

// 各邊相加
export function addPadding (a: Padding, b: Padding): Padding {
  return {
    top: a.top + b.top,
    right: a.right + b.right,
    bottom: a.bottom + b.bottom,
    left: a.left + b.left,
  }
}

/**
 * 計算刻度文字在「垂直於軸線方向」所佔的厚度（px）
 * 文字以 \n 分行；旋轉後以外接矩形計算：
 * - 軸在上下：佔用高度 = |w·sinθ| + |h·cosθ|
 * - 軸在左右：佔用寬度 = |w·cosθ| + |h·sinθ|
 */
export function axisTickTextThickness ({ texts, fontSizePx, rotate, position }: {
  texts: string[]
  fontSizePx: number
  rotate: number
  position: AxisPosition
}): number {
  const radian = (rotate ?? 0) * Math.PI / 180
  // 去除浮點誤差（例如 sin(180°) 不會剛好為 0）
  const sin = Number(Math.abs(Math.sin(radian)).toFixed(6))
  const cos = Number(Math.abs(Math.cos(radian)).toFixed(6))
  const isVerticalAxis = position === 'left' || position === 'right'

  return texts.reduce((max, text) => {
    const lines = String(text ?? '').split('\n')
    // 未旋轉的水平軸只需要高度，不必量測文字寬度（例如 RacingPlot 每個動畫影格都會重新計算）
    const needWidth = isVerticalAxis ? cos > 0 : sin > 0
    const width = needWidth
      ? lines.reduce((w, line) => Math.max(w, measureTextWidth(line, fontSizePx)), 0)
      : 0
    const height = lines.length * fontSizePx
    const thickness = isVerticalAxis
      ? width * cos + height * sin
      : width * sin + height * cos
    return Math.max(max, thickness)
  }, 0)
}

/**
 * 軸（刻度線 + 刻度文字）在其所在那一邊需要的留白
 * 目前只計算刻度，不含軸標題（label）
 */
export function axisRequiredPadding ({ position, texts, fontSizePx, rotate, tickPadding }: {
  position: AxisPosition
  texts: string[]
  fontSizePx: number
  rotate: number
  tickPadding: number
}): Padding {
  const thickness = texts.length
    ? Math.ceil(DEFAULT_TICK_SIZE + tickPadding + axisTickTextThickness({ texts, fontSizePx, rotate, position }))
    : 0
  return {
    ...ZERO_PADDING,
    [position]: thickness
  }
}

/**
 * 量測元素（例如軸標題）超出繪圖區的距離，作為各邊需要的留白
 * - svgG：繪圖區所在的群組，其座標原點即繪圖區左上角
 * - width / height：繪圖區尺寸（svgG 座標）
 * 以 getBoundingClientRect 取得實際呈現的位置（含 CSS transform），再換回 svgG 座標
 */
export function measureOverflowPadding (svgG: SVGGElement, elements: Element[], width: number, height: number): Padding {
  const screenCTM = svgG.getScreenCTM()
  if (!screenCTM) {
    return ZERO_PADDING
  }
  const inverse = screenCTM.inverse()
  return elements.reduce((padding, element) => {
    const rect = element.getBoundingClientRect()
    if (!rect.width && !rect.height) {
      return padding
    }
    const corners = [
      new DOMPoint(rect.left, rect.top),
      new DOMPoint(rect.right, rect.bottom)
    ].map(point => point.matrixTransform(inverse))
    const minX = Math.min(corners[0].x, corners[1].x)
    const maxX = Math.max(corners[0].x, corners[1].x)
    const minY = Math.min(corners[0].y, corners[1].y)
    const maxY = Math.max(corners[0].y, corners[1].y)
    return maxPadding([padding, {
      top: Math.max(0, Math.ceil(-minY)),
      right: Math.max(0, Math.ceil(maxX - width)),
      bottom: Math.max(0, Math.ceil(maxY - height)),
      left: Math.max(0, Math.ceil(-minX)),
    }])
  }, ZERO_PADDING)
}

// 在下一個 animation frame 執行（等待同一輪的其他 transform 套用後再量測）
export function nextAnimationFrame<T> (value: T) {
  return new Promise<T>(resolve => requestAnimationFrame(() => resolve(value)))
}

/**
 * 量測文字（軸標題、刻度文字）超出繪圖區的距離
 * 每次 rendered$ 發出（繪製完成）並經過 settleTime 後，於下一個 animation frame 量測。
 * - 軸標題固定在軸線末端，與繪圖區的相對位置不隨繪圖區大小改變，量測結果不受 layout 影響。
 * - 刻度文字往軸兩端的溢出會隨繪圖區縮小而略增（端點刻度位置與軸長成正比，比例 < 1），
 *   因此會經過數次量測收斂到穩定值（單調遞增或遞減，不會來回震盪）。
 */
export function labelOverflowPaddingObservable ({ rendered$, layout$, label$ = of('enabled'), getSvgG, getLabelNodes, settleTime = 0 }: {
  rendered$: Observable<unknown>
  layout$?: Observable<Layout>
  // 為空字串時不量測（例如沒有設定軸標題）
  label$?: Observable<string>
  getSvgG: () => SVGGElement | null
  getLabelNodes: () => Element[]
  // 最後一次繪製後等待的時間（ms），用於等待 transition 結束、元素到達最終位置後再量測
  settleTime?: number
}): Observable<Padding> {
  if (!layout$) {
    return of(ZERO_PADDING)
  }
  return combineLatest({
    rendered: rendered$,
    layout: layout$,
    label: label$
  }).pipe(
    debounceTime(settleTime),
    switchMap(data => nextAnimationFrame(data)),
    map(data => {
      const svgG = getSvgG()
      if (!data.label || !svgG) {
        return ZERO_PADDING
      }
      return measureOverflowPadding(svgG, getLabelNodes(), data.layout.width, data.layout.height)
    }),
    startWith(ZERO_PADDING)
  )
}

// 合併多個留白需求（各邊取最大值）
export function combineRequiredPaddingObservable (paddings: Observable<Padding>[]): Observable<Padding> {
  return combineLatest(paddings).pipe(
    map(list => maxPadding(list)),
    distinctUntilChanged(isSamePadding)
  )
}

// 刻度文字 transition 結束後再量測的等待時間（axis 的 transition 為 100ms）
export const TICK_SETTLE_TIME = 200

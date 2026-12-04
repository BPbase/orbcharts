import type { Colors, ColorScheme, Encoding, EncodingColor, ModelDatumBase, ModelDatumTree, ModelType, Theme, TrendColor } from '../types'

// ---- 色彩模式 ----

/**
 * 解析 theme.colorScheme：'auto' 依系統的深色模式設定（prefers-color-scheme）判斷；
 * 沒有 window.matchMedia 的環境（SSR、測試）視為 'light'
 */
export function resolveColorScheme (colorScheme: ColorScheme | 'auto'): ColorScheme {
  if (colorScheme !== 'auto') {
    return colorScheme
  }
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  }
  return 'light'
}

// ---- 預設的連續色階與語意色 ----

const DEFAULT_SCALE_COLORS: Record<ColorScheme, { sequential: string[], diverging: string[] }> = {
  light: {
    sequential: ['#DCE9F5', '#4E79A7', '#1E3A5F'],
    diverging: ['#E15759', '#F2F2F2', '#4E79A7']
  },
  dark: {
    sequential: ['#1F2D3D', '#7EA6E0', '#D6E6FA'],
    diverging: ['#FF7A7A', '#3A3A3A', '#7EA6E0']
  }
}

// 漲跌語意色使用的紅、綠（與分類色的紅、綠一致）
const TREND_COLORS: Record<ColorScheme, { red: string, green: string }> = {
  light: { red: '#E15759', green: '#59A14F' },
  dark: { red: '#FF7A7A', green: '#7ED97A' }
}

// 預設紅漲綠跌的語系（其他語系為綠漲紅跌）；無法確認習慣的語系不列入，使用者可明確設定 trendColor
const RED_UP_LOCALES = ['zh-TW', 'zh-Hant-TW', 'zh-CN', 'zh-Hans-CN']

/**
 * 解析漲跌色的習慣：'auto' 依語系判斷（台灣、中國為紅漲綠跌，其餘為綠漲紅跌）
 */
export function resolveTrendColor (trendColor: TrendColor | undefined, locale: string = 'en-US'): 'redUp' | 'greenUp' {
  if (trendColor === 'redUp' || trendColor === 'greenUp') {
    return trendColor
  }
  const normalized = locale.toLowerCase()
  return RED_UP_LOCALES.some(item => item.toLowerCase() === normalized) ? 'redUp' : 'greenUp'
}

/**
 * 解析語系：'auto' 使用瀏覽器語系（navigator.language），沒有 navigator 的環境視為 'en-US'；
 * 無效的語系標籤也視為 'en-US'
 */
export function resolveLocale (locale: 'auto' | string | undefined): string {
  let candidate = locale && locale !== 'auto'
    ? locale
    : (typeof navigator !== 'undefined' && navigator.language) || 'en-US'
  try {
    candidate = Intl.getCanonicalLocales(candidate)[0] ?? 'en-US'
  } catch (e) {
    candidate = 'en-US'
  }
  return candidate
}

/**
 * 取得目前色彩模式下的完整色票：補上未設定的 sequential、diverging、positive、negative
 */
export function resolveThemeColors (theme: Theme): Required<Colors> & { scheme: ColorScheme } {
  const scheme = resolveColorScheme(theme.colorScheme)
  const colors = theme.colors[scheme]
  const trend = TREND_COLORS[scheme]
  const isRedUp = resolveTrendColor(theme.trendColor) === 'redUp'
  return {
    ...colors,
    sequential: colors.sequential && colors.sequential.length >= 2 ? colors.sequential : DEFAULT_SCALE_COLORS[scheme].sequential,
    diverging: colors.diverging && colors.diverging.length >= 2 ? colors.diverging : DEFAULT_SCALE_COLORS[scheme].diverging,
    positive: colors.positive ?? (isRedUp ? trend.red : trend.green),
    negative: colors.negative ?? (isRedUp ? trend.green : trend.red),
    scheme
  }
}

// ---- 色彩解析與 OKLab 插值 ----

type RGB = [number, number, number]
type Lab = [number, number, number]

/** 解析 #rgb、#rrggbb、rgb(r, g, b)；無法解析時回傳 null */
export function parseColor (color: string): RGB | null {
  const value = color.trim()
  const hex = value.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i)
  if (hex) {
    const h = hex[1].length === 3 ? hex[1].split('').map(c => c + c).join('') : hex[1]
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]
  }
  const rgb = value.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i)
  if (rgb) {
    return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])]
  }
  return null
}

const toLinear = (c: number) => {
  const v = c / 255
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)
}
const toGamma = (v: number) => {
  const c = v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055
  return Math.round(Math.min(1, Math.max(0, c)) * 255)
}

// sRGB → OKLab（https://bottosson.github.io/posts/oklab/）
function rgbToOklab ([r, g, b]: RGB): Lab {
  const lr = toLinear(r)
  const lg = toLinear(g)
  const lb = toLinear(b)
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb)
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb)
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb)
  return [
    0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s
  ]
}

function oklabToRgb ([L, a, b]: Lab): RGB {
  const l = Math.pow(L + 0.3963377774 * a + 0.2158037573 * b, 3)
  const m = Math.pow(L - 0.1055613458 * a - 0.0638541728 * b, 3)
  const s = Math.pow(L - 0.0894841775 * a - 1.2914855480 * b, 3)
  return [
    toGamma(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    toGamma(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    toGamma(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s)
  ]
}

const toHex = ([r, g, b]: RGB) => '#' + [r, g, b].map(c => c.toString(16).padStart(2, '0')).join('')

/**
 * 建立色票插值函式：t 為 0 ~ 1（超出範圍取兩端），色票之間在 OKLab 色彩空間分段插值，回傳 hex 色碼
 */
export function createColorInterpolator (colors: string[]): (t: number) => string {
  const labs = colors.map(color => rgbToOklab(parseColor(color) ?? [0, 0, 0]))
  if (labs.length === 0) {
    return () => '#000000'
  }
  if (labs.length === 1) {
    const only = toHex(oklabToRgb(labs[0]))
    return () => only
  }
  return (t: number) => {
    const clamped = Number.isFinite(t) ? Math.min(1, Math.max(0, t)) : 0
    const position = clamped * (labs.length - 1)
    const index = Math.min(labs.length - 2, Math.floor(position))
    const local = position - index
    const from = labs[index]
    const to = labs[index + 1]
    return toHex(oklabToRgb([
      from[0] + (to[0] - from[0]) * local,
      from[1] + (to[1] - from[1]) * local,
      from[2] + (to[2] - from[2]) * local
    ]))
  }
}

export interface ColorScaleOptions {
  scale?: 'sequential' | 'diverging'
  midpoint?: number
}

/**
 * 建立數值 → 顏色的色階：
 * - sequential：domain[0] → 第一個色票，domain[1] → 最後一個色票
 * - diverging：domain[0] → 第一個色票，midpoint → 中間色票，domain[1] → 最後一個色票
 * 超出 domain 的值取兩端顏色；null 回傳 null
 */
export function createColorScale (colors: string[], domain: [number, number], options: ColorScaleOptions = {}): (value: number | null) => string | null {
  const interpolate = createColorInterpolator(colors)
  const [min, max] = domain
  const midpoint = options.midpoint ?? 0
  return (value: number | null) => {
    if (value == null || !Number.isFinite(value)) {
      return null
    }
    if (options.scale === 'diverging') {
      if (value <= midpoint) {
        return interpolate(midpoint === min ? 0.5 : 0.5 * (value - min) / (midpoint - min))
      }
      return interpolate(max === midpoint ? 0.5 : 0.5 + 0.5 * (value - midpoint) / (max - midpoint))
    }
    return interpolate(max === min ? 0.5 : (value - min) / (max - min))
  }
}

// ---- 依數值上色（encoding.color.by: 'value'） ----

/** 取得 multivariate 資料用來上色的維度索引 */
export function resolveColorDimensionIndex (encoding: Encoding): number {
  const dimensions = encoding.multivariate
  const dimension = encoding.color.dimension
  if (typeof dimension === 'number') {
    return dimension
  }
  if (typeof dimension === 'string' && dimension !== 'auto') {
    const index = dimensions.findIndex(item => item.name === dimension)
    if (index >= 0) {
      return index
    }
  }
  return Math.max(0, dimensions.length - 1)
}

/** 取得資料用來上色的數值（multivariate 為指定維度的值，其餘為 value） */
export function getDatumColorValue (datum: ModelDatumBase, modelType: ModelType, encoding: Encoding): number | null {
  if (modelType === 'multivariate') {
    const dimensions = (datum as unknown as { multivariate?: { value: number | null }[] }).multivariate
    return dimensions?.[resolveColorDimensionIndex(encoding)]?.value ?? null
  }
  return datum.value
}

/**
 * 計算各 dataset 的色階數值範圍（每個元素為一個 dataset 中參與上色的資料）
 * - domain 指定 [min, max] 時直接使用
 * - 'auto'：該 dataset 數值的最小值與最大值；diverging 時以 midpoint 為中心取對稱範圍
 * - dataset 沒有任何數值時為 [0, 0]
 */
export function computeColorDomains (datasets: ModelDatumBase[][], modelType: ModelType, encoding: Encoding): [number, number][] {
  const color: EncodingColor = encoding.color
  return datasets.map(datums => {
    if (Array.isArray(color.domain)) {
      return [color.domain[0], color.domain[1]]
    }
    let min = Infinity
    let max = -Infinity
    for (const datum of datums) {
      const value = getDatumColorValue(datum, modelType, encoding)
      if (value != null && Number.isFinite(value)) {
        if (value < min) min = value
        if (value > max) max = value
      }
    }
    if (min === Infinity) {
      return [0, 0]
    }
    if (color.scale === 'diverging') {
      const midpoint = color.midpoint ?? 0
      const extent = Math.max(Math.abs(min - midpoint), Math.abs(max - midpoint))
      return [midpoint - extent, midpoint + extent]
    }
    return [min, max]
  })
}

/**
 * encoding.color.by 為 'value' 時，依數值重新設定資料的 color（直接修改傳入的資料）並回傳各 dataset 的數值範圍；
 * 其他情況不處理並回傳 null。值為 null 的資料使用 theme 的 secondary 色。
 * @param datasets 每個元素為一個 dataset 中要上色的資料
 * @param domainDatasets 用來計算數值範圍的資料（預設同 datasets；例如 tree 只以葉節點計算範圍）
 */
export function applyValueColors (
  datasets: ModelDatumBase[][],
  modelType: ModelType,
  encoding: Encoding,
  theme: Theme,
  domainDatasets: ModelDatumBase[][] = datasets
): [number, number][] | null {
  if (encoding.color.by !== 'value') {
    return null
  }
  const colors = resolveThemeColors(theme)
  const scale: 'sequential' | 'diverging' = encoding.color.scale === 'diverging' ? 'diverging' : 'sequential'
  const domains = computeColorDomains(domainDatasets, modelType, encoding)
  datasets.forEach((datums, datasetIndex) => {
    const colorOf = createColorScale(colors[scale], domains[datasetIndex] ?? [0, 0], {
      scale,
      midpoint: encoding.color.midpoint
    })
    datums.forEach(datum => {
      datum.color = colorOf(getDatumColorValue(datum, modelType, encoding)) ?? colors.secondary
    })
  })
  return domains
}

/** 依序列出樹狀結構的所有節點（含根節點） */
export function flattenTreeNodes (root: ModelDatumTree): ModelDatumTree[] {
  const nodes: ModelDatumTree[] = []
  const stack: ModelDatumTree[] = [root]
  while (stack.length) {
    const node = stack.pop()!
    nodes.push(node)
    for (let i = node.children.length - 1; i >= 0; i--) {
      stack.push(node.children[i])
    }
  }
  return nodes
}

/** 取得各模型中參與依數值上色、用來計算數值範圍的資料（各 dataset 一個陣列） */
export function getColorDomainDatums (modelType: ModelType, data: unknown[]): ModelDatumBase[][] {
  switch (modelType) {
    case 'graph':
      return (data as { nodes: ModelDatumBase[] }[]).map(graph => graph.nodes)
    case 'tree':
      return (data as ModelDatumTree[]).map(root => flattenTreeNodes(root).filter(node => !node.children.length))
    default:
      return (data as ModelDatumBase[][][]).map(dataset => dataset.flat())
  }
}

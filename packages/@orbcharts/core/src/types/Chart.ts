import type {
  DeepPartial,
  ChartContext,
  Encoding,
  PluginEntity,
  RawData,
  Theme,
  ThemePreset
} from './index'

export interface SizeConfig {
  width: number | 'auto'
  height: number | 'auto'
  resizeDebounce: number
}

/** 各欄位已補齊的完整設定，對應 v5.0 的 ChartOptions。 */
export interface ResolvedChartOptions {
  size: SizeConfig
  theme: ThemePreset
  data: RawData
  encoding: Encoding
  plugins: PluginEntity<any, any, any>[]
  locale: string
}

/** 建立圖表時傳入的設定，只有 theme 必填。 */
export interface ChartOptions {
  size?: Partial<SizeConfig>
  theme: ThemePreset
  data?: RawData
  encoding?: DeepPartial<Encoding>
  plugins?: PluginEntity<any, any, any>[]
  /**
   * 語系（BCP 47 語系標籤，如 'zh-TW'、'en-US'），決定數字、日期的預設格式與 trendColor: 'auto' 的漲跌色。
   * 'auto'（預設）使用瀏覽器語系，沒有 navigator 的環境（SSR、測試）視為 'en-US'
   */
  locale?: 'auto' | string
}

export interface CreateChart {
  (element: HTMLElement | Element, options: ChartOptions): ChartEntity
}

export interface ChartEntity {
  // Commands
  resize(sizeConfig: SizeConfig): void
  setData(data: RawData): void // replace
  // setEncoding(partial: Partial<Encoding>): void // deep-merge with default
  updateEncoding(patch: DeepPartial<Encoding>): void // deep-merge with previous
  forceReplaceEncoding(full: Encoding): void // replace
  getEncoding(): Readonly<Encoding>
  setPlugins(plugins: PluginEntity<any, any, any>[]): void // replace all
  addPlugin(plugin: PluginEntity<any, any, any>): void
  removePlugin(id: string): void
  // setTheme(theme: Theme): void // replace all
  updateTheme(patch: DeepPartial<Theme>): void // deep-merge with previous
  forceReplaceTheme(full: ThemePreset): void // replace all
  getTheme(): Readonly<Theme>
  // 語系（'auto' 或 BCP 47 語系標籤），切換後所有數字、日期格式隨之更新
  updateLocale(locale: 'auto' | string): void
  getLocale(): string
  destroy(): void;

  // context
  context: ChartContext<{}>
}

/** @deprecated 請改用 ChartOptions。 */
export type PartialChartOptions = ChartOptions

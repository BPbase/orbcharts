# INF-8 數字與日期格式、語系設計提案

> 狀態：**已實作**（第 7 節的 5 項依建議採用）。實作與提案的差異：
> - `'auto'` 數字格式對絕對值小於 1 的小數保留 3 位有效數字（避免 0.0005 顯示為 0，與原本 ScatterPlot 預設函式的行為一致）。
> - Layer 在 setup 中以 `withNumberFormats` 將格式參數依語系換成格式化函式，繪製程式不需修改。
> - 日期格式 `DateFormat` 與 `createDateFormatter` 已提供，依刻度間隔自動選擇的 `'auto'` 在 INF-4 時間軸中實作（目前 `'auto'` 輸出年月日）。
> 相關：[chart-roadmap.md](../chart-roadmap.md) 第八節、[INF-3 色彩系統](INF-3-color-system.md)（`trendColor: 'auto'` 依語系判斷）、INF-4 時間軸（日期刻度格式）

## 1. 目標

1. **圖表層級的語系**：一張圖表設定一次語系（例如 `'zh-TW'`），所有數字、日期的預設格式都依語系呈現（千分位、小數點、縮寫單位、月份名稱）。
2. **一致的格式參數**：各 Plugin / Layer 的數字格式參數（`tickFormat`、`valueFormat`、`labelTextFormat` 等）支援相同的寫法，包含常用的預設格式（`'auto'`、`'compact'`、`'percent'`）。
3. **可序列化的寫法**：格式除了函式，也能用字串或物件表達，讓網站遊樂場、設定檔、跨語言的整合可以直接設定。
4. **為時間軸（INF-4）準備日期格式**。
5. **完成 INF-3 的 `trendColor: 'auto'`**：依語系決定紅漲綠跌或綠漲紅跌。

## 2. 現況

| 項目 | 現況 |
|---|---|
| 語系 | 沒有任何語系設定；程式中沒有使用 `Intl` |
| 數字格式參數 | 名稱有 `tickFormat`（軸）、`valueFormat`（RacingPlot、Legend）、`labelTextFormat`（輔助線、XYGuide）；型別為 `string \| function`，字串交給 `d3.format`（固定英文格式） |
| 預設值 | 各處不同：數值軸是自訂的千分位函式；RacingPlot `valueFormat`、類別軸 `tickFormat` 是原樣輸出；Legend 是 `',~f'`；Tooltip 預設內容用 `utils.toCurrency`（千分位） |
| 日期 | `utils/d3Utils.ts` 有 `parseDateTickFormatValue`（d3.timeFormat），目前沒有被使用 |
| 問題 | 千分位與小數點不依語系；沒有「萬、億」或「K、M」等縮寫；函式型預設值無法在遊樂場以文字編輯 |

## 3. 設計

### 3.1 圖表層級的語系（core）

```ts
new OrbCharts(element, {
  locale: 'zh-TW',   // 新增；預設 'auto'
  data, plugins, theme, encoding
})
chart.updateLocale('en-US') // 執行期切換，所有格式隨之更新
```

- `locale: 'auto' | string`（BCP 47 語系標籤，如 `'zh-TW'`、`'en-US'`）。`'auto'` 使用瀏覽器語系（`navigator.language`），沒有 `navigator` 的環境（SSR、測試）視為 `'en-US'`。
- core 的 `ChartContext` 新增 `locale$: Observable<string>`（解析後的語系），Plugin 以此建立格式化函式。
- 語系是圖表層級的設定，不放在 Theme：Theme 管外觀，語系管內容的呈現方式，兩者可以獨立切換。

### 3.2 數字格式的寫法（`NumberFormat`）

所有「數值」的格式參數統一為：

```ts
type NumberFormat =
  | 'auto'                        // 依語系的千分位與小數點，最多 2 位小數（例如 zh-TW：12,345.68）
  | 'compact'                     // 依語系的縮寫（zh-TW：1234.6萬；en-US：12.3M）
  | 'percent'                     // 百分比（0.256 → 25.6%）
  | 'integer'                     // 依語系的千分位，不顯示小數
  | string                        // d3-format 格式字串（例如 ',.2f'），沿用既有寫法
  | Intl.NumberFormatOptions      // 例如 { style: 'currency', currency: 'TWD' }
  | ((value: number) => string)   // 自訂函式，沿用既有寫法
```

- 預設格式以 `Intl.NumberFormat` 實作，依 `locale$` 自動切換。以 Node.js 26 實測（數值 12345678.9）：

  | 語系 | `'auto'` | `'compact'` |
  |---|---|---|
  | zh-TW | 12,345,678.9 | 1234.6萬 |
  | zh-CN | 12,345,678.9 | 1234.6万 |
  | en-US | 12,345,678.9 | 12.3M |
  | de-DE | 12.345.678,9 | 12,3 Mio. |
  | ja-JP | 12,345,678.9 | 1234.6万 |

- 物件寫法直接傳給 `Intl.NumberFormat`，可表達貨幣、單位、有效位數等；與字串一樣可序列化。
- d3-format 字串的語系處理見第 7 節決定 #2。

### 3.3 日期格式的寫法（`DateFormat`，給 INF-4 時間軸使用）

```ts
type DateFormat =
  | 'auto'                         // 依刻度間隔自動選擇（年 → 2026、月 → 12月、日 → 12月3日、時 → 14:00），依語系
  | string                         // d3-time-format 格式字串（例如 '%Y-%m-%d'）
  | Intl.DateTimeFormatOptions     // 例如 { year: 'numeric', month: 'short' }
  | ((date: Date) => string)
```

### 3.4 格式化工具與參數整理（plugin-basic）

- 新增 `utils/format.ts`：`createNumberFormatter(format, locale)`、`createDateFormatter(format, locale, interval?)`，回傳 `(value) => string`，同一組參數有快取，避免重複建立 `Intl` 物件。
- 既有的 `parseTickFormatValue` 改為呼叫新工具，所有使用處自動支援新寫法。
- 參數名稱**不改**（避免破壞性變更），只統一型別與預設值：

  | 參數 | 對象 | 型別 | 預設值（新） |
  |---|---|---|---|
  | `tickFormat` | 數值軸（GridPlot `ValueAxis` / `StackedValueAxis`、CategoricalPlot `ValueAxis`、ScatterPlot `XYAxes`、RacingPlot `ValueAxis`） | `NumberFormat` | `'auto'` |
  | `valueFormat` | RacingPlot `ValueLabel`、Legend 連續色條 | `NumberFormat` | `'auto'` |
  | `labelTextFormat` | ScatterPlot `XYGuide` | `NumberFormat` | `'auto'` |
  | `tickFormat` / `labelTextFormat` | 類別軸、CategoryGuide（文字） | `string \| function`（不變） | 原樣輸出（不變）；類別為日期時（INF-4）改用 `DateFormat` |

- Tooltip 的 `utils` 新增 `formatNumber(value, format?)`（依圖表語系），預設 Tooltip 內容改用它；`toCurrency` 保留並標註 `@deprecated`。
- Tooltip、PieEventText 等以函式產生內容的參數，函式的參數中提供 `utils.formatNumber`，讓自訂內容也能依語系格式化。

### 3.5 `trendColor: 'auto'`

依 `locale$` 判斷，預設對照表（第 7 節決定 #4）：

| 語系 | 習慣 |
|---|---|
| `zh-TW`、`zh-Hant-TW`、`zh-CN`、`zh-Hans-CN` | 紅漲綠跌（`redUp`） |
| 其他 | 綠漲紅跌（`greenUp`） |

`trendColor` 改由 core 依語系解析後放入 `ColorScaleInfo` 與 `resolveThemeColors`，Theme 中明確設定的值優先。

## 4. 相容性

- `locale` 為新增的選填設定；既有的函式與 d3-format 字串照常可用。
- **預設值改變**：數值軸、RacingPlot `valueFormat`、ScatterPlot `labelTextFormat`、Legend `valueFormat`、Tooltip 預設內容改為 `'auto'`。
  - 英文與中文語系下，輸出與目前相同（千分位逗號、小數點）。
  - 唯一差異：小數位數最多 2 位（目前的自訂函式會輸出完整小數，例如 `0.30000000000000004`）。
  - 瀏覽器語系為德文、法文等時，千分位與小數點會依語系改變（例如 `1.234,5`）。需寫入 CHANGELOG 的 Changed，並說明設定 `locale: 'en-US'` 可維持原本的格式。
- 函式型預設值改為字串，`getParams()` 回傳的預設值型別改變（函式 → `'auto'`），自訂程式若讀取預設函式來呼叫需改用格式化工具。這個情況罕見，寫入 CHANGELOG。

## 5. 需要修改的地方

| 套件 | 檔案 | 內容 |
|---|---|---|
| core | `types/Chart.ts`、`types/ChartContext.ts` | `locale` 選項、`updateLocale()`、`locale$` |
| core | `chart/createChart.ts` | 語系解析（`'auto'`、SSR）、validator |
| core | `utils/colorScale.ts` | `trendColor: 'auto'` 依語系判斷 |
| plugin-basic | `utils/format.ts`（新）、`utils/d3Utils.ts` | 格式化工具、`parseTickFormatValue` 改用新工具 |
| plugin-basic | 各 Plugin 的 `types.ts`、`defaults.ts`、validator | 統一型別與預設值 |
| plugin-basic | 使用格式參數的 base layers | 傳入 `locale$` |
| plugin-basic | `plugins/Tooltip` | `utils.formatNumber`、預設內容 |
| docs | 新增 `api/format.mdx`（zh / en），各 Plugin 頁面更新參數型別 | 語系與格式的完整說明 |
| site | 遊樂場 | 格式參數可用文字編輯（字串與物件） |
| 視覺回歸 | `demo/visual-tests/cases.ts` | `compact`、`percent`、`locale: 'de-DE'` 各一個案例 |

## 6. 測試

- 單元測試：各預設格式在 zh-TW、en-US、de-DE 的輸出；d3-format 字串；Intl 物件寫法；函式；快取；`'auto'` 語系在無 `navigator` 時為 `'en-US'`；`trendColor: 'auto'` 的對照。
- 視覺回歸：上述案例；既有 44 張基準圖在 en-US 語系下應不變（若因小數位數而改變，逐張確認後更新）。
- 注意：Intl 的輸出依執行環境的 ICU 資料，不同 Node.js / 瀏覽器版本可能有細微差異（例如縮寫的空白），單元測試以本專案的 Node.js 版本（`.nvmrc`）為準。

## 7. 待確認的決定

| # | 問題 | 建議 |
|---|---|---|
| 1 | `locale` 預設值：`'auto'`（瀏覽器語系）或固定 `'en-US'` | `'auto'`：台灣使用者看到的格式與目前相同，其他語系的使用者也能看到熟悉的格式 |
| 2 | 既有的 d3-format 字串（如 `',.2f'`）是否也依語系改變千分位與小數點 | **不改變**：d3-format 字串維持英文格式，需要依語系時使用 `'auto'` 等預設格式或 Intl 物件，避免既有設定的輸出意外改變 |
| 3 | 數值類格式參數的預設值改為 `'auto'` | 改為 `'auto'`（可序列化、依語系，輸出在中英文語系下與目前相同） |
| 4 | `trendColor: 'auto'` 的紅漲綠跌語系清單 | 先列台灣、中國（`zh-TW`、`zh-CN`）；香港、日本、韓國等習慣我無法確認，建議先不列入，使用者可明確設定 `trendColor` |
| 5 | Tooltip 的 `utils.toCurrency` | 保留並標註 `@deprecated`，新增 `utils.formatNumber` |

## 8. 預計工作量

core 語系 0.5 天、格式化工具與測試 1 天、各 Plugin 參數整理 1 天、Tooltip 0.5 天、文件 1 天。

## 9. 後續可擴充（本次不做）

- 文字翻譯（例如圖表內建的「無資料」等字串）的多語系。
- 時區設定（INF-4 時間軸與股票 module 的交易時段會需要，屆時在 INF-4 一併評估）。
- 單位後綴（例如 `{ unit: '元' }`）的簡寫，目前可用 Intl 物件或函式達成。

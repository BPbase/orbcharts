# INF-3 色彩系統設計提案

> 狀態：**已實作**（第 7 節的 5 項依建議採用）。實作與提案的差異：
> - `domain: 'auto'` 以各資料模型建立後的數值計算（grid 為彙總後的值）；Legend 的色條採用圖表 Plugin 所使用的資料模型範圍（依序 grid、multivariate、tree、graph、series）。
> - `dimension` 的預設值以 `'auto'` 表示（符合「由函式庫決定用 'auto'」的參數規範），若有維度名稱剛好是 `'auto'`，請改用索引。
> - Legend 數值格式參數命名為 `valueFormat`（預設 `',~f'`）。
> 相關：[chart-roadmap.md](../chart-roadmap.md) 第八節、[hundred-charts-tasks.md](../hundred-charts-tasks.md) Wave 0

## 1. 目標

1. **依數值上色**：熱力圖、日曆熱力圖、鄰接矩陣、依數值上色的泡泡與 Treemap，由 core 依數值算出每筆資料的顏色（連續色階）。
2. **語意色**：漲 / 跌、正 / 負、增 / 減有固定的顏色，並能依地區習慣（紅漲綠跌、綠漲紅跌）設定。
3. **連續色條圖例**：依數值上色時，Legend 顯示色條與數值範圍。
4. **深色模式**：連續色階與語意色都有 light / dark 兩組。
5. **不破壞既有用法**：新欄位全部為選填、有預設值；未使用新功能的圖表外觀不變。

不在範圍內：每個 Layer 各自覆寫色階（後續可擴充，見第 9 節）、地圖類色彩（choropleth）。

## 2. 現況

| 項目 | 位置 | 現況 |
|---|---|---|
| Theme 色彩 | core `types/Theme.ts` | `Colors = { data: string[], primary, secondary, dataContrast: string[], background }`，light / dark 各一組；只有分類色 |
| ColorType | core `types/Theme.ts` | `'none' \| keyof Colors`，Layer 參數以 `xxxColorType` 指定 |
| 資料的顏色 | core `utils/colorUtils.ts` `getColorByFrom` | 依 `Encoding.color.by`（`'index' \| 'series' \| 'category' \| 'dataset'`）取 `colors.data[索引 % 長度]`，寫入每筆資料的 `datum.color` |
| Layer 取色 | plugin-basic `utils/orbchartsUtils.ts` `getColor` / `getDatumColor` | ColorType 為 `'data'` 時用 `datum.color`，`'dataContrast'` 依 `datum.color` 的明暗選黑或白 |
| Legend | plugin-basic `plugins/Legend` | 依 series 列出色塊（分類圖例） |

**現況中發現的問題**：core 的 `getColorByIndex` 遇到 `colorScheme: 'auto'` 一律當成 light，但 plugin-basic 的 `getColorScheme` 會依系統深色模式判斷。系統為深色模式時，資料圖形用 light 色盤、文字與軸用 dark 色盤，兩者不一致。本提案一併修正（第 3.5 節）。

## 3. 設計

### 3.1 Theme：新增連續色階與語意色

```ts
export interface Colors {
  data: string[]
  primary: string
  secondary: string
  dataContrast: string[]
  background: string
  // ---- 新增（選填，未設定時使用預設值）----
  /** 連續色階（低 → 高）的色票，2 個以上；中間的顏色以插值取得 */
  sequential?: string[]
  /** 發散色階（負 → 中點 → 正）的色票，奇數個，中間為中點的顏色 */
  diverging?: string[]
  /** 語意色：正向（漲、增加、正值） */
  positive?: string
  /** 語意色：負向（跌、減少、負值） */
  negative?: string
}
```

- `ColorType` 改為明確列出：`'none' | 'data' | 'primary' | 'secondary' | 'dataContrast' | 'background' | 'positive' | 'negative'`。原本是 `keyof Colors`，若不改，陣列型的 `sequential`、`diverging` 也會變成 ColorType，語意不正確。改為明確列出後，既有的值全部保留，屬於擴充而非破壞性變更。
- 新 Layer（瀑布圖、K 線、正負值長條等）的漲跌色參數使用 `positiveColorType`、`negativeColorType`，預設 `'positive'`、`'negative'`。

### 3.2 漲跌色的地區習慣

紅漲綠跌（台灣、中國等）與綠漲紅跌（美國等）的習慣不同。提供 Theme 參數：

```ts
export interface Theme {
  // ...既有欄位
  /** 漲跌色的習慣：'auto' 依語系（INF-8 的 locale）判斷；'redUp' 紅漲綠跌；'greenUp' 綠漲紅跌 */
  trendColor?: 'auto' | 'redUp' | 'greenUp'
}
```

- `positive`、`negative` 有明確設定時以設定為準；未設定時依 `trendColor` 取預設值。
- `'auto'` 依 INF-8 的 locale 判斷；INF-8 完成前，`'auto'` 暫時視為 `'greenUp'`。

### 3.3 Encoding：依數值上色

```ts
export interface EncodingColor {
  by: 'index' | 'series' | 'category' | 'dataset' | 'value'
  // ---- 以下僅在 by 為 'value' 時使用 ----
  /** 色階：'sequential'（預設）或 'diverging' */
  scale?: 'sequential' | 'diverging'
  /** 數值範圍：'auto'（預設）為該 dataset 的最小值與最大值；或指定 [min, max]，超出範圍的值取兩端顏色 */
  domain?: 'auto' | [number, number]
  /** diverging 的中點數值，預設 0 */
  midpoint?: number
  /** multivariate 資料以哪個維度上色（維度名稱或索引），預設最後一個維度 */
  dimension?: string | number
}
```

- core 在建立資料模型時算出 `datum.color`，**既有 Layer 不需修改**：所有以 `xxxColorType: 'data'` 取色的 Layer 會自動套用色階。
- 值為 `null` 的資料：使用 `colors.secondary`（與目前缺值的處理方式一致），Layer 可自行決定不繪製。
- `domain: 'auto'` 以 dataset 為單位計算；同一張圖的多個 dataset 各自計算。
- `'diverging'` 且 `domain` 為 `'auto'` 時，以中點為中心取對稱範圍（例如資料 -20 ~ 80、中點 0 → 範圍 -80 ~ 80），讓中點顏色對應中點數值。

### 3.4 色彩插值（core 實作，不引入 d3）

- core 只能依賴 RxJS，插值以約 50 行的內部函式實作，色票之間做分段插值。
- **插值色彩空間建議 OKLab**：在 sRGB 直接插值，中段常變灰、變暗，且明暗變化不均勻；OKLab 的感知亮度較均勻，熱力圖的深淺更容易判讀。
- 對外提供 `createColorScale(colors, domain, options)` 工具函式（core `utils`），Plugin 可用來繪製 Legend 色條，或在 Layer 中自行取色。

### 3.5 修正 `colorScheme: 'auto'`

- 把 plugin-basic 的 `getColorScheme`（依 `prefers-color-scheme` 判斷）移到 core，core 的 `getColorByIndex` 與新色階都使用它；plugin-basic 改為從 core 匯入，保留原函式名稱。
- 非瀏覽器環境（SSR、測試）沒有 `window.matchMedia` 時視為 light。

### 3.6 Context：提供色階資訊給 Legend

```ts
// ChartContext 新增
colorScale$: Observable<ColorScaleInfo | null> // encoding.color.by 不是 'value' 時為 null

interface ColorScaleInfo {
  scale: 'sequential' | 'diverging'
  domain: [number, number][]   // 每個 dataset 的數值範圍
  midpoint: number
  colors: string[]             // 目前色彩模式（light / dark）下的色票
}
```

### 3.7 Legend：連續色條

- Legend 新增參數 `legendType: 'auto' | 'category' | 'continuous'`，預設 `'auto'`：`encoding.color.by` 為 `'value'` 時顯示連續色條，其餘顯示既有的分類圖例。
- 連續色條顯示最小值、最大值（diverging 時加上中點），刻度文字沿用 Legend 既有的文字參數；數字格式使用 INF-8 完成後的格式化工具（完成前使用 `tickFormat` 參數）。
- 沿用 Legend 既有的位置、留白回報（`occupiedPadding`），自動留白不需修改。

### 3.8 預設色票

在既有分類色（Tableau 10 風格的藍、橘、紅…）基礎上搭配：

| 色彩 | light | dark |
|---|---|---|
| sequential | 淺藍 → 分類色藍 `#4E79A7` → 深藍（3 個色票） | 深藍灰 → 亮藍 `#7EA6E0` → 淺藍 |
| diverging | 分類色紅 `#E15759` → 淺灰 → 分類色藍 `#4E79A7` | 亮紅 → 深灰 → 亮藍 |
| positive / negative（greenUp） | 綠 `#59A14F` / 紅 `#E15759` | 亮綠 / 亮紅 |
| positive / negative（redUp） | 紅 / 綠（互換） | 亮紅 / 亮綠 |

實作時以色盲模擬工具檢查 sequential 與 diverging 的可辨識度，確切色碼在實作 PR 中附上對照圖。

## 4. 相容性

- 新欄位全部選填，Theme 會與 `DEFAULT_THEME` 深層合併，未設定時使用預設值。
- 既有的 `encoding.color.by` 值行為不變；`ColorType` 新增 `'positive'`、`'negative'`，既有值不變。
- 唯一的行為改變：`colorScheme: 'auto'` 且系統為深色模式時，資料圖形改用 dark 色盤（修正第 2 節的不一致）。需寫入 CHANGELOG 的 Fixed，說明影響。
- 既有 Theme validator 要求 `colors.light` 若有設定，必須提供 `data`、`primary` 等全部欄位；新欄位不加入這個必要條件。

## 5. 需要修改的地方

| 套件 | 檔案 | 內容 |
|---|---|---|
| core | `types/Theme.ts` | `Colors` 新增欄位、`ColorType` 明確列出、`Theme.trendColor` |
| core | `types/Encoding.ts` | `EncodingColor` 新增 `'value'` 與相關欄位 |
| core | `types/ChartContext.ts` | `colorScale$` |
| core | `utils/colorUtils.ts`（或新檔 `colorScale.ts`） | OKLab 插值、`createColorScale`、`getColorScheme`、依數值取色 |
| core | `chart/create*Data.ts` | `by: 'value'` 時先算 domain，再取色 |
| core | `chart/defaults.ts` | 預設色票、`trendColor` |
| core | `chart/createChart.ts` | Theme / Encoding validator、`colorScale$` |
| plugin-basic | `utils/orbchartsUtils.ts` | `getColorScheme` 改由 core 匯入；`getColor` 支援 `'positive'`、`'negative'` |
| plugin-basic | `plugins/Legend/` | `legendType`、連續色條 Layer 繪製 |
| docs | `api/theme.mdx`、`api/encoding.mdx`（zh / en）、Legend 文件 | 新參數與範例 |
| demo / 視覺回歸 | `demo/visual-tests/cases.ts` | 依數值上色的 Treemap 或泡泡、連續色條 Legend、深色模式各一個案例 |

## 6. 測試

- 單元測試：OKLab 插值（兩端色、中點）、`domain: 'auto'` 與指定範圍、超出範圍的夾值、diverging 的對稱範圍與中點、`null` 值、multivariate 的 `dimension`、`trendColor` 的預設值、`colorScheme: 'auto'` 在無 `window` 時視為 light。
- 視覺回歸：上述 demo 案例（light / dark）。

## 7. 待確認的決定

| # | 問題 | 建議 |
|---|---|---|
| 1 | 漲跌色 `trendColor: 'auto'` 依語系判斷，或固定一種預設 | 依語系判斷（INF-8 完成前暫為 `'greenUp'`） |
| 2 | 插值色彩空間 | OKLab（感知均勻）；替代方案為 sRGB（實作最簡單，但中段偏灰） |
| 3 | multivariate 依數值上色的維度預設 | 預設最後一個維度（ScatterPlot 的泡泡大小通常也是最後一個維度 z）；或改為必須指定 |
| 4 | Legend 是否依 encoding 自動切換為連續色條（`legendType: 'auto'`） | 自動切換 |
| 5 | 是否在本次一併修正 `colorScheme: 'auto'` 的不一致 | 一併修正（會改變深色模式下的資料顏色，寫入 CHANGELOG） |

## 8. 預計工作量

core 型別與色階 1 天、資料模型與 context 0.5 天、Legend 連續色條 1 天、文件與測試 1 天。

## 9. 後續可擴充（本次不做）

- 分段色階：`steps: number`，把連續色階切成固定幾段（例如熱力圖常用 5 段）。
- Layer 層級覆寫：例如 `HeatCell` 參數 `colorScale` 覆寫 encoding 的設定，讓同一張圖的不同 Layer 使用不同色階。
- 依 series 自訂顏色對照（`colors.dataMap: Record<string, string>`），讓特定 series 固定某個顏色。

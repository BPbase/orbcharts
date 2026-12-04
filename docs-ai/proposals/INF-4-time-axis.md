# INF-4 時間軸設計提案

> 狀態：**第一階段已實作**（依資料點排列）。第二階段已在 GridPlot 實作，支援範圍與相容行為見 [GridPlot 文件](../../docs/zh/plugins/grid-plot.mdx)。
> 相關：[chart-roadmap.md](../chart-roadmap.md) 第八、九節、[INF-8 語系與格式](INF-8-format-locale.md)（`DateFormat`）、INF-6（類別軸 + multivariate）、未來的股票 module

## 1. 目標

1. **類別可以是日期**：時間序列（日、週、月、季、年，或日內的時、分）以日期為類別時，刻度依時間的自然邊界（每月 1 日、每年 1 月）選擇，標籤依語系顯示（例如 `2026`、`12月`、`12月3日`、`14:00`）。
2. **兩種排列方式**：
   - **依資料點排列（跳過空檔）**：每筆資料等距排列，沒有資料的時間（週末、假日、休市、午休）不佔空間。股票、多數儀表板、燃盡圖都屬於這種。
   - **連續時間**：位置依實際時間比例，資料間隔不規則時（例如感測器紀錄）能正確呈現時間的疏密。
3. **縮放、輔助線、Tooltip 一致**：CategoryZoom 縮放後刻度自動換成更細的時間單位；CategoryGuide 標籤與 Tooltip 標題以日期格式顯示。
4. **為股票 module 與 INF-6 準備**：跳過空檔的模式、日期解析、時間刻度都要能讓 multivariate 搭配類別軸的 Plugin 共用。

不在範圍內：時區轉換（見第 9 節）、日曆熱力圖的版面（MatrixPlot 的任務）。

## 2. 現況

| 項目 | 現況 |
|---|---|
| 類別 | 一律是字串；grid 模型建立全域類別順序，`categoryIndex` 為 0、1、2… |
| 位置 | GridPlot 的所有圖形以 `categoryScale(categoryIndex)` 計算 x（`contextObservables.ts` 的 `axisX`），長條寬度依類別數量計算 |
| 刻度 | `resolveCategoryTicks`：`'all'`、數字或 `'auto'`（每隔 k 個顯示一個）；不認得日期 |
| 縮放 | CategoryZoom 以類別索引範圍（`scaleDomain`）縮放 |
| 日期格式 | INF-8 已提供 `DateFormat` 與 `createDateFormatter`，目前 `'auto'` 只輸出年月日 |

**關鍵觀察**：所有 GridPlot 的圖形都依「類別索引」定位。因此「依資料點排列」的時間軸只需要改變刻度與標籤，不需要改動任何圖形 Layer；「連續時間」則要改變定位方式，影響範圍大得多。

## 3. 設計

### 3.1 宣告類別為日期（core，encoding）

```ts
encoding: {
  category: {
    from: 'date',
    type: 'time'      // 新增：'text'（預設）或 'time'
  }
}
```

- `type: 'time'` 時，core 解析每筆資料的類別為時間，寫入資料模型的新欄位 `categoryTime: number | null`（epoch 毫秒；無法解析時為 null）。`category` 欄位維持原本的字串，不影響既有程式。
- 可解析的類別值：`Date` 物件、數字（epoch 毫秒）、ISO 8601 字串（`'2026-12-03'`、`'2026-12-03T14:00'`、`'2026-12-03T14:00:00+08:00'`）。
- **只有日期的字串（`'2026-12-03'`）視為當地時間的午夜**。JavaScript 的 `Date` 會把它當成 UTC，在台灣（UTC+8）不影響日期，但在 UTC 負時區的使用者會顯示成前一天，因此統一以當地時間解析。沒有時區的日期時間字串也視為當地時間；有時區的字串依其時區。
- `type: 'time'` 時，`category.sort` 新增 `'time'`（依時間先後排序）；預設仍為 `'original'`。
- grid、series、multivariate（INF-5 已對齊類別）模型都提供 `categoryTime`；graph、tree 不適用。

### 3.2 依資料點排列的時間軸（第一階段）

- 位置、長條寬度、縮放全部沿用類別索引，**圖形 Layer 不需修改**。
- 刻度：新增 `resolveTimeCategoryTicks`，在可見的類別範圍內：
  1. 依序嘗試時間單位（年 → 季 → 月 → 週 → 日 → 時 → 分），找出「邊界數量最多但標籤不重疊」的單位（沿用 `tickLabelFootprint` 判斷重疊）。
  2. 刻度落在每個邊界之後的**第一筆資料**（例如每月第一個交易日）。
  3. 縮放後可見範圍變短，自動換成更細的單位（例如由月換成日）。
- 標籤：使用 INF-8 的 `DateFormat`，`'auto'` 依刻度單位與語系選擇格式；跨到上一層單位時顯示較完整的格式（例如月份刻度在 1 月時顯示 `2026年1月`，其餘顯示 `2月`）。
- 類別軸參數 `tickFormat` 在 `type: 'time'` 時接受 `DateFormat`（預設 `'auto'`）；`ticks` 的 `'all'`、數字、`'auto'` 維持既有意義，另新增時間單位寫法（`{ every: 'month' }`）讓使用者指定刻度間隔。
- CategoryGuide 的 `labelTextFormat`、Tooltip 預設標題：類別為日期時以 `DateFormat` 格式化（Tooltip `utils` 新增 `formatDate(date, format?)`）。

### 3.3 連續時間（第二階段）

- 類別軸參數 `scaleType: 'band' | 'time'`（預設 `'band'`，即依資料點排列）；`'time'` 時位置依 `categoryTime` 的時間比例。
- GridPlot 的 `axisX` 依時間定位。CategoryZoom 使用時間範圍，CategoryGuide 與命中判斷使用最近的可見資料時間。
- 首版資料圖層支援 Line、LineArea、Point。啟用其他圖層時提示名稱，整個 GridPlot 暫時回到等距排列；隱藏不相容圖層後恢復連續時間。
- 第一階段的資料模型（`categoryTime`）、刻度與格式工具都可沿用，因此先完成第一階段不會造成重工。

### 3.4 共用與擴充

- 日期解析（core `utils/time.ts`）、時間刻度（plugin-basic `utils/timeTicks.ts`）設計成與 Plugin 無關，INF-6 的 RangePlot、TimelinePlot、MatrixPlot 的日曆模式可直接使用。
- 股票 module 需要的「依資料點排列」、日內時間單位（時、分）、跨日邊界的刻度，第一階段即涵蓋。

## 4. 相容性

- `encoding.category.type` 預設 `'text'`，未設定 `'time'` 的圖表行為完全不變。
- 資料模型新增 `categoryTime` 欄位（選填），不影響既有欄位。
- `ticks`、`tickFormat` 在 `type: 'text'` 時的行為不變。

## 5. 需要修改的地方

| 套件 | 檔案 | 內容 |
|---|---|---|
| core | `types/Encoding.ts`、`types/ModelData.ts` | `category.type`、`category.sort: 'time'`、`categoryTime` |
| core | `utils/time.ts`（新） | 日期解析（Date、數字、ISO 字串，日期字串視為當地時間） |
| core | `chart/createGridData.ts`、`createSeriesData.ts`、`createMultivariateData.ts` | 寫入 `categoryTime`、依時間排序 |
| core | `chart/createChart.ts` | encoding validator |
| plugin-basic | `utils/timeTicks.ts`（新）、`utils/format.ts` | 時間刻度、`DateFormat` 依刻度單位的 `'auto'` |
| plugin-basic | `baseLayers/BaseCategoryAxis.ts` | `type: 'time'` 時使用時間刻度與日期格式 |
| plugin-basic | `baseLayers/BaseCategoryGuide.ts`、Tooltip | 日期標籤、`utils.formatDate` |
| plugin-basic | GridPlot、CategoricalPlot、RankedPlot 的 CategoryAxis 參數 | `tickFormat` 接受 `DateFormat`、`ticks` 新增 `{ every }` |
| docs | `api/encoding.mdx`、`api/format.mdx`、各 Plugin 頁（zh / en） | 時間類別、日期格式、時間刻度 |
| 視覺回歸 | `demo/visual-tests/cases.ts` | 日資料（含週末空檔）、月資料、日內資料、縮放後的刻度、zh-TW / en-US |

## 6. 測試

- 單元測試：日期解析（各種輸入、日期字串為當地時間、無效值為 null）、依時間排序、`categoryTime` 跨 series 一致、時間單位選擇（依可用寬度）、刻度落在邊界後第一筆、空檔（週末）不產生刻度、日內資料、`DateFormat` 依單位的輸出（zh-TW、en-US）。
- 視覺回歸：第 5 節的案例。

## 7. 待確認的決定

| # | 問題 | 建議 |
|---|---|---|
| 1 | 日期類別如何宣告：`encoding.category.type: 'time'` 明確宣告，或自動偵測 | 明確宣告：類別如 `'2024Q1'`、`'1'` 可能被誤判為日期，自動偵測風險高 |
| 2 | 實作範圍 | 本次只做「依資料點排列」（第一階段）；「連續時間」另排第二階段，且先只支援 Line、LineArea、Point |
| 3 | 只有日期的字串（`'2026-12-03'`）的解析 | 視為當地時間午夜（與 JavaScript 預設的 UTC 不同，避免負時區使用者看到前一天） |
| 4 | 刻度的位置 | 落在每個時間邊界之後的第一筆資料（股票圖慣例，例如每月第一個交易日） |
| 5 | 資料模型新增欄位的名稱 | `categoryTime`（epoch 毫秒，`null` 為無法解析） |

## 8. 預計工作量

core 日期解析與模型 1 天、時間刻度與日期格式 1.5 天、CategoryAxis / CategoryGuide / Tooltip 整合 1 天、文件與測試 1 天。

## 9. 實作備註

- 依第 7 節的建議實作。
- 類別軸 `ticks` 的預設值維持 `'all'`（避免改變既有圖表），時間類別資料多時需設定 `ticks: 'auto'`；文件已註明。
- `tickFormat`、`labelTextFormat` 的預設值改為 `'auto'`（原本為函式 `text => text`，文字類別輸出不變），讓時間類別能自動使用日期格式。時間類別時函式格式的參數為 `Date`。
- `ticks` 的時間間隔寫法加上選填的 `step`（例如 `{ every: 'month', step: 3 }`）。
- Tooltip `utils` 另外新增 `formatCategory(datum)`，預設 `renderFn` 以此顯示標題。

## 10. 後續可擴充（本次不做）

- 時區設定（例如 `timeZone: 'Asia/Taipei'`，讓不同時區的使用者看到交易所當地時間），股票 module 會需要。
- 交易時段設定（例如午休、盤前盤後），讓日內刻度依交易時段排列。

# INF-6 類別軸 + multivariate 的繪圖方式提案

> 狀態：**已實作**（依第 6 節的建議；實作時的調整見第 9 節）。
> 相關：[chart-roadmap.md](../chart-roadmap.md) 第三、七、八、九節、[INF-4 時間軸](INF-4-time-axis.md)、INF-5（multivariate 類別對齊）、INF-7（Plugin 層級 encoding 覆寫）、INF-9（跨 Plugin 互動）、任務 T-RANGE-1、T-TIME-1

## 1. 目標

一筆資料有多個數值、又要排在類別軸（或時間軸）上的圖表，目前沒有 Plugin 能畫：

| 範例 | 一筆資料 | 需要 |
|---|---|---|
| 46 K 線圖、47 K 線 + 成交量 | `date, open, high, low, close, volume` | 類別軸（時間、跳過休市）+ 4 個數值畫一根 K 棒 |
| 49 範圍面積圖（高低溫） | `date, low, high` | 類別軸 + 2 個數值畫一段範圍 |
| 70 甘特圖、71 里程碑、90 數值泡泡時間軸 | `task, start, end` | 數值本身是日期（連續時間軸），不是類別軸 |

本提案決定：

1. 「類別軸 + multivariate」用新 Plugin 還是擴充 GridPlot。
2. 類別軸相關的 base Layer 如何讓不同資料模型共用。
3. multivariate 的維度值是日期時如何處理（甘特圖類）。
4. 建立骨架與一個範例，讓 T-RANGE-1 接手。

## 2. 現況

| 項目 | 現況 |
|---|---|
| 資料模型 | core 由同一份原始資料提供 `seriesData$`、`gridData$`、`multivariateData$` 等，Plugin 各自選用 |
| GridPlot | grid 模型（每筆一個 `value`）；context 大量依賴 grid 的結構（補齊的類別、堆疊、`computedAxesData$`） |
| CategoricalPlot | series 模型 + 類別軸，**直接重用** `BaseCategoryAxis`、`BaseValueAxis`、`BaseCategoryGuide`、`BaseCategoryZoom`，Plugin 本體約 240 行 |
| ScatterPlot | multivariate 模型，X、Y 都是數值軸，沒有類別軸 |
| multivariate 資料 | `multivariate: [{ index, name, value }]`，`value` 只接受數字（日期字串為 `null`）；INF-5 後各 series 共用類別順序、不補空資料 |
| 類別軸 base | `BaseCategoryAxis` 以 `computedData[0]`（第一個 series）的陣列位置當作類別索引 |

**觀察**：

- CategoricalPlot 已證明「新資料模型 + 重用類別軸 base Layer」的做法可行，成本低。
- `BaseCategoryAxis` 假設「第一個 series 含有所有類別、陣列位置就是 `categoryIndex`」。grid 模型會補齊所以成立；**series 與 multivariate 模型不補空資料，第一個 series 缺少某些類別時，刻度文字會錯位**。CategoricalPlot 目前就有這個風險（依程式判讀，尚未在畫面上重現）。

## 3. 設計

### 3.1 新 Plugin：`RangePlot`

**建議新增 Plugin，不擴充 GridPlot**：

- GridPlot 的 context（補齊類別、堆疊、每筆一個值）都是 grid 專屬，加入 multivariate 會讓每個 Layer 都要判斷資料模型，維護成本高。
- 依「資料結構或版面概念 + `Plot`」的命名原則，multivariate + 類別軸是不同的資料結構，適合獨立 Plugin；與 CategoricalPlot 的做法一致。
- 換圖不動資料：同一份原始資料可以同時給 GridPlot（grid 模型）與 RangePlot（multivariate 模型），兩者的類別順序在 INF-5 後一致（皆為整個 dataset 共用的類別順序），因此 #47 可以上下排列並對齊。

**命名**：建議 `RangePlot`（版面概念：每個類別上的數值範圍）。K 棒（高低範圍 + 開收範圍）、範圍面積、浮動長條、誤差線都是「範圍」。備選：`MultiValuePlot`（較直白但不夠具體）、`IntervalPlot`（易與時間區間混淆）。

**Plugin 參數**（與 GridPlot、CategoricalPlot 一致）：`categoryScale`（含縮放範圍）、`valueScale`、`direction`、`separateSeries`、`container`、`datasetIndex`、`graphicRenderer`、`visibleFilter`。

**Layer**：

| Layer | 本任務（INF-6） | 說明 |
|---|---|---|
| `CategoryAxis`、`ValueAxis`、`CategoryGuide`、`CategoryZoom` | 建立 | 重用既有 base Layer；時間類別（INF-4）自動適用 |
| `RangeBar` | 建立（骨架的示範 Layer，svg + canvas） | 每個類別一根浮動長條，從一個維度畫到另一個維度（參數 `rangeDimensions`），寬度與間距沿用 `utils/barLayout` |
| `Candlestick`、`RangeArea` | T-RANGE-1 | 依本骨架實作 |

### 3.2 維度對應參數

一筆資料的多個數值以 `xxxDimensions` 參數指定，命名規則已在 roadmap 統一：

```ts
new RangePlot({
  RangeBar: { rangeDimensions: 'auto' },                 // 'auto'：前兩個維度
  // RangeBar: { rangeDimensions: ['low', 'high'] },     // 依 encoding.multivariate 的 name
  // Candlestick: { ohlcDimensions: ['open', 'high', 'low', 'close'] }  // T-RANGE-1
})
```

- 值為 `'auto'`（依維度順序）或維度的 `name`／索引陣列；不使用 `null`。
- 新增共用工具 `resolveDimensions(datum, dimensions, count)`，回傳對應的數值，所有 RangePlot Layer、日後的 DistributionPlot、TimelinePlot 共用。
- `ValueAxis` 的範圍：所有 Layer 使用到的維度的最小值與最大值（由 Plugin 依顯示中的 Layer 參數計算）。

### 3.3 類別軸 base Layer 改為依 `categoryIndex` 取類別

新增共用的 `categoryList$`：掃描所有 series 的資料，依 `categoryIndex` 整理出 `{ label, time }[]`（同一個類別在各 series 相同）。`BaseCategoryAxis`、`BaseCategoryGuide` 改用它，不再依賴「第一個 series 的陣列位置」：

- GridPlot：結果與現在相同（grid 已補齊）。
- CategoricalPlot：修正第一個 series 缺少類別時的錯位（列入 CHANGELOG 的 Fixed，需先寫測試重現）。
- RangePlot：可以直接使用。

### 3.4 multivariate 的日期維度（core）

甘特圖、里程碑、數值泡泡時間軸的開始與結束時間是 multivariate 的**數值**，不是類別。目前日期字串會變成 `null`。建議在 core 新增：

```ts
encoding: {
  multivariate: [
    { from: 'start', name: 'start', type: 'time' },   // 新增 type：'number'（預設）或 'time'
    { from: 'end', name: 'end', type: 'time' },
  ]
}
```

- `type: 'time'` 時以 INF-4 的 `parseTimeValue` 解析（`Date`、epoch 毫秒、ISO 字串，日期字串為當地時間），`value` 為 epoch 毫秒，無法解析時為 `null`。數值仍是數字，既有的計算（最小最大值、比例尺）不需修改。
- 這是通用能力（任何 multivariate 維度都可能是時間），符合 core 的變更門檻；圖表端由 TimelinePlot 的 `TimeAxis`（連續時間的數值軸，T-TIME-1）負責刻度與日期格式，可沿用 INF-4 的時間刻度與 `DateFormat`。
- ScatterPlot 的 X 軸也可因此顯示時間（例如「日期 × 數值」的散佈圖），列為後續可擴充。

### 3.5 與 INF-7、INF-9 的關係

#47 K 線 + 成交量需要：

- 成交量長條取 `volume`、K 線取 OHLC：GridPlot 的數值來自 `encoding.value.from`（全圖共用），成交量要取 `volume` 必須改 encoding，而 K 線不受 `value` 影響，**所以目前可以運作**（`value.from: 'volume'` + RangePlot 用 multivariate 的 OHLC）。若還要在 GridPlot 畫收盤價均線，就需要 INF-7 的 Plugin 層級覆寫。
- 上下兩張圖同步縮放與十字線：INF-9。

本提案不處理這兩項，但 #47 的範例會在 INF-9 完成後作為驗證案例。

## 4. 相容性

- RangePlot 為新 Plugin；`encoding.multivariate[].type` 預設 `'number'`，行為不變。
- `BaseCategoryAxis`、`BaseCategoryGuide` 的改動對 GridPlot 無影響；CategoricalPlot 只修正錯位情況。

## 5. 需要修改的地方

| 套件 | 檔案 | 內容 |
|---|---|---|
| core | `types/Encoding.ts`、`chart/createMultivariateData.ts`、`chart/createChart.ts`（validator）、`chart/defaults.ts` | multivariate 維度的 `type: 'number' \| 'time'` |
| plugin-basic | `utils/categoryList.ts`（新）、`baseLayers/BaseCategoryAxis.ts`、`BaseCategoryGuide.ts` | 依 `categoryIndex` 取類別 |
| plugin-basic | GridPlot、CategoricalPlot、RankedPlot 的類別軸 Layer | 改傳 `categoryList$` |
| plugin-basic | `utils/dimensions.ts`（新） | `resolveDimensions` |
| plugin-basic | `plugins/RangePlot/`（新：`RangePlot.ts`、`types.ts`、`defaults.ts`、`contextObservables.ts`、`layers/`） | 骨架、`RangeBar`（svg + canvas） |
| plugin-basic、orbcharts | `index.ts` | 匯出 RangePlot |
| docs | `docs/zh`、`docs/en`：`plugins/range-plot.mdx`（新）、`api/encoding.mdx`、`data-formats/multivariate.mdx` | Plugin 頁、維度型別 |
| demo、site | demo 頁面、site 範例（浮動長條：每月最低～最高氣溫） | 範例 |
| 測試 | 單元測試：`categoryList`（缺類別的 series）、`resolveDimensions`、multivariate 日期維度；視覺回歸：RangeBar（svg、canvas）、CategoricalPlot 缺類別案例 | |

## 6. 待確認的決定

| # | 問題 | 建議 |
|---|---|---|
| 1 | 新 Plugin 或擴充 GridPlot | 新 Plugin（同 CategoricalPlot 的做法，重用類別軸 base Layer） |
| 2 | 命名 | `RangePlot` |
| 3 | 骨架的示範 Layer | `RangeBar`（浮動長條，svg + canvas）；Candlestick、RangeArea 留給 T-RANGE-1 |
| 4 | 類別軸 base Layer 改為依 `categoryIndex` 取類別 | 是，一併修正 CategoricalPlot 可能的錯位 |
| 5 | multivariate 維度新增 `type: 'time'`（core） | 是，在本任務完成，TimelinePlot 直接使用 |
| 6 | 維度參數的寫法 | `'auto'` 或維度 `name`／索引陣列，共用 `resolveDimensions` |

## 7. 預計工作量

categoryList 與 base Layer 調整 0.5 天、core 日期維度 0.5 天、RangePlot 骨架與 RangeBar（雙版本）1.5 天、文件、範例與測試 1 天。

## 8. 後續可擴充（本次不做）

- ScatterPlot 的時間 X 軸（使用 3.4 的日期維度）。
- 誤差線（`ErrorBar`）等其他範圍類 Layer。

## 9. 實作備註

- **Plugin 參數**：骨架沿用 CategoricalPlot 的參數（`valueAxisPosition`、`categoryScale`、`valueScale`、`datasetIndex`、`graphicRenderer`、`styles`、`visibleFilter`），第 3.1 節列的 `direction`、`separateSeries`、`container` 尚未提供，待有需求時再加（不影響既有參數）。
- **數值軸預設範圍**：`valueScale` 預設 `scaleDomain: ['min', 'max']`、`scaleRange: [0.05, 0.95]`，範圍類圖表不從 0 開始（其他 Plugin 預設 `['auto', 'auto']` 會從 0 開始，氣溫、股價會被壓縮在上方）。
- **數值軸使用的維度**：資料圖形 Layer 以 `context.updateValueDimensions(layerName, 維度索引)` 回報使用的維度（同軸 Layer 回報留白的做法），Plugin 彙整後計算範圍；都沒有回報時使用所有維度。
- **類別清單**：沒有修改 `BaseCategoryAxis`，改為由 Plugin 以 `utils/categoryList.ts` 依 `categoryIndex` 整理所有 series 的類別，再轉成類別軸需要的格式（`createCategoryAxisData`）。CategoricalPlot 原本的轉換也遺漏了 `categoryTime`，INF-4 的時間刻度在 CategoricalPlot 因此沒有作用，一併修正。
- **另外修正**：core 的 `encoding.multivariate` 檢查要求值為物件（陣列會失敗）並檢查不存在的 `label` 欄位，自訂 multivariate 的 encoding 會直接拋出錯誤；改為檢查 `{ from, name, type? }` 的陣列。
- **共用工具**：`utils/dimensions.ts`（`resolveDimensionIndexes`、`getDimensionValues`、`isDimensionsParam`）、`utils/barLayout.ts` 新增 `calcBarWidthByCategoryWidth`（RangeBar 以像素類別寬度計算，與 GridPlot `Bar` 的規則相同）。


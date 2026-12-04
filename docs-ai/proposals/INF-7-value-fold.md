# INF-7 寬表格多數值展開（`value.fold`）與依名稱上色（共用色階、`color.assign`）提案

> 狀態：**已實作**（依第 9 節的建議；實作時的調整見第 13 節）。
> 相關：[chart-roadmap.md](../chart-roadmap.md) 第八、九節、[INF-3 色彩系統](../chart-roadmap.md)、[INF-6](INF-6-category-multivariate.md)、INF-9（跨 Plugin 互動）、未來的股票 module
> 修訂紀錄：
> 1. 初版：Plugin 參數 `encoding`（各 Plugin 覆寫 `value`、`multivariate`）。
> 2. 第二版：Plugin 參數 `valueDimension`（各 Plugin 從 `encoding.multivariate` 選一個維度當 `value`）。已實作 core 機制（未 commit），但寫 #6 範例時發現缺口（見第 3 節），改為第三版。
> 3. 第三版：encoding 層的 fold，把寬表格的多個數值欄位展開成 series。
> 4. 本版：加入「依名稱共用色階」（fold 與 multivariate 並存時不撞色）、`encoding.color.assign`（指定名稱的顏色），以及 theme 預設色票由 10 色擴充為 20 色。

本提案包含三個部分：

| 部分 | 內容 | 節 |
|---|---|---|
| A. fold | `encoding.value.fold`：寬表格的多個數值欄位展開成 series | 4 |
| B. 依名稱上色 | 整張圖共用 series 顏色順序；`encoding.color.assign` 指定名稱的顏色 | 5 |
| C. 色票擴充 | 預設 theme 的 `data` 色票由 10 色擴充為 20 色 | 6 |

## 1. 問題

一筆資料有多個數值時（寬表格），讀 grid、series 資料的 Plugin（GridPlot、PartitionPlot、RacingPlot 等）每筆資料只有一個 `value`，來自整張圖共用的 `encoding.value.from`，沒辦法把不同數值交給不同 Plugin 或 Layer 畫。

| 範例 | 一筆資料 | 需要 |
|---|---|---|
| #47 K 線 + 成交量、股票 module | `date, open, high, low, close, volume, ma20, ma60` | K 線取 OHLC、成交量長條取 `volume`、均線取 `ma20`、`ma60` |
| #6 長條及折線圖 | `month, revenue, growthRate` | 長條取 `revenue`、折線取 `growthRate`（雙軸） |
| #44 燃盡圖 | `date, actual, ideal` | 實線取 `actual`、虛線取 `ideal` |
| #45 子彈圖（每列有目標值時） | `item, value, target` | 長條取 `value`、目標線取 `target` |
| #49 範圍面積 + 平均線 | `date, low, high, mean` | 平均線取 `mean` |
| 一般儀表板 | 一張表有多個指標欄位 | 不同 Plugin 呈現不同指標 |

- **必要**：股票相關的圖。資料一定是寬表格，K 線需要 OHLC 在同一筆。
- **方便**：其他情境可以先把資料轉成長表格（數值種類當 series），但使用者手上的資料常是寬表格（CSV、資料庫查詢結果）。

此外，用了 fold 之後，同一張圖會有兩套 series（見 5.1），現有「依各資料模型的 series 編號上色」會讓兩套 series 撞色；使用者也沒有辦法指定「某個 series 用某個顏色」。

## 2. 現況

- core 由原始資料與 encoding 計算各資料模型（`seriesData$`、`gridData$`、`multivariateData$`、`graphData$`、`treeData$`），只有被訂閱的模型才會計算。
- 顏色在各模型的計算函式中決定：`getColorByFrom(encoding.color.by, { seriesIndex, categoryIndex, datasetIndex, index })` 以編號對 theme 的 `data` 色票取餘數。series 編號在每個 dataset 內各自從 0 開始。
- 顏色、Legend、Tooltip 的名稱、highlight（`highlightTarget: 'series'`）都依 series 運作。Legend 讀 `seriesData$`，圖例的顏色取自資料的 `color`。
- GridPlot 的數值軸範圍只依顯示中的資料計算（`filteredMinMaxValueObservable` 篩選 `visible == true`），所以兩個 GridPlot 各以 `visibleFilter` 顯示不同 series 時，各自有獨立的數值軸，雙軸成立。
- 預設 theme 的 `data` 色票為 10 色（淺色、深色各一組），超過 10 個 series 時循環使用。

## 3. 方案比較（多數值）

| 方案 | 做法 | 評估 |
|---|---|---|
| 不處理 | 使用者自行轉成長表格 | 不建議：股票資料轉長表格會拆散 OHLC，K 線無法使用 |
| 初版：Plugin 參數 `encoding` | 各 Plugin 覆寫 `value.from` | 不建議：與第二版有相同的缺口 |
| 第二版：Plugin 參數 `valueDimension` | 各 Plugin 從 `encoding.multivariate` 選一個維度 | 不建議：**只換「值從哪裡來」，series 不變**。寬表格沒有 series 欄位時所有 Plugin 只有一個 series，長條與折線（或兩條均線）同一個顏色，Legend 只有一項、看不出是哪個數值 |
| **encoding 層 fold** | 宣告要展開的數值欄位，grid、series 資料的每一列展開成多筆，series 為數值的名稱 | **採用**：「數值種類就是 series」，顏色、Legend、Tooltip、highlight 直接正確；選擇要畫哪個數值用既有的 `visibleFilter`；資料不需轉換 |

fold 與資料視覺化常見的轉換相同：Vega-Lite 的 [fold transform](https://vega.github.io/vega-lite/docs/fold.html)、pandas 的 [`melt`](https://pandas.pydata.org/docs/reference/api/pandas.melt.html)。

fold 是整張圖共用的 encoding，不需要「替個別 Plugin 重新計算資料模型」，core 的改動比第二版小（第二版為此在 `createPlugin` 與 `createChart` 加的機制全部移除）。

## 4. A. fold

### 4.1 用法

**#6 長條及折線圖（雙軸）**

```ts
// data: [{ month: '2026-01', revenue: 120, growthRate: 0.05 }, ...]
encoding: {
  category: { from: 'month' },
  value: {
    fold: [
      { from: 'revenue', name: '營收' },
      { from: 'growthRate', name: '成長率' }
    ]
  }
},
plugins: [
  new GridPlot({ visibleFilter: d => d.series === '營收', Bar: {}, CategoryAxis: {}, ValueAxis: {} }),
  new GridPlot({ visibleFilter: d => d.series === '成長率', Line: {}, Point: {}, ValueAxis: { opposite: true } }),
  new Legend()
]
```

grid 資料（Plugin 收到的）：

| category | series | value |
|---|---|---|
| 2026-01 | 營收 | 120 |
| 2026-01 | 成長率 | 0.05 |
| 2026-02 | 營收 | 135 |
| 2026-02 | 成長率 | 0.12 |

**股票（#47）**

```ts
encoding: {
  category: { from: 'date', type: 'time' },
  multivariate: [
    { from: 'open', name: 'open' }, { from: 'high', name: 'high' },
    { from: 'low', name: 'low' }, { from: 'close', name: 'close' }
  ],
  value: {
    fold: [
      { from: 'volume', name: '成交量' },
      { from: 'ma20', name: 'MA20' },
      { from: 'ma60', name: 'MA60' }
    ]
  }
},
plugins: [
  new RangePlot({ Candlestick: {} }),                                                      // multivariate，不受 fold 影響
  new GridPlot({ visibleFilter: d => d.series === '成交量', Bar: {} }),
  new GridPlot({ visibleFilter: d => d.series === 'MA20' || d.series === 'MA60', Line: {} }),
  new Legend()
]
```

### 4.2 參數

```ts
export interface EncodingValueFoldItem {
  /** 資料的欄位 */
  from: string
  /** 展開後的 series 名稱 */
  name: string
}

export interface EncodingValue {
  from: string
  sort: 'original' | 'asc' | 'desc'
  aggregate: 'sum' | 'mean' | 'median' | 'min' | 'max' | 'count' | 'none'
  /**
   * 把多個數值欄位展開成 series（寬表格 → 長表格）：
   * - 'none'（預設）：不展開，value 取自 from
   * - 陣列：每一列展開成多筆，series 為各項的 name、value 為各項 from 欄位的值；此時忽略 from
   * 只影響 series、grid 資料；multivariate、graph、tree 資料不受影響
   */
  fold: 'none' | EncodingValueFoldItem[]
}
```

- 預設 `'none'`（依參數規則不使用 `null`），未設定時行為完全不變。
- `name` 必填，同 `encoding.multivariate` 的規則。

### 4.3 展開規則

- 每一列依 `fold` 的順序展開成 N 筆，每筆的 series 為 `name`、value 為該列 `from` 欄位的值（非數字為 `null`）。其他欄位（dataset、category、`name`、`data`）沿用原本的列。
- **series 的順序**：`series.sort: 'original'` 時為 `fold` 的順序；`'alphabetical'` 或指定陣列（以 `name` 指定）照常運作。
- **資料本身也有 series 欄位時**（例如同一張表有多檔股票）：series 名稱為「原本的 series + 空白 + `name`」，例如 `2330 MA20`；排序依資料中出現的順序（股票優先，再依 `fold` 順序）。`series.ignore: true` 或資料沒有 series 欄位時只用 `name`。
- **id**：原始資料有 `id` 時，展開後的 id 為 `${id}-${name}`，避免重複；沒有 `id` 時沿用既有的 id 產生規則（已含 series 名稱）。
- **聚合、排序、補空值**：照常套用，各 series 各自計算。
- **依數值上色（`color.by: 'value'`）**：色階範圍包含所有展開後的數值，不同單位的數值混在一起時沒有意義，文件建議不要搭配使用。
- **時間**：`category.type: 'time'` 照常運作（只影響類別）。

### 4.4 與其他 Plugin 的互動

| 項目 | 行為 |
|---|---|
| 顏色 | 預設 `color.by: 'series'`，每個數值一個顏色（與 multivariate 並存時見第 5 節） |
| Legend | 每個數值一項（讀 `seriesData$`，已展開）；multivariate 那一側的 series 不列入（見 5.5） |
| Tooltip | 顯示 series 名稱（數值的 `name`）與值；同一個 Tooltip 的數值格式是共用的，不同單位的數值（金額、百分比）格式相同，屬既有限制，文件說明 |
| 數值軸 | 每個 GridPlot 依自己顯示中的資料計算；雙軸時第二個 ValueAxis 設 `opposite: true`（`'auto'` 依 datasetIndex 判斷，fold 的資料在同一個 dataset，不會自動置於對側） |
| highlight | `highlightTarget: 'series'`、`'category'` 照常；`'datum'` 時展開後的資料與 K 線（multivariate）的 id 不同，跨 Plugin 不會互相 highlight，股票圖建議用 `'category'` |
| multivariate Plugin | ScatterPlot、RangePlot 不受影響 |

### 4.5 實作

- 新增 `applyValueFold(rawData, encoding)`：`fold` 為 `'none'` 時原樣回傳；否則回傳展開後的原始資料，以及 `series.from`、`value.from` 指向內部欄位的 encoding（一維、二維陣列都處理）。
- `createGridData`、`createSeriesData` 開頭呼叫 `applyValueFold`，其餘計算不變。graph、tree、multivariate 不呼叫。
- 移除第二版 `valueDimension` 的未 commit 變更（`createPlugin`、`valueDimensionContext`、`createChart` 的 `_createModelData`、`Plugin` 型別的 `CommonPluginParams`、相關測試）。

## 5. B. 依名稱上色

### 5.1 問題：兩套 series 撞色

用了 fold 之後，同一張圖有兩套 series：

| | 讀 multivariate 的 Plugin（K 線、ScatterPlot、RangePlot） | 讀 value 的 Plugin（GridPlot 等） |
|---|---|---|
| series 來源 | 原本的 `encoding.series`，不受 fold 影響 | fold 的 `name`，取代原本的 series |

各模型依自己的 series 編號取色，兩邊的第 0 個 series 都取 `data[0]`，例如 K 線與「成交量」同色。沒有 fold 時兩邊的 series 相同，不會有這個問題。

### 5.2 整張圖共用 series 顏色順序（color keys）

顏色改為依 **series 名稱**在「整張圖的 series 顏色順序」中的位置取色：

```ts
// 回傳每個 dataset 的 series 顏色順序（只依原始資料與 encoding 計算，與畫面上有哪些 Plugin 無關，結果固定）
resolveSeriesColorKeys(rawData, encoding): string[][]
// 1. 先放 value 那一側的 series（有 fold 時為展開後的名稱，沒有時為原本的 series），依 series.sort 排序
// 2. 再接上 multivariate 那一側的 series 中還沒出現過的名稱

// 各資料模型取色
color = palette[colorKeys[datasetIndex].indexOf(seriesName) % palette.length]
```

- `seriesIndex` 欄位本身不變，長條並排的位移等版面計算仍使用它；只有決定顏色的位置改了。
- **依 dataset 分開計算**：現在不同 dataset 的 series 編號各自從 0 開始，若整張圖只用一份順序，會改變多 dataset 圖表的顏色，所以維持每個 dataset 各一份。
- `createChart` 由 `rawData$`、`encoding$` 計算一次 color keys，傳給各模型的計算函式；計算函式單獨呼叫（測試）時自行計算。

| 情境 | color keys | 結果 |
|---|---|---|
| 沒有 fold（既有的所有圖表） | 兩側的 series 相同，順序與現在的 series 編號相同 | **顏色與現在完全相同** |
| #6 只用 fold | [營收, 成長率, '']（`''` 來自 multivariate 那一側） | 營收 `data[0]`、成長率 `data[1]`，與一般圖表一樣從第一個顏色開始 |
| 股票（單一股票，沒有 series 欄位） | [成交量, MA20, MA60, ''] | 互不撞色；K 線用漲跌色，實際上不受影響 |
| 股票（有 series 欄位） | [2330 成交量, 2330 MA20, …, 2330, 2454] | 互不撞色 |

- 只有 `color.by: 'series'` 需要這套順序。`'category'` 在 INF-6 已經讓各模型共用同一份類別清單，fold 也不影響類別；`'dataset'`、`'index'`、`'value'` 與 fold 無關。
- graph、tree 不受影響（不讀 fold，也不與 grid 共用 series）。

### 5.3 `encoding.color.assign`：指定名稱的顏色

```ts
export interface EncodingColor {
  by: 'index' | 'series' | 'category' | 'dataset' | 'value'
  // ...（既有的 scale、domain、midpoint、dimension）
  /**
   * 指定名稱的顏色（by 為 'series'、'category'、'dataset' 時有效，名稱依 by 對應 series、類別或 dataset 的名稱）：
   * - 'auto'（預設）：依順序取 theme 的 data 色票
   * - 物件：{ 名稱: 色票索引 | 色碼 }
   *   - 色票索引（number）：theme 的 data 色票中第幾個（0 起算），切換淺色、深色時跟著 theme 換色
   *   - 色碼（string）：固定的顏色，不隨 theme 改變
   *   未列出的名稱依順序取色（見下方規則）
   */
  assign?: 'auto' | Record<string, number | string>
}
```

用法：

```ts
encoding: {
  value: { fold: [{ from: 'volume', name: '成交量' }, { from: 'ma20', name: 'MA20' }, { from: 'ma60', name: 'MA60' }] },
  color: {
    by: 'series',
    assign: { MA20: 2, MA60: '#7F99EF' }
  }
}
```

規則：

- **放在 encoding 而不是 theme**：theme 會跨圖表共用、在淺色與深色之間切換；`營收`、`MA20` 這類名稱只屬於某一張圖的資料。
- **未指定的名稱**依 color keys（或類別、dataset 的順序）取色，**略過已被指定的色票索引**，避免與指定的顏色重複。色碼無法對應到色票位置，不列入略過。
  - 例：順序為 [成交量, MA20, MA60]，`assign: { MA20: 0 }` → MA20 `data[0]`；成交量位置 0、MA60 位置 2，略過 `data[0]` 後分別為 `data[1]`、`data[3]`（位置不因指定而前移，見第 13 節）。
- 色票索引超出色票長度時取餘數（同既有規則）。
- `by` 為 `'index'` 或 `'value'` 時忽略 `assign`；設定了也不報錯，文件說明。
- 資料中不存在的名稱不報錯（資料可能在執行期更新，名稱之後才出現）。
- Legend、Tooltip 的顏色取自資料的 `color`，自動一致。

### 5.4 實作

- `utils/colorUtils.ts`：新增依名稱取色的函式（輸入名稱、順序清單、`assign`、theme），`getColorByFrom` 保留給 `'index'` 使用，並改為呼叫新函式（不刪除既有的匯出函式）。
- `createGridData`、`createSeriesData`、`createMultivariateData`：`color.by` 為 `'series'` 時以 color keys 取色；`'category'`、`'dataset'` 依類別、dataset 的順序並套用 `assign`。
- `createGraphData`、`createTreeData`：`'category'`、`'dataset'` 等同樣套用 `assign`（名稱依各模型既有的對應），不使用 color keys。
- validator：`assign` 為 `'auto'` 或物件，值為非負整數或字串。

### 5.5 Legend

- Legend 本次不改：仍讀 `seriesData$`，列出 value 那一側的 series；顏色已經不會撞。
- multivariate 那一側的 series 不列入（例如股票圖的 Legend 不會有 K 線）。要把多個 Plugin 的項目列在同一個 Legend，或放多個 Legend 並自動避開彼此的位置，列為後續擴充（第 10 節）。

## 6. C. 預設色票擴充為 20 色

### 6.1 新增的色票

既有的 10 色不變（避免改變現有圖表），在後面新增 10 色。預覽見 [INF-7-palette.svg](INF-7-palette.svg)。

| # | 淺色 | 深色 | 色系 |
|---|---|---|---|
| 11 | `#28744A` | `#239E60` | 深綠 |
| 12 | `#7F99EF` | `#7E74E1` | 長春花藍 |
| 13 | `#834D7E` | `#C25AA5` | 梅紫 |
| 14 | `#9C470D` | `#CF6305` | 鏽橙 |
| 15 | `#B79C51` | `#C1B508` | 卡其 |
| 16 | `#5957AA` | `#A588F7` | 靛藍 |
| 17 | `#4999C3` | `#1892C1` | 天藍 |
| 18 | `#239382` | `#79A394` | 青綠 |
| 19 | `#888500` | `#8FA348` | 橄欖 |
| 20 | `#C68E85` | `#BE8171` | 玫瑰褐 |

### 6.2 選色方式與檢查結果

- 以 OKLab 色差（ΔE × 100）逐一挑選與既有色票、已選色票差異最大的顏色；同時加入綠色盲（deuteranopia，Machado 2009 模擬矩陣）模擬後的色差作為條件。亮度限制在與既有色票相近的範圍，避免風格不一致；深色版以淺色版的色相為基準重新挑選。
- 結果（以 scratchpad 的檢查腳本計算）：

| | 新色與其他所有顏色的最小色差 | 既有 10 色彼此的最小色差（參考） | 與背景的對比 |
|---|---|---|---|
| 淺色 | 8.7 | 8.4 | 2.66 ~ 6.32（白底） |
| 深色 | 8.0 | 9.3 | 5.30 ~ 9.88（黑底） |

- 新色彼此、與既有色票的區分程度和既有 10 色相當。
- **限制**：
  - 20 色無法保證色覺障礙者都能區分（綠色盲模擬下最小色差約 5）。series 很多時建議搭配 `assign`、標籤或分面，文件說明。
  - 淺色有 4 個新色與白底的對比低於 3:1（WCAG 2.x 對圖形物件的建議值）。既有色票也有類似情況（黃色 `#EDC948` 約 1.6:1），屬整體色票的既有問題，不在本次處理。
- 超過 20 個 series 時仍循環使用（同既有規則）。

### 6.3 影響

- 只影響超過 10 個 series（或類別、dataset）的圖表：第 11 個以後原本會循環回到第 1 色，改為新的顏色。屬預設行為的改變，在 CHANGELOG 註明。
- 使用自訂 theme 的使用者不受影響。

## 7. 相容性

| 變更 | 影響 |
|---|---|
| `value.fold`（預設 `'none'`） | 新增欄位，既有圖表不受影響 |
| 依名稱共用色階 | 沒有 fold 時順序與現在相同，顏色不變 |
| `color.assign`（預設 `'auto'`） | 新增欄位，既有圖表不受影響 |
| 色票 20 色 | 超過 10 個 series 的圖表，第 11 個以後的顏色改變（CHANGELOG 註明） |

## 8. 需要修改的地方

| 套件 | 檔案 | 內容 |
|---|---|---|
| core | `types/Encoding.ts`、`chart/defaults.ts` | `EncodingValue.fold`、`EncodingColor.assign`、預設值；預設 theme 的 `data` 色票擴充 |
| core | `utils/encodingUtils.ts` | `applyValueFold`、`resolveSeriesColorKeys` |
| core | `utils/colorUtils.ts` | 依名稱取色（含 `assign`） |
| core | `chart/create*Data.ts`、`chart/createChart.ts` | 套用 fold、color keys、`assign`；validator |
| core | 移除 `valueDimension` | `createPlugin.ts`、`plugin/valueDimensionContext.ts`、`types/Plugin.ts`、`types/ChartContext.ts`、`defineSVGPlugin.ts`、`defineCanvasPlugin.ts`、相關測試 |
| docs | `docs/zh`、`docs/en`：`api/encoding.mdx`、`api/theme.mdx`（色票）、`data-formats/`（寬表格的說明）、`plugins/grid-plot.mdx`（雙軸範例）、`plugins/tooltip.mdx`、`plugins/legend.mdx` | 用法與限制 |
| demo、site | 新增「寬表格雙軸圖」範例（fold + `assign`）；#6 維持不變；新增視覺回歸案例 | |
| 測試 | 單元測試：fold 展開（一維、二維、有／無 series 欄位、有／無 id、非數字值、聚合、series 排序、`'none'`）；color keys（無 fold 時與現在相同、fold、fold + multivariate、多 dataset）；`assign`（索引、色碼、略過已指定的索引、不存在的名稱、`by` 為 category/dataset）；validator。視覺回歸：雙軸長條＋折線；既有案例的基準圖不應改變 | |
| CHANGELOG | `[Unreleased]` | Added：fold、`assign`；Changed：預設色票 20 色（第 11 個以後的顏色改變） |

## 9. 待確認的決定

| # | 問題 | 建議 |
|---|---|---|
| 1 | 多數值的方案 | `encoding.value.fold: 'none' \| { from, name }[]`，預設 `'none'` |
| 2 | fold 的影響範圍 | 只有 series、grid 資料；multivariate、graph、tree 不受影響 |
| 3 | 資料本身也有 series 欄位 | 組合成「原本的 series + 空白 + name」（如 `2330 MA20`）；分隔字元先固定為空白 |
| 4 | series 的取色 | 依名稱在整張圖的 color keys 中的位置取色（每個 dataset 各一份）；value 那一側優先，multivariate 那一側接在後面 |
| 5 | `assign` 的位置與值 | `encoding.color.assign: 'auto' \| Record<名稱, 色票索引 \| 色碼>`；`by` 為 series、category、dataset 時有效 |
| 6 | 未指定名稱的取色 | 依順序取色並略過已被指定的色票索引 |
| 7 | 預設色票 | 既有 10 色不變，新增 6.1 的 10 色（淺色、深色各一組） |
| 8 | site 範例 | #6 維持不變；新增「寬表格雙軸圖」範例展示 fold 與 `assign` |
| 9 | `valueDimension` | 移除（未 commit，不影響使用者） |

## 10. 預計工作量

fold 0.5 天、依名稱上色與 `assign` 1 天、色票 0.25 天、移除 `valueDimension` 0.25 天、文件與範例 0.5 天、測試 0.5 天。

## 11. 排程

不阻擋 Wave 1（新增 encoding 欄位，既有圖表除超過 10 個 series 的顏色外不受影響）。建議在 INF-9 之前完成：INF-9 的驗證案例 #47 需要成交量、均線從同一份寬表格取值。

## 12. 後續可擴充（本次不做）

- Legend 合併多個 Plugin 的項目（例如股票圖同時列出 K 線、成交量、均線），或放多個 Legend 並以 shared 資訊自動避開彼此的位置。
- 「原本的 series + name」的分隔字元或組合方式可設定。
- 各 series 的數值格式（Tooltip 依 series 使用不同格式）。
- 衍生資料（移動平均等由函式庫計算，而不是資料中已有的 `ma20` 欄位）。
- ScatterPlot 以維度參數選用 X、Y、大小，與 RangePlot 的維度參數一致。

## 13. 實作紀錄

- **已移除第二版 `valueDimension`** 的所有未 commit 變更（`createPlugin`、`valueDimensionContext`、`createChart` 的 `_createModelData`、`CommonPluginParams`、測試）。
- **fold**：`applyValueFold`（`utils/encodingUtils.ts`）在 `createGridData`、`createSeriesData` 開頭套用；以內部欄位 `__orbchartsFoldSeries__`、`__orbchartsFoldValue__` 承接展開後的 series 與 value，Plugin 收到的資料不含這兩個欄位以外的變化（資料的 `data` 仍為原始資料的 `data`）。
- **color keys**：`resolveSeriesColorKeys` 以 dataset 名稱為 key（`Map<string, string[]>`），避免依 dataset 索引對應時各模型的 dataset 順序不同的風險；`createChart` 只在 `color.by` 為 `'series'` 時計算並傳給 series、grid、multivariate 的計算函式。
- **取色**：新增 `getDatumColor`、`resolveNamedColor`（`utils/colorUtils.ts`），各資料模型改用 `getDatumColor`；`getColorByFrom` 保留不變（`'index'`、`'value'` 仍由它處理）。graph、tree 也套用 `assign`（依 series、類別、dataset 名稱），但不使用 color keys。
- **未指定名稱的位置**：未指定的名稱依原本的位置（series 為 color keys 中的位置、類別為 `categoryIndex`、dataset 為 `datasetIndex`）在「略過已指定索引後的色票」中取色；位置不因前面有名稱被指定而前移。這樣 series、類別、dataset 的規則一致，且只依名稱本身的位置，不會因 `assign` 增減而讓其他名稱的顏色連鎖改變。
- **`updateEncoding` 與 `assign`**：`deepOverwrite` 會略過原本不存在的 key，以名稱為 key 的 `assign` 因此改為整個取代（文件已註明）。
- **Legend**：未修改，列出 value 那一側（`seriesData$`）的 series。
- **範例與測試**：site 新增「寬表格雙軸圖（fold）」範例（`grid-plot-fold-dual-axis`，含 `assign`），#6 維持不變；視覺回歸新增 `grid-fold-dual-axis`（svg、canvas）、`fold-with-multivariate`（canvas）；core 新增 `valueFold.test.ts`。
- **順帶修正的既有問題**（fold 搭配 `visibleFilter` 隱藏整個 series 時浮現）：GridPlot 的 `Bar`、`TriangleBar`（svg、canvas）並排位置改依顯示中的 series（`getVisibleSeriesLabels`），長條置中；svg 版 `Point` 在 series 全部隱藏時不再拋出錯誤。
- **已知限制（屬 INF-9）**：視覺回歸 `fold-with-multivariate` 中 RangePlot 與 GridPlot 的類別軸、數值軸各自計算，兩者的類別位置略有偏移；跨 Plugin 共用軸與版面在 INF-9 處理，屆時更新此基準圖。

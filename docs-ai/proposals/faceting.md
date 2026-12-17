# 分面與資料欄位的職責

**分面整合方向已定案，尚未實作。** 本次範圍限於同一份 dataset 內的分面。保留 `datasetIndex` 的現有語意，暫不增加 `encoding.facet`。下文分別列出現行 API、預計改動與待決問題。

## 已定案的方向

分面讓讀者在多個面板中比較相同類型的圖。以四個地區的每月營收為例，當地區已經是系列，就能沿用原有的資料與 Encoding，在合併顯示和每區一張圖之間切換。

| 設定 | 職責 |
|---|---|
| `datasetIndex` | 選擇繪圖 Plugin 讀取的單一資料集，預設為 `0`。不同 Plugin 可各自選取資料，例如長條顯示營收，折線顯示成長率。 |
| `separateBy` | 決定如何在所選資料集內分面。預設 `'none'` 合併顯示，`'series'` 依系列分面。其他選項依資料模型與圖表語意提供。 |
| `container` | 控制面板的列數、欄數和間距。改變排版不改變資料分組。 |
| `PanelLabel` | 顯示每個面板的名稱，可獨立開關。面板名稱與圖軸標題分別說明分組和尺度。 |

常用的分面、排列和標題設定都應能在遊樂場透過可序列化的參數完成。下例是 **GridPlot 的目標設定**，其中 `separateBy` 與 `PanelLabel` 尚未導入。

```json
{
  "datasetIndex": 0,
  "separateBy": "series",
  "container": { "columns": 2, "rows": 2 },
  "PanelLabel": {},
  "CategoryAxis": {},
  "ValueAxis": {},
  "Bar": {}
}
```

## 各 Plugin 的範圍

| Plugin | 現行功能 | 整合方向 |
|---|---|---|
| [GridPlot](../../docs/zh/plugins/grid-plot.mdx) | `separateSeries`、`container` | 先支援 `'none'`、`'series'`。維持原本的系列色、類別尺度與分面時的堆疊行為。 |
| [ScatterPlot](../../docs/zh/plugins/scatter-plot.mdx) | `separateSeries`、`container` | 先對齊系列分面，再評估 `'category'`、`'name'`。多維觀測值保留逐筆欄位，需核對連線、播放及 Hexbin 分箱的面板歸屬。 |
| [PartitionPlot](../../docs/zh/plugins/partition-plot.mdx) | `separateBy` 已支援 `'none'`、`'series'`、`'category'`、`'name'`，已有 `container` 和 `PanelLabel` | 作為參照，整合共用行為並保留既有選項與轉場。 |
| [RangePlot](../../docs/zh/plugins/range-plot.mdx)、[PolarPlot](../../docs/zh/plugins/polar-plot.mdx) | 目前沒有系列分面開關 | 待評估。區間圖可按城市比較溫度，雷達圖可分開顯示重疊的系列。先驗證共用尺度與標籤留白。 |

GridPlot 的 `category` 已決定類別軸。依類別分面會使每張折線圖只剩一個類別，自動交換系列與類別又會改變時間軸、顏色和圖例的含義。另依 [grid 資料建立流程](../../packages/@orbcharts/core/src/chart/createGridData.ts)，啟用數值聚合時，同一 dataset、series、category 下的多筆資料可能只保留第一筆的名稱。基於這些限制，GridPlot 暫不照搬 PartitionPlot 的全部選項。

其他 Plugin 先保留現有結構。例如 DistributionPlot 已按系列分列並共用數值軸，RankPlot 與 RacingPlot 需要保留系列間的比較，網路與流量圖還需處理跨面板的連線。

## 相容性與實作前待決事項

- **舊參數。** GridPlot 與 ScatterPlot 保留 `separateSeries` 並標記為不建議使用。`true` 對應 `'series'`，`false` 對應 `'none'`。PartitionPlot 仍需支援舊版同時啟用 `separateSeries` 與 `separateName` 的組合。
- **衝突處理。** [PartitionPlot 現行解析](../../packages/@orbcharts/plugin-basic/src/plugins/PartitionPlot/contextObservables.ts) 在 `separateBy: 'none'` 時仍會讀取舊開關，因此舊設定可能阻止使用者切回合併顯示。建議明確設定的新參數優先，包含 `'none'`。這會改變部分混用新舊參數的結果。實作前須確認建構、更新、讀回與還原規則，以及 Plugin 層級是否需要追蹤參數來源。現有 `getExplicitLayerParams` 僅適用 Layer。
- **共用邏輯。** 優先沿用容器排列與[圖軸留白試排](../design/axes.md)流程。核對哪些分組、面板識別與標題量測可共用。GridPlot、ScatterPlot 目前按系列配置容器，其他分組方式需允許一個面板保留多個系列。
- **比較與互動。** 建議可比較的面板預設共用尺度、維持原有顏色。實作前確認圖例隱藏系列時是否保留空位，以及面板數量變化時的排序。驗收時檢查切換分面、縮放、提示框、反白、首幀與轉場，並比對 SVG、Canvas 和遊樂場的參數讀回。

## 暫緩採用獨立的 facet 維度

當地區、產品與月份是三個獨立維度時，希望每個地區各有一張圖，每張圖仍按產品分系列、按月份繪製。若同時疊加營收與成長率，兩個 Plugin 還要能選擇不同 dataset，並將同一地區放在相同位置。

候選資料關係如下，實際儲存結構尚未決定。

```text
dataset（指標）
 └─ facet（地區）
     └─ series（產品）
         └─ category（月份）
             └─ value（數值）
```

候選 API 在 Encoding 增加 `facet`，繪圖 Plugin 再以 `separateBy: 'facet'` 啟用。以下設定尚未支援。

```json
{
  "dataset": { "from": "指標" },
  "facet": { "from": "地區" },
  "series": { "from": "產品" },
  "category": { "from": "月份" },
  "value": { "from": "數值" }
}
```

這能保留原有欄位的含義，但會影響 core 的資料處理與自訂 Plugin 相容性。重啟討論前，先用同一份資料驗證以下問題。

1. 設定 `encoding.facet` 後，若 Plugin 使用 `separateBy: 'none'`，不同地區的同名系列與月份要重新聚合、分開顯示，還是疊加？分面前後的缺值如何補齊？
2. 哪些資料模型需要支援？可否在建立模型前先分組，另提供各面板的資料流，保留既有 `ModelData` 結構與自訂 Plugin 的輸入？
3. 不同 dataset 缺少部分地區時，如何依地區鍵對齊面板、尺度與縮放？圖例、提示框、反白和事件如何辨識同名資料？

## 其他未採用的方式

| 方式 | 取捨 |
|---|---|
| 以 `name` 代替獨立的分面欄位 | 會占用項目名稱，聚合後也可能遺失分組。仍可在保留逐筆名稱的模型中依名稱分面。 |
| 擴充 `datasetIndex` 並提供 `separateBy: 'dataset'` | 多選搭配 `'none'` 或 `'series'` 時，跨資料集的合併與同名系列處理缺乏清楚定義。 |
| 新增 `datasetIndices` | 切換分面模式會改變哪個資料來源參數生效，遊樂場難以從設定判斷目前選取的資料。 |
| 由 `Facet` 透過函式建立多個 Plugin | 能保留每個 Plugin 只讀一份資料，但需要撰寫建立實例的程式邏輯，難以完全透過遊樂場參數操作。 |
| 多選 `datasetIndex` 就自動分面 | 資料來源的選擇同時決定面板數量，無法獨立表達按指標選資料、按地區分面。 |

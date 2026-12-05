# INF-9 跨 Plugin 共用類別軸：縮放、輔助線、對齊與面板排列（`categoryLink`）提案

> 狀態：**已實作**（依第 7 節的建議；實作時的調整見第 11 節）。
> 相關：[chart-roadmap.md](../chart-roadmap.md) 第三、八、九節（#47、股票 module）、[INF-6](INF-6-category-multivariate.md)、[INF-7](INF-7-value-fold.md)、任務 T-RANGE-1

## 1. 問題

多個 Plugin 畫在同一張圖、共用同一條類別（時間）軸時，需要：

| 需求 | 範例 |
|---|---|
| **縮放同步**：在任一面板縮放，所有面板一起縮放 | #47 K 線 + 成交量、股票 module 的價格／成交量／指標多面板、儀表板中上下排列的折線與長條 |
| **輔助線同步**：滑鼠在任一面板，所有面板在同一個類別顯示垂直輔助線 | 同上 |
| **繪圖區左右對齊**：不同 Plugin 的類別位置對齊 | 同上；INF-7 的視覺回歸 `fold-with-multivariate` 目前有偏移 |
| **不等高的面板排列**：價格佔上方 70%、成交量佔下方 30% | #47、股票 module |
| **可以不同步**：同一張圖中彼此無關的兩個圖（例如左右並排的兩個 GridPlot） | 儀表板 |

roadmap 中的「選取、刷選、下鑽」不在本次範圍（見第 10 節）。

## 2. 現況

以 demo 的暫時案例實測（RangePlot 上方面板 + GridPlot 長條下方面板，以 `styles.padding` 分成上下兩塊，只有 RangePlot 有 CategoryZoom），並閱讀程式：

| 項目 | 現況 | 問題 |
|---|---|---|
| 縮放 | CategoryZoom 發出 `event$` 的 `'zoom'` 事件（`data.scaleDomain` 為類別索引範圍）；GridPlot、CategoricalPlot、RankedPlot、RangePlot、ScatterPlot **收到任何 Plugin 的 `'zoom'` 事件都套用**。實測上下兩個面板一起縮放 | ① 無法不同步；② ScatterPlot 會把類別軸的縮放（類別索引）套到自己的 X 軸（依程式判斷，未實測）；③ 縮放狀態只存在事件中，之後才加入或重新開啟的 Plugin 不知道目前的縮放，會顯示全範圍；④ 五個 Plugin 的 `event$.subscribe` 沒有在 cleanup 解除訂閱 |
| 縮放手勢 | CategoryZoom 把 `d3.zoom` 掛在整張圖共用的根 svg 上 | 多個 Plugin 都有 CategoryZoom 時，同一個元素上的 `d3.zoom` 互相覆蓋（事件命名空間與 `__zoom` 狀態共用），只有最後一個有效（依程式判斷）；也無法讓兩組不相關的圖各自縮放 |
| 輔助線 | 每個 Plugin 的 CategoryGuide 都在 document 監聽滑鼠，只要滑鼠在整張圖上就依自己的比例尺換算類別。實測上下兩個面板都顯示輔助線 | ① 無法不同步；② 兩個面板的繪圖區左右留白不同，輔助線位置略為錯開；③ 沒有類別軸的面板（上方 RangePlot）仍在類別軸位置顯示標籤，蓋到下方面板 |
| 對齊 | `createAutoPadding`：同名 Plugin（例如兩個 GridPlot）的軸留白取各邊最大值，繪圖區對齊 | 不同名的 Plugin（RangePlot 與 GridPlot）不對齊，數值軸寬度不同（`120` 與 `1,500`），類別位置越往右偏差越大 |
| 面板排列 | 以各 Plugin 的 `styles.padding`（像素）切出區域 | 只能用固定像素，圖表尺寸改變時比例不變 |

其他觀察（與本提案無關，另行確認）：實測中 GridPlot 時間類別的 CategoryAxis（`ticks` 預設 `'all'`、`tickTextRotate` 預設 `'auto'`）在 30 個類別時刻度文字重疊、沒有旋轉。

## 3. 方案比較

| 方案 | 做法 | 評估 |
|---|---|---|
| A. 維持隱性同步，只修 bug | 修正 ScatterPlot、訂閱洩漏；對齊改為所有類別軸 Plugin 一起對齊 | 不建議：無法不同步；縮放狀態仍無法給之後加入的 Plugin；多組縮放手勢仍衝突 |
| B. core 新增圖表層的互動狀態 | core 提供 `context.interaction$` 與 `chart.updateInteraction()` 等，Plugin 讀寫縮放、滑鼠位置 | 可行，也能支援之後的選取、刷選，以及從外部程式設定縮放；但 core 變更門檻高，目前只有類別軸 Plugin 需要，選取、刷選的需求還不明確 |
| **C. plugin-basic 以 `categoryLink` + `shared` 實作** | 類別軸 Plugin 新增參數 `categoryLink`（同步群組），透過既有的 `updateShared` 公開繪圖區與縮放狀態，同群組的 Plugin 依此同步 | **採用**：不改 core；`shared` 原本就是為「同一張圖的 Plugin 互相取得資訊」設計（任務書 INF-9：「可基於 `shared`」）；之後若選取、刷選需要圖表層 API，再評估 B |

## 4. 設計

### 4.1 用法（#47）

```ts
const chart = new OrbCharts(el, {
  data,   // [{ date, open, high, low, close, volume }, ...]
  encoding: {
    category: { from: 'date', type: 'time' },
    multivariate: [ /* open, high, low, close */ ],
    value: { fold: [{ from: 'volume', name: '成交量' }] }
  },
  plugins: [
    // 上方 70%：K 線
    new RangePlot({
      styles: { padding: { top: 20, right: 60, bottom: '32%', left: 20 } },
      Candlestick: {}, ValueAxis: {}, CategoryGuide: {}, CategoryZoom: {}
    }),
    // 下方 30%：成交量
    new GridPlot({
      styles: { padding: { top: '70%', right: 60, bottom: 30, left: 20 } },
      Bar: {}, CategoryAxis: {}, ValueAxis: {}, CategoryGuide: {}
    })
  ]
})
// categoryLink 預設 'auto'：兩者同一組，縮放、輔助線同步，繪圖區左右對齊
```

不同步的兩組：

```ts
new GridPlot({ categoryLink: 'sales', ... })
new GridPlot({ categoryLink: 'traffic', ... })   // 或 'none'
```

### 4.2 參數 `categoryLink`

```ts
/**
 * 與哪些 Plugin 共用類別軸（縮放、輔助線、繪圖區對齊）：
 * - 'auto'（預設）：與同一張圖中其他 'auto' 的類別軸 Plugin 同一組
 * - 'none'：不與其他 Plugin 同步
 * - string：自訂群組名稱，相同名稱的 Plugin 同一組
 */
categoryLink: 'auto' | 'none' | string
```

- 加在有類別軸的 Plugin：GridPlot、CategoricalPlot、RankedPlot、RangePlot（同名參數、同型別、同預設值）。
- 同一組的 Plugin 應有相同的類別（同一份資料、同一個 dataset，或類別相同的不同 dataset）；縮放範圍以類別索引同步（INF-6 起各資料模型共用類別順序）。文件說明。
- 群組名稱剛好是 `'auto'`、`'none'` 時視為上述保留值（文件說明）。

### 4.3 透過 `shared` 公開的資訊

```ts
interface CategoryLinkShared {
  /** 解析後的群組名稱（'none' 時為 null） */
  categoryLink: string | null
  /** 繪圖區（扣除留白後）在圖表中的位置，用於判斷滑鼠在哪個面板上 */
  plotArea: { x: number, y: number, width: number, height: number }
  /** 由此 Plugin 的縮放手勢產生的縮放狀態；version 越大越新 */
  categoryZoom?: { scaleDomain: [number, number], version: number }
}
```

- 只公開低頻變動的資料（群組、繪圖區、縮放結果）；滑鼠移動等高頻資料不經過 `plugins$`。
- `plotArea` 取決於留白（會讀其他 Plugin 公開的 `requiredPadding`），但沒有 Plugin 會用 `plotArea` 計算留白，不會互相觸發。

### 4.4 縮放

- **狀態**：同組中 `categoryZoom.version` 最大者為目前的縮放範圍；每個 Plugin 依此設定自己的類別軸範圍。之後加入或重新顯示的 Plugin 讀到同組的狀態，立即與其他面板一致。產生縮放的 Plugin 被移除時，其餘面板回到全範圍（文件說明）。
- **手勢**：整張圖的根 svg 只掛一個 `d3.zoom`（plugin-basic 內部的分派工具，以根 svg 為 key 共用），依滑鼠位置找出所在面板的群組，再交給該群組中有 CategoryZoom 的 Plugin 處理。因此：
  - 在**同組的任一面板**（包含沒有 CategoryZoom 的成交量面板）滾輪或拖曳都能縮放；
  - 不同組各自縮放、互不影響；
  - 同組沒有任何 CategoryZoom 時不能縮放（同現在）。
- **事件**：仍發出 `'zoom'` 事件（`data` 新增 `categoryLink`），讓使用者監聽；Plugin 之間改以 `shared` 同步，不再監聽其他 Plugin 的 `'zoom'` 事件。
- `'none'` 的 Plugin：只有滑鼠在自己的繪圖區時才縮放，只套用自己的縮放。

### 4.5 輔助線

- 滑鼠在**同組任一 Plugin 的繪圖區**內時，同組所有 CategoryGuide 依滑鼠的水平位置顯示輔助線（繪圖區已左右對齊，位置一致）；滑鼠在其他區域時不顯示。`'none'` 只在自己的繪圖區顯示。
- **標籤**：CategoryGuide 的 `labelVisible` 改為 `boolean | 'auto'`，預設 `'auto'`：同一個 Plugin 有顯示 CategoryAxis 時才顯示標籤（避免沒有類別軸的面板把標籤畫到其他面板上）。見待確認 #4。
- 水平十字線與數值標籤（股票圖常見）不在本次範圍，由 T-RANGE-1 或股票 module 以 Layer 參數實作，可沿用本機制得知滑鼠所在的面板。

### 4.6 繪圖區對齊

- `createAutoPadding` 的對齊對象由「同名 Plugin」擴充為「同名 Plugin，或同一個 `categoryLink` 群組的 Plugin」：取各邊需要的留白最大值。
- 上下排列的面板中，使用者設定的上下留白（面板位置）通常大於軸的需求，上下方向不受影響；左右留白取最大值後，各面板的類別位置一致。

### 4.7 面板排列：留白支援百分比

```ts
export interface Padding {
  top: number | `${number}%`
  right: number | `${number}%`
  bottom: number | `${number}%`
  left: number | `${number}%`
}
```

- 百分比相對於圖表的高（上下）或寬（左右），圖表尺寸改變時依比例調整。
- 所有 Plugin 的 `styles.padding` 都支援（儀表板中也可把圓餅圖放在右側 30%）。
- 解析後與軸的需求一起計算（`max(使用者設定, 邊緣被佔用的空間 + 軸的需求)`，同現在），`Layout` 仍為像素數值。
- 面板之間的間隔以百分比的差表示（例如上方 `bottom: '32%'`、下方 `top: '70%'`，間隔 2%）。

## 5. 與既有行為的差異

| 項目 | 現在 | 之後（預設 `'auto'`） | 影響 |
|---|---|---|---|
| 類別軸 Plugin 的縮放同步 | 全部同步 | 全部同步（同一組） | 不變 |
| ScatterPlot 套用類別軸的縮放 | 會（bug） | 不會（X 軸縮放只由自己的 XZoom 產生） | 修正 |
| 輔助線 | 滑鼠在整張圖任何位置都顯示 | 滑鼠在同組的繪圖區內才顯示 | 滑鼠在 Legend 或留白上時不再顯示 |
| 輔助線標籤 | 永遠顯示 | 有 CategoryAxis 時才顯示（`'auto'`） | 沒有 CategoryAxis 的 Plugin 不再顯示標籤；需要時設 `labelVisible: true` |
| 不同名類別軸 Plugin 的留白 | 不對齊 | 對齊 | 同一張圖混用 GridPlot、CategoricalPlot、RankedPlot、RangePlot 時，繪圖區可能變窄 |
| 多個 CategoryZoom | 只有最後一個有效 | 依滑鼠所在的面板分派 | 修正 |

以上屬預設行為改變，在 CHANGELOG 註明。

## 6. 需要修改的地方

| 套件 | 檔案 | 內容 |
|---|---|---|
| plugin-basic | `utils/categoryLink.ts`（新增） | 群組解析、讀取同組的 `shared`、縮放狀態（最大 version）、滑鼠是否在同組繪圖區 |
| plugin-basic | `utils/zoomDispatcher.ts`（新增） | 根 svg 共用的 `d3.zoom` 與依面板分派 |
| plugin-basic | `baseLayers/BaseCategoryZoom.ts`、各 Plugin 的 CategoryZoom | 改用分派工具；縮放結果寫入 `shared` |
| plugin-basic | `baseLayers/BaseCategoryGuide.ts`、各 Plugin 的 CategoryGuide、`utils/gridObservables.ts` 等 | 依同組繪圖區決定是否顯示；`labelVisible: 'auto'` |
| plugin-basic | `utils/autoPadding.ts` | 對齊對象加入同組 Plugin |
| plugin-basic | `utils/observables.ts`（`layoutObservable`）、`types/PluginParams.ts`、`utils/requiredPadding.ts` | 百分比留白 |
| plugin-basic | GridPlot、CategoricalPlot、RankedPlot、RangePlot 的 `types.ts`、`defaults.ts`、validator、Plugin 主檔 | `categoryLink` 參數；改由 `shared` 取得縮放狀態；`event$` 訂閱改為 `takeUntil` |
| plugin-basic | ScatterPlot | 只套用自己 XZoom 的縮放；訂閱改為 `takeUntil` |
| docs | `docs/zh`、`docs/en`：`api/plugin-api.mdx`（百分比留白）、四個類別軸 Plugin 的文件（`categoryLink`、CategoryGuide `labelVisible`）、新增「多面板」說明（可放在 GridPlot 或 plugin-api） | |
| demo、site | 新增 #47 型的兩面板範例（RangePlot 浮動長條 + GridPlot 長條，K 線完成後替換）；視覺回歸新增兩面板案例（縮放前）；更新 INF-7 的 `fold-with-multivariate` 基準圖（對齊後） | |
| 測試 | 單元測試：群組解析、縮放狀態選擇（version、群組、`'none'`）、百分比留白解析、同組繪圖區判斷；瀏覽器實測：縮放同步、在無 CategoryZoom 的面板縮放、兩組各自縮放、後加入的 Plugin 取得縮放、輔助線同步與標籤 | |
| CHANGELOG | `[Unreleased]` | Added：`categoryLink`、百分比留白；Changed：第 5 節的預設行為；Fixed：ScatterPlot 套用類別縮放、多個 CategoryZoom 衝突、訂閱未解除 |

core 不需修改。

## 7. 待確認的決定

| # | 問題 | 建議 |
|---|---|---|
| 1 | 方案 | C：plugin-basic 以 `categoryLink` + `shared` 實作，不改 core |
| 2 | 參數名稱與值 | `categoryLink: 'auto' \| 'none' \| string`，預設 `'auto'`（維持現在全部同步的行為） |
| 3 | 同步範圍 | 縮放、輔助線、繪圖區對齊三者一起由 `categoryLink` 控制（不拆成三個參數） |
| 4 | 輔助線標籤 | CategoryGuide `labelVisible: boolean \| 'auto'`，預設 `'auto'`（有 CategoryAxis 時才顯示） |
| 5 | 面板排列 | `styles.padding` 支援百分比字串（`'30%'`），所有 Plugin 適用；不另外新增面板參數 |
| 6 | 縮放手勢 | 根 svg 共用一個 `d3.zoom`，依滑鼠所在面板分派；同組任一面板都能縮放 |
| 7 | 順帶修正 | ScatterPlot 套用類別縮放、多個 CategoryZoom 衝突、`event$` 訂閱未解除 |

## 8. 預計工作量

縮放（狀態、分派、各 Plugin）1.5 天、輔助線 0.5 天、對齊與百分比留白 0.5 天、文件與範例 0.5 天、測試與瀏覽器實測 0.5 天。

## 9. 排程

Wave 0 的最後一項。T-RANGE-1（#47）依賴本項；其他 Wave 1 任務不受影響，可在本項進行時開始分派。

## 10. 後續可擴充（本次不做）

- 水平十字線與數值軸上的數值標籤（股票圖）：T-RANGE-1 或股票 module。
- 從外部程式設定或重設縮放（例如 `plugin.updateParams({ categoryScale: { scaleDomain } })` 與目前的縮放狀態整合，或圖表層 API）；若選取、刷選、下鑽也需要圖表層的狀態，再評估方案 B。
- ScatterPlot 等 X 軸縮放的同步（`xLink`）。
- 連續時間軸（INF-4 第二階段）的縮放以時間而非類別索引同步。

## 11. 實作紀錄

- **shared 的欄位**：`CategoryLinkShared` 另含 `categoryLinkId`（每個 controller 的識別字），用來在 `plugins$` 中找到自己，以取得自己的 `shownLayers`（判斷是否顯示 CategoryAxis，供 `labelVisible: 'auto'`）。
- **縮放狀態**：同組的縮放來自三個來源，取 version 最大者：自己的手勢、同組的 `'zoom'` 事件（縮放過程即時同步）、同組的 `shared.categoryZoom`（寫入時 debounce 100ms，供之後加入的 Plugin）。`'none'` 只使用自己的手勢。
- **縮放手勢**：`utils/zoomDispatcher.ts` 以根 svg 為 key 共用一個 `d3.zoom`，在 `filter` 中依滑鼠位置選擇目標並換上該目標的 `__zoom`。CategoricalPlot、RankedPlot、RangePlot 原本各自複製一份縮放程式，改為共用 `BaseCategoryZoom`。ScatterPlot 的 XZoom 也改用分派（以自己的繪圖區為範圍），避免與 CategoryZoom 互相覆蓋。
- **縮放中心的修正**：瀏覽器實測右側面板（左側留白 52%）縮放時跳到資料尾端，原因是縮放手勢的座標相對於根 svg、比例尺的範圍卻從 0 開始（原本就有，左側留白小時不明顯）。比例尺的範圍改為平移到繪圖區的位置，CategoryZoom 與 XZoom 都改為以滑鼠位置為中心。
- **輔助線**：滑鼠位置一律在 document 的 capture 階段監聽（RangePlot、CategoricalPlot 原本在根 svg 監聽，滑鼠在其他 Plugin 的圖形上時可能收不到）；`categoryGuideLinkObservables` 統一處理顯示條件、清除與 `labelVisible: 'auto'`。
- **百分比留白**：`PaddingParam`（參數）與 `Padding`（像素）分開；`createAutoPadding` 新增 `size$`，`layoutObservable` 也接受百分比。有檢查 `styles.padding` 的 7 個 Plugin 改用共用的 `PADDING_VALIDATOR_RULES`。
- **已知限制**：NetworkPlot 的縮放（ForceDirected 等）仍直接在根 svg 掛 `d3.zoom`，與類別軸 Plugin 放在同一張圖時會互相覆蓋；目前沒有這種組合的範例，之後需要時改用分派工具。
- **驗證**：單元測試 `categoryLink.test.ts`（群組解析、縮放狀態、百分比留白、兩個以上 controller 的同步與之後加入）；視覺回歸新增 `linked-panels`，`fold-with-multivariate` 基準圖更新為對齊後的畫面；瀏覽器實測：兩面板輔助線位置一致、標籤只在有類別軸的面板、繪圖區外不顯示、在沒有 CategoryZoom 的面板縮放、兩組左右並排各自縮放、縮放以滑鼠為中心、單一 GridPlot 的縮放。
- **範例**：site 新增「多面板：價格範圍 + 成交量（共用類別軸）」（`range-plot-linked-panels`）；demo 的視覺案例 `linked-panels`。

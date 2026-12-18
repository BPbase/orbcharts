# Highlight 設計規範

[回到設計規範索引](README.md)

> 使用方式、各套件選項與升級注意事項見[互動指南](../../docs/zh/guides/highlight.mdx)。參數型別與預設值見 [Plugin 通用 API](../../docs/zh/api/plugin-api.mdx)。

**優先淡化無關圖形來建立焦點。** 只有在能改善辨識度、又不影響資料判讀時，才額外強化命中的圖形。畫面只有一根長條或一顆氣泡時，允許圖形外觀維持不變。

## 1. 先選資料，再判斷圖形

`styles.highlightTarget` 由 Plugin 共用。先依事件目標選出資料，再由每個 Layer 判斷哪些圖形包含這些資料，最後依視覺元素決定效果。繪圖方式、開啟的 Layer 或是否明寫預設值，都不改變選取範圍。不新增 `'auto'` 或 Layer 層級的 `highlightTarget`。

| 值 | 選取範圍 |
|---|---|
| `'datum'` | 一般繪圖 Plugin 的預設值。依事件命中的資料 ID 選取單筆資料。 |
| `'series'` | 選取同系列資料，適合追蹤整條趨勢和該系列的所有資料點。 |
| `'category'` | 選取同類別資料，適合比較同一類別中的不同系列。 |
| `'adjacent'` | 僅 NetworkPlot 支援，且為其預設值。選取範圍見第 4 節。 |
| `'none'` | 關閉該 Plugin 的 highlight，清除既有強調與淡化。保留事件、Tooltip 與其他操作。 |

依各資料模型可表達的維度提供選項。WordCloudPlot 維持單字命中，行為等同 `'datum'`，無須為此新增參數。Legend、Tooltip 屬於互動元件，不套用資料圖形的預設效果。

### 擴充套件與既有選項

- FlowPlot、SetPlot 的 `'group'` 沿用 ID 比對。FlowPlot 的 `'category'` 依事件目標的類別選取，缺少該欄位時才回到 ID。SetPlot 的 `'category'` 一律依 ID。新 Plugin 不沿用這些歷史別名。
- 這兩個 Plugin 的 `highlightDefault` 都依可見資料的 ID 或系列名稱比對。`'none'` 優先於預設目標。
- Sankey 和 Alluvial 只展開原始選取節點直接相連的流量帶與兩端節點。選取流量帶時保留兩端節點。流量帶置頂不改變命中順序，移出後恢復原始繪製順序。Venn 命中交集時保留組成集合，只有被選取的交集顯示交集框。
- 內建 Legend 顯示色彩對照，沒有移入選取或點擊篩選。FlowPlot、SetPlot 若收到來源為 `Legend` 的事件，依系列選取。Tooltip 依原始事件更新最近資料，即使關閉高亮也一樣。

### 圖形與資料的對應

- **單筆圖形**依 ID 判斷，例如一根長條、一顆氣泡或一個資料點。事件比對不用顯示名稱，避免同名資料一起亮起。
- **多筆資料組成的圖形**只要任一實際成員被選取，整個圖形就相關。例如折線、區域、雷達多邊形、直方圖的單一分箱。整個圖形亮起後，不再把其他成員加入選取範圍。
- **直接命中統計圖形**時，`'datum'` 以圖形本身代表的可見成員為選取範圍。例如移到直方圖的分箱，箱內樣本都保持清楚，不得把提供 Tooltip 的代表資料誤判為直接命中的點。反向移到單一樣本時，分箱跟著回應，其餘樣本不會因此被選取。預先計算的五數摘要只代表該筆資料。
- **樹的相接線**由 [Tree 與 ForceTree 的共用邏輯](../../packages/@orbcharts/plugin-basic/src/plugins/HierarchyPlot/treeHighlight.ts) 判斷。任一端點被選取時，將可見連線的不透明度提高到 1，`linkOpacity: 0` 保持隱藏。其餘線依不透明度上限淡化。不增加相鄰節點，也不遞迴展開子樹。
- **一筆資料拆成多個圖元**時，共用同一筆資料的狀態，例如蠟燭的實體與影線、同一項目的多個 Waffle 方格。資料標籤跟隨所屬圖形。
- **分面與缺值**依該面板內圖形實際代表的成員判斷。保留缺口和分段，不能用全圖系列名稱代替成員清單。依系列或類別選取時，仍可跨面板對應同一維度，見[分面規範](faceting.md#5-尺度與互動)。
- **跨 Plugin** 時，`'datum'` 與 `'adjacent'` 以來源 dataset 為界。不同 dataset 即使 ID 相同也不互相命中，`'datum'` 已由 core 對其他 dataset 整層淡化，須同步暫停該層的預設選取，避免重複淡化。`'series'` 與 `'category'` 保留依維度聯動的能力。
- **輔助圖形**如圖軸、格線、參考線、趨勢線、密度等高線與背景軌道維持原樣。由實際資料點連成的 ConnectedLine 則跟隨其成員。

### 多個 Plugin 繪製同一張圖

**先判斷整張圖是否有有效的滑鼠目標，再判斷各 Plugin 是否有符合的可見資料。** 資料來自不同 dataset、同一 dataset 的不同系列，或由 `value.fold` 展開，都遵循同一套選取規則。各 Plugin 依自己的 `highlightTarget` 比對，不能只憑 dataset 相同就當作有命中，也不能只憑 Plugin 實例不同就淡化。

| 滑鼠狀態 | 本 Plugin 的符合資料 | 本 Plugin 的呈現 |
|---|---|---|
| 沒有有效目標 | 有效的 `highlightDefault` | 顯示預選 |
| 沒有有效目標 | 沒有預選或預選不可見 | 還原原樣 |
| 有效目標 | 有符合的可見資料 | 依成員強調相關圖形，淡化其他圖形 |
| 其他 Plugin 有有效目標 | 沒有符合的可見資料 | 淡化本 Plugin 的資料圖形與資料標籤 |

- `'none'` 一律維持原樣。圖軸、格線與輔助元素不跟著淡化。資料圖層已整層淡化時，子圖形不可再次淡化。
- 例如長條顯示 Revenue，折線顯示 Growth。`'datum'` 移入長條時，無關的折線與圓點都要淡化，移入折線時，無關的長條也要淡化。若兩個 Plugin 都畫到同一筆資料，該筆在兩邊都保持清楚。`'category'` 則可以同時選取同月份的長條與折線資料。
- 先依 `datasetIndex` 選資料集。支援 `visibleSeries` 的繪圖 Plugin 用模型最終的完整系列名稱比對，再套用 `visibleFilter`。`'all'` 不限系列，`[]` 不顯示任何系列。兩者都遵循相同的可見性、配色與分面規則，不從 `fold.from` 推測系列。
- [definePlotPlugin](../../packages/@orbcharts/core/src/definePlotPlugin.ts) 追蹤滑鼠來源。需要支援跨 Plugin 聯動的繪圖 Plugin 在 setup 提供 `props.highlightMatches$`，只回報是否有本地命中，重用已計算的選取結果。多個資料圖層共用同一結果，節點與連線等多種資料要合併判斷。來源圖形消失時要清除失效目標，即使瀏覽器沒有發出 `mouseout`。

### 同時開啟 Line 與 Point 的範例

A、B 兩個系列各有第 1 至 3 月的資料。滑鼠移到 A 系列第 3 月的點 A3，或在折線上移到最靠近 A3 的位置。

| `highlightTarget` | 保持清楚的折線 | 保持清楚的點 |
|---|---|---|
| `'datum'` | A 整條線 | 僅 A3 |
| `'series'` | A 整條線 | A1、A2、A3 |
| `'category'` | A、B 兩條線 | A3、B3 |
| `'none'` | 全部維持原樣 | 全部維持原樣 |

若 B 缺少第 3 月的資料，`'category'` 就不會讓 B 線亮起。只有 Line 時，`'datum'` 與 `'series'` 可能看起來相同。加入 Point 後仍能區分兩者。Area、StackedArea 與 RangeArea 依同一原則處理。

## 2. 視覺效果

區分三種狀態。**直接命中**的圖形依下表回應。**相關圖形**維持清楚，線或區域可依下表強化整體輪廓，相關的其他點維持原尺寸。**無關圖形**淡化。沒有有效選取時還原原始樣式。

| 視覺元素 | 強調方式 | 適用例 |
|---|---|---|
| 固定大小的點 | 直接命中的點半徑增加 2 px，既有描邊同步加粗 1 px | Point、RankPoint、Strip、Beeswarm、固定大小節點 |
| 大小表示數值的點 | 保留原始大小與填色 | Bubble、CategoryBubble、RankBubble、CirclePack、SwarmBubble |
| 表示趨勢的線 | 相關線條加粗 1 px | Line、RankLine、RacingLine、ConnectedLine |
| 半透明資料區域 | 填色不透明度乘以 1.35，上限為 1，保留全透明的漸層端點。已有的輪廓線可依線條規則加粗 | Area、StackedArea、RangeArea、Radar |
| 實色區域與長條 | 保持原樣，只淡化其他圖形 | Bar、RangeBar、HeatCell、Treemap、Icicle、Funnel、Sunburst、RadialBar |
| 文字與資料標籤 | 保留字級、位置與排版，依所屬資料淡化 | Words、PointLabel、ValueLabel、PieLabel |
| 寬度表示數值的連接帶 | 保留寬度，使用原有的強調不透明度 | Sankey、Alluvial、Chord |

- 不新增通用 highlight 外框。亮暗主題的長條圖預覽中，內框會明顯壓縮細長條的填色。氣泡加外圈也容易使讀者高估數值。固定大小的圓點只在放大時加粗既有描邊。描邊寬度為 0 或顏色設為 `'none'` 時仍不畫框。
- 效果依元素的資料意義決定。半透明的 Bubble 仍遵守大小表示數值的點規則。嵌在其他 Layer 裡的點或線也適用同一規則。
- 額外效果只影響繪製，不改動比例尺、堆疊、碰撞半徑、力導向模擬、原始命中範圍或 Tooltip 的資料。每次由原始樣式計算，避免反覆移入造成累加。
- 保留 `onlyShowHighlighted` 與 `pointOnlyShowHighlighted` 等既有顯示條件。使用者關閉的元素不因 highlight 被強制開啟。
- **既有專屬效果**保留 Pie 的 `outerRadiusWhileHighlight`、Rose 的 `angleIncreaseWhileHighlight`、FlowPlot 的 `linkHighlightOpacity`。Venn 以 `intersectionHighlightStrokeWidth` 標示交集邊界，有助辨認重疊範圍，保留此例外。這些效果不推廣到其他圖形。

## 3. 淡化與事件

- `styles.unhighlightedOpacity` 作為無關圖形的不透明度上限，預設為 `0.3`。以 `min(原始不透明度, unhighlightedOpacity)` 計算。例如原本為 1、0.5、0.15 的圖形，淡化後分別為 0.3、0.3、0.15。原本較淡的圖形不會變亮。區分資料圖形本身與背景、裝飾的透明度，避免父子層重複淡化。
- `highlightEnterDuration` 預設 0 ms，`highlightLeaveDuration` 預設 200 ms。切換目標時從當下外觀接續，避免跳回原狀或重播進場動畫。使用者設定為 0 時立即完成。
- `mouseover` 取得目標。在同一條路徑上移動時，`mousemove` 若改變最近資料點就更新，直接命中的點即使在同一系列內也要跟著移動。相同目標的重複事件不重啟動畫。
- `mouseout` 回到 `highlightDefault` 指定的有效目標，預設為 `null`。一般圖表的 `'datum'` 預選依 ID 或名稱比對，選取所有符合的可見資料。`'series'` 與 `'category'` 預選依對應的維度名稱比對。沒有有效目標時清除 highlight。`'none'` 優先於預設目標。僅由預設值或圖例選取時，不任意指定一個直接命中的點。
- 更新資料、篩選、縮放、分面、切換 Layer 或 `highlightTarget` 後，依當前資料重算，不殘留失效目標。SVG、Canvas 須使用相同的選取與樣式規則。

## 4. NetworkPlot 的一階相鄰關係

ForceDirected、ForceDirectedBubble、Chord 與 ArcDiagram 共用 `'adjacent'` 規則。依目前可見的節點與邊判斷，區分節點 ID 與邊 ID。

| 直接命中 | 保持清楚的節點 | 保持清楚的邊 |
|---|---|---|
| 節點 | 本身和所有直接相連的節點，包含入邊與出邊 | 以該節點為任一端點的邊 |
| 可命中的邊 | 該邊的兩端 | 僅該邊 |

例如有 A→B、C→A、B→C、B→D 四條邊，移入 A 時保留 A、B、C 與 A→B、C→A。B→C 雖然兩端都亮起，仍應淡化。D 與 B→D 也淡化。移入 A→B 時只保留 A、B 和這條邊。孤立節點只保留自己。

- 直接命中的固定大小節點依圓點規則放大並加粗既有描邊，Bubble 節點和相鄰節點維持尺寸。相關連線提高不透明度，最高為 1。標籤跟隨節點或邊。GroupHull 僅跟隨直接命中節點所屬的群組，不擴張選取範圍。
- 當 Chord 將平行或雙向連線合併成同一條弦，任一成員被選取就強調整條弦。直接命中弦帶時仍沿用既有事件代表的第一筆邊，不改變 Tooltip 的資料。
- 滑鼠事件依節點或邊的身分和 ID 區分。`highlightDefault` 的字串沿用既有比對方式，在 `'datum'` 與 `'adjacent'` 下選取 ID 或名稱相符的所有節點與邊，不指定直接命中。`'adjacent'` 僅從原始命中的節點展開一次，並保留原始命中邊的兩端。
- 明確指定 `'datum'` 時只選取命中的節點或邊。其他模式也不額外展開鄰居。FlowPlot 的既有節點與流量帶互動維持專屬規則，不增加 `'adjacent'`。

## 5. 共用實作與驗收

- [共用選取與樣式計算](../../packages/shared/highlight.ts) 負責事件來源、成員比對、跨資料集預選和視覺增量。一般圖表沿用 [plotHighlightState](../../packages/@orbcharts/plugin-basic/src/utils/observables.ts)，NetworkPlot 的鄰接索引留在 [networkHighlight](../../packages/@orbcharts/plugin-basic/src/plugins/NetworkPlot/networkHighlight.ts)。
- 固定形狀可用 [createHighlightMotion](../../packages/shared/highlightMotion.ts) 依 ID 取得淡化後的不透明度與強調程度。線段和漸層沿用 [createSegmentHighlight](../../packages/@orbcharts/plugin-basic/src/baseLayers/segmentHighlight.ts)，漸層達到上限的位置也要加入色標。顯示順序改變時，滑鼠命中區須保持穩定，避免漏掉移出事件。

### 新圖表驗收

- [ ] 同一雙軸圖分別用兩組 dataset、同一資料集的不同系列及 `fold` 繪製，雙向移入與移出。核對同 ID 聯動、無符合資料時整層淡化、`'category'`、`'none'`、失效預選與滑鼠停留時隱藏來源系列。
- [ ] 列出每個圖形代表的資料成員、直接命中的單位、屬於資料編碼的尺寸與應保持不變的輔助元素。
- [ ] 比較省略設定與明寫預設值，驗證支援的各目標、`highlightDefault`、`'none'`、資料同名與缺值。確認單筆資料無須額外加框。
- [ ] 用組合 Layer、分面和不同 dataset 驗證聯動。連續移動、快速切換、移出與更新資料後，確認命中、Tooltip、標籤與還原狀態一致。
- [ ] 依 [AGENTS.md](../../AGENTS.md) 在亮暗主題及支援的 SVG、Canvas 上比對移入前、移動中與移出後的畫面，檢查原始幾何、動畫與命中範圍。

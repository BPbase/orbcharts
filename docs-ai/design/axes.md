# 圖軸設計規範

[回到設計規範索引](README.md)

> 九個有圖軸的 Plugin 均已導入線條、刻度與軸標題。[水平軸端點對齊](#軸標題)與 GridPlot、RangePlot、ScatterPlot 分面共用標題已導入，共用範圍與間距見[分面設計規範](faceting.md#4-排列留白與標題)。舊參數的處理方式見[第 6 節](#6-舊參數相容規則)，各軸可用參數見[官網 Plugin 文件](../../docs/zh/plugins/)。

## 1. 依尺度與圖軸的視覺角色決定預設外觀

逐軸判斷讀者需要辨認類別、比較位置、讀取分箱區間，還是判讀相對於零的大小。水平、垂直、反向或對側的軸都遵循相同規則。切換資料 Layer 時，只要實際尺度和可見軸的角色不變，軸的預設樣式就保持不變。

| 尺度與角色 | 預設呈現 | 閱讀目的 |
|---|---|---|
| 離散尺度 | 只有刻度文字 | 辨認類別、列、欄或名次。 |
| 連續尺度（如時間） | 刻度文字＋格線 | 將刻度位置延伸至繪圖區，方便跨距離比對。 |
| 連續數值尺度，一般數值位置（含直方圖頻數） | 刻度文字＋格線＋零值線 | 跨距離比較數值，標明數值起點或正負分界。 |
| 連續數值尺度，分箱區間 | 刻度文字＋短刻度＋零值線 | 在軸邊讀取數值，避免把格線誤認為分箱邊界。 |
| 連續數值尺度，同方向次要軸 | 刻度文字＋短刻度＋零值線 | 保留各軸的讀值位置，避免混淆多組格線。 |

**日期也可以是離散類別。** 例如 09:00、09:05、10:00 在 `GridPlot` 使用 `categoryScale.scaleType: 'band'` 時等距排列，只顯示文字。使用 `'time'` 時，兩段距離依經過時間呈 1 比 11，預設加上格線。時間戳記的數字 0 沒有數值基準的意義。

## 2. 圖軸與 Plugin／Layer 對照

下表列出預設設定解析後的畫面。✓ 表示顯示，— 表示隱藏。「不適用」表示該尺度沒有零值線的概念。各列預設都顯示刻度文字，實際顯示哪些刻度由刻度選取與排版決定。

| 圖軸類型 | Plugin／Layer | 軸線 | 短刻度 | 格線 | 零值線 |
|---|---|:---:|:---:|:---:|:---:|
| 離散類別軸 | `GridPlot.CategoryAxis`（band）、`RangePlot.CategoryAxis`、`RankPlot.CategoryAxis`、`RacingPlot.RacingAxes` 的 X 軸 | — | — | — | 不適用 |
| 連續時間軸 | `GridPlot.CategoryAxis`（time）、`TimelinePlot.TimeAxis` | — | — | ✓ | 不適用 |
| 數值軸 | `GridPlot.ValueAxis`、`RangePlot.ValueAxis`、`RacingPlot.ValueAxis`、`RacingPlot.RacingAxes` 的 Y 軸、`DistributionPlot.ValueAxis`（未啟用 `Histogram`） | — | — | ✓ | ✓ |
| 分箱區間軸 | `DistributionPlot.ValueAxis` 的 X 軸（啟用 `Histogram`） | — | ✓ | — | ✓ |
| 每列頻數軸 | `DistributionPlot.ValueAxis` 的左側頻數軸（啟用 `Histogram`） | — | — | ✓ | ✓ |
| 堆疊數值軸 | `GridPlot.StackedValueAxis` | — | — | ✓ | ✓ |
| 同方向的次要數值軸 | 同面板、同方向的其他數值軸，含跨 Plugin 疊圖 | — | ✓ | — | ✓ |
| 雙數值軸 X | `ScatterPlot.XYAxes.xAxis` | — | — | ✓ | ✓ |
| 雙數值軸 Y | `ScatterPlot.XYAxes.yAxis` | — | — | ✓ | ✓ |
| 排名軸 | `RankPlot.RankAxis` | — | — | — | 不適用 |
| 矩陣類別軸 | `MatrixPlot.CategoryAxis` | — | — | — | 不適用 |
| 矩陣系列軸 | `MatrixPlot.SeriesAxis` | — | — | — | 不適用 |

- **排名圖**的名次屬於離散位置。凹凸圖的資料線已連接各名次，預設省略水平格線。排名泡泡圖若需要跨欄追蹤同一列，可在範例明確開啟 `RankAxis.gridLineVisible`。不要依 `RankLine` 或 `RankBubble` 的開關自動切換格線。
- **極座標圖**保留 `PolarPlot.PolarAxis` 的幾何特性。同心圓或多邊形表示數值格線，放射線協助辨認方向，兩者沿用輔助線的色彩角色。直角座標的邊線與零值線形狀不直接套用到極座標。

### 分布圖的分箱區間與頻數

直方圖的柱寬表示連續數值區間。分箱邊界與 X 軸刻度各自計算，垂直格線可能落在柱縫或穿過柱子，容易讓讀者誤判區間。保留原有的分箱和刻度位置，依軸的角色分別解析 `tickVisible` 與 `gridLineVisible` 的 `'auto'`。

- **啟用 `Histogram`** 時，X 軸以分箱區間為優先，即使同時顯示 `BoxPlot` 等其他 Layer，也顯示短刻度、隱藏垂直格線。X 軸範圍包含 0 時，仍依第 4 節顯示垂直零值線。
- **關閉 `Histogram`** 時，X 軸回到一般數值位置，隱藏短刻度、顯示垂直格線，方便跨列比較中位數或分布位置。切換時只有設為 `'auto'` 的欄位跟著變動。
- **每列左側的頻數軸** 隨 `Histogram` 顯示，沿用一般數值軸的預設。各列共用從 0 到最大頻數的尺度，依列高及字級選取整數刻度，沿刻度畫水平格線，方便比較柱高。頻數雖然不會是負數，0 仍代表沒有樣本，因此每列在柱底保留水平零值線，取代該處的格線。系列名稱只顯示文字。

### 同方向多數值軸

同一繪圖區、同方向的可見數值軸最多預設顯示一組格線。主要軸沿用自身角色的預設，次要軸以短刻度標示讀值位置。各軸都保留刻度文字與自己的零值線。零點相同時只畫一條，位置不同時各畫一條。不因共用格線而調整尺度範圍或刻度間隔。

1. 每個面板分開判斷。水平方向與垂直方向也分開判斷，因此散佈圖的 X、Y 軸都可以有格線。跨 Plugin 疊圖也依實際繪圖區判斷，例如 RangePlot 左軸與 GridPlot 右軸共用面板時，預設只有左軸顯示水平格線。
2. 單一可見數值軸一定是主要軸，即使設為 `opposite: true`。
3. 有多條同方向數值軸時，優先選實際位於非對側的軸，再依較小的 `datasetIndex`、穩定的 Plugin 宣告順序選出主要軸。同一個 GridPlot 兩種數值軸並用時，其他條件相同則優先 `ValueAxis`。
4. 隱藏或重顯圖軸、改變位置或分面時重新判斷。手動關閉主要軸格線不會改派另一條軸繪製格線。要讓次要軸顯示格線，可直接設定該軸的 `gridLineVisible: true`。

## 3. 視覺元素與參數

所有線條預設為 1 px 實線，使用主題色。軸線、短刻度、格線、零值線與刻度文字各自控制顯示狀態。預設不加封閉外框。

| 元素 | 用途 | 顯示參數 | 色彩參數與預設值 |
|---|---|---|---|
| 軸線 | 沿軸方向標示繪圖區與標籤區的邊界 | `axisLineVisible` | `axisLineColorType` → `'secondary'` |
| 短刻度 | 在軸邊標出刻度的精確位置 | `tickVisible` | `tickColorType` → `'secondary'` |
| 格線 | 從刻度延伸至繪圖區另一側 | `gridLineVisible` | `gridLineColorType` → `'secondary'` |
| 零值線 | 標出數值尺度上 0 的位置 | `zeroLineVisible` | `zeroLineColorType` → `'primary'` |
| 刻度文字 | 說明刻度所代表的值或類別 | `tickTextVisible` | `tickTextColorType` → `'primary'` |
| 軸標題 | 說明維度或單位 | 設定 `title` | `titleColorType` → `'primary'` |

- 直角座標的 `tickVisible`、`gridLineVisible` 都是 `boolean | 'auto'`，預設值均為 `'auto'`。只有 `'auto'` 隨實際尺度及軸角色決定顯示狀態。兩個開關各自解析，布林值固定表示開啟或關閉。其他顯示開關維持 `boolean`，色彩參數使用 `ColorType`。
- `getParams()` 與遊樂場呈現設定值，試排與繪製共用解析後的布林值。未指定和明確指定 `'auto'` 的行為一致，只有第 6 節的舊參數衝突需要辨識設定來源。`updateParams()` 可逐欄設回 `'auto'`。
- `ticks` 決定刻度位置，短刻度、一般格線與文字共用這些位置。隱藏其中一項時，保留其他已開啟的元素。
- `tickSize` 控制短刻度長度，預設 6 px。`tickDashArray` 與 `gridLineDashArray` 各自控制短刻度和格線的虛線樣式，皆為字串，預設 `'none'`。
- `tickFormat` 和 `tickTextRotate` 控制文字格式與旋轉角度。`tickPadding` 是沿著垂直於軸的方向，從繪圖區邊界到刻度文字錨點的距離，預設 20 px。切換線條時不移動錨點，短刻度長度也不累加到這個距離。
- 試排時，短刻度與刻度文字各自計算向外延伸的範圍，取較大者，再納入軸標題的需求。隱藏文字時不保留文字空間，仍須容納可見的短刻度。

### 縮放與平移

新增支援平移的圖表時，先依尺度決定拖曳時要保持的範圍。縮放可改變範圍大小，平移只改變位置。刻度仍由各軸依 `ticks` 與排版規則選取，不能用畫面上的刻度數反推可見範圍。

| 尺度與參照 | 平移規則 | `plugin-basic` 內部共用實作 |
|---|---|---|
| 等距類別，包括等距日期。GridPlot、RangePlot、RankPlot | 以完整類別移動，維持可見類別數。累積不足一格的位移，只對起點取整，再以原跨度求終點。到達資料邊界時整段停住，捨棄越界位移，反向拖曳即可移回。 | [createBaseCategoryZoom](../../packages/@orbcharts/plugin-basic/src/baseLayers/BaseCategoryZoom.ts) 統一呼叫 [panCategoryDomain](../../packages/@orbcharts/plugin-basic/src/utils/categoryPan.ts)。 |
| 連續時間。GridPlot 的 `scaleType: 'time'` | 保持經過的時間長度，容許可見資料筆數改變。 | 同一個 `createBaseCategoryZoom` 的連續時間分支。 |
| 連續數值 X 軸。ScatterPlot、ScatterPlotWithHexbin | 保持 X 軸數值跨度，保留小數位置。 | [createBaseXZoom](../../packages/@orbcharts/plugin-basic/src/baseLayers/BaseXZoom.ts)。ScatterPlotWithHexbin 沿用 ScatterPlot 的 Layer。 |

新增 `CategoryZoom` 時，Layer 提供初始尺度、類別最大索引、軸長與方向，讓共用實作處理手勢及邊界。兩種縮放 Layer 都透過 [zoomDispatcher](../../packages/@orbcharts/plugin-basic/src/utils/zoomDispatcher.ts) 分派手勢，依[實際面板](../../packages/@orbcharts/plugin-basic/src/utils/panel/layout.ts)換算位置。分面間距及空格不觸發縮放。

跨 Plugin 共用類別軸時，使用 [createCategoryLink](../../packages/@orbcharts/plugin-basic/src/utils/categoryLink.ts) 的 `zoomScaleDomain$`。只在同組、同尺度單位間連動，等距軸須共用類別順序。僅需跟隨範圍時可參照 [MatrixPlot](../../packages/@orbcharts/plugin-basic/src/plugins/MatrixPlot/MatrixPlot.ts) 的 `grid` 模式，由同組已啟用的 `CategoryZoom` 處理手勢。

### 軸標題

軸標題（`title`）說明整條軸的維度或單位。刻度文字說明個別位置的值。兩者獨立顯示，隱藏刻度文字仍可保留軸標題。標題使用主題字級、粗體及 `primary` 色。

#### 標題的範圍

先逐軸判斷標題描述的範圍，再於該範圍內定位。共用排版邏輯區分兩種內部範圍，暫不提供 `titleScope` 公開參數。

| 內部範圍 | 適用情境 | 繪製與留白 |
|---|---|---|
| `panel` | 一般單張圖，或僅描述個別面板的軸 | 以該面板的繪圖區定位，留白計入該面板。 |
| `shared` | 同一 Plugin 的分面共用同一尺度、維度及單位，或圖表原本就有跨列、跨欄的共用軸 | 每條軸的非空標題只畫一次，以整組繪圖區定位，僅在整組外圍佔位一次。 |

分面時仍在各格繪製原有的刻度、刻度文字與格線。雙軸各自保留標題，不依標題字串合併不同軸或不同 Plugin。切換 [`PanelLabel` 或欄列排列](faceting.md#4-排列留白與標題)不改變共用關係。`titlePosition` 只決定範圍內的位置，例如共用水平軸指定 `'end'` 時，在整組右端顯示一次。

#### 依角色決定位置

共用標題沿軸方向對齊整組繪圖區中心，避免看起來只屬於角落的面板。共用尺度、動態排名的水平數值軸與極座標的置中規則優先於一般端點規則。

| 圖軸角色 | 預設位置 | 文字方向 |
|---|---|---|
| 一般水平軸 | 刻度外側另起一行，垂直軸在左側時靠右，在右側時靠左 | 水平，向繪圖區內側延伸 |
| 一般垂直軸 | 水平軸在下方時選頂端，在上方時選底端 | 水平 |
| 共用水平軸 | 整組上方或下方外側置中 | 水平 |
| 共用垂直軸 | 整組左側或右側外側置中 | 左側 −90°，右側 +90° |
| 動態排名的水平數值軸 | 隨軸位於上方或下方，外側置中 | 水平 |
| 極座標軸 | 整組徑向尺度上方置中 | 水平 |

#### 一般軸的交會處與標題端點

一般直角座標的軸標題預設分居對角，選擇遠離兩軸交會處的端點。交會處由配對軸所在的實體邊界決定，與軸線是否可見、零值線或資料正負無關。

- **水平軸**在可見短刻度及刻度文字之外另留一行，底軸向下、頂軸向上，以 `titlePadding` 分隔。文字靠齊繪圖區的左緣或右緣，寬度足夠時無須為標題增加左右留白。例如直向長條圖的類別標題在刻度下方靠右，橫向長條圖的數值標題在刻度上方靠右。
- **垂直軸**的頂端與底端標題維持水平向右延伸，超出繪圖區的部分納入留白。

| 水平軸所在側 | 垂直軸所在側 | 水平軸標題 | 垂直軸標題 |
|---|---|---|---|
| 下 | 左 | 右端 | 頂端 |
| 上 | 左 | 右端 | 底端 |
| 下 | 右 | 左端 | 頂端 |
| 上 | 右 | 左端 | 底端 |

- 橫向長條圖的數值軸預設在上方，類別軸標題放在最下方的類別之後。數值軸移到下方時，類別軸標題才移到頂端。類別軸移到右側時，水平數值軸標題放在左端。
- 雙數值軸各自依配對的類別軸選端點。GridPlot 的類別軸以同一實例的數值軸為準。若一般與堆疊數值軸分居兩側，採用非對側的位置。未顯示數值軸時，沿用該繪圖方向的預設數值軸位置。格線的主次角色與其他實例的顯示順序不參與端點選擇。
- 只有 `titlePosition: 'auto'` 套用以上規則。手動選端點或置中只影響該標題，不改變配對軸的實際位置。反轉資料順序不交換端點。

#### 各圖軸預設位置

下表以指定非空白標題、圖表採預設方向為例。一般水平軸的左、右端均指刻度外側一行的對齊端。分面時共用標題的規則優先。

| Plugin | 圖軸 | 位置與方向 |
|---|---|---|
| GridPlot | `CategoryAxis` | 右端 |
| GridPlot | `ValueAxis`、`StackedValueAxis` | 頂端水平向右 |
| GridPlot 橫向長條 | `CategoryAxis` ／ `ValueAxis`、`StackedValueAxis` | 底端水平向右 ／ 右端 |
| RangePlot | `CategoryAxis` ／ `ValueAxis` | 右端 ／ 頂端水平向右 |
| RankPlot | `CategoryAxis` ／ `RankAxis` | 上方軸的右端 ／ 底端水平向右 |
| ScatterPlot | `XYAxes.xAxis` ／ `XYAxes.yAxis` | 右端 ／ 頂端水平向右 |
| GridPlot、RangePlot、ScatterPlot 分面 | 共用水平軸 ／ 共用垂直軸 | 整組上方或下方置中 ／ 整組左側或右側置中，分別旋轉 −90° 或 +90° |
| RacingPlot 競賽長條 | `ValueAxis` ／ `SeriesLabel` | 上方置中 ／ 底端水平向右 |
| RacingPlot 競賽折線 | `RacingAxes.xAxis` ／ `RacingAxes.yAxis` | 右端 ／ 頂端水平向右 |
| DistributionPlot | `ValueAxis` | 各列共用的 X 軸下方置中。開關 `Histogram` 不改變位置，每列頻數軸不另加標題。 |
| MatrixPlot | `CategoryAxis` ／ `SeriesAxis` | 下方置中 ／ 左側置中並旋轉 −90° |
| TimelinePlot | `TimeAxis` | 所有任務共用的時間軸下方置中 |
| PolarPlot | `PolarAxis` | 上方置中，保留徑向幾何 |

#### 參數與自動解析

| 參數 | 型別 | 預設值 | 用途 |
|---|---|---|---|
| `title` | `string` | `''` | 空字串隱藏標題並撤回標題留白。 |
| `titlePosition` | `'auto' \| 'start' \| 'center' \| 'end'` | `'auto'` | 沿軸選位置。水平軸依序為左端、外側置中、右端，垂直軸為頂端、外側置中、底端。 |
| `titleRotate` | `number \| 'auto'` | `'auto'` | 旋轉整段文字，單位為度。正值順時針，明確指定 `0` 保持水平。 |
| `titleTextAnchor` | `'auto' \| 'start' \| 'middle' \| 'end'` | `'auto'` | 以文字開頭、中央或末尾對齊定位點，對應 SVG 的 `text-anchor`。 |
| `titlePadding` | `number` | `8` | 標題與相鄰可見刻度內容或軸端的間距（px），獨立於 `tickPadding`。 |
| `titleOffset` | `[number, number]` | `[0, 0]` | 定位後額外套用的水平、垂直位移（px）。依各軸既有方向換算，見下方相容說明。 |
| `titleColorType` | `ColorType` | `'primary'` | 標題主題色。 |

`titleOffset` 的正負方向沿用各軸的歷史設定。以畫面向右、向下為正，傳入 `[x, y]` 時，[GridPlot](../../docs/zh/plugins/grid-plot.mdx#圖軸標題) 與 [RangePlot](../../docs/zh/plugins/range-plot.mdx#圖軸標題) 依軸向與對側位置換算。[RankPlot](../../docs/zh/plugins/ranked-plot.mdx#圖軸標題) 的排名軸與 [RacingPlot](../../docs/zh/plugins/racing-plot.mdx#圖軸標題) 的系列標題使用 `[-x, -y]`，[ScatterPlot](../../docs/zh/plugins/scatter-plot.mdx#圖軸標題) 的 Y 軸使用 `[x, -y]`。調整共用定位時應核對各軸的位移對照。

1. **先選位置，再決定旋轉與文字錨點。** 只有設為 `'auto'` 的欄位隨角色、軸所在側及解析後的位置決定。文字長度、語系和容器尺寸只影響量測與留白，不自動切換位置或方向。讀回保留原設定，可逐欄覆寫或設回 `'auto'`。
2. **置中時**，錨點為 `'middle'`。水平軸維持 0°，垂直軸在左側為 −90°、右側為 +90°。例如左軸只設 `titlePosition: 'center'` 就會旋轉 −90°，加上 `titleRotate: 0` 則保持側邊置中、水平閱讀。
3. **端點時**，標題預設保持 0°。水平軸左端的文字錨點為 `'start'`，右端為 `'end'`。垂直軸的頂端與底端以 `'start'` 向右延伸。若要讓頂端標題向左延伸，可設 `titleTextAnchor: 'end'`。位置的 `'center'` 與文字錨點的 `'middle'` 各自控制不同的對齊關係。
4. **最後量測留白。** 依可見刻度與短刻度的實際範圍安排標題，僅計入一次 `titlePadding`。以旋轉及位移後的文字外框計算四側超出繪圖區的範圍。試排與正式繪製共用同一組位置與尺寸。分面圖須等外圍留白與面板間距都符合本次量測後才顯示。縮放後的 SVG 外框在向上取整前先消除浮點誤差，避免相鄰兩次試排相差 1 px。
5. **避免端點標題與刻度互相擠壓。** 同一輪試排若因端點標題而需要加大刻度旋轉角度，後續量測保留足以容納文字的角度。容器尺寸、資料或軸設定改變時重新判斷。明確指定的角度維持原值。

## 4. 零值線與格線

**零值線由對應的數值軸繪製。** `zeroLineVisible` 預設為 `true`。只要尺度能表示 0，且 0 落在目前可見範圍內（含邊界），就在 `scale(0)` 畫線。這個範圍判斷不需要 `'auto'` 選項。

以一般向上增長的直立長條圖為例，範圍為 0 到 80 時，零值線在底部。範圍為 −80 到 0 時，零值線在頂部。範圍跨越正負值時，零值線在圖內，類別標籤仍留在邊界。若縮放到 20 至 80，零值線就移出畫面。對數尺度無法表示 0，不畫零值線。

| `gridLineVisible` | `zeroLineVisible` | 可見範圍包含 0 時的結果 |
|:---:|:---:|---|
| `true` | `true` | 一般格線加零值線。0 的位置只畫零值線。 |
| `true` | `false` | 只畫一般格線。若刻度包含 0，該處也畫一般格線。 |
| `false` | `true` | 只畫零值線。 |
| `false` | `false` | 兩者都不畫。 |

即使刻度抽樣略過 0，已開啟的零值線仍依尺度定位。這不會額外插入刻度文字或短刻度。

## 5. 線條重疊與繪製順序

同一繪圖區內，方向相同、位置重合的線段只畫一次。可見線條的優先順序為 **零值線 > 軸線 > 格線**。格線位於資料圖形下方。

1. **同一軸內**先決定每條線的角色。零值線可見時，略過同位置的一般格線，保留原有的 0 刻度文字。
2. **不同軸之間**依實際位置與顯示狀態排除重複線段。例如手動開啟底部類別軸線，且數值軸的 0 恰好在底部，就只畫零值線。關閉零值線後，該處的軸線優先於一般格線。
3. **方向不同的線**在交點各自保留。例如散佈圖的兩軸都跨越 0 時，水平與垂直零值線形成十字。

結果須與 Layer 宣告順序、同一 `layerIndex` 的排列及執行期開關順序無關。只調整整個 Layer 的前後順序，無法同時處理兩軸各自的軸線與格線。

## 6. 舊參數相容規則

全面採用新預設，不另設舊版外觀開關。未指定樣式的圖表升級後，類別軸線、短刻度、格線、零值線與文字位置都可能改變。這些視覺變更依 [AGENTS.md](../../AGENTS.md) 的 breaking change 流程說明。舊參數保留原有用途，有替代方案的舊名稱以 JSDoc `@deprecated` 和文件標註「不建議使用」。

**每個欄位分別套用優先順序。** 使用者明確設定的新參數優先，其次為舊參數轉換結果，最後才採用預設值。明確指定的新參數包含 `'auto'`，會略過該欄的舊參數並依目前尺度、軸角色重新判斷。建構時與歷次 `updateParams()` 的明確設定一併判斷，包括巢狀軸參數。即使設定值剛好等於預設值，切換尺度時也要保留。完整取代參數時不沿用被取代的設定。

### 直角座標軸的舊開關

只有使用者明確指定 `tickLineVisible` 或 `tickFullLine` 至少一項時，才套用下表。缺少的另一項以該軸的**舊版預設值**補齊。這些軸原本的 `tickLineVisible` 都是 `true`，類別軸和 `TimelinePlot.TimeAxis` 的 `tickFullLine` 為 `false`，原本支援此開關的數值軸為 `true`。

| 舊 `tickLineVisible` | 舊 `tickFullLine` | `tickVisible` | `gridLineVisible` | `zeroLineVisible`（適用時） |
|:---:|:---:|:---:|:---:|:---:|
| `false` | `false` | `false` | `false` | `false` |
| `false` | `true` | `false` | `false` | `false` |
| `true` | `false` | `true` | `false` | `false` |
| `true` | `true` | `false` | `true` | `false` |

例如單一 `ValueAxis` 只指定舊參數 `tickFullLine: false` 時，顯示短刻度，隱藏格線和零值線。再設定 `gridLineVisible: true` 時就同時顯示短刻度和格線。另設 `zeroLineVisible: true` 才會強調零點。只設定顏色或虛線樣式不觸發這張表。

### 樣式與特殊軸

| 原有設定 | 相容行為 |
|---|---|
| 直角座標軸的 `tickColorType` | 控制短刻度。若舊版依該軸的設定或預設會使用完整格線，明確指定的顏色也作為格線顏色的相容值。`gridLineColorType` 優先。 |
| `tickLineDashArray` | 依舊版 `tickFullLine` 選擇短刻度或格線，分別由 `tickDashArray` 或 `gridLineDashArray` 取代。 |
| `RankPlot.RankAxis` 的 `seriesLabelPadding`、`seriesLabelColorType` | 保留排名軸標籤的間距與文字顏色，分別由 `tickPadding`、`tickTextColorType` 取代。 |
| `RacingPlot.RacingAxes.tickPadding` | 繼續設定兩軸的共用間距。明確指定的 `xAxis.tickPadding` 或 `yAxis.tickPadding` 只覆寫該軸。 |
| `PolarPlot.PolarAxis` 的 `tickVisible`、`tickColorType` | 繼續控制徑向刻度文字，分別由 `tickTextVisible`、`tickTextColorType` 取代。不得將原名稱改作短刻度參數。 |

## 7. 驗收

實作時，除專案共通驗收項目外，逐項核對下列情境。

- [ ] 依對照表檢查各軸，包含同一份日期資料的等距與連續時間排列，以及橫向、反向與對側位置。
- [ ] 縮放到三個類別後慢速拖曳到兩端，再反向移動。逐次核對 `zoom` 事件中首尾索引差維持 2，完整顯示時不能再平移。同組不同面板交替操作時範圍一致。連續軸改核對時間或數值跨度。參照[平移單元測試](../../packages/@orbcharts/plugin-basic/src/test/categoryPan.test.ts)及[分面拖曳測試](../../demo/visual-tests/grid-panels.spec.ts)。
- [ ] 分別測試未設定、明確設定為預設值、只設一個舊開關及新舊混用。對調更新先後，確認新參數只覆蓋對應欄位。
- [ ] 獨立切換短刻度、格線與文字，核對虛線樣式、文字錨點、軸標題與自動留白。確認文字隱藏時仍能保留短刻度及格線。
- [ ] 測試零點位於兩端、圖內、範圍外及刻度略過 0 的情境，核對格線與零值線的四種開關組合。
- [ ] 交換軸的宣告順序，隱藏再顯示各軸。縮放、拖曳或更新資料後，確認重合處只有一條線，且顏色正確。
- [ ] 確認同方向的主次軸、單獨的對側軸、不同方向與分面。切換圖層和設定後，核對讀回的 `'auto'`、`true`、`false` 與實際畫面。
- [ ] 在箱型圖上開關直方圖，並與單獨的直方圖比對。確認分箱邊界與刻度對齊或錯開時，X 軸都依角色解析 `'auto'`、保留布林值覆寫。改變列高並測試最大頻數為 1 的情形，確認各列只標整數、水平格線對齊刻度、柱底只畫一條零值線，且與 X 軸的垂直零值線互不影響。
- [ ] 比對排名泡泡圖與凹凸圖，切換資料 Layer 後，確認明確設定的格線狀態保持不變。
- [ ] 在亮暗主題及支援的 SVG、Canvas 資料圖形上，比對首幀與穩定畫面，確認文字、格線、零值線與資料位置對齊。
- [ ] 對照第 3 節檢查標題。核對四個交角、對側軸及雙軸。確認標題分居對角、資料反向或格線主次切換不交換端點，明確指定的位置不隨之改變，共用標題對齊整組繪圖區。
- [ ] 比較直向與橫向長條圖。水平標題在旋轉刻度外側另起一行，左右端向內對齊，寬度足夠時不增加側邊留白。切換分面時核對各軸標題數量、方向及外圍佔位，手動改位置後仍只顯示一次共用標題。
- [ ] 驗證左右雙軸長標題、側邊置中與 ±90°、明確指定 0°、文字錨點及非零位移。切換語系、縮放容器或更新參數時，標題不自行換位，留白隨實際外框更新。清空標題後不殘留間距。

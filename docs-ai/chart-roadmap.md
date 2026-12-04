# OrbCharts 圖表範例擴充規劃（21 → 100）

> 用途：未來新圖表開發的規劃參考。列出 100 個代表性範例、每個範例由哪些 Plugin / Layer / 參數組成，以及需要新增的共用模組。
> 變型（例如 Line 轉向、平滑曲線）只以參數保留擴充性，不另列範例；只挑常見、具代表性的型式。

## 規劃原則

1. **一種資料格式**：新圖表沿用 5 種資料格式（series / grid / multivariate / graph / tree），不為單一圖表發明格式。一筆資料有多個數值時（如 K 線的開高低收、範圍的上下界、甘特圖的開始結束）使用 **multivariate**：每個數值是一個維度，Layer 以參數指定各維度的角色（例如 `ohlcDimensions`，預設依維度順序）。
2. **Layer 共用優先**：先找能被多個範例共用的 Layer（如 `ReferenceLine`、`ValueLabel`、力導向泡泡核心），再新增 Plugin。
3. **Plugin 依「資料結構或版面概念 + Plot」命名**（AGENTS.md）：新 Plugin 為 `MatrixPlot`、`PolarPlot`、`DistributionPlot`、`OrbitPlot`、`TimelinePlot`、`RangePlot`（類別軸 + multivariate）。
4. **plugin-basic 只依賴 d3**：d3 本身已含 d3-force、d3-hierarchy（pack / partition / tree）、d3-chord、d3-contour、d3-shape（radial / arc），這些都可放在 plugin-basic；需要 d3 以外函式庫的（d3-cloud、d3-sankey、d3-hexbin、venn.js）規劃為獨立的 plugin module。
5. **「Orb」特色**：泡泡、圓形、力導向（d3-force 的 `forceCollide`、`forceX/Y`、`forceRadial`）是品牌特色，規劃一系列以泡泡與力導向呈現的圖表。

優先度：**P1** 常見基本型、**P2** 較特殊但通用、**P3** Orb 特色或進階、**EX** 需外部函式庫（獨立 module）。

## 快速可做（已有 Layer、尚未註冊或尚未有範例）

| 現況 | 說明 |
|---|---|
| GridPlot `BarsPN` | Layer 已有 svg / canvas 實作，但未註冊在 GridPlot 的 layers，型別也被註解 → 正負值長條圖 |
| PartitionPlot `Waffle` | Layer 檔案存在但未註冊 → 鬆餅圖 |
| PartitionPlot `Indicator` | Layer 檔案存在但未註冊，文件已有說明 → 儀表圖 |

---

## 一、既有 21 個範例（✅）

| # | 範例 | Plugin | 組成 |
|---|---|---|---|
| 1 | 長條圖 | GridPlot | Bar |
| 2 | 折線圖 | GridPlot | Line、Point |
| 3 | 區域圖 | GridPlot | LineArea、Line |
| 4 | 堆疊長條圖 | GridPlot | StackedBar、StackedValueAxis |
| 5 | 三角長條圖 | GridPlot | TriangleBar |
| 6 | 長條及折線圖 | GridPlot ×2 | Bar + Line（datasetIndex 0 / 1） |
| 7 | 橫向長條圖 | GridPlot | Bar、`direction: 'left-right'` |
| 8 | 多組長條圖 | GridPlot | Bar、`separateSeries` + container |
| 9 | 多組折線圖 | GridPlot | Line、Point、CategoryGuide、`separateSeries` |
| 10 | 圓餅圖 | PartitionPlot | Pie、PieLabel |
| 11 | 甜甜圈圖 | PartitionPlot | Pie（innerRadius）、PieLabel、PieEventText |
| 12 | 玫瑰圖 | PartitionPlot | Rose、RoseLabel |
| 13 | 泡泡圖 | PartitionPlot | Bubble（force） |
| 14 | 散佈圖 | ScatterPlot | Point |
| 15 | XY 氣泡圖 | ScatterPlot | Bubble |
| 16 | 力導向關係圖 | NetworkPlot | ForceDirected |
| 17 | 力導向泡泡圖 | NetworkPlot | ForceDirectedBubble |
| 18 | 矩形樹狀圖 | HierarchyPlot | TreeMap |
| 19 | 競賽長條圖 | RacingPlot | RacingBar 等 |
| 20 | 排名泡泡圖 | RankedPlot | RankedBubble |
| 21 | 類別泡泡圖 | CategoricalPlot | RaisedBubble |

---

## 二、常見基本型（P1）

### GridPlot（grid）

| # | 範例 | 組成 | 新增 |
|---|---|---|---|
| 22 | 正負值長條圖 | BarsPN | 註冊既有 `BarsPN`（正值、負值不同色） |
| 23 | 橫向堆疊長條圖 | StackedBar、`direction: 'left-right'` | 無（範例） |
| 24 | 百分比堆疊長條圖 | StackedBar、StackedValueAxis | StackedBar / StackedValueAxis 參數 `stackNormalize: boolean`（各類別加總 100%） |
| 25 | 分組堆疊長條圖 | StackedBar | 參數 `stackGroups`（指定哪些 series 堆在同一根） |
| 26 | 人口金字塔 | Bar、`direction: 'left-right'` | Bar 參數 `mirrorSeries`（指定的 series 往反方向繪製），與正負值長條圖共用對稱數值軸 |
| 27 | 堆疊區域圖 | StackedLineArea、StackedValueAxis | 新 Layer `StackedLineArea`（與 StackedBar 共用堆疊計算） |
| 28 | 階梯折線圖 | Line、`lineCurve: 'curveStepAfter'` | 無（展示 lineCurve；平滑曲線等其他曲線只保留參數） |
| 29 | 含數值標籤的長條圖 | Bar、ValueLabel | 新 Layer `ValueLabel`（長條端點、折線點上方；可參考 RacingPlot 的 ValueLabel 抽出共用 base） |
| 30 | 含目標線的長條圖 | Bar、ReferenceLine | 新 Layer `ReferenceLine`（固定值或平均值的水平線與標籤） |
| 31 | 瀑布圖 | WaterfallBar | 新 Layer `WaterfallBar`（累計起點、增減配色、小計） |
| 32 | 柏拉圖 | Bar + Line（累計百分比，右側數值軸） | Line 參數 `accumulate: 'none' \| 'sum' \| 'percent'` |
| 33 | 棒棒糖圖 | Lollipop | 新 Layer `Lollipop`（細線 + 端點圓，可與 Point 共用圓的繪製） |
| 34 | 迷你走勢圖 | Line（不顯示軸、padding 0） | 無（展示儀表板用的小圖組合） |
| 35 | 斜率圖 | Line、Point、EndLabel（兩個類別） | 新 Layer `EndLabel`（線尾標示 series 名稱，多線時避免重疊） |

### PartitionPlot（series）

| # | 範例 | 組成 | 新增 |
|---|---|---|---|
| 36 | 鬆餅圖 | Waffle | 註冊既有 `Waffle` |
| 37 | 漏斗圖 | Funnel | 新 Layer `Funnel`（依數值排序的梯形，含轉換率標籤） |
| 38 | 進度環 | Pie（單一數值 + 剩餘量）、PieEventText | Pie 參數 `remainderValue` 或新 Layer `ProgressRing`（顯示百分比） |
| 39 | 半圓甜甜圈 | Pie（`startAngle` / `endAngle` 為半圓） | 無（展示角度參數） |

### ScatterPlot（multivariate）

| # | 範例 | 組成 | 新增 |
|---|---|---|---|
| 40 | 象限圖 | Point、QuadrantGuide、PointLabel | 新 Layer `QuadrantGuide`（中線與四象限底色、標題）、`PointLabel` |
| 41 | 含趨勢線的散佈圖 | Point、TrendLine | 新 Layer `TrendLine`（線性迴歸，可擴充多項式） |

### DistributionPlot（新 Plugin，multivariate：每筆為一個樣本）

| # | 範例 | 組成 | 新增 |
|---|---|---|---|
| 42 | 直方圖 | Histogram、ValueAxis | 新 Plugin `DistributionPlot`；Layer `Histogram`（d3.bin，參數 `binCount: number \| 'auto'`） |

### MatrixPlot（新 Plugin，grid：series × category 的矩陣）

| # | 範例 | 組成 | 新增 |
|---|---|---|---|
| 43 | 熱力圖 | HeatCell、SeriesAxis、CategoryAxis | 新 Plugin `MatrixPlot`；Layer `HeatCell`（色階：`colorScale` 參數） |

### 組合範例（多 Plugin 儀表板）

| # | 範例 | 組成 | 新增 |
|---|---|---|---|
| 44 | 燃盡圖 | GridPlot Line（實際）+ GridPlot Line（理想，虛線）+ ReferenceLine（今天） | 共用 `ReferenceLine`（支援類別位置的垂直線） |
| 45 | 子彈圖 | Bar、ReferenceArea（背景區間）、ReferenceLine（目標） | 新 Layer `ReferenceArea`（數值區間底色，與 ReferenceLine 共用 base） |

---

## 三、較特殊但通用（P2）

### RangePlot（multivariate + 類別軸；INF-6 已建立骨架與 RangeBar）

| # | 範例 | 組成 | 新增 |
|---|---|---|---|
| 46 | K 線圖 | Candlestick、CategoryAxis、ValueAxis | 新 Layer `Candlestick`；參數 `ohlcDimensions`（預設依維度順序：open、high、low、close） |
| 47 | K 線 + 成交量 | RangePlot Candlestick + GridPlot Bar（container 上下兩列、共用類別軸縮放） | 多 Plugin 共用縮放狀態（INF-6、INF-9） |
| 49 | 範圍面積圖（高低溫） | RangeArea、Line | 新 Layer `RangeArea`（參數 `rangeDimensions`，預設 low、high） |

### GridPlot

| # | 範例 | 組成 | 新增 |
|---|---|---|---|
| 48 | 啞鈴圖 | Dumbbell | 新 Layer `Dumbbell`（兩個 series 的點以線連接；與 Lollipop 共用） |
| 50 | 百分比堆疊區域圖 | StackedLineArea、`stackNormalize` | 共用 #24 參數 |
| 51 | 串流圖 | StackedLineArea、`stackOffset: 'wiggle'` | 參數 `stackOffset: 'none' \| 'expand' \| 'wiggle' \| 'silhouette'`（d3.stackOffset） |
| 52 | 雙向橫條圖（李克特量表） | StackedBar（`direction: 'left-right'`）、`mirrorSeries` | 共用 #26 參數，中性值置中 |

### RankedPlot

| # | 範例 | 組成 | 新增 |
|---|---|---|---|
| 53 | 凹凸圖（排名變化） | RankLine、RankedBubble | 新 Layer `RankLine`（同 series 跨類別的排名連線） |

### PartitionPlot

| # | 範例 | 組成 | 新增 |
|---|---|---|---|
| 54 | 指針儀表圖 | Pie（半圓、色段）、Indicator、PieEventText | 註冊既有 `Indicator` |
| 55 | 多層甜甜圈 | PartitionPlot ×2（不同 innerRadius / outerRadius、datasetIndex） | 無（展示多 Plugin 疊合） |
| 56 | 象形圖（圖示陣列） | Waffle（自訂圖示） | Waffle 參數 `iconPath` |

### MatrixPlot

| # | 範例 | 組成 | 新增 |
|---|---|---|---|
| 57 | 打卡圖（週 × 時段） | MatrixBubble | 新 Layer `MatrixBubble`（與 CategoricalPlot、RankedPlot 的泡泡尺度共用） |
| 58 | 日曆熱力圖 | HeatCell、`layout: 'calendar'` | 參數 `layout: 'grid' \| 'calendar'`（類別為日期時依週排列） |

### HierarchyPlot（tree）

| # | 範例 | 組成 | 新增 |
|---|---|---|---|
| 59 | 旭日圖 | Sunburst、SunburstLabel | 新 Layer `Sunburst`（d3.partition + arc，與 Pie 共用弧形 base） |
| 60 | 冰柱圖 | Icicle | 新 Layer `Icicle`（d3.partition 直角座標，與 Sunburst 共用版面計算） |
| 61 | 樹狀圖 | Tree | 新 Layer `Tree`（d3.tree，水平 / 垂直） |
| 62 | 放射樹狀圖 | Tree、`layout: 'radial'` | Tree 參數 `layout: 'horizontal' \| 'vertical' \| 'radial'` |
| 63 | 可下鑽矩形樹狀圖 | TreeMap、`drilldown: true` | TreeMap 參數 `drilldown`（點擊進入子層、麵包屑） |

### NetworkPlot（graph）

| # | 範例 | 組成 | 新增 |
|---|---|---|---|
| 64 | 弦圖 | Chord、ChordLabel | 新 Layer `Chord`（d3.chord，edges 的 value 為流量） |

### ScatterPlot

| # | 範例 | 組成 | 新增 |
|---|---|---|---|
| 65 | 標籤散佈圖 | Point、PointLabel（避免重疊） | 共用 #40 `PointLabel`，加入碰撞避讓（可用 d3-force 微調標籤位置） |

### DistributionPlot

| # | 範例 | 組成 | 新增 |
|---|---|---|---|
| 66 | 箱型圖 | BoxPlot | 新 Layer `BoxPlot`（四分位、離群值） |
| 67 | 抖動點圖 | Strip | 新 Layer `Strip`（類別內隨機偏移的點，可與 BoxPlot 疊合） |

### PolarPlot（新 Plugin，grid：類別為角度軸）

| # | 範例 | 組成 | 新增 |
|---|---|---|---|
| 68 | 雷達圖 | Radar、PolarAxis | 新 Plugin `PolarPlot`；Layer `Radar`（填色與否以參數）、`PolarAxis` |
| 69 | 放射長條圖 | RadialBar、PolarAxis | 新 Layer `RadialBar`（與 Bar 共用寬度與動畫規則） |

### TimelinePlot（新 Plugin，multivariate：每筆含開始、結束）

| # | 範例 | 組成 | 新增 |
|---|---|---|---|
| 70 | 甘特圖 | TaskBar、TimeAxis、ReferenceLine（今天） | 新 Plugin `TimelinePlot`；Layer `TaskBar`、`TimeAxis`（參數 `intervalDimensions`，預設 start、end） |
| 71 | 里程碑時間軸 | Milestone、TimeAxis | 新 Layer `Milestone`（點 + 標籤，避免重疊） |

---

## 四、Orb 特色：泡泡與力導向（P3）

> 共用核心：建議抽出 `createForceBubbles`（d3-force 模擬、碰撞、拖曳、canvas / svg 雙模式、進出場動畫），讓下列 Layer 共用；PartitionPlot `Bubble`、NetworkPlot `ForceDirectedBubble` 已有可抽出的實作。

| # | 範例 | Plugin | 組成 | 新增 |
|---|---|---|---|---|
| 72 | 分群泡泡圖（可切換合併 / 依 series 分群） | PartitionPlot | Bubble、`groupBy: 'none' \| 'series'` | Bubble 參數 `groupBy`（forceX/Y 拉向各群中心，切換時動畫重排） |
| 73 | 數值軸泡泡（依數值排列、碰撞不重疊） | DistributionPlot | SwarmBubble、ValueAxis | 新 Layer `SwarmBubble`（forceX 對齊數值 + forceCollide，即泡泡版蜂群圖） |
| 74 | 蜂群圖 | DistributionPlot | Beeswarm | 與 #73 共用，點大小固定 |
| 75 | 圓形打包圖 | HierarchyPlot | CirclePack、CirclePackLabel | 新 Layer `CirclePack`（d3.pack） |
| 76 | 可縮放圓形打包圖 | HierarchyPlot | CirclePack、`zoomable: true` | 參數 `zoomable`（點擊放大子層，平滑轉場） |
| 77 | 力導向樹 | HierarchyPlot | ForceTree | 新 Layer `ForceTree`（tree 轉為 node-link 力導向，可收合子節點） |
| 78 | 軌道泡泡圖（依 series 排在同心軌道） | OrbitPlot（新） | OrbitBubble、OrbitRing | 新 Plugin `OrbitPlot`（series 資料）；`forceRadial` 讓泡泡落在各 series 的軌道 |
| 79 | 中心輻射泡泡圖（數值越大越靠近中心） | OrbitPlot | OrbitBubble、`radiusBy: 'value'` | 參數 `radiusBy: 'series' \| 'value'` |
| 80 | 競賽泡泡圖（逐幀變大、重新聚集） | RacingPlot | RacingBubble、CounterText | 新 Layer `RacingBubble`（逐幀以力導向重新排列） |
| 81 | 動態氣泡圖（Gapminder 式逐年播放） | ScatterPlot | Bubble、FramePlayer | 參數 `frameDimension`（以某維度分幀播放）、新 Layer `FramePlayer`（播放控制與年份大字） |
| 82 | 水球圖（單一百分比） | PartitionPlot | LiquidFill | 新 Layer `LiquidFill`（圓形容器 + 波浪動畫，canvas 適合） |
| 83 | 分群力導向（群組外框） | NetworkPlot | ForceDirectedBubble、GroupHull | 新 Layer `GroupHull`（依 series 繪製凸包，forceX/Y 聚集同群節點） |
| 84 | 放射狀力導向 | NetworkPlot | ForceDirected、`layout: 'radial'` | 參數 `layout: 'force' \| 'radial' \| 'circular'`（forceRadial 依層級 / 群組） |
| 85 | 自我中心網路圖 | NetworkPlot | ForceDirectedBubble、`focusNode` | 參數 `focusNode`（以選定節點為中心，依距離分層） |
| 86 | 環形網路圖 | NetworkPlot | ForceDirected、`layout: 'circular'` | 共用 #84 |
| 87 | 弧線圖 | NetworkPlot | ArcDiagram | 新 Layer `ArcDiagram`（節點排成一列，以弧線連接） |
| 88 | 鄰接矩陣 | MatrixPlot | HeatCell（graph → 矩陣） | MatrixPlot 支援 graph 資料（或 NetworkPlot 新 Layer `AdjacencyMatrix`，與 HeatCell 共用繪製） |
| 89 | 泡泡標籤雲（文字大小依數值、泡泡不重疊） | PartitionPlot | Bubble、`labelOnly: true` | Bubble 參數，以力導向排列文字泡泡（不需 d3-cloud） |
| 90 | 數值泡泡時間軸 | TimelinePlot | TimeBubble | 新 Layer `TimeBubble`（事件依時間排列、大小依數值，碰撞避讓） |

### 其他進階（P3）

| # | 範例 | Plugin | 組成 | 新增 |
|---|---|---|---|---|
| 91 | 小提琴圖 | DistributionPlot | Violin | 新 Layer `Violin`（核密度估計，可與 BoxPlot 疊合） |
| 92 | 山脊圖 | DistributionPlot | Ridgeline | 新 Layer `Ridgeline`（多組密度曲線上下錯開） |
| 93 | 等高線密度圖 | ScatterPlot | DensityContour、Point | 新 Layer `DensityContour`（d3.contourDensity） |
| 94 | 連線散佈圖 | ScatterPlot | Point、ConnectedLine | 新 Layer `ConnectedLine`（依某維度順序連線，常見於時間軌跡） |
| 95 | 放射堆疊長條圖 | PolarPlot | RadialStackedBar | 與 StackedBar 共用堆疊計算 |
| 96 | 馬賽克圖 | GridPlot | Marimekko | 新 Layer `Marimekko`（寬度依類別總量、高度依占比） |

---

## 五、需外部函式庫的獨立 module（EX）

| # | 範例 | 建議 module | 依賴 | 資料格式 |
|---|---|---|---|---|
| 97 | 文字雲 | `@orbcharts/plugin-wordcloud`（`WordCloudPlot`） | d3-cloud | series |
| 98 | 桑基圖 | `@orbcharts/plugin-flow`（`FlowPlot`：`Sankey`、`Alluvial`） | d3-sankey | graph |
| 99 | 六角箱密度圖 | `@orbcharts/plugin-density`（ScatterPlot 的擴充 Layer `Hexbin`） | d3-hexbin | multivariate |
| 100 | 文氏圖 | `@orbcharts/plugin-set`（`SetPlot`：`Venn`） | venn.js | series（交集以 series 名稱組合表示，需設計） |

> 外部 module 也提供 Layer 給既有 Plugin 使用（例如 `plugin-density` 的 `Hexbin` 加入 ScatterPlot），而不一定要新 Plugin；core 的 Plugin / Layer 擴充機制已支援。

---

## 六、需要新增的共用模組總覽

| 共用模組 | 用途 / 使用者 |
|---|---|
| `ReferenceLine` / `ReferenceArea` | 目標線、平均線、門檻帶、今天線：長條、折線、燃盡圖、子彈圖、甘特圖、散佈圖 |
| `ValueLabel` / `EndLabel` / `PointLabel` | 數值標籤、線尾標籤、點標籤，含避讓：GridPlot、ScatterPlot、RacingPlot（抽出共用 base） |
| 堆疊計算（`stackNormalize`、`stackOffset`、`stackGroups`） | StackedBar、StackedLineArea、RadialStackedBar、雙向橫條 |
| multivariate 維度對應參數（`ohlcDimensions`、`rangeDimensions`、`intervalDimensions`） | 一筆資料多個數值：K 線、範圍面積、箱型圖統計值、甘特圖。命名規則統一為 `xxxDimensions` |
| `createForceBubbles` 力導向泡泡核心 | Bubble、分群泡泡、SwarmBubble、Beeswarm、OrbitBubble、RacingBubble、TimeBubble、泡泡標籤雲 |
| d3-hierarchy 版面 | TreeMap、Sunburst、Icicle、CirclePack、Tree、ForceTree（共用下鑽 / 縮放互動） |
| 弧形 base（arc） | Pie、Rose、Sunburst、Gauge、RadialBar、Chord |
| `HeatCell` | 熱力圖、日曆熱力圖、鄰接矩陣 |
| 極座標軸 `PolarAxis` | Radar、RadialBar、RadialStackedBar |
| 播放控制（frame） | RacingPlot、動態氣泡圖、競賽泡泡圖 |

## 七、新 Plugin 總覽

| Plugin | 資料格式 | 版面概念 | 範例 |
|---|---|---|---|
| `MatrixPlot` | grid（graph 可選） | series × category 矩陣 | 熱力圖、打卡圖、日曆熱力圖、鄰接矩陣 |
| `PolarPlot` | grid | 類別為角度、數值為半徑 | 雷達圖、放射長條圖、放射堆疊長條圖 |
| `DistributionPlot` | multivariate | 樣本分布 | 直方圖、箱型圖、抖動點、小提琴、山脊、蜂群、數值軸泡泡 |
| `OrbitPlot` | series | 同心軌道 | 軌道泡泡圖、中心輻射泡泡圖 |
| `TimelinePlot` | multivariate | 時間軸上的區間與事件 | 甘特圖、里程碑時間軸、數值泡泡時間軸 |
| `RangePlot` | multivariate | 類別軸（或時間軸）上的多值範圍 | K 線、範圍面積，日後股票 module 的基礎 |

## 八、基礎架構前置工作（擴充圖表前完成）

> 詳細任務卡見 [hundred-charts-tasks.md](hundred-charts-tasks.md) 的 Wave 0。這些工作會修改 core，依 AGENTS.md 需先提方案、確認後再實作。

| ID | 項目 | 現況 | 為什麼要先做 |
|---|---|---|---|
| INF-1 | 自動化測試 | 無自動化測試；4.1.0 曾在發佈後才發現缺型別檔 | 多人（多個 AI agent）並行擴充時，需要視覺回歸與單元測試保護既有圖表 |
| INF-2 | 套件體積 | plugin-basic 有 104 個檔案 `import * as d3 from 'd3'`；三個套件沒有 `sideEffects` | 圖表越多，整包引入的代價越大 |
| INF-3 | 色彩系統 | `Theme.colors.data` 只有分類色；`Encoding.color.by` 只有 index / series / category / dataset | 熱力圖、矩陣、依數值上色需要連續色階；漲跌、正負需要語意色（依地區：紅漲綠跌或綠漲紅跌）；Legend 需要連續色條 |
| INF-4 | 時間軸 | 類別軸只有等距排列，程式中沒有時間比例尺 | 日期折線、K 線、燃盡圖、甘特圖、日曆熱力圖；需支援「連續時間」與「依資料點排列、跳過空檔（休市）」兩種模式 |
| INF-5 ✅ | multivariate 類別對齊 | 已完成：各 series 共用全域類別順序（同 grid），series 沒有的類別不補空資料 | multivariate 搭配類別軸或時間軸時才不會錯位 |
| INF-6 | 類別軸 + multivariate 的繪圖方式 | GridPlot 只吃 grid、ScatterPlot 沒有類別軸 | K 線、範圍面積、甘特圖的基礎；評估新 Plugin（暫稱 RangePlot）或讓 GridPlot 的軸與縮放 Layer 共用 |
| INF-7 | Plugin 層級的 encoding 覆寫（評估；已改為 `encoding.value.fold`，見 [提案](proposals/INF-7-value-fold.md)） | encoding 整張圖共用一組，`value` 只能指定一個欄位 | 同一份資料，成交量長條取 `volume`、均線取 `close` |
| INF-8 | 數字與日期格式、語系 | `tickFormat` 為字串或函式，沒有 Intl | 千分位、百分比、日期、萬/億等縮寫 |
| INF-9 | 跨 Plugin 互動狀態（評估） | 已有 highlight 與 `shared` | 多圖共用縮放與十字線、選取、刷選、下鑽 |

之後在擴充過程中補上（不阻擋圖表開發）：無障礙（aria、鍵盤、資料表替代內容；canvas 預設後更重要）、匯出 PNG / SVG、Theme 的字型與格線等設計參數、增量更新資料（即時資料）、對數與百分比數值軸、衍生資料（移動平均等轉換）。

## 九、未來的股票圖表 module（100 張圖完成後）

規劃為獨立的 plugin module（例如 `@orbcharts/plugin-stock`），建立在上述基礎架構之上。設計 INF 項目時需納入以下需求：

| 需求 | 對應的基礎架構 |
|---|---|
| 一根 K 棒一筆（`date, open, high, low, close, volume`） | multivariate + `ohlcDimensions`（INF-5、INF-6） |
| 休市、假日不佔空間，台股午休 | 時間軸的「跳過空檔」模式、時區與交易時段（INF-4） |
| 紅漲綠跌 / 綠漲紅跌 | 色彩系統的語意色，預設依 locale（INF-3） |
| 價格、成交量、技術指標多面板，共用時間軸與縮放、十字線同步 | 跨 Plugin 互動狀態、不等高的面板排列（INF-9） |
| 即時行情更新最後一根 K 棒 | 增量更新資料 |
| 均線、布林通道、MACD、KD 等技術指標 | 衍生資料（轉換）機制 |
| 長期股價、多檔比較 | 對數與百分比數值軸 |
| 價格精度、成交量縮寫 | 數字格式與語系（INF-8） |

只屬於股票的部分留在 module 內，不需改 core：K 線變型（OHLC、Heikin-Ashi、Renko、點數圖）、技術指標的計算、最新價標籤、成交量分價、區間導覽列、畫線工具。

## 十、建議實作順序

1. **Wave 0：基礎架構**（INF-1 ~ INF-9），完成後再分派圖表任務。
2. **Wave 1**：快速可做（註冊 `BarsPN`、`Waffle`、`Indicator`）、P1 共用 Layer（`ReferenceLine` / `ReferenceArea`、`ValueLabel` / `EndLabel`、堆疊參數），以及新 Plugin 骨架（`DistributionPlot`、`MatrixPlot`）。
3. **Wave 2**：P2 圖表與新 Plugin（`RangePlot`、`PolarPlot`、`TimelinePlot`），並抽出力導向泡泡核心 `createForceBubbles`。
4. **Wave 3**：Orb 特色系列與 P3 進階圖表。
5. **Wave 4**：需外部函式庫的獨立 module。

任務拆分、可並行的範圍、驗收標準與建議模型見 [hundred-charts-tasks.md](hundred-charts-tasks.md)。

## 待討論

- `RangePlot` 的命名，以及是新 Plugin 還是讓 GridPlot 的軸、縮放 Layer 也能吃 multivariate（INF-6）。
- `DistributionPlot` 使用 multivariate（每筆一個樣本）是否足夠；箱型圖若要直接輸入統計值，以 `boxDimensions` 支援。
- `MatrixPlot` 是否支援 graph 資料，或鄰接矩陣放在 NetworkPlot。
- ~~Plugin 層級 encoding 覆寫（INF-7）是否採用~~：改為 encoding 層的 `value.fold`，K 線用 multivariate、成交量與均線用 fold（INF-7 已完成）。

# Changelog

本檔案記錄 OrbCharts 各版本對使用者有影響的變更。

格式參考 [Keep a Changelog](https://keepachangelog.com/zh-TW/1.1.0/)，版號遵循 [Semantic Versioning](https://semver.org/lang/zh-TW/)。
日期為台灣時間（UTC+8）。推送 `v*` tag 時，GitHub Action 會以該版本段落建立 GitHub Release。

分類：`Added` 新增、`Changed` 變更、`Deprecated` 不建議使用、`Removed` 移除、`Fixed` 修正、`Security` 安全性。

## [Unreleased]

## [5.3.0] - 2026-12-23

八個套件一併升至 5.3.0。**本次例外在次版本調整預設外觀，屬於有限度的破壞性變更。** 自動升級的專案請確認分類圖例與區域圖的畫面。

### Added

- Legend 支援矩形、實心圓、空心圓、線條、實心圓折線、空心圓折線、區域與三角形八種圖示。所有內建繪圖 Plugin 均支援自動判斷，也可用 `Legend.symbol` 統一指定，或在自訂 `items` 逐項設定 `symbol`。新增 `symbolWidth`、`symbolHeight`、`symbolRectRadius` 與連續色條的 `colorBarThickness`。
- 官網新增淺色、深色與跟隨系統的外觀設定，首次造訪維持淺色。展示與遊樂場圖表預設跟隨網站外觀，仍可透過網址的 `mode` 單獨指定圖表明暗。

### Changed

- 分類圖例預設改為 `symbol: 'auto'`，會跟著可見圖層與圓點樣式更新。圖示尺寸可能影響換行與繪圖區留白。要保留原本的色塊請設定 `new Legend({ Legend: { symbol: 'rect' } })`。
- `GridPlot.Area` 的 `linearGradientOpacity` 預設值從 `[1, 0]` 改為 `[0.45, 0.05]`。未指定此參數的區域圖會改用較淡的漸層，末端保留 5% 不透明度。若要保留原本的外觀，請設定 `Area: { linearGradientOpacity: [1, 0] }`。
- 官網網址改為 <https://orbcharts.org>，GitHub repo 移至 <https://github.com/upstairs0102/orbcharts>。舊官網 `bpbase.github.io/orbcharts` 不再提供，請更新書籤與連結。套件名稱與安裝方式不變。
- 官網首頁 Hero 的線條會隨光點掃過而隆起，離開後逐漸回到平面。橙色軌道向外延伸，光暈加大，淺色模式加深藍紫線條。只繪製可見的曲面，捲出畫面或切換分頁時暫停動畫。系統偏好減少動態效果時顯示靜止曲面。
- 官網首頁 Hero 的光點在滑鼠靠近時沿軌道緩慢跟隨，移遠後繼續往返。拖曳離軌後仍可自由跟隨滑鼠，新增「讓光點回到軌道」按鈕。
- 官網手機版首頁縮短 Hero 留白。單欄版面將共用資料表收進右側「編輯資料」頁籤，編輯時暫停輪播並即時更新圖表。桌面版維持雙欄顯示。

### Deprecated

- Legend 的 `listRectWidth`、`listRectHeight`、`listRectRadius` 保留相容性，分別改用 `symbolWidth`、`symbolHeight`、`symbolRectRadius`。連續色條粗細改用 `colorBarThickness`。設定舊參數且省略 `symbol` 時維持矩形，新舊參數並存時以明確設定的新值優先。

### Fixed

- 修正在 LINE 等通訊軟體分享官網根網址時，預覽顯示「Redirecting to /en…」。現在會顯示 OrbCharts 的標題、說明與圖片。

## [5.2.0] - 2026-12-19

所有套件都依賴 `@orbcharts/core` 的確切版本，因此 `orbcharts`、`@orbcharts/core`、`@orbcharts/theme-basic` 及五個 Plugin 套件一併升至 5.2.0。本版沒有破壞性變更，使用多個套件時請一併升級，避免安裝多份 core。

### Added

- Core 的 `series` 與 `grid` 資料在使用 `value.fold` 時新增選用欄位 `fold: { name, from, series }`，記錄展開項目的名稱、來源欄位及展開前的 series。Plugin 不必再拆解「原本的 series + 空白 + name」的合併名稱。未使用 `fold` 的資料不變，既有的 `series`、`id`、`value` 與排序維持原樣。

## [5.1.0] - 2026-12-19

`orbcharts`、`@orbcharts/core`、`@orbcharts/theme-basic` 及五個 Plugin 套件統一升至 5.1.0。使用多個套件時，請一併升級。

> **升級前請注意：本次例外在次版本引入破壞性變更。** 如果專案使用 `^5.0.0` 等允許自動升級的範圍，請在更新前檢查下列設定。

- **TypeScript**　原先以 `ChartOptions` 表示完整設定的程式請改用 `ResolvedChartOptions`。新版 `ChartOptions` 用於建構圖表，只有 `theme` 必填，直接讀取 `options.size.width` 等欄位時可能出現型別錯誤。
- **分面**　將 `separateSeries: true` 改為 `separateBy: 'series'`，`separateName: true` 改為 `separateBy: 'name'`。關閉分面改用 `'none'`。舊開關不再生效，同時按系列和名稱分面沒有等價替代。詳見[遷移指南](https://orbcharts.org/zh/docs/guides/multi-chart-layout)。
- **強調效果**　NetworkPlot 預設選取一階鄰居，若只要單筆請指定 `styles.highlightTarget: 'datum'`。淡化方式與部分預設透明度也已改變，詳見 Changed。
- **圖軸**　請核對格線、零值線、共用標題與留白，尤其是雙軸圖和手動調整過標題的圖表。舊的圖軸開關仍可使用，替代設定見 Deprecated。

### Added

- Core 新增 `RawDatumBase` 表示單筆原始資料的固定欄位，可用 `RawDatum<Fields>` 指定來源欄位。繪圖資料以 `RenderDatum<ModelType, ExtraFields>` 擴充模型欄位。

- GridPlot、RankPlot、RacingPlot、PolarPlot、MatrixPlot、PartitionPlot、OrbitPlot、SetPlot 與 WordCloudPlot 新增 `visibleSeries: 'all' | string[]`。預設顯示所有系列，可用完整系列名稱選取一般資料或 `value.fold` 展開的系列，再以 `visibleFilter` 篩選資料列。
- ScatterPlot 與 ScatterPlotWithHexbin 支援 `separateBy: 'category'`。同一類別的多個系列共用一格，各格共用 X、Y、泡泡大小與分箱筆數色階。預設仍合併顯示。
- GridPlot、ScatterPlot 與 RangePlot 新增 `separateBy: 'none' | 'series'`，可在同一資料集內依系列分面。用 `PanelLabel: {}` 顯示各系列標題，預設關閉。合併時保留分面設定並釋放標題空間。
- GridPlot、RangePlot、RankPlot、ScatterPlot、RacingPlot、DistributionPlot、MatrixPlot、TimelinePlot 與 PolarPlot 的圖軸標題新增 `titlePosition`、`titleRotate`、`titleTextAnchor`、`titlePadding`。設為側邊置中時，左、右軸標題分別自動旋轉 −90° 與 +90°。
- RacingPlot、TimelinePlot、DistributionPlot 和 MatrixPlot 的直角座標軸可分開設定短刻度、格線與文字。RacingAxes 的 X、Y 軸可獨立覆寫共用的 `tickPadding`。PolarAxis 新增 `tickTextVisible` 與 `tickTextColorType`。
- RangePlot、RankPlot 和 ScatterPlot 的圖軸可獨立設定短刻度、格線與刻度文字，短刻度和格線預設為 `'auto'`。RangePlot 數值軸及 ScatterPlot 的 X、Y 軸各自支援零值線。
- GridPlot 的 CategoryAxis、ValueAxis、StackedValueAxis 可獨立設定短刻度、格線和刻度文字。`tickVisible`、`gridLineVisible` 支援 `true`、`false` 和預設值 `'auto'`。數值軸新增 `zeroLineVisible` 與 `zeroLineColorType`，即使刻度略過 0 仍可標示零點。
- core 新增 `getExplicitLayerParams`，供自訂 Layer 從原始參數快照取得使用者明確設定的欄位。

### Changed

- 官網以共用的 RawData 欄位介紹資料格式，補齊各 Plugin 的欄位需求。五種資料模型的說明移到進階章節，舊文件網址仍可開啟。

- **Breaking change**　FlowPlot 和 SetPlot 的 `styles.unhighlightedOpacity` 預設由 `0.25` 改為 `0.3`。無關流量帶與集合填色改用不透明度上限，原始不透明度比上限低時維持原值。明寫 `0.25` 可保留舊參數值，無法完全還原舊版乘法效果。兩者仍預設以 `'datum'` 選取，保留 `'group'` 和 `'category'` 的既有比對方式。
- **Breaking change**　NetworkPlot 的 `styles.highlightTarget` 預設改為 `'adjacent'`。節點會連同一階鄰居與直接連線一起強調，弧線與弦帶會連同兩端節點一起強調。力導向圖若只要單筆選取，請明寫 `'datum'`。Chord、ArcDiagram 明寫 `'datum'` 時不再展開鄰居，若要保留原本的相鄰效果，請改用 `'adjacent'` 或省略設定。其他繪圖 Plugin 的 `highlightTarget` 預設仍為 `'datum'`。
- **DistributionPlot、MatrixPlot、TimelinePlot、OrbitPlot、PartitionPlot 與 HierarchyPlot 的強調效果更新**。`styles.highlightTarget` 預設仍為 `'datum'`。固定大小的點與樹節點在直接命中時放大，既有描邊同步加粗。分箱和統計圖形與所屬樣本聯動，Tree 與 ForceTree 強調直接相接的線。玫瑰圖可從標籤選取扇形。淡化不透明度改用上限，原本較淡的圖形不會變亮。設為 `'none'` 可關閉整個 Plugin 的強調，無法逐一關閉放大或連線效果。
- **ScatterPlot、ScatterPlotWithHexbin、RankPlot、RacingPlot、RangePlot 與 PolarPlot 的預設強調效果改變**。`styles.highlightTarget` 仍為 `'datum'`。相關線段加粗、色帶與雷達圖填色加深，直接命中的固定大小圓點放大，既有描邊同步加粗。六角箱會聯動箱內資料，競賽長條與氣泡依目前影格選取。無關圖形的不透明度以 `unhighlightedOpacity` 為上限。需要整系列聯動時可用 `'series'`，關閉強調可用 `'none'`。
- **GridPlot 的預設強調效果改變**。`styles.highlightTarget` 仍為 `'datum'`，Line、Area、StackedArea 會強調包含該筆資料的整段圖形，資料標籤同步淡化。只有直接命中的固定大小資料點半徑增加 2 px、既有描邊加粗 1 px，長條與氣泡維持原尺寸。`unhighlightedOpacity` 改為淡化後的不透明度上限。使用 `'series'` 可讓同系列的點全部保持清楚，`'none'` 可關閉整個 Plugin 的強調效果。
- **GridPlot 與 ScatterPlot 分面共用軸標題**。每條軸的標題預設在整組外側置中，垂直軸在左側旋轉 −90°、右側旋轉 +90°。既有分面不再逐格重複標題，刻度仍逐格顯示。顯示 `PanelLabel` 時，自動列間額外留白由 8 px 增為 16 px。指定的列距與欄距保持原值。三種分面圖的面板標題在標題區內垂直置中，過長時以省略號截短。
- **水平軸端點標題改在刻度外側另起一行**，預設沿繪圖區邊緣向內對齊。原本為標題預留的側邊空間可能縮小，上下留白可能增加。曾手動指定 `titleTextAnchor` 或 `titleOffset` 的圖表請核對對齊位置。
- **圖軸標題的預設位置、字重與留白改變**。一般軸標題放在遠離兩軸交會處的端點，垂直軸標題水平向右延伸。GridPlot 橫向長條圖的數值軸在上方時，類別標題移到底端。可用 `titlePosition: 'start'` 固定在頂端，左軸可用 `titleTextAnchor: 'end'` 恢復向左延伸。標題間距預設為 8 px，可能改變可用繪圖區，既有 `titleOffset` 的位移方向保留。
- 排名軸及時間軸標題改用粗體。共用尺度標題置中，矩陣列標題改為左側置中並旋轉 −90°，時間軸標題改為下方置中。競賽折線的水平標題移到右端，競賽長條的系列標題隨數值軸換側。
- **競賽圖、時間軸、分布圖與矩陣圖預設外觀改變**。競賽類別軸只顯示文字，數值軸以零值線標示 0。連續時間軸預設顯示格線。分布圖啟用直方圖時 X 軸改用短刻度，每列頻數軸自動選取整數刻度並顯示水平格線與柱底零值線。停用直方圖後 X 軸改用格線。矩陣圖與分布圖的刻度文字間距改為 20 px，可用繪圖空間可能縮小。
- **RangePlot、RankPlot 和 ScatterPlot 預設外觀改變**。等距類別軸與排名軸只顯示文字，數值軸以 `primary` 標示可見零點。同面板、同方向的數值軸跨 Plugin 也只保留主要格線，例如 RangePlot 左軸與 GridPlot 右軸疊圖時，右軸改用短刻度。軸線改用 `secondary`。`tickPadding` 從繪圖區邊界量到文字錨點，原先包含短刻度長度的留白會縮小，圖形位置可能改變。
- **GridPlot 預設外觀改變**。等距類別軸只顯示文字，連續時間軸加上格線，數值軸在可見範圍內以 `primary` 強調零點。同面板、同方向多條數值軸預設只保留主要軸的格線，次要軸改用短刻度，各自保留可見零點。需要保留多組格線時可在次要軸設定 `gridLineVisible: true` 和 `tickVisible: false`。一般軸線採用 `secondary`。`tickPadding` 從繪圖區邊界量到文字錨點，移除固定的 6 px 刻度留白，既有圖表的繪圖區及文字位置可能改變。

### Deprecated

- Core 保留舊型別別名。`RawDataColumn`、`DynamicDefaultRawDataFields`、`RenderDatumBase`、`ExtendableContext` 與 `PartialChartOptions` 依序改用 `RawDatum`、`DefaultRawFields`、`RenderDatum`、`ContextExtension` 與 `ChartOptions`。Layer 型別建議從 `@orbcharts/core` 或 `@orbcharts/core/types/Layer` 匯入，舊路徑 `types/Layers` 仍可使用。
- `ValidatorRule<T>` 改用 `ValidatorRules<T>`，單一規則與驗證選項的型別改名詳見[型別遷移表](https://orbcharts.org/zh/docs/api/typescript-types)。驗證規則物件的欄位與行為不變。

- RacingPlot.ValueAxis 與 TimelinePlot.TimeAxis 的 `tickLineVisible`、`tickFullLine`、`tickLineDashArray` 替代方式同 GridPlot。PolarAxis 的 `tickVisible`、`tickColorType` 仍控制徑向文字，建議改用 `tickTextVisible`、`tickTextColorType`。
- RangePlot 的 CategoryAxis、ValueAxis，RankPlot 的 CategoryAxis 和 ScatterPlot 的 XYAxes 保留舊開關及虛線設定，替代方式同 GridPlot。RankAxis 的 `seriesLabelPadding`、`seriesLabelColorType` 改用 `tickPadding`、`tickTextColorType`。
- GridPlot 的 `tickLineVisible`、`tickFullLine`、`tickLineDashArray` 保留相容性，改用 `tickVisible`、`gridLineVisible`、`tickDashArray`、`gridLineDashArray`。明確使用舊開關時不自動加上零值線，新參數逐欄優先。

### Removed

- **Breaking change** GridPlot、ScatterPlot 與 PartitionPlot 移除 `separateSeries`，不再讀取舊欄位。請將 `true` 改為 `separateBy: 'series'`，`false` 改為 `separateBy: 'none'`。建構時預設合併，切回合併時會使用完整繪圖區。請同步更新儲存的設定、`updateParams()` 及 `getParams()` 的讀取邏輯。
- PartitionPlot 同時移除 `separateName`。單獨啟用時改用 `separateBy: 'name'`。舊版同時開啟系列與名稱的組合分面沒有等價選項，需選擇單一分組欄位或使用獨立圖表。

### Fixed

- 修正同一資料集由多個 Plugin 分別繪製時，滑鼠移入一個圖形，其他沒有符合資料的 Plugin 仍全部保持清楚的問題。使用 `visibleSeries`、`visibleFilter` 或 `value.fold` 的組合圖會同步淡化無關圖形。`highlightTarget: 'none'` 保持原樣。
- 修正 core 處理二維陣列的 `graph` 資料時，省略 `dataset` 會遺失連線的問題。NetworkPlot、FlowPlot 與 MatrixPlot 的鄰接矩陣現在會將節點和連線依相同規則分組，並在各自的資料集內配對端點。
- 修正 NetworkPlot 明寫 `highlightTarget: 'datum'` 且有 `highlightDefault` 時，移入另一個 dataset 會讓未選取節點重複淡化的問題。移出後恢復原本的預設選取。
- 修正 NetworkPlot 指定的 dataset 尚未載入或被清空時，因讀取不存在的節點而中斷資料更新的問題。
- 修正 FlowPlot 與 SetPlot 在點擊圖形、移動滑鼠或更新 Layer 參數時遺失高亮，以及 SVG 流量帶置頂後移出未還原的問題。過濾掉的預設目標不再讓整張圖變淡。WordCloudPlot 會在更新排版後重新核對可見單字，避免留下無效的淡化狀態。
- 修正 NetworkPlot 在 SVG 模式更新 ArcDiagram 或 Chord 的 Layer 參數後，舊圖形與滑鼠命中區域重複保留的問題。
- 沿同一條折線或區域移動時，強調的資料點會跟隨最近的類別。GridPlot 的 Point 不再將缺值畫成零點，SVG 的 `onlyShowHighlighted` 在首次移入前也會隱藏未選取的點。
- 修正 GridPlot、RangePlot 與 RankPlot 的 `CategoryZoom` 在縮放後拖曳時，可見類別數量忽多忽少的問題。等距類別軸平移到資料邊界時也會保留原本的類別數量。
- 修正 ScatterPlot 同時更新資料與分面排列時，新面板刻度短暫沿用前一份資料的數值範圍，造成刻度與資料點、命中位置不一致的問題。
- ScatterPlot 忽略 X 或 Y 缺值或無效的觀測，避免在零點產生圖形或命中區。篩選掉整個系列後，後續系列仍留在原本的格位。
- 修正 Tooltip 第一次移入資料點時可能沒有顯示，以及移至其他資料點時可能短暫沿用上一筆內容的問題。
- RangePlot 的數值軸設在右側時，類別輔助線與縮放中心跟隨反向的類別順序。指標從背景移入圖形時，輔助線保持顯示。
- ScatterPlot 的 XYGuide 和 XZoom 依實際面板邊界定位，排除面板間距與空格。XYAxes 在尺寸改變時等候符合新尺寸的比例尺，避免刻度與資料點不同步。切換圖層時，FramePlayer 會清除原有年份文字，避免重疊。
- GridPlot 依系列分面時，隱藏系列會保留原格位，提示框只列出該面板的資料。折線與區域圖的指標位置、類別輔助線及縮放中心依實際面板位置及間距計算。修正 SVG 長條在首次顯示時從試排位置移動的問題。
- 修正類別軸標題靠近端點時，部分寬度下刻度自動旋轉與可用寬度互相影響，讓日期刻度角度反覆改變並裁切標題的問題。
- 修正多組長條圖在部分視窗尺寸下，分面縮放後的 SVG 刻度量測誤差造成自動留白反覆增減 1 px、圖表上下抖動的問題。分面圖首次顯示前會等刻度與面板間距完成試排，避免窄容器中的圖軸在載入後移動。
- 競賽折線圖在首幀繪製前為線尾標籤預留空間。官網快速捲出尚在試排的圖表時，不再保存只有圖軸的縮圖。
- 修正 ScatterPlot 在縮放後因刻度文字寬度改變而再次移動資料點，導致拖曳起點與圖軸短暫錯位。
- 修正 GridPlot 的格線覆蓋軸線。重合線段依零值線、軸線、格線的順序保留一條，不受 Layer 開關順序影響。

## [5.0.3] - 2026-12-09

所有套件都依賴 `@orbcharts/core` 的確切版本，因此一併發布：`@orbcharts/core` 5.0.2、`@orbcharts/theme-basic` 5.0.2、`@orbcharts/plugin-basic` 5.0.3、`@orbcharts/plugin-density` 5.0.3、`@orbcharts/plugin-flow` 5.0.2、`@orbcharts/plugin-set` 5.0.2、`@orbcharts/plugin-wordcloud` 5.0.2 與 `orbcharts` 5.0.3。

### Changed

- 官網遊樂場在手機上將工具列分成靠左對齊的兩列，保留圖表名稱，並以圖示搭配「功能選單」文字顯示面板入口。亮暗模式沿用 Dataset 頁籤的選取樣式。

### Fixed

- 修正 `graph` 資料中不同 `id` 但同名的節點會互相取代的問題：連線的 `source`、`target` 依節點 `id` 對應，以 `name` 指定節點時，同名者取第一個節點，`name` 也不再覆蓋其他節點的 `id`。原本只有最後一個同名節點有連線（而且是第一個同名節點的連線），其他同名節點的連線會被遺漏。

- 官網首頁的圓環底圖在不同螢幕像素倍率下都保留相同的放大裁切構圖。

## [5.0.2] - 2026-12-08

適用套件為 `@orbcharts/plugin-basic`、`@orbcharts/plugin-density` 與 `orbcharts`。

### Changed

- 官網展示頁在窄螢幕使用單列橫向導覽，捲動切換圖表區塊時會自動顯示目前的選項。

### Fixed

- 修正 GridPlot 與 ScatterPlot 在繪圖區短暫縮至零時產生無效縮放值。有軸圖表在隱藏狀態下試排圖軸，首次顯示時直接套用量測完成的留白。GridPlot 與 ScatterPlot 的 SVG 與 Canvas 資料圖形從正確的座標開始進場，官網展示頁分幀建立同時進入視窗的縮圖，並在中等寬度使用三欄，為軸標題保留足夠空間。

- 官網展示頁與遊樂場範例選單會釋放滑出可視區附近的預覽圖表，捲回時直接顯示已繪製的縮圖，降低手機記憶體用量並避免重播進場動畫。

## [5.0.1] - 2026-12-07

### Fixed

- 修正自訂 Plugin 的 validator 型別，讓 TypeScript 能推論 Plugin 與 Layer 的部分更新。修正 ScatterPlot 計算範圍時將缺值視為零的情形。

- 修正公開宣告檔在嚴格 TypeScript 與 NodeNext 專案中的解析，以及個別套件的 CommonJS 入口。
- 修正 NetworkPlot 初始化縮放時讀取未解析的 SVG 尺寸，以及玫瑰圖標籤更新後仍執行舊的碰撞計算。
- SetPlot 改用維護中的 Venn 版面實作，移除舊依賴鏈；既有資料與參數可沿用。

## [5.0.0] - 2026-12-07

### 從 4.x 升級

從 4.1.1 升級至 5.0.0 時，請檢查以下用法。

- 需要保留 4.x 並排長條的固定系列位置時，請設定 `Bar: { groupLayout: 'fixed' }`。
- 圖軸標題的 `label`、`labelOffset`、`labelColorType` 改為 `title`、`titleOffset`、`titleColorType`。例如 `CategoryAxis: { title: "季度" }`；雙軸分別設在 `xAxis` 和 `yAxis`。標題預設留空。競賽長條的 `SeriesLabel.title` 控制排名軸標題；每列系列名稱仍由 `seriesLabel…` 參數控制。

- PartitionPlot 的 `separateSeries: true`、`separateName: true` 分別改用 `separateBy: 'series'`、`separateBy: 'name'`。舊參數仍相容。
- **建立圖表時必須指定主題**：使用整合套件時加入 `import { classic } from 'orbcharts'`；分開安裝時則從 `@orbcharts/theme-basic` 匯入，再用 `new OrbCharts(el, { theme: classic, data, plugins })` 沿用 4.x 的前 10 個類別色。原本只傳局部主題時，可在建立後用 `chart.updateTheme(原設定)` 套用；只改明暗模式也可直接傳 `theme: { ...classic, colorScheme: 'dark' }`。
- **自行呼叫格式函式**：類別軸的 `tickFormat` 與輔助線的 `labelTextFormat` 預設為 `'auto'`。若從 `getParams()` 取出 formatter，請先用 `typeof formatter === 'function'` 判斷再呼叫；若只需顯示圖表標籤，可直接交由圖層格式化。
- **隱藏類別軸但保留游標標籤**：在該 Plugin 明確設定 `CategoryGuide: { labelVisible: true }`。預設的 `'auto'` 會跟隨 CategoryAxis 的顯示狀態。
- **直接在瀏覽器載入 ES 模組**：若原本只複製單一 `dist/*.es.js`，請改用 bundler 從套件名稱匯入，或改載入自帶相依套件的 UMD 檔。新的 ES 入口會引用 `dist/es/` 下的模組與外部套件。

**Plugin 與 Layer 參數更名**。建立圖表與呼叫 `updateParams()` 時都使用新鍵名，既有設定值可直接搬移。

| 適用範圍 | 舊名稱 | v5 名稱 |
| --- | --- | --- |
| CategoryGuide、XYGuide | `showLabel`、`showLine` | `labelVisible`、`lineVisible` |
| 座標軸刻度線 | `tickFullLineDasharray` | `tickLineDashArray` |
| 泡泡的數值透明度範圍 | `valueLinearOpacity` | `opacityRange` |
| 分面容器 | `container.columnAmount`、`container.rowAmount` | `container.columns`、`container.rows` |
| 泡泡與玫瑰圖的大小映射 | `arcScaleType` | `sizeScaleType` |
| 泡泡大小倍率 | `sizeAdjust` | `sizeFactor` |
| PieLabel、RoseLabel 的質心倍率 | `labelCentroid` | `labelCentroidFactor` |
| RacingPlot 自動播放 | `autorun` | `autoplay` |

**排名 Plugin 更名**：將 import 與建構式的 `RankedPlot` 改為 `RankPlot`。公開型別前綴由 `RankedPlot` 改為 `RankPlot`（例如 `RankPlotPluginParams`），預設常數前綴改用 `DEFAULT_RANK_PLOT_`。事件的 `pluginName` 與儲存設定中的 Plugin 名稱也請改為 `RankPlot`。例如，4.x 的 `new RankedPlot({ RankedBubble: {} })` 在 v5 寫成 `new RankPlot({ RankBubble: {} })`。

**Layer 更名**：建立圖表、更新設定或依名稱操作圖層時，請依下表替換鍵名。公開參數型別也採用新 Layer 名稱，既有設定值可沿用。

| Plugin | 舊名稱 | 新名稱 |
| --- | --- | --- |
| RankPlot | `RankedBubble` | `RankBubble` |
| GridPlot | `BarsPN` | `DivergingBar` |
| GridPlot | `LineArea` | `Area` |
| GridPlot | `StackedLineArea` | `StackedArea` |
| PartitionPlot | `Indicator` | `GaugeNeedle` |
| PartitionPlot | `PieEventText` | `CenterText` |
| RacingPlot | `CounterText` | `FrameLabel` |
| CategoricalPlot → GridPlot | `RaisedBubble` | `CategoryBubble` |
| HierarchyPlot | `TreeMap` | `Treemap` |

例如，`new RankPlot({ RankedBubble: options })` 改寫為 `new RankPlot({ RankBubble: options })`，`plot.showOnly('RankedBubble')` 改為 `plot.showOnly('RankBubble')`。已儲存的設定和事件處理器中比對的 `layerName` 也請一併替換。

參數型別的新名稱為 `<Plugin><新 Layer 名稱>Params`。其中 `GridPlotBarPNParams` 改為 `GridPlotDivergingBarParams`，`CategoricalPlotRaisedBubblesParams` 改為 `GridPlotCategoryBubbleParams`。若直接匯入預設值常數，請把名稱中的 `RANKED_BUBBLE`、`LINE_AREAS`、`INDICATOR`、`PIE_EVENT_TEXT`、`COUNTER_TEXT`、`TREE_MAP` 分別替換為 `RANK_BUBBLE`、`AREAS`、`GAUGE_NEEDLE`、`CENTER_TEXT`、`FRAME_LABEL`、`TREEMAP`。

v5 移除 `CategoricalPlot`。將 `new CategoricalPlot()` 改為 `new GridPlot({ CategoryBubble: {}, CategoryAxis: {}, ValueAxis: {} })`，資料與 encoding 可沿用。公開型別改用 `GridPlotCategoryBubbleParams`，預設常數改用 `DEFAULT_GRID_PLOT_CATEGORY_BUBBLE_PARAMS`。事件使用 `pluginName: "GridPlot"`，泡泡目標與 visibleFilter 的輸入為 grid 資料。原本使用右側數值軸時，將 `valueAxisPosition: 'right'` 改為 `ValueAxis: { opposite: true }`。若要維持 200 毫秒的動畫，請設 `styles.transitionDuration: 200`。

### Added

- 自訂 Layer 可在定義中設定 `reuseSetupOnParamsChange: true`，透過 `layerParams$` 接收更新並保留 setup 狀態。預設仍在參數變更時重建 setup。

- RacingPlot 新增 RacingLine、RacingAxes 與競賽折線圖範例，雙軸依主題繪製並可用 tickPadding 調整刻度文字間距，線尾圓點可切換顯示並調整半徑、填色及外框，支援 SVG、Canvas、線尾延伸與暫停續播。

- Waffle 新增 gridColumns、gridRows（預設 10 × 10）、valueMode（percentage 或 count）與 fillDirection（預設 horizontal，可設為 vertical 逐欄填色）。每面板最多 10,000 格，超過時提示並略過繪製。

- RankPlot 新增預設半徑為 8 px、依資料色填滿的 RankPoint，可與 RankLine 組成凹凸圖。原泡泡版本以凹凸泡泡圖保留。

- `PartitionPlot.separateBy` 支援依名稱、類別或系列分圖。圓餅圖與鬆餅圖可用共用的 `PanelLabel` 顯示各格的分圖值。
- `PartitionPlot.Bubble` 支援個別泡泡與系列群的自然或棋盤排列，可設定棋盤列數（`gridRows`）、欄數（`gridColumns`）及升降冪。排名預設由大到小，分群排名依系列內可見泡泡的數值總和排列，切換排序時整群一起移動。切換分群、排列與半徑比例尺時，既有泡泡從目前位置與尺寸接續動畫。
- Legend 新增 `items`，可指定分類圖例的文字與主題色，例如 K 線圖的上漲、下跌與平盤。
- Hexbin 搭配 Legend 時顯示目前六角箱計數的連續色階，縮放與篩選時同步更新。
- 六角密度圖新增 `Hexbin.countLabel`，可自訂 Tooltip 計數欄名；預設依圖表語系顯示「筆數」或 `Count`。
- `orbcharts` 統一匯出 core、theme-basic 與 plugin-basic；density、flow、set、wordcloud 維持按需安裝。
- 新增 `@orbcharts/theme-basic`，具名匯出 17 組可共用的唯讀主題，每組含淺色與深色各 20 個類別色。官網展示以 `pulsar` 起始。
- **依數值上色**：`encoding.color.by` 新增 `'value'`，搭配 `scale`（`'sequential'` / `'diverging'`）、`domain`（`'auto'` 或 `[min, max]`）、`midpoint`、`dimension`（multivariate 使用的維度）。core 依數值算出每筆資料的顏色，既有以 `'data'` 取色的 Layer 不需修改即可套用，可用於熱力圖、依數值深淺上色的 Treemap、泡泡等。色票之間在 OKLab 色彩空間插值。
- Theme 的 `colors` 新增 `sequential`、`diverging` 色階與 `trendColors` 紅綠語意色，並可用 `positive`、`negative` 個別覆寫，各主題均提供亮暗兩套設定；Theme 新增 `trendColor: 'auto' | 'redUp' | 'greenUp'`（紅漲綠跌或綠漲紅跌，決定語意色的預設值）。`ColorType` 新增 `'positive'`、`'negative'`。
- Legend 新增連續色條：`legendType: 'auto' | 'category' | 'continuous'`（預設 `'auto'`，依數值上色時自動顯示色條）、`valueFormat`（色條的數值格式）。
- **語系**：`new OrbCharts(el, { theme: classic, locale })`（預設 `'auto'`，使用瀏覽器語系）、`chart.updateLocale()`、`chart.getLocale()`，以及 `ChartContext.locale$`。語系決定數字的預設格式，並讓 Theme 的 `trendColor: 'auto'` 在台灣、中國語系使用紅漲綠跌。
- **數字格式**：數值類格式參數（數值軸的 `tickFormat`、RacingPlot `ValueLabel` 與 Legend 的 `valueFormat`、ScatterPlot `XYGuide` 的 `labelTextFormat`）新增預設格式 `'auto'`、`'compact'`（依語系縮寫，如「1234.6萬」、「12.3M」）、`'percent'`、`'integer'`，以及 `Intl.NumberFormatOptions` 物件寫法；字串與物件寫法可序列化。新增型別 `NumberFormat`、`DateFormat`。
- Tooltip `renderFn` 的 `utils` 新增 `formatNumber(value, format?)`，依圖表語系格式化數字。
- core 新增 `ChartContext.colorScale$`（依數值上色的色階資訊）與色彩工具 `createColorScale`、`createColorInterpolator`、`resolveThemeColors`、`resolveColorScheme`。
- **時間類別**：`encoding.category.type: 'time'`（預設 `'text'`），類別值可以是 `Date`、epoch 毫秒或 ISO 8601 字串（只有日期或沒有時區的字串視為當地時間）；解析結果寫入資料的 `categoryTime`，`category.sort` 新增 `'time'`（依時間先後）。資料依類別索引等距排列（跳過週末、休市等沒有資料的時間），GridPlot、RankPlot 的類別軸依時間單位選擇刻度（刻度落在每個單位開始後的第一筆資料，縮放後自動換成較細的單位），標籤依語系顯示日期；`ticks` 新增 `{ every, step? }` 指定時間間隔，`tickFormat` 與 CategoryGuide 的 `labelTextFormat` 接受 `DateFormat`。CategoryGuide 標籤與 Tooltip 標題也以日期顯示。core 新增 `parseTimeValue`、`formatTimeKey`、`sortNamesByTime`、`applyCategoryTime`。
- Tooltip `renderFn` 的 `utils` 新增 `formatDate(date, format?)`、`formatCategory(datum, format?)`。
- **RangePlot**：新的圖表 Plugin，以類別軸與數值軸呈現 multivariate 資料的數值範圍。提供 `RangeBar`（浮動長條，例如每月最低～最高氣溫；svg 與 canvas）、`CategoryAxis`、`ValueAxis`、`CategoryGuide`、`CategoryZoom`。Layer 以 `rangeDimensions` 等維度參數指定使用的維度（`'auto'` 或維度的 `name`／索引），數值軸範圍依顯示中的 Layer 使用的維度計算，預設依資料的最小值～最大值（不從 0 開始）。
- `encoding.multivariate` 的維度新增 `type: 'number' | 'time'`（預設 `'number'`）：`'time'` 時以日期解析（`Date`、epoch 毫秒、ISO 8601 字串），值為 epoch 毫秒。
- **寬表格多數值展開**：`encoding.value.fold: 'none' | { from, name }[]`（預設 `'none'`）。一列有多個數值欄位時（例如 `month, revenue, growthRate`），series、grid 資料的每一列依序展開成多筆，series 為 `name`、value 為 `from` 欄位的值；資料本身也有 series 欄位時，series 名稱為「原本的 series + 空白 + name」。搭配各 Plugin 的 `visibleFilter` 可以用同一份寬表格畫雙軸圖、K 線加均線等；multivariate、graph、tree 資料不受影響。core 新增 `applyValueFold`、`resolveSeriesColorKeys`。
- **指定顏色**：`encoding.color.assign: 'auto' | Record<名稱, 色票索引 | 色碼>`（預設 `'auto'`），`color.by` 為 `'series'`、`'category'`、`'dataset'` 時指定名稱的顏色；色票索引隨 Theme 的淺色、深色切換，未指定的名稱略過已被指定的色票索引。core 新增 `getDatumColor`、`resolveNamedColor`。

- **共用類別軸（多面板）**：GridPlot、RankPlot、RangePlot 新增 `categoryLink: 'auto' | 'none' | string`（預設 `'auto'`）。同一組的 Plugin 同步縮放（在同組任一面板的繪圖區上都能縮放，之後加入的 Plugin 也套用目前的縮放）、同步 CategoryGuide 輔助線，並對齊繪圖區（不同名的 Plugin 也對齊）；`'none'` 或不同的群組名稱各自獨立。`'zoom'` 事件的 `data` 新增 `categoryLink`、`version`。
- 所有 Plugin 的 `styles.padding` 支援百分比字串（例如 `'30%'`，左右相對於圖表寬、上下相對於高），可把多個 Plugin 排成不同比例的面板。
- CategoryGuide 的 `labelVisible` 新增 `'auto'`（見 Changed）。
- GridPlot 新增 `categoryScale.scaleType: 'time'`。Line、Area、Point 可依實際經過時間定位，支援日曆刻度、縮放與輔助線。預設 `'band'` 維持等距排列。啟用不相容圖層時，GridPlot 會提示並暫時使用等距排列。
- GridPlot 新增 `DivergingBar`、`StackedArea` 與 `mirrorSeries`（預設 `[]`），可繪製正負值長條圖、堆疊區域圖與人口金字塔。鏡射系列的數值軸以零對稱，刻度顯示絕對值，Tooltip 保留原始值。
- GridPlot 的 `StackedBar`、`StackedArea` 與 `StackedValueAxis` 共用堆疊設定。
  - `stackNormalize` 預設為 `false`，啟用後各類別加總為 100%，數值軸的 `tickFormat: 'auto'` 顯示百分比。
  - `stackOffset` 可選 `'none'`、`'expand'`、`'wiggle'` 或 `'silhouette'`。`'wiggle'` 適合串流圖。
  - `stackGroups` 預設為 `'all'`，也可用 `string[][]` 指定並排的堆疊組別。`StackedBar.barPadding`（預設 `1`）控制組間距。`stackCenterSeries` 可將李克特量表的中立系列置於零點中央。
- GridPlot 新增 `WaterfallBar`、`Lollipop`、`Dumbbell` 與 `Marimekko`，皆支援 SVG、Canvas 與滑鼠互動。`Line.accumulate` 可繪製累計總和或累計百分比，`Line.lineDashArray` 可在兩種繪製模式設定虛線，預設為實線。
- GridPlot 新增 `ValueLabel`、`EndLabel`、`ReferenceLine` 與 `ReferenceArea`，支援橫向圖、分系列面板與類別縮放。
- PartitionPlot 新增 `Waffle`（含自訂圖示）、`Funnel`（含逐階轉換率）、`ProgressRing`（相對目標值的完成比例）與 `GaugeNeedle`（可疊加在 Pie 上的儀表指針），皆支援 SVG 與 Canvas。
- PartitionPlot 的 `Bubble.groupBy` 預設為 `'none'`，設為 `'series'` 可依系列聚集並在切換時重新排列。`Bubble.labelOnly`（預設 `false`）以資料色與依數值縮放的文字繪製泡泡標籤雲。`LiquidFill` 可用 SVG 或 Canvas 繪製水球，支援 `targetValue`、`waveAmplitude`、`waveCount`、`waveDuration` 與 `labelVisible`。
- ScatterPlot 新增 `QuadrantGuide`、`PointLabel` 與線性迴歸 `TrendLine`，支援 XZoom 與分系列面板。新增 `DensityContour` 與 `ConnectedLine` 繪製密度等高線與系列軌跡，並可搭配 `frameDimension`、`FramePlayer` 依數值或時間維度分幀播放。
- 新增 `DistributionPlot`。相同的 multivariate 樣本可繪製直方圖、箱型圖與抖動點圖，支援動態篩選與五數摘要輸入。另有四個 SVG／Canvas 圖層：
  - `SwarmBubble` 與 `Beeswarm` 依數值排列並避讓碰撞。前者可用 `sizeDimension` 與 `radiusRange` 縮放泡泡面積，後者使用固定半徑。
  - `Violin` 以高斯核密度估計繪製對稱輪廓，可與箱型圖疊合，支援 Silverman 頻寬或自訂 `bandwidth`。`Ridgeline` 以 `overlap` 調整各組分布曲線的重疊高度。
- 新增 `MatrixPlot`。grid 資料可繪製熱力圖、打卡圖與日曆熱力圖，支援 SVG、Canvas、Tooltip 與連續色階。`layout: 'adjacency'` 則以 graph 資料和 `HeatCell` 繪製有向鄰接矩陣。
- HierarchyPlot 新增 `Sunburst`、`Icicle`、`Tree` 與 `CirclePack`，皆支援 SVG 與 Canvas。`Tree.layout` 支援水平、垂直與放射排列。`Treemap.drilldown` 與 `CirclePack.zoomable` 支援點擊深入子層並以麵包屑返回。
- HierarchyPlot 的 `ForceTree` 可用 SVG 與 Canvas 繪製力導向樹。`collapsible` 預設為 `true`，收合節點顯示空心圈。`expandDepth`（預設 `'all'`）控制初始深度。節點、連線與標籤沿用 Tree 的參數，`force` 可設定 `linkDistance`、`chargeStrength`、`velocityDecay` 與 `collisionSpacing`。
- NetworkPlot 新增 `Chord` 與 `ArcDiagram`，支援 SVG、Canvas、懸停高亮與 Tooltip。`ForceDirected` 與 `ForceDirectedBubble` 新增 `layout: 'force' | 'radial' | 'circular'`（預設 `'force'`）及 `focusNode`（預設 `null`），可繪製放射狀、自我中心與環形網路。`GroupHull` 依 series 繪製群組外框與名稱，支援 `clusterStrength`，拖曳及縮放時會更新。
- RangePlot 新增 `Candlestick` 與 `RangeArea`。開高低收與區間端點可依維度名稱或索引指定，支援 SVG、Canvas 與依語系決定的漲跌色。
- 新增 `PolarPlot`，以 grid 資料繪製極座標圖表。`PolarAxis` 支援圓形或多邊形網格、放射軸線、徑向刻度與標籤自動留白。`Radar`、`RadialBar`、`RadialStackedBar` 支援 SVG 與 Canvas，放射堆疊可使用 `stackNormalize`、`stackOffset` 與 `stackGroups`。
- 新增 `TimelinePlot`。甘特圖與里程碑共用 multivariate 時間維度，支援連續時間軸、今天參考線、語系刻度及 SVG／Canvas 執行期切換。`TimeBubble` 依時間與數值維度排列泡泡，並避讓同列事件。
- RankPlot 新增 `RankLine`，在 `RankBubble` 下方以 `curveBumpX` 連接各類別排名，支援 SVG、Canvas、系列高亮與類別 Tooltip。`rankedScale.rankBy` 新增 `'auto' | 'total' | 'category'`。預設 `'auto'` 在顯示 RankLine 時逐類別排名，其他情況沿用可見範圍總和排名。
- 新增 `OrbitPlot`，以 series 資料繪製軌道泡泡。`radiusBy: 'series'`（預設）依系列分軌，`'value'` 讓數值越大的泡泡越靠近中心。`OrbitBubble` 支援 SVG、Canvas、`force`（聚集強度、速度衰減、碰撞間距）及 `bubbleLabel`。`OrbitRing` 以 SVG 繪製軌道線、標籤與刻度。
- RacingPlot 新增 `RacingBubble`，以當幀數值決定面積，全程沿用加總最大幀的比例尺。播放時泡泡會縮放並重新聚集。支援 SVG、Canvas，以及與 OrbitBubble 一致的 `force` 與 `bubbleLabel` 參數。
- 新增四個獨立擴充套件，皆支援 SVG、Canvas 與 Tooltip。
  - `@orbcharts/plugin-wordcloud` 提供 `WordCloudPlot` 與 `Words`，以 series 資料繪製可依詞頻縮放及旋轉的文字雲。
  - `@orbcharts/plugin-flow` 提供 `FlowPlot` 的 `Sankey` 與 `Alluvial`，以 d3-sankey 繪製 graph 資料，自動過濾循環邊，支援節點與流量帶高亮。
  - `@orbcharts/plugin-density` 提供 ScatterPlot 的 `Hexbin`，依螢幕像素半徑聚合可見資料，依箱內筆數著色。`@orbcharts/plugin-basic` 另匯出 `scatterPlotConfig`、`scatterPlotPanels`，供自訂圖層沿用面板及比例尺。
  - `@orbcharts/plugin-set` 提供 `SetPlot` 的 `Venn`，以 venn.js 繪製 series 資料。系列名稱以分隔符號（預設 `&`）標示交集，支援單一集合與高階交集的命中及高亮。

### Changed

- 所有圖表 Plugin 的 `styles.transitionDuration` 預設統一為 500 毫秒。沿用舊版節奏的使用者可明確指定原來的數值。縮放與平移可用 `viewportTransitionDuration`（100 毫秒）設定，進入與清除高亮分別使用 `highlightEnterDuration`（0 毫秒）與 `highlightLeaveDuration`（200 毫秒）。

- GridPlot 的 Bar 預設為 `groupLayout: 'compact'`，依各類別的有效系列置中並共用寬度。缺值不佔位，實際的 0 保留位置。

- 統一所有圖軸的標題參數，並補齊矩陣、分布、極座標與競賽圖的軸標題支援。

- 多資料集依系列名稱接續取色，同名系列共用顏色；預設移入單筆資料時，其他資料集的圖形與資料標籤一併淡出。

- Legend 的 `datasetIndex` 預設改為 `'auto'`，離散圖例自動合併具有可見資料圖層的資料集。需要原行為可指定 `datasetIndex: 0`。

- ScatterPlot 的 FramePlayer 預設自動播放；可用 `loop: true` 循環播放。原先需要手動開始的圖請設定 `autoplay: false`。RacingPlot 的 FrameLabel 新增相同的播放／暫停按鈕。

- 排名圖 Plugin 由 `RankedPlot` 更名為 `RankPlot`，詳見「從 4.x 升級」。

- CategoryBubble 移至 GridPlot，取代 CategoricalPlot。

- 九個 Layer 的公開名稱與參數型別更名，對照見「從 4.x 升級」。

- 統一 Plugin 與 Layer 的八組參數名稱，完整對照見上方「從 4.x 升級」。

- `PartitionPlot.Pie` 切換 `separateSeries` 時，既有扇形會從目前的圓心、半徑與角度平滑過渡到新位置。
- 折線與雷達圖的 `lineCurve` 限定為 20 個 D3 曲線名稱，面積圖排除僅適用於線的 `curveBundle`。
- TimelinePlot 的 TimeAxis 預設顯示軸線與刻度線，並提供與 CategoryAxis 一致的樣式及時間刻度控制。
- PartitionPlot 的部分圓弧預設在扣除圖例後依可見內容置中；`centerOffset: [0, 0]` 可保留原本位置，或傳入像素位移。
- CirclePack 預設開啟點擊縮放並顯示麵包屑。需要原本的靜態版面時請設定 `zoomable: false`。
- DistributionPlot 的 Histogram、BoxPlot、Violin、Ridgeline 統計欄名在中文語系改用中文，各欄可獨立覆寫；其他語系沿用英文。
- `OrbCharts` 建構式要求完整的 `theme`，core 移除內建配色。
- GridPlot 的 `Bar`、`DivergingBar`、`TriangleBar`、`StackedBar` 的 `barGroupPadding` 新增 `'auto'` 並設為預設值（原本為固定的 40、20、10px）：群組間距為類別寬度的 30%，但不超過原本的預設值；`barWidth` 也是 `'auto'` 時，群組內的 `barPadding` 不超過每根長條可用寬度的 20%。修正類別多（或 series 多）時長條被壓到 1px 的問題。對既有使用者的影響：類別寬度夠大時（Bar 約 133px 以上）外觀不變；類別較多的圖表長條變寬、間距變小。要維持原本的外觀，請明確設定 `barGroupPadding: 40`（TriangleBar 為 20、StackedBar 為 10）。
- GridPlot、RankPlot 類別軸的 `tickFormat` 與 GridPlot CategoryGuide 的 `labelTextFormat` 預設值由函式 `text => text` 改為 `'auto'`（文字類別同樣原樣顯示，輸出不變）；讀取預設參數的程式會取得字串 `'auto'`。
- `DateFormat` 的 `'auto'` 在時間不是午夜時加上時、分。
- `classic` 的 `data` 色票由 10 色擴充為 20 色（淺色、深色各新增 10 色，原本的 10 色不變）。對既有使用者的影響：超過 10 個 series（或類別、dataset）的圖表，第 11 個以後原本會循環回到第 1 色，現在使用新的顏色；使用自訂 Theme 時不受影響。
- GridPlot、RankPlot、RangePlot 的 CategoryGuide `labelVisible` 預設值由 `true` 改為 `'auto'`：此 Plugin 有顯示 CategoryAxis 時才顯示標籤。對既有使用者的影響：沒有顯示 CategoryAxis 的 Plugin 不再顯示輔助線標籤，需要時設 `labelVisible: true`。
- CategoryGuide 輔助線改為滑鼠在同一個 `categoryLink` 群組的繪圖區內才顯示（原本滑鼠在整張圖任何位置都顯示，包含留白與 Legend 上）。
- 同一張圖中不同名的類別軸 Plugin（例如 RangePlot 與 GridPlot）預設會對齊繪圖區（原本只有同名 Plugin 對齊）。對既有使用者的影響：混用這些 Plugin 的圖表，繪圖區可能因此變窄；不需要時設 `categoryLink: 'none'`。
- 類別軸與 ScatterPlot X 軸的縮放改以滑鼠所在的繪圖區為準：滑鼠不在繪圖區內時不攔截滾輪（頁面可正常捲動），縮放也改以滑鼠位置為中心（原本有繪圖區左側留白的偏移）。
- `encoding.color.by: 'series'` 改為依 series 名稱在整張圖共用的 series 顏色順序（每個 dataset 各一份）取色，而不是各資料模型自己的 series 編號。未使用 `value.fold` 時兩者相同，顏色不變；使用 `value.fold` 時，讀 multivariate 資料的 Plugin 的 series 接在 fold 的名稱之後取色，不會撞色。
- **套件的 ES 版改為保留模組結構並支援 tree-shaking**：`@orbcharts/core`、`@orbcharts/plugin-basic`、`orbcharts` 的 ES 版（`module` / `exports.import`）改為 `dist/es/` 下的多個模組，`d3`、`rxjs`、`@orbcharts/*` 不再打包進套件而改由相依套件提供，並設定 `sideEffects: false`。使用 bundler 時只會打包實際用到的 Plugin（以 esbuild 量測：只用 GridPlot 時由約 757 KB 降至 286 KB，gzip 211 KB → 79 KB；只用 PartitionPlot 時為 183 KB），也不會再出現兩份 rxjs。UMD 版（CDN `<script>` 用法）維持單一檔案、自帶依賴，不受影響。對既有使用者的影響：直接引用舊路徑 `dist/*.es.js` 仍可使用（改為轉出 `dist/es/`）；專案中若同時安裝了其他版本的 d3 或 rxjs，bundler 會依套件管理器的解析結果使用相符版本（`d3@^7.9.0`、`rxjs@^7.8.2`）。
- PartitionPlot 的 `Bubble` 與 NetworkPlot 的 `ForceDirectedBubble` 共用力導向模擬、拖曳與清理機制。

### Fixed

- 分類泡泡圖的未高亮泡泡直接使用 `styles.unhighlightedOpacity`，移出後恢復 `opacityRange` 對應的不透明度。

- 游標輔助線與標籤直接定位。XY 點、氣泡的自動 Y 軸和 GridPlot 連續時間座標在縮放時平滑位移；力導向圖的滾輪縮放也套用視窗動畫時間。

- ScatterPlot 的 XZoom 拖曳保留小數座標；散點、XY 氣泡與 X 軸刻度直接跟隨指標，平移到資料邊界時維持視窗寬度。

- ScatterPlot 的 Bubble 在縮放及更新資料時依 `styles.transitionDuration` 過渡半徑，XY 位移時間由 `styles.viewportTransitionDuration` 控制。

- GridPlot 的 CategoryBubble 在縮放分類軸時會沿軸滑入或滑出繪圖區，水平與垂直位移與長條圖共用 `styles.viewportTransitionDuration`，半徑依 `styles.transitionDuration` 變化。

- Hexbin 與 Words 在 SVG、Canvas 重新分箱或排字後保留既有項目的淡入進度，只有新增的六角格與詞會播放進場動畫。Words 優先以使用者指定的 id 辨認詞；省略 id 時，依系列、類別及詞文字配對，插入或重排資料時既有詞會保留進度。

- Sankey、Alluvial、Venn、Chord 與 ArcDiagram 的 Canvas 圖層在尺寸或資料更新時保留既有圖形的透明度，只有新增圖形播放進場淡入。

- Rose 與 Sunburst 在動畫中連續變更資料、容器尺寸或外半徑時，既有扇形會從目前的半徑與角度接續。

- PartitionPlot 的 Pie 在動畫途中修改 `outerRadius` 時，從目前扇形半徑接續過渡，保留已展開的張角。

- GridPlot 的 StackedBar 在動畫中連續調整容器尺寸時，SVG 與 Canvas 都從目前的堆疊位置與長寬接續。

- GridPlot 長條在動畫中調整尺寸或間距時，會從目前畫面接續移動與縮放，連續更新也會保留進行中的結束時間。

- GridPlot 分面時，自動欄列間距只保留相鄰軸標籤與間隔，Legend 留白只計入外側。

- Waffle 分組時共用可見正值總量計算占比，各面板未填滿的格子顯示主題 secondary 色。
- 力導向網路的新節點從繪圖區中心附近、群組中心附近或指定版面位置開始，減少載入時的跳動。
- Tooltip 在缺少資料名稱、系列或類別時略過空標題列，系列標題顯示系列名稱。

- WordCloudPlot 首次排字會先扣除可見圖例的留白，避免文字與圖例重疊。

- PartitionPlot、HierarchyPlot、NetworkPlot、OrbitPlot、FlowPlot 與 SetPlot 會在可見圖例回報佔用空間後才繪製首幀，避免圖形在載入後移位。

- RacingPlot 等候可見座標軸與排名標籤完成首次留白計算後才開始播放，第一個資料時間點也使用完整的 `frameInterval`。

- GridPlot、RangePlot、ScatterPlot、CategoricalPlot、RankPlot、TimelinePlot、MatrixPlot、DistributionPlot 與 PolarPlot 的資料圖層等待可見座標軸完成首次留白計算後再開始進場動畫，減少起始位置跳動。
- CategoricalPlot 的類別軸、縮放與類別輔助線只依第一個 series 的資料決定類別，第一個 series 缺少某些類別時，刻度文字錯位、其他類別沒有標籤；現在依所有 series 的 `categoryIndex` 決定。時間類別（`category.type: 'time'`）在 CategoricalPlot 也因此正確顯示日期刻度。
- `encoding.multivariate` 的檢查要求值為物件、且檢查不存在的 `label` 欄位，傳入正確的陣列寫法（`{ from, name }[]`）會被視為錯誤；現在檢查 `{ from, name, type? }` 的陣列。
- `theme.colorScheme` 為 `'auto'` 時，core 計算資料顏色一律使用 light 色盤，而文字、軸等依系統深色模式切換，深色模式下兩者不一致；現在資料顏色也依系統設定切換。對既有使用者的影響：`colorScheme: 'auto'` 且系統為深色模式時，資料圖形改用 dark 色盤（`colors.dark.data`）。
- multivariate 資料的 `categoryIndex` 在各 series 中各自計算，同一個類別在不同 series 的索引可能不同（例如兩組資料的日期不完全相同時）；現在與 grid 相同，整個 dataset 共用同一個類別順序，`color.by: 'category'` 的顏色也因此在各 series 一致。各 series 內的資料改依此共用順序排列；series 沒有的類別不會補上空資料。
- ScatterPlot 會把類別軸 Plugin（GridPlot 等）的縮放套用到自己的 X 軸；現在只套用自己 XZoom 的縮放。
- 同一張圖有多個 CategoryZoom（或 CategoryZoom 與 ScatterPlot XZoom）時，縮放手勢互相覆蓋，只有最後一個有效；現在依滑鼠所在的繪圖區分派。
- GridPlot、RankPlot、RangePlot、ScatterPlot 監聽縮放事件的訂閱在 Plugin 移除後沒有解除。
- 時間類別的類別軸在 `ticks: 'all'`（預設）或數字時，`tickTextRotate: 'auto'` 不會旋轉，類別多時刻度文字重疊；現在與文字類別相同，空間不足時依序嘗試 0° → -45° → -90°。
- RankPlot 的預設 `categoryScale` 帶有不支援的 `reverse`（型別與實作都沒有此參數，設定也沒有作用），`getParams()` 會回傳它；已從預設值移除。
- GridPlot 以 `visibleFilter` 隱藏整個 series 時：`Bar`、`TriangleBar` 仍替隱藏的 series 保留並排位置（長條寬度卻依顯示中的 series 數量計算），長條沒有置中於類別；svg 版 `Point` 拋出錯誤、資料點沒有畫出。現在只依顯示中的 series 並排。
- `orbcharts` 整合套件沒有 `exports` 欄位，Node.js 以 `import` 載入時讀到 UMD 檔而取不到任何匯出。
- GridPlot 的 `StackedBar` 現在將正負值分開堆疊，`StackedValueAxis` 依兩側範圍計算刻度。修正負值長條僅有 1px 高，以及分系列時負值繪製錯誤的問題。
- NetworkPlot 的 `ForceDirected` 與 `ForceDirectedBubble` 在執行期重建版面時會停止舊的力導向模擬。
- ScatterPlot 清空資料或切換至空資料集時會清空圖層。Tooltip 在 `chart.setData([])` 後重新載入資料可繼續顯示新資料；Legend 在 MatrixPlot 清空並重新載入資料後會更新色階範圍。
- 修正 demo 視覺回歸案例清單缺少逗號造成的型別檢查與測試啟動失敗。

## [4.1.1] - 2026-12-03

### Fixed
- 4.1.0 發佈的 `@orbcharts/core`、`@orbcharts/plugin-basic`、`orbcharts` 缺少 TypeScript 型別宣告檔（型別入口只剩空殼），TypeScript 專案 import 時找不到任何匯出。
- `@orbcharts/core` 的型別宣告檔中，`EventData` 等事件型別引用了不存在的路徑，TypeScript 無法解析這些型別。

## [4.1.0] - 2026-12-03

### Added
- GridPlot 新增 `graphicRenderer: 'svg' | 'canvas'`（預設 `'canvas'`）：資料圖形（長條、線、點等）的繪製方式，座標軸、標籤、Legend、Tooltip 等仍以 svg 繪製。資料量大時以 canvas 繪製，縮放與更新明顯更流暢（例如 6 萬根長條時，每次縮放由約 2 秒降至約 0.1 秒）；外觀、動畫、highlight 與 Tooltip 事件與 svg 版一致，可在執行期切換。支援 canvas 的 Layer：`Bar`、`StackedBar`、`TriangleBar`、`Line`、`LineArea`、`Point`。
- ScatterPlot（`Point`、`Bubble`）、CategoricalPlot（`RaisedBubble`）、RankedPlot（`RankedBubble`）、RacingPlot（`RacingBar`）、HierarchyPlot（`TreeMap`，含格內文字）、NetworkPlot（`ForceDirected`、`ForceDirectedBubble`，含節點文字與箭頭；拖曳、縮放行為不變）新增 `graphicRenderer: 'svg' | 'canvas'`（預設 `'canvas'`），用法同 GridPlot。例如 ScatterPlot 2 萬點時 8 次縮放的主執行緒卡頓由約 10 秒降至約 0.5 秒，NetworkPlot 1000 節點的模擬由約 40 fps 提升至約 60 fps。
- 新增 `defineLayer`：同一個 Layer 可同時提供 svg 與 canvas 的 `setup`，實際使用哪一種由 Plugin config 新增的 `layerRenderer` 決定（Plugin 自行指定依據的參數，如 GridPlot 的 `graphicRenderer`），執行期切換時只重建繪圖類型改變的 Layer。
- **Canvas Layer**：同一個 Plugin 可混用 SVG 與 Canvas Layer（Layer 的類型由 `defineSVGLayer` / `defineCanvasLayer` 決定，Plugin 的類型為預設值）。Canvas Layer 以 `<foreignObject>` 放在根 svg 中，依 `layerIndex` 與 SVG Layer 交錯排列；canvas 不直接接收滑鼠事件，事件由根 svg 分派（見 `registerCanvasPointerTarget`）。
- 新增 `prepareCanvasContext(canvas, size)`：Canvas Layer 繪製前設定像素緩衝區（依 `devicePixelRatio`）並清空畫面。
- 新增 `registerCanvasPointerTarget(canvas, { hitTest, onPointerEvent })`：Canvas Layer 登記命中判斷，由根 svg 統一分派滑鼠事件。Canvas Layer 的 canvas 不直接接收滑鼠事件（`pointer-events: none`），同一張圖的多個 canvas Layer 只有最上層命中的會收到命中結果，不會互相遮擋或重複觸發；需要在 canvas 上使用 `d3.drag` 等原生事件時可設定 `nativeEventsOnHit`。
- `PluginInfo` 新增 `layerElementTypes`（各 Layer 實際的繪圖類型）。
- 數值軸（GridPlot `ValueAxis` / `StackedValueAxis`、CategoricalPlot `ValueAxis`、ScatterPlot `XYAxes`、RacingPlot `ValueAxis`）`ticks` 新增 `'auto'`：依空間自動減少刻度數量，避免刻度文字重疊。
- 類別軸（GridPlot、CategoricalPlot、RankedPlot 的 `CategoryAxis`）`ticks` 新增 `'auto'`（空間不足時每隔幾個類別顯示一個），`tickTextRotate` 新增 `'auto'`（空間不足時依序旋轉 0° → -45° → -90°）。
- RacingPlot `RacingBar.barWidth` 新增 `'auto'`（自動計算寬度）。
- GridPlot `Bar`、`BarsPN`、`StackedBar`、`TriangleBar` 的 `barWidth` 新增 `'auto'`（自動計算寬度）。
- GridPlot、CategoricalPlot `CategoryGuide` 的 `labelRotate` 新增 `'auto'`：標籤與 `CategoryAxis` 的刻度文字使用相同的角度、位置與對齊方式，蓋住軸上對應的刻度文字（`CategoryAxis` 的 `tickTextRotate` 為 `'auto'` 時同樣跟隨解析後的角度）。
- `context.plugins$` 的 `PluginInfo` 新增 `params`（同 `plugin.getParams()`），讓 Plugin 可取得同一張圖中其他 Plugin 的參數。
- Plugin `setup` 新增 `updateShared()`，`PluginInfo` 新增 `shared`：Plugin 可公開執行期的狀態，讓同一張圖的其他 Plugin 透過 `context.plugins$` 讀取。
- 新增型別 `GridPlotShared`（GridPlot 透過 `shared` 公開的 `requiredPadding`）與 `LegendShared`（Legend 透過 `shared` 公開的 `occupiedPadding`）。

### Changed
- **資料圖形預設改以 canvas 繪製**（GridPlot、ScatterPlot、CategoricalPlot、RankedPlot、RacingPlot、HierarchyPlot、NetworkPlot 的 `graphicRenderer` 預設為 `'canvas'`，涵蓋上列支援 canvas 的 Layer；PartitionPlot 不變）。外觀、動畫、highlight 與 Tooltip 事件與 svg 版一致。對既有使用者的影響：長條、線、點、泡泡、TreeMap 方塊、網路節點等不再是 `<rect>`／`<path>`／`<circle>`／`<text>` 元素，以 CSS／DOM 選取或操作個別圖形、列印或匯出 SVG 時這些圖形為點陣圖；NetworkPlot 的 `styleFn` 在 canvas 模式下只支援 fill、stroke、stroke-width、stroke-dasharray、opacity、fill-opacity、stroke-opacity、font-size、font-weight、font-style、font-family。需要時請設定 `graphicRenderer: 'svg'`。
- GridPlot `ValueAxis` / `StackedValueAxis` 的 `opposite` 型別改為 `boolean | 'auto'`，**預設值由 `false` 改為 `'auto'`**：同一張圖有多個 GridPlot 時，有顯示數值軸者之中 `datasetIndex` 最大的數值軸會自動置於對側。只有一個 GridPlot 時行為不變；原本兩個 GridPlot 皆未設定 `opposite` 的圖表，第二條數值軸會改為顯示在對側。
- **GridPlot 自動加大留白（預設開啟）**：`styles.padding` 改為最小值，依下列空間自動加大該側留白：`ValueAxis`、`StackedValueAxis`、`CategoryAxis` 的刻度文字（含 `tickFormat`、多行、`tickTextRotate`）與軸標題（`label`），以及同一張圖中 Legend 佔用的邊（軸排在 Legend 內側）。多個 GridPlot 取各側最大值以對齊繪圖區。對既有使用者的影響：原本刻度文字、軸標題超出圖表或與 Legend 重疊的情況，現在繪圖區會縮小以容納；搭配 Legend 的圖表即使原本沒有重疊，留白也可能略微加大（例如預設參數、字級 14px、Legend 在下方時，下方留白由 80 變為 84）。`getParams()` 仍回傳原本設定的 padding。
- 自動留白也涵蓋刻度文字往軸兩端的溢出（旋轉的標籤、端點的長標籤），於刻度動畫結束後依實際繪製結果量測；初次繪製後版面可能再微調一次。
- 自動留白擴及其他圖表 Plugin：所有圖表 Plugin 都會避開 Legend 佔用的邊；CategoricalPlot（`ValueAxis`、`CategoryAxis`）、ScatterPlot（`XYAxes`）、RankedPlot（`RankAxis`、`CategoryAxis`）、RacingPlot（`ValueAxis`、`seriesLabelPosition: 'outside'` 時的 `SeriesLabel`）會依刻度、標籤與軸標題自動加大留白；同類 Plugin 會互相對齊。對既有使用者的影響：搭配 Legend 時，若原本的 `padding` 小於 Legend 佔用的空間，繪圖區會縮小以避開 Legend（例如 PartitionPlot 的圓餅圖變小）。
- **圖表 Plugin 的 `styles.padding` 預設值縮小**：自動留白已涵蓋軸、標籤與 Legend，不再預先保留空間。GridPlot、CategoricalPlot、ScatterPlot 由 `{ 20, 60, 80, 60 }`、PartitionPlot、HierarchyPlot 由 `{ 20, 20, 60, 20 }`、RankedPlot 由 `{ 60, 60, 60, 200 }` 改為 `{ 20, 20, 20, 20 }`；RacingPlot 由 `{ 60, 60, 60, 60 }` 改為 `{ 20, 60, 20, 20 }`（右側保留給隨數值增長的刻度與數值標籤）。對既有使用者的影響：未設定 `padding` 的圖表繪圖區會變大、周圍留白變少；資料位於邊界的大型圖形（如 `Bubble`）不在自動留白計算範圍內，必要時請自行加大 `padding`。
- **數值軸 `ticks` 預設值由 `null` 改為 `'auto'`**：刻度過密時會自動減少數量。對既有使用者的影響：原本刻度文字重疊的圖表，刻度會變少；有指定數字的 `ticks` 不受影響。
- **類別軸 `tickTextRotate` 預設值由 `0` 改為 `'auto'`**：類別標籤放不下時會自動旋轉。對既有使用者的影響：原本類別標籤重疊的圖表，標籤會改為斜向或直向顯示（下方留白隨之加大）；有指定角度的不受影響。`ticks` 預設仍為 `'all'`，不會隱藏任何類別。
- **數值類格式參數的預設值改為 `'auto'`**（依語系格式化）：GridPlot `ValueAxis` / `StackedValueAxis`、CategoricalPlot `ValueAxis`、ScatterPlot `XYAxes` / `XYGuide`、RacingPlot `ValueAxis` / `ValueLabel`、Legend `valueFormat`，Tooltip 預設內容改用 `utils.formatNumber`。對既有使用者的影響：中文、英文語系下輸出與原本相同（千分位逗號），但小數最多顯示 2 位（小於 1 的小數保留 3 位有效數字）；RacingPlot 的數值標籤與刻度原本原樣輸出，現在會加上千分位；瀏覽器為德文、法文等語系時，千分位與小數點依語系改變，可設定 `locale: 'en-US'` 維持原本格式。`getParams()` 回傳的預設值由函式改為 `'auto'`。
- RacingPlot `RacingBar.barWidth` 預設值由 `null` 改為 `'auto'`（行為相同）。
- GridPlot 長條類 Layer 的 `barWidth` 預設值由 `0` 改為 `'auto'`（行為相同）。
- **GridPlot、CategoricalPlot `CategoryGuide` 的 `labelRotate` 預設值由 `0` 改為 `'auto'`**：對既有使用者的影響：有顯示 `CategoryAxis` 時，輔助線的標籤改為與軸上的刻度文字重疊（位置依 `CategoryAxis` 的 `tickPadding`，不再使用 `labelPadding`），刻度文字旋轉時標籤也會跟著旋轉；有指定數字的 `labelRotate` 不受影響。
- `context.plugins$` 會在 Plugin 呼叫 `show` / `hide` / `updateParams` / `forceReplaceParams` 後即時更新（原本只在 `setPlugins` 時更新）。
- 建構 Plugin 時傳入的 Layer 參數現在會經過該 Layer 的 validator 檢查，型別錯誤時 console 會出現錯誤或警告訊息。

### Deprecated
- Tooltip `renderFn` 的 `utils.toCurrency`：請改用 `utils.formatNumber`（依圖表語系格式化）。
- `ChartContext.canvas`：不再建立根 canvas，固定為 `null`；Canvas Layer 請使用 setup 傳入的 `canvas`。
- `LayerEnableProps.initLayerParams`：已不再使用，改為選填。
- 以 `null` 表示「自動」的參數值：各軸的 `ticks: null`、RacingPlot `barWidth: null`。目前仍視同 `'auto'` 並在 console 提示，將於下一個 major 版本移除，請改用 `'auto'`。
- GridPlot `barWidth: 0` 表示「自動」的寫法：目前仍視同 `'auto'` 並在 console 提示，請改用 `'auto'`。

### Fixed
- CategoricalPlot 的 `CategoryGuide` 未註冊為 Plugin 的 Layer，設定後不會顯示。
- GridPlot `CategoryGuide`：滑鼠移到長條等會阻止事件傳遞的圖形上時，輔助線停在進入圖形前的類別，不會跟著移動。
- PartitionPlot `PieEventText` 使用預設 `renderFn` 時，進場動畫期間與滑鼠移動時 console 不斷出現錯誤（`target` 為 `null` 時讀取 `value`）。
- GridPlot 使用多個 container（如 `separateSeries` 搭配 `container`）時，`CategoryAxis` 的 `tickTextRotate: 'auto'` / `ticks: 'auto'` 與 `ValueAxis`、`StackedValueAxis` 的 `ticks: 'auto'` 以未縮小的軸長判斷，刻度文字仍會重疊；改以 container 縮小後的實際軸長判斷。
- NetworkPlot（svg 繪製時）：更新 Layer 參數後，舊的節點群組未移除、舊的力導向模擬未停止，造成畫面重複並逐次變慢。
- `defineCanvasPlugin` 建立的 Plugin 無法繪製：各 Layer 的 canvas 被放進根 canvas 之中（canvas 內的子元素不會顯示），且未處理 `devicePixelRatio`。
- 資料量大時建立資料模型過慢：建立 grid、series、multivariate、tree、graph 資料時以陣列逐筆搜尋判斷名稱是否已存在（O(n²)），改為 Set／Map 查找。例如 6 萬筆、2 萬個類別的 grid 資料，建立時間由約 1.7 秒降至約 45 毫秒；輸出結果不變。另修正類別數量極大時，`createSeriesData` 展開參數可能超過呼叫堆疊上限的問題。
- `CategoryAxis`、`ValueAxis` 設定 `tickTextRotate` 時，刻度文字會偏離刻度位置（旋轉以刻度在軸線上的點為中心，連同 `tickPadding` 的距離一起旋轉）；現在以文字本身的錨點為中心旋轉。
- `CategoryAxis`、`ValueAxis` 位於上方或下方時，`tickTextRotate` 為正值的刻度文字會往繪圖區內延伸；現在依旋轉方向對齊，文字一律往軸外側延伸。
- RankedPlot `RankAxis` 與 RacingPlot `SeriesLabel` 的 series 標籤、軸標題未套用 `theme.fontSize`（原本沿用頁面預設字級）。
- 建構 Plugin 時傳入的 Layer 參數會覆蓋之後 `updateParams()` 的修改。
- 呼叫 `updateParams()` 後再 `show` / `hide`，建構時傳入的 Layer 參數會遺失。
- `getParams()` 未包含建構時傳入的 Layer 參數。
- `context.plugins$` 中的 `shownLayers` 在 `show` / `hide` 後不會更新。

## [4.0.3] - 2026-09-07

### Fixed
- `destroy()` 預防性修正：避免 memory leak；避免 complete RxJS 資料流（實例被重複使用時資料流會失效）。

## [4.0.2] - 2026-09-07

### Fixed
- `destroy()` 可能無法完全清理乾淨。已知影響：建立多個 OrbCharts 實例時，以及 Next.js 設定 `reactStrictMode: true`（開發模式）時。

## [4.0.0] - 2026-08-28

v4 正式版。詳細說明見 [GitHub Release](https://github.com/upstairs0102/orbcharts/releases/tag/v4.0.0)。

## [4.0.0-beta.1] - 2026-08-28

### Fixed
- 修正 bugs。

## [4.0.0-beta.0] - 2026-06-16

正式版的候選版本。

### Fixed
- 修正 4.0.0-alpha.0 部分 bugs。

## [4.0.0-alpha.0] - 2026-04-09

全新架構的重大改版，**與 v3 完全不相容**。延續核心精神「將資料和繪圖解耦」。v3 的所有圖表及功能皆已在此版本實作，並新增一種圖表。

### Added
- `encoding` 功能：可自訂欄位映射與聚合（aggregate）規則。
- Plugin 支援以 Layer 為單位的模組化開發。
- 同時提供 SVG 與 Canvas 兩種渲染格式（預留 Canvas 實作）。

### Changed
- 統一資料結構：不再區分六種獨立資料結構，改用容易放進表格介面的資料結構。
- 整體 API 重新設計，命名更直觀、操作更簡單、行為更可預期。更新參數時改為以前一次的參數為基礎修改（舊版永遠以預設值為基礎）。
- 核心（core）不再依賴 D3.js，繪圖方式由 Plugin 決定。

### Removed
- `dataFormatter`：Plugin 不再需要實作對應功能。

## [3.0.12] - 2025-09-04

### Added
- `Indicator` Plugin 新增參數 `indicatorType`（`'line' | 'needle' | 'pin' | 'triangle'`）。
- 新增 Presets：`PRESET_PIE_INDICATOR_LINE`、`PRESET_PIE_INDICATOR_NEEDLE`、`PRESET_PIE_INDICATOR_PIN`、`PRESET_PIE_INDICATOR_TRIANGLE`。

### Removed
- Preset `PRESET_PIE_GAUGE`。

### Fixed
- highlight 的 bug。

## [3.0.11] - 2025-08-29

### Fixed
- `Indicator` Plugin 顏色顯示。

## [3.0.10] - 2025-08-29

### Added
- `Indicator` Plugin 與 Preset `PRESET_PIE_GAUGE`。

## [3.0.9] - 2025-06-04

### Fixed
- 堆疊長條相關 bugs（`StackedBars`、`StackedValueAxis`、`MultiStackedBars`、`MultiStackedValueAxis`）。

## [3.0.8] - 2025-03-25

### Fixed
- 特定情況下 Tooltip 在沒有事件時仍被渲染。
- `Bubbles` 使用空陣列資料時渲染錯誤。

## [3.0.7] - 2025-03-15

### Fixed
- 修正 3.0.6 的重大 bug。

## [3.0.6] - 2025-03-15

**注意：此版本有重大 bug，請改用 3.0.7 以上版本。**

### Changed
- 調整部分 Presets 參數。

## [3.0.5] - 2025-03-15

### Fixed
- `Bubbles` Plugin 的 bug。

## [3.0.4] - 2025-03-15

### Added
- `Series` 資料格式的 `dataFormatter$` 新增 `separateLabel` 欄位。
- `Bubbles` Plugin 的 `params$` 新增 `bubbleLabel.labelFn` 欄位。
- 新增 Presets：`PRESET_BUBBLES_SEPARATE_LABEL`、`PRESET_BUBBLES_SEPARATE_ALL`、`PRESET_PIE_SEPARATE_LABEL`、`PRESET_ROSE_SEPARATE_LABEL`、`PRESET_ROSE_SEPARATE_ALL`。

### Removed
- Preset `PRESET_ROSE_SEPARATE_SERIES_AND_SUM_SERIES`。

### Fixed
- 修正 bugs。

## [3.0.3] - 2025-03-14

### Fixed
- 錯誤處理（error handler）。

## [3.0.2] - 2025-03-13

### Added
- Plugins：`OrdinalAux`、`OrdinalAxis`、`OrdinalBubbles`、`OrdinalZoom`。
- Presets：`PRESET_ORDINAL_BUBBLES_ALL_ITEMS`、`PRESET_ORDINAL_BUBBLES_BASIC`、`PRESET_ORDINAL_BUBBLES_LINEAR_OPACITY`、`PRESET_ORDINAL_BUBBLES_SCALING_BY_RADIUS`、`PRESET_ORDINAL_BUBBLES_SEPARATE_CATEGORY`、`PRESET_ORDINAL_BUBBLES_SIMPLE`。
- `dataFormatter.container` 新增 `columnGap` 與 `rowGap`（適用 Series、Grid、MultiGrid、MultiValue 資料格式）。

### Changed
- 調整 `MultiValueTooltip` 顯示文字。
- 調整系統預設標籤文字。

### Removed
- `dataFormatter.container.gap`（改用 `columnGap`、`rowGap`）。

### Fixed
- 修正部分 bugs。

## [3.0.1] - 2025-02-28

### Added
- 支援 UMD 格式匯入。

## [3.0.0] - 2025-02-25

第一個正式版本：6 種資料格式、23 種圖表組合、50 個 Plugins、100 個 Preset 組合。

[Unreleased]: https://github.com/upstairs0102/orbcharts/compare/v5.3.0...HEAD
[5.3.0]: https://github.com/upstairs0102/orbcharts/releases/tag/v5.3.0
[5.2.0]: https://github.com/upstairs0102/orbcharts/releases/tag/v5.2.0
[5.1.0]: https://github.com/upstairs0102/orbcharts/releases/tag/v5.1.0
[5.0.3]: https://github.com/upstairs0102/orbcharts/releases/tag/v5.0.3
[5.0.2]: https://github.com/upstairs0102/orbcharts/releases/tag/v5.0.2
[5.0.1]: https://github.com/upstairs0102/orbcharts/releases/tag/v5.0.1
[5.0.0]: https://github.com/upstairs0102/orbcharts/releases/tag/v5.0.0
[4.1.1]: https://github.com/upstairs0102/orbcharts/releases/tag/v4.1.1
[4.1.0]: https://github.com/upstairs0102/orbcharts/releases/tag/v4.1.0
[4.0.3]: https://github.com/upstairs0102/orbcharts/releases/tag/v4.0.3
[4.0.2]: https://github.com/upstairs0102/orbcharts/releases/tag/v4.0.2
[4.0.0]: https://github.com/upstairs0102/orbcharts/releases/tag/v4.0.0
[4.0.0-beta.1]: https://github.com/upstairs0102/orbcharts/releases/tag/v4.0.0-beta.1
[4.0.0-beta.0]: https://github.com/upstairs0102/orbcharts/releases/tag/v4.0.0-beta.0
[4.0.0-alpha.0]: https://github.com/upstairs0102/orbcharts/releases/tag/v4.0.0-alpha.0
[3.0.12]: https://github.com/upstairs0102/orbcharts/releases/tag/v3.0.12
[3.0.11]: https://github.com/upstairs0102/orbcharts/releases/tag/v3.0.11
[3.0.10]: https://github.com/upstairs0102/orbcharts/releases/tag/v3.0.10
[3.0.9]: https://github.com/upstairs0102/orbcharts/releases/tag/v3.0.9
[3.0.8]: https://github.com/upstairs0102/orbcharts/releases/tag/v3.0.8
[3.0.7]: https://github.com/upstairs0102/orbcharts/releases/tag/v3.0.7
[3.0.6]: https://github.com/upstairs0102/orbcharts/releases/tag/v3.0.6
[3.0.5]: https://github.com/upstairs0102/orbcharts/releases/tag/v3.0.5
[3.0.4]: https://github.com/upstairs0102/orbcharts/releases/tag/v3.0.4
[3.0.3]: https://github.com/upstairs0102/orbcharts/releases/tag/v3.0.3
[3.0.2]: https://github.com/upstairs0102/orbcharts/releases/tag/v3.0.2
[3.0.1]: https://github.com/upstairs0102/orbcharts/releases/tag/v3.0.1
[3.0.0]: https://github.com/upstairs0102/orbcharts/releases/tag/v3.0.0

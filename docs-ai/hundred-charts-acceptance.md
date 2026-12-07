# 100 張圖整合驗收

依[路線圖](chart-roadmap.md)逐號核對 #1–100。每一號對應一個不同的[官網範例](../site/lib/examples/registry.ts)，中英文展示頁均可進入對應的遊樂場，並有標題及範例資料。

## 驗收結果

基準為 `hundred-charts-dev` 的 `56bd1b17`（PR #34 合併後）。本次補上 #8 多組長條圖的 SVG 與 Canvas 視覺案例及兩張基準圖。

| 檢查 | 結果 |
|---|---|
| 規劃與官網 | 100 個規劃編號各自對應唯一範例。中英文正式建置的展示頁均有這 100 個遊樂場連結，且所有範例的兩語標題與資料來源均齊全。 |
| 實際繪圖與互動 | 以 Chrome 呼叫官網共用的 `createExampleChart`，載入每個範例的登錄設定與資料。100 張均能繪圖、懸停顯示 Tooltip，主控台未出現錯誤。92 張支援雙繪製模式，已在同一實例切換 SVG／Canvas；其餘 8 張使用 SVG。 |
| 建置與型別 | Node.js 26、pnpm 12。core、plugin-basic、四個獨立擴充套件及 orbcharts 均建置完成，七套件的 dist 與型別入口檢查通過。demo TypeScript、遊樂場參數提示一致性檢查及 site 正式建置均通過。 |
| 自動化測試 | 310 項套件單元測試通過；237 項 Chrome 視覺與互動回歸通過。視覺案例包含基礎能力與額外範例，數量多於路線圖的 100 張。 |
| 變更紀錄 | 28 份任務片段已依 Added、Changed、Fixed 整理至根目錄 CHANGELOG 的 Unreleased 區段，重複項目合併記錄。 |

## 範例與視覺回歸對照

官網共有 105 個範例。寬表格雙軸圖、浮動長條圖、連動面板、沖積圖與連續時間折線圖是額外範例。最後一欄依[測試案例](../demo/visual-tests/cases.ts)及[基準圖](../demo/visual-tests/__screenshots__)核對。

| 編號 | 路線圖範例 | 官網範例 ID | 視覺案例 ID | 基準圖 |
|---:|---|---|---|---|
| 1 | 長條圖 | `grid-plot-bar` | `grid-bar` | SVG、Canvas |
| 2 | 折線圖 | `grid-plot-line` | `grid-line` | SVG、Canvas |
| 3 | 區域圖 | `grid-plot-area` | `grid-area` | SVG、Canvas |
| 4 | 堆疊長條圖 | `grid-plot-stacked-bar` | `grid-stacked-bar` | SVG、Canvas |
| 5 | 三角長條圖 | `grid-plot-triangle-bar` | `grid-triangle-bar` | SVG、Canvas |
| 6 | 長條及折線圖 | `grid-plot-bar-line` | `grid-bar-line` | SVG、Canvas |
| 7 | 橫向長條圖 | `grid-plot-horizontal-bar` | `grid-horizontal-bar` | SVG、Canvas |
| 8 | 多組長條圖 | `grid-plot-multiple-bar` | `grid-multiple-bar` | SVG、Canvas |
| 9 | 多組折線圖 | `grid-plot-multiple-line` | `grid-multiple-line` | SVG、Canvas |
| 10 | 圓餅圖 | `partition-plot-pie` | `partition-pie` | SVG |
| 11 | 甜甜圈圖 | `partition-plot-donut` | `partition-donut` | SVG |
| 12 | 玫瑰圖 | `partition-plot-rose` | `partition-rose` | SVG |
| 13 | 泡泡圖 | `partition-plot-bubble` | `partition-bubble` | SVG |
| 14 | 散佈圖 | `scatter-plot-scatter` | `scatter-point` | SVG、Canvas |
| 15 | XY 氣泡圖 | `scatter-plot-bubble` | `scatter-bubble` | SVG、Canvas |
| 16 | 力導向關係圖 | `network-plot-force` | `network-force` | SVG、Canvas |
| 17 | 力導向泡泡圖 | `network-plot-bubble` | `network-bubble` | SVG、Canvas |
| 18 | 矩形樹狀圖 | `hierarchy-plot-treemap` | `hierarchy-treemap` | SVG、Canvas |
| 19 | 競賽長條圖 | `racing-plot-bar` | `racing-bar` | SVG、Canvas |
| 20 | 排名泡泡圖 | `ranked-plot-bubble` | `ranked-bubble` | SVG、Canvas |
| 21 | 類別泡泡圖 | `categorical-plot-bubble` | `categorical-bubble` | SVG、Canvas |
| 22 | 正負值長條圖 | `grid-plot-positive-negative-bar` | `grid-bars-pn` | SVG、Canvas |
| 23 | 橫向堆疊長條圖 | `grid-plot-horizontal-stacked-bar` | `grid-stacked-bar-horizontal` | SVG、Canvas |
| 24 | 百分比堆疊長條圖 | `grid-plot-percent-stacked-bar` | `grid-stacked-bar-normalize` | SVG、Canvas |
| 25 | 分組堆疊長條圖 | `grid-plot-grouped-stacked-bar` | `grid-stacked-bar-groups` | SVG、Canvas |
| 26 | 人口金字塔 | `grid-plot-population-pyramid` | `grid-population-pyramid` | SVG、Canvas |
| 27 | 堆疊區域圖 | `grid-plot-stacked-area` | `grid-stacked-line-area` | SVG、Canvas |
| 28 | 階梯折線圖 | `grid-plot-step-line` | `grid-step-line` | SVG、Canvas |
| 29 | 含數值標籤的長條圖 | `grid-plot-value-label` | `grid-value-label` | SVG、Canvas |
| 30 | 含目標線的長條圖 | `grid-plot-target-line` | `grid-target-line` | SVG、Canvas |
| 31 | 瀑布圖 | `grid-plot-waterfall` | `grid-waterfall` | SVG、Canvas |
| 32 | 柏拉圖 | `grid-plot-pareto` | `grid-pareto` | SVG、Canvas |
| 33 | 棒棒糖圖 | `grid-plot-lollipop` | `grid-lollipop` | SVG、Canvas |
| 34 | 迷你走勢圖 | `grid-plot-sparkline` | `grid-sparkline` | SVG、Canvas |
| 35 | 斜率圖 | `grid-plot-slope` | `grid-slope` | SVG、Canvas |
| 36 | 鬆餅圖 | `partition-plot-waffle` | `partition-waffle` | SVG、Canvas |
| 37 | 漏斗圖 | `partition-plot-funnel` | `partition-funnel` | SVG、Canvas |
| 38 | 進度環 | `partition-plot-progress-ring` | `partition-progress-ring` | SVG、Canvas |
| 39 | 半圓甜甜圈 | `partition-plot-half-donut` | `partition-half-donut` | SVG |
| 40 | 象限圖 | `scatter-plot-quadrant` | `scatter-quadrant` | SVG、Canvas |
| 41 | 含趨勢線的散佈圖 | `scatter-plot-trend-line` | `scatter-trend-line` | SVG、Canvas |
| 42 | 直方圖 | `distribution-plot-histogram` | `distribution-histogram` | SVG、Canvas |
| 43 | 熱力圖 | `matrix-plot-heatmap` | `matrix-heatmap` | SVG、Canvas |
| 44 | 燃盡圖 | `grid-plot-burndown` | `grid-burndown` | SVG、Canvas |
| 45 | 子彈圖 | `grid-plot-bullet` | `grid-bullet` | SVG、Canvas |
| 46 | K 線圖 | `range-plot-candlestick` | `range-candlestick` | SVG、Canvas |
| 47 | K 線 + 成交量 | `range-plot-candlestick-volume` | `range-candlestick-volume` | SVG、Canvas |
| 48 | 啞鈴圖 | `grid-plot-dumbbell` | `grid-dumbbell` | SVG、Canvas |
| 49 | 範圍面積圖（高低溫） | `range-plot-area` | `range-area` | SVG、Canvas |
| 50 | 百分比堆疊區域圖 | `grid-plot-percent-area` | `grid-percent-area` | SVG、Canvas |
| 51 | 串流圖 | `grid-plot-streamgraph` | `grid-streamgraph` | SVG、Canvas |
| 52 | 雙向橫條圖（李克特量表） | `grid-plot-likert` | `grid-likert` | SVG、Canvas |
| 53 | 凹凸圖（排名變化） | `ranked-plot-bump` | `ranked-bump` | SVG、Canvas |
| 54 | 指針儀表圖 | `partition-plot-gauge` | `partition-gauge` | SVG、Canvas |
| 55 | 多層甜甜圈 | `partition-plot-nested-donut` | `partition-nested-donut` | SVG |
| 56 | 象形圖（圖示陣列） | `partition-plot-pictogram` | `partition-pictogram` | SVG、Canvas |
| 57 | 打卡圖（週 × 時段） | `matrix-plot-punch-card` | `matrix-punch-card` | SVG、Canvas |
| 58 | 日曆熱力圖 | `matrix-plot-calendar` | `matrix-calendar` | SVG、Canvas |
| 59 | 旭日圖 | `hierarchy-plot-sunburst` | `hierarchy-sunburst` | SVG、Canvas |
| 60 | 冰柱圖 | `hierarchy-plot-icicle` | `hierarchy-icicle` | SVG、Canvas |
| 61 | 樹狀圖 | `hierarchy-plot-tree` | `hierarchy-tree` | SVG、Canvas |
| 62 | 放射樹狀圖 | `hierarchy-plot-radial-tree` | `hierarchy-radial-tree` | SVG、Canvas |
| 63 | 可下鑽矩形樹狀圖 | `hierarchy-plot-treemap-drilldown` | `hierarchy-treemap-drilldown` | SVG、Canvas |
| 64 | 弦圖 | `network-plot-chord` | `network-chord` | SVG、Canvas |
| 65 | 標籤散佈圖 | `scatter-plot-point-label` | `scatter-point-label` | SVG、Canvas |
| 66 | 箱型圖 | `distribution-plot-box-plot` | `distribution-box-plot` | SVG、Canvas |
| 67 | 抖動點圖 | `distribution-plot-strip` | `distribution-strip` | SVG、Canvas |
| 68 | 雷達圖 | `polar-plot-radar` | `polar-radar` | SVG、Canvas |
| 69 | 放射長條圖 | `polar-plot-radial-bar` | `polar-radial-bar` | SVG、Canvas |
| 70 | 甘特圖 | `timeline-plot-gantt` | `timeline-gantt` | SVG、Canvas |
| 71 | 里程碑時間軸 | `timeline-plot-milestones` | `timeline-milestones` | SVG、Canvas |
| 72 | 分群泡泡圖（可切換合併 / 依 series 分群） | `partition-plot-grouped-bubble` | `partition-bubble-group` | SVG |
| 73 | 數值軸泡泡（依數值排列、碰撞不重疊） | `distribution-plot-swarm-bubble` | `distribution-swarm-bubble` | SVG、Canvas |
| 74 | 蜂群圖 | `distribution-plot-beeswarm` | `distribution-beeswarm` | SVG、Canvas |
| 75 | 圓形打包圖 | `hierarchy-plot-circle-pack` | `hierarchy-circle-pack` | SVG、Canvas |
| 76 | 可縮放圓形打包圖 | `hierarchy-plot-circle-pack-zoomable` | `hierarchy-circle-pack-zoomable` | SVG、Canvas |
| 77 | 力導向樹 | `hierarchy-plot-force-tree` | `hierarchy-force-tree` | SVG、Canvas |
| 78 | 軌道泡泡圖（依 series 排在同心軌道） | `orbit-plot-orbit-bubble` | `orbit-series` | SVG、Canvas |
| 79 | 中心輻射泡泡圖（數值越大越靠近中心） | `orbit-plot-radial-bubble` | `orbit-value` | SVG、Canvas |
| 80 | 競賽泡泡圖（逐幀變大、重新聚集） | `racing-plot-bubble` | `racing-bubble` | SVG、Canvas |
| 81 | 動態氣泡圖（Gapminder 式逐年播放） | `scatter-plot-frame-player` | `scatter-frame-player` | SVG、Canvas |
| 82 | 水球圖（單一百分比） | `partition-plot-liquid-fill` | `partition-liquid-fill` | SVG、Canvas |
| 83 | 分群力導向（群組外框） | `network-plot-group-hull` | `network-group-hull` | SVG、Canvas |
| 84 | 放射狀力導向 | `network-plot-radial` | `network-radial` | SVG、Canvas |
| 85 | 自我中心網路圖 | `network-plot-ego` | `network-ego` | SVG、Canvas |
| 86 | 環形網路圖 | `network-plot-circular` | `network-circular` | SVG、Canvas |
| 87 | 弧線圖 | `network-plot-arc-diagram` | `network-arc-diagram` | SVG、Canvas |
| 88 | 鄰接矩陣 | `matrix-plot-adjacency` | `matrix-adjacency` | SVG、Canvas |
| 89 | 泡泡標籤雲（文字大小依數值、泡泡不重疊） | `partition-plot-tag-cloud` | `partition-tag-cloud` | SVG |
| 90 | 數值泡泡時間軸 | `timeline-plot-time-bubble` | `timeline-time-bubble` | SVG、Canvas |
| 91 | 小提琴圖 | `distribution-plot-violin` | `distribution-violin` | SVG、Canvas |
| 92 | 山脊圖 | `distribution-plot-ridgeline` | `distribution-ridgeline` | SVG、Canvas |
| 93 | 等高線密度圖 | `scatter-plot-density-contour` | `scatter-density-contour` | SVG、Canvas |
| 94 | 連線散佈圖 | `scatter-plot-connected-line` | `scatter-connected-line` | SVG、Canvas |
| 95 | 放射堆疊長條圖 | `polar-plot-radial-stacked-bar` | `polar-radial-stacked-bar` | SVG、Canvas |
| 96 | 馬賽克圖 | `grid-plot-marimekko` | `grid-marimekko` | SVG、Canvas |
| 97 | 文字雲 | `word-cloud-plot-words` | `wordcloud-words` | SVG、Canvas |
| 98 | 桑基圖 | `flow-plot-sankey` | `flow-sankey` | SVG、Canvas |
| 99 | 六角箱密度圖 | `scatter-plot-hexbin` | `scatter-hexbin` | SVG、Canvas |
| 100 | 文氏圖 | `set-plot-venn` | `set-venn` | SVG、Canvas |

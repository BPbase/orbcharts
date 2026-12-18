# OrbCharts 內部文件

開發原則與驗收流程見 [AGENTS.md](../AGENTS.md)。已提供的功能與參數以官網的[中文文件](../docs/zh/index.mdx)與[英文文件](../docs/en/index.mdx)為準。

| 目錄 | 收錄內容 |
|---|---|
| [design](design/README.md) | 跨 Plugin 與 Layer 持續適用的設計規範，供設計、實作及驗收使用。 |
| [proposals](proposals/) | 尚未實作且仍值得考慮的提案。註明已定案的方向、未採用的方案與待決問題。 |

提案完成後，把持續適用的決議整理進設計規範，將使用方式及相容性說明寫入官網文件，再移除提案。歷史討論及實作細節可從 Git 紀錄查閱。

## 待實作的提案

- [獨立的 facet 資料維度](proposals/faceting.md) 暫緩採用。現有[分面設計](design/faceting.md)在單一資料集內使用既有欄位分組。

## 已完成的專案

- **圖表範例擴充**已完成從 21 張到 100 張的目標。現有圖表與組合方式見[官網範例登錄表](../site/lib/examples/registry.ts)。
- **圖軸遷移**於 2026-12-18 結案。九個 Plugin 已導入[圖軸規範](design/axes.md)，七個階段均完成。結案時套件測試 413/413、Chrome 視覺與互動測試 405/405 通過。
- **分面遷移**於 2026-12-18 結案。GridPlot、RangePlot、ScatterPlot（含 ScatterPlotWithHexbin）與 PartitionPlot 已導入[分面規範](design/faceting.md)，六個階段均完成。舊開關將於下一個 major 版本移除，轉換方式與無法等價取代的情境見[多圖表佈局](../docs/zh/guides/multi-chart-layout.mdx)。
  - 套件測試 434/434、Chrome 視覺與互動測試 444/444 通過。以 Pulsar 亮暗主題比對 SVG 與 Canvas，圓餅圖使用 SVG。
  - Chrome 159.0.8154.108，視窗 900 × 600 px，圖表 800 × 500 px。修正 ScatterPlot 同時更新資料與欄列時新增面板的首幀刻度偏移，SVG 與 Canvas 各重測五次，10/10 通過。
  - 官網展示頁在寬 390、639、640、1023、1024、1279、1280、1440、1920、1921 px 各開啟兩次（390 px 寬時高 844 px，其餘高 900 px）。快速捲出再捲回後，四種圖表縮圖 80/80 通過，修正後散佈圖與泡泡圖複驗 40/40 通過，無空白或瀏覽器錯誤。多組長條圖在 2560 × 1345 px、裝置像素比 2 下量測兩輪，每輪 110 幀的刻度位置均穩定。
- **Highlight 遷移**於 2026-12-18 結案。六個階段均完成。五個 Plugin 套件已導入 [Highlight 規範](design/highlight.md)，預設值變更與升級方式見[互動指南](../docs/zh/guides/highlight.mdx)。
  - 八個套件均通過建置與 dist 檢查，套件測試 453/453、Chrome 視覺與互動測試 475/475 通過，未更換基準圖。Chrome 159.0.8154.108，視窗 900 × 600 px，圖表 800 × 500 px。
  - 修正 NetworkPlot 跨資料集時重複淡化的問題。首輪回歸有兩個新增案例失敗，發現第二組資料尚未載入時會中斷更新。修正後，延遲載入、清空及重載在 SVG 與 Canvas 各連測三次，6/6 通過。
  - 另以 1320 × 1190 px 視窗、800 × 500 px 圖表，在 Pulsar 亮暗主題下比對 SVG 與 Canvas。核對同名不同 ID、空資料、單筆、缺值、分面、縮放平移、連續移動、動畫中斷、動態開關與重新掛載，選取與還原均符合規範。
  - 另發現 [core 的圖資料分組](../packages/@orbcharts/core/src/chart/createGraphData.ts)在二維陣列省略 `dataset` 時可能遺失連線。本次未修改 core，使用方式見[多個資料集](../docs/zh/data-formats/graph.mdx#多個資料集)。

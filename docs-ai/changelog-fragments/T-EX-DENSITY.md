### Added

- 新增獨立套件 `@orbcharts/plugin-density`，提供 ScatterPlot 的 `Hexbin` 圖層。可依螢幕像素半徑聚合可見資料、依箱內筆數著色，支援 SVG、Canvas 與 Tooltip。
- `@orbcharts/plugin-basic` 匯出 `scatterPlotConfig` 與 `scatterPlotPanels`，自訂圖層可沿用 ScatterPlot 的設定、面板位置與比例尺。

### Fixed

- ScatterPlot 清空資料或切換到空資料集時，以空集合更新圖層。
- 修正 Tooltip 遇到空資料集時中斷更新的問題。呼叫 `chart.setData([])` 後再載入資料，懸停提示可繼續顯示新資料。
- 修正 Legend 在 `chart.setData([])` 清空資料時拋出例外的問題。搭配 MatrixPlot 使用時，重新載入資料後會顯示新的色階範圍。

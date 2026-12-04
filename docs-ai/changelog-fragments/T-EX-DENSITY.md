### Added

- 新增獨立套件 `@orbcharts/plugin-density`，提供 ScatterPlot 的 `Hexbin` 圖層。可依螢幕像素半徑聚合可見資料、依箱內筆數著色，支援 SVG、Canvas 與 Tooltip。
- `@orbcharts/plugin-basic` 匯出 `scatterPlotConfig` 與 `scatterPlotPanels`，自訂圖層可沿用 ScatterPlot 的設定、面板位置與比例尺。

### Fixed

- ScatterPlot 清空資料或切換到空資料集時，以空集合更新圖層。

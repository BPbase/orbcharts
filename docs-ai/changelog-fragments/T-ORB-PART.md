### Added
- PartitionPlot 的 `Bubble` 新增 `groupBy: 'none' | 'series'`（預設 `'none'`）：`'series'` 時泡泡依 series 聚集成不同的群（群的大小依泡泡面積總和），在執行期切換時以力導向動畫重新排列（分群泡泡圖）。
- PartitionPlot 的 `Bubble` 新增 `labelOnly: boolean`（預設 `false`）：只顯示文字，文字大小依數值、以力導向排列不重疊（泡泡標籤雲）；此時文字使用資料色、不逐字斷行。
- PartitionPlot 新增 `LiquidFill` Layer（svg 與 canvas）：水球圖，水位為顯示中的正數總和 ÷ `targetValue`（同 `ProgressRing`），波浪持續移動，中央的百分比在水面上下以不同顏色顯示；參數 `targetValue`、`waveAmplitude`、`waveCount`、`waveDuration`、`labelVisible`。

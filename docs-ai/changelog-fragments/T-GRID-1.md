### Added
- GridPlot 註冊 `BarsPN` Layer（svg 與 canvas）：所有 series 的長條畫在類別的同一個位置，用於正負值長條圖、人口金字塔。
- GridPlot 新增堆疊參數，`StackedBar`、`StackedLineArea`、`StackedValueAxis` 共用同一份堆疊計算：
  - `stackNormalize: boolean`（預設 `false`）：每個類別正規化為加總 100%（百分比堆疊），`StackedValueAxis` 的 `tickFormat` 為 `'auto'` 時顯示百分比。
  - `stackOffset: 'none' | 'expand' | 'wiggle' | 'silhouette'`（預設 `'none'`）：堆疊的基準線，`'wiggle'` 可畫串流圖。
  - `stackGroups: 'all' | string[][]`（預設 `'all'`）：指定哪些 series 堆在同一根，各組並排在同一個類別（分組堆疊長條圖）。
- GridPlot 新增 `mirrorSeries: string[]`（預設 `[]`）：指定的 series 往反方向繪製，數值軸以 0 對稱、刻度顯示絕對值，Tooltip 仍顯示原始數值（人口金字塔）。
- GridPlot 新增 `StackedLineArea` Layer（svg 與 canvas）：堆疊區域圖、百分比堆疊區域圖、串流圖。
- `StackedBar` 新增 `barPadding`（預設 `1`）：`stackGroups` 分組時並排的堆疊之間的間距；只有一根堆疊時不使用，外觀與之前相同。

### Fixed
- `StackedBar` 有負值時改為正值往上、負值往下分開堆疊（之前負值的長條只畫 1px 高，`StackedValueAxis` 的範圍以正負相加後的總和計算）；`separateSeries` 時的負值長條也正確繪製。

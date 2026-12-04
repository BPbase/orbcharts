### Added
- `RankedPlot` 新增 `RankLine`（凹凸圖／排名連線）Layer，支援 `svg` 與 `canvas` 雙繪製模式，預設採用 `curveBumpX` 水平切線 S 型曲線並繪製於 `RankedBubble` 下方，支援 hover 高亮整條系列曲線與對應類別 Tooltip。
- `RankedPlot` 的 `rankedScale` 新增 `rankBy: 'auto' | 'total' | 'category'` 參數（預設 `'auto'`：顯示 `RankLine` 時自動依各類別各自排名並於 `RankAxis` 顯示 `#1`、`#2` 等名次標籤；否則維持依顯示範圍總和排名，既有 `RankedBubble` 行為不變）。

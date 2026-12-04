### Added
- `@orbcharts/plugin-basic`：`NetworkPlot` 新增 `GroupHull` 群組外框圖層（SVG + Canvas 雙模式），依 `series` 繪製包覆節點半徑與留白的平滑擴張凸包（單節點為圓形、雙節點為膠囊、三節點以上為平滑凸包）與群組名稱標籤；同時透過 `clusterStrength` 在 `ForceDirected` / `ForceDirectedBubble` 中施加 `forceX` / `forceY` 同群聚集力場，於拖曳與縮放時即時跟隨更新。

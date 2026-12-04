### Added
- `@orbcharts/plugin-basic`：`DistributionPlot` 新增四個 SVG + Canvas 雙模式圖層與核密度估計（KDE）模組：
  - `SwarmBubble`：複用 `createForceBubbles`，以 `forceX` 對齊數值軸加上 `forceCollide` 碰撞避讓，泡泡大小可依 `sizeDimension` 與 `radiusRange` 面積縮放。
  - `Beeswarm`：與 `SwarmBubble` 共用力導向引擎，採用固定點半徑繪製蜂群圖。
  - `Violin`：以高斯核密度估計（Silverman 頻寬或自訂 `bandwidth`）繪製上下對稱分布輪廓，位於 `BoxPlot` 下層以便疊合顯示。
  - `Ridgeline`：多組核密度曲線依列上下錯開並可調整 `overlap` 重疊高度。

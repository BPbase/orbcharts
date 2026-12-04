### Added
- RacingPlot 新增 `RacingBubble` Layer（svg 與 canvas，依 `graphicRenderer`）：競賽泡泡圖，每個 series 一個泡泡，面積依目前這一幀的數值；換幀時半徑以動畫變化並以力導向重新聚集。比例尺以加總最大的那一幀為準，數值成長時泡泡逐幀變大。參數 `force`（`strength`、`velocityDecay`、`collisionSpacing`）與 `bubbleLabel`（`labelFn`、`colorType`、`fillRate`），名稱同 OrbitPlot 的 `OrbitBubble`。

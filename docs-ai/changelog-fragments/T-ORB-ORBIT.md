### Added
- 新增 `OrbitPlot`（series 資料）：泡泡大小依數值，以力導向（`forceRadial`）排在同心軌道上、以碰撞避免重疊。
  - Plugin 參數 `radiusBy: 'series' | 'value'`（預設 `'series'`）：`'series'` 每個 series 一個軌道（軌道泡泡圖），軌道位置依泡泡大小決定、不互相重疊；`'value'` 數值越大越靠近中心（中心輻射泡泡圖）。執行期切換時以動畫移動到新的軌道。
  - Layer `OrbitBubble`（svg 與 canvas，依 `graphicRenderer`）：參數 `force`（`strength`、`velocityDecay`、`collisionSpacing`）與 `bubbleLabel`（`labelFn`、`colorType`、`fillRate`）。
  - Layer `OrbitRing`（僅 svg）：軌道線與標籤（series 名稱或數值），參數 `lineColorType`、`lineWidth`、`lineDashArray`、`labelVisible`、`labelColorType`、`ticks`、`labelFormat`。

### Fixed
- 視覺回歸案例 `demo/visual-tests/cases.ts` 合併後缺少的逗號（demo 型別檢查與視覺回歸測試無法執行）。

### Added
- HierarchyPlot 新增 `ForceTree` Layer（svg 與 canvas，依 `graphicRenderer`）：力導向樹，tree 資料轉為節點與連線，以 `forceLink`、`forceManyBody`、`forceCollide` 排列。
  - `collapsible: boolean`（預設 `true`）：點擊有子節點的節點收合或展開子節點，收合中的節點畫成空心圈；展開時新的子節點從父節點附近出現。
  - `expandDepth: number | 'all'`（預設 `'all'`）：一開始展開到第幾層，更深的父節點先收合。
  - 節點與連線的參數沿用 `Tree` 的命名（`nodeRadius`、`nodeStrokeColorType`、`nodeStrokeWidth`、`linkColorType`、`linkWidth`、`linkOpacity`、`labelVisible`、`labelColorType`、`labelOffset`），另有 `force`（`linkDistance`、`chargeStrength`、`velocityDecay`、`collisionSpacing`）。

### Fixed
- 視覺回歸案例 `demo/visual-tests/cases.ts` 合併後缺少的逗號（與 T-ORB-ORBIT 的 PR 相同的修正）。

### Added
- `NetworkPlot` 新增 `Chord`（弦圖）與 `ArcDiagram`（弧線圖）Layer，皆同時提供 `svg` 與 `canvas` 繪製模式，支援群組／節點與連線 hover 高亮與 Tooltip 互動。
- `NetworkPlot` 的 `ForceDirected` 與 `ForceDirectedBubble` 新增 `layout`（`'force' | 'radial' | 'circular'`，預設 `'force'`）與 `focusNode`（`string | null`，預設 `null`）參數，支援放射狀力導向、環形網路與自我中心網路版面。

### Fixed
- 修正 `NetworkPlot` 的 `ForceDirected` 與 `ForceDirectedBubble` 在執行期變更參數重建力導向模擬時，未停止前一個 `d3.forceSimulation` 導致多個模擬互相干擾的問題。

# OrbCharts 內部文件

開發原則與驗收流程見 [AGENTS.md](../AGENTS.md)。已提供的功能與參數以官網的[中文文件](../docs/zh/index.mdx)與[英文文件](../docs/en/index.mdx)為準。

| 目錄 | 收錄內容 |
|---|---|
| [design](design/README.md) | 跨 Plugin 與 Layer 持續適用的設計規範，供設計、實作及驗收使用。 |
| [proposals](proposals/) | 尚未實作且仍值得考慮的提案。註明已定案的方向、未採用的方案與待決問題。 |

提案完成後，把持續適用的決議整理進設計規範，將使用方式及相容性說明寫入官網文件，再移除提案。歷史討論及實作細節可從 Git 紀錄查閱。

## 待實作的提案

- [分面與資料欄位的職責](proposals/faceting.md) 記錄 `separateBy` 的整合方向與暫緩的獨立 `facet` 維度。

## 已完成的專案

- **圖表範例擴充**已完成從 21 張到 100 張的目標。現有圖表與組合方式見[官網範例登錄表](../site/lib/examples/registry.ts)。
- **圖軸遷移**於 2026-12-18 結案。九個 Plugin 已導入[圖軸規範](design/axes.md)，七個階段均完成。結案時套件測試 413/413、Chrome 視覺與互動測試 405/405 通過。

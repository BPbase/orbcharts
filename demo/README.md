# demo

OrbCharts 的開發用範例（Next.js），用來在開發 `@orbcharts/core`、`@orbcharts/plugin-basic` 時實際確認畫面。不會部署，也不會發佈。

## 環境需求

- Node.js：版本見根目錄 `.nvmrc`
- pnpm 12

## 開始使用

demo 透過 `tsconfig.json` 的 `paths` 直接引用 `packages/` 底下的原始碼（`src/`），不需要先 build 套件，修改原始碼後畫面會直接更新。以下指令都在 repo 根目錄執行：

```bash
pnpm install
pnpm --filter demo dev
```

開啟 <http://localhost:3000>。

> demo 的 `tsconfig.json` 刻意不啟用 `strict`，只開 `noImplicitAny`，與套件本身的 tsconfig 一致。因為 `paths` 讓 demo 直接編譯 `packages/` 原始碼，若啟用 `strict` 會用比套件更嚴格的規則檢查套件，導致 `next build` 失敗。需要確認能否 build 時可執行 `pnpm --filter demo build`。

## 目錄結構

`app/` 底下每個資料夾是一個頁面，以 Plugin 命名，網址為 `/<資料夾名稱>`，例如 `/GridPlot`。

| 頁面 | 內容 |
| --- | --- |
| `GridPlot`、`2GridPlot` | GridPlot，以及兩個 GridPlot 疊加（雙數值軸） |
| `GridCategoryBubble` | GridPlot 分類泡泡 |
| `HierarchyPlot` | HierarchyPlot |
| `NetworkPlot` | NetworkPlot |
| `PartitionPlot` | PartitionPlot |
| `RacingPlot` | RacingPlot |
| `RankedPlot` | RankedPlot |
| `ScatterPlot` | ScatterPlot |
| `DebugLog` | 臨時除錯頁，用來驗證資料流的 emission 行為 |

新增範例時，在 `app/` 新增一個資料夾並放入 `page.tsx`。

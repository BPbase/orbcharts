# OrbCharts 100 張圖：多 AI agent 分工任務書

> **給 AI agent（Claude、GPT / Codex、Gemini）**：本文件是你接手任務時的唯一依據，不需要也無法取得先前的對話內容。
> 開始前請依序閱讀：
> 1. 根目錄 `AGENTS.md`（專案規範，必須遵守）
> 2. 本文件的「Wave 0 提供的基礎能力」、「共同規則」與「完成標準」
> 3. 你被指派的任務卡（依任務 ID 搜尋，例如 `T-GRID-1`）
> 4. [chart-roadmap.md](chart-roadmap.md) 中該任務對應的範例編號（`#22` 等），了解每個範例的組成
>
> 給人類維護者：指派任務時，告訴 agent「請依 `docs-ai/hundred-charts-tasks.md` 完成任務 `<任務 ID>`」即可。

## 專案速覽

- pnpm monorepo，Node.js 版本見 `.nvmrc`，套件管理使用 pnpm。
  - `packages/@orbcharts/core`：核心（只依賴 RxJS，**不得**引入 D3）
  - `packages/@orbcharts/plugin-basic`：內建 Plugin（依賴 D3）
  - `packages/orbcharts`：整合 re-export
  - `demo/`：開發用範例（Next.js，直接編譯 packages 的原始碼）
  - `site/`：官網（Next.js，使用 packages 的 `dist`），範例定義在 `site/lib/examples/registry.ts`
  - `docs/zh`、`docs/en`：文件（zh 為主，en 同步）
- 一個 Plugin 由多個 Layer 組成；Layer 可同時提供 svg 與 canvas 兩種繪製（`defineLayer({ setup: { svg, canvas } })`），由 Plugin 的 `graphicRenderer` 參數決定。
- 參考實作（新增 Layer 前務必先讀）：
  - svg + canvas 雙模式 Layer：`plugin-basic/src/plugins/GridPlot/layers/Bar.ts`、`plugin-basic/src/baseLayers/BaseBar.ts`、`plugin-basic/src/baseLayers/BaseBarCanvas.ts`
  - canvas 補間動畫：`plugin-basic/src/utils/canvasTransition.ts`
  - canvas 滑鼠事件：core 的 `registerCanvasPointerTarget`、`plugin-basic/src/utils/canvasHoverEvents.ts`
  - 新 Plugin 結構：`plugin-basic/src/plugins/GridPlot/`（`GridPlot.ts`、`types.ts`、`defaults.ts`、`contextObservables.ts`、`layers/`）
  - 自訂 Plugin / Layer 文件：`docs/zh/advanced/custom-plugin.mdx`、`docs/zh/advanced/custom-layer.mdx`

## Wave 0 提供的基礎能力

開始實作前先確認需要的能力是否已存在，**不要重新發明或在 Layer 內自行實作**。細節見各提案（`docs-ai/proposals/`）與 `docs/zh` 文件。

| 能力 | 用法重點 | 參考 |
|---|---|---|
| 依數值上色、連續色階、語意色 | `encoding.color.by: 'value'`（Layer 以 `'data'` 取色即可套用，不在 Layer 自訂色階）；漲跌、正負用 `ColorType` 的 `'positive'`、`'negative'`；Legend 自動顯示連續色條 | [INF-3](proposals/INF-3-color-system.md)、`docs/zh/api/encoding.mdx` |
| 數字與日期格式、語系 | 數值類格式參數一律用 `NumberFormat`（`'auto' \| 'compact' \| 'percent' \| 'integer'`、d3-format 字串、`Intl.NumberFormatOptions` 或函式），日期用 `DateFormat`；工具在 `plugin-basic/src/utils/format.ts`（`createNumberFormatter`、`withNumberFormats`），語系由 `context.locale$` 取得 | [INF-8](proposals/INF-8-format-locale.md)、`docs/zh/api/format.mdx` |
| 時間類別 | `encoding.category.type: 'time'`，資料的 `categoryTime`（epoch 毫秒）；類別軸依時間單位選刻度（`utils/timeTicks.ts`）；依資料點等距排列、跳過沒有資料的時間。GridPlot 可選用 `categoryScale.scaleType: 'time'` 依實際時間排列 | [INF-4](proposals/INF-4-time-axis.md) |
| multivariate + 類別軸 | RangePlot 骨架（類別軸、數值軸、輔助線、縮放）；維度參數 `xxxDimensions`（`'auto'` 或維度名稱／索引，`utils/dimensions.ts`）；類別清單 `utils/categoryList.ts`；multivariate 維度可為時間（`type: 'time'`） | [INF-6](proposals/INF-6-category-multivariate.md)、`docs/zh/plugins/range-plot.mdx` |
| 寬表格多數值 | `encoding.value.fold` 把多個數值欄位展開成 series（只影響 series、grid 資料），搭配 `visibleFilter` 讓不同 Plugin 畫不同數值；`encoding.color.assign` 指定名稱的顏色；series 顏色依名稱在整張圖共用（fold 與 multivariate 並存不撞色） | [INF-7](proposals/INF-7-value-fold.md)、`docs/zh/api/encoding.mdx` |
| 多面板、共用類別軸 | `styles.padding` 支援百分比（排列面板）；類別軸 Plugin 的 `categoryLink`（同組同步縮放、輔助線、對齊繪圖區）；縮放手勢一律透過 `utils/zoomDispatcher.ts` 的 `registerZoomTarget`（**不要**直接在根 svg 掛 `d3.zoom`），新的類別軸 Plugin 以 `utils/categoryLink.ts` 接上 | [INF-9](proposals/INF-9-category-link.md)、`docs/zh/api/plugin-api.mdx` |
| 長條寬度與間距 | `barWidth`、`barPadding`、`barGroupPadding`（`'auto'`）的計算共用 `utils/barLayout.ts`；以 `visibleFilter` 隱藏整個 series 時不佔並排位置（`getVisibleSeriesLabels`） | [bar-group-padding-auto](proposals/bar-group-padding-auto.md) |
| 自動留白 | 軸 Layer 以 `updateAxisRequiredPadding` 回報需要的留白，同名或同組 Plugin 對齊、避開 Legend（`utils/autoPadding.ts`） | `docs/zh/api/plugin-api.mdx`「自動留白」 |
| 遊樂場參數提示 | site 遊樂場的「?」提示與輸入建議由 `types.ts` 的型別與 JSDoc 產生：參數型別寫精確（字串常數的聯集）並寫 JSDoc 第一段 | [site-playground-param-hints](proposals/site-playground-param-hints.md) |

已知限制：NetworkPlot 的縮放仍直接在根 svg 掛 `d3.zoom`，與其他有縮放的 Plugin 放在同一張圖時會互相覆蓋（T-NET-1 若修改縮放，改用 `registerZoomTarget`）。

## 共同規則

1. **分支**：從 `hundred-charts-dev` 開分支 `hc/<任務 ID 小寫>`（例如 `hc/t-grid-1`），完成後開 PR 回 `hundred-charts-dev`。不要直接推到 `hundred-charts-dev`、`main`、`v4-dev`。
2. **範圍**：只修改任務卡「可修改範圍」列出的檔案與目錄。需要改範圍外的檔案（特別是 `packages/@orbcharts/core`）時，停下來在 PR 說明中提出，不要自行修改。
3. **多人同時修改的熱點檔案**：下列檔案可能有其他 agent 同時修改，只能**在既有清單的尾端追加**，不要重排、不要改動別人的內容：
   - Plugin 的 Layer 註冊清單（例如 `GridPlot.ts` 的 `layers: [...]`）、`types.ts` 的 `AllLayerParams`、`defaults.ts`、`plugins/index.ts` 的 export
   - `site/lib/examples/registry.ts`（在對應 Plugin 區塊的尾端追加）、`site/messages/zh.json`、`site/messages/en.json`（在 `Demo.Examples` 尾端追加）
   - `demo/visual-tests/cases.ts`（尾端追加）
   - `site/lib/playground/param-hints.generated.json`：**產生的檔案，不要手動編輯或手動合併衝突**。發生衝突時，rebase 到最新的 `hundred-charts-dev`、建置套件後重新執行 `node scripts/generate-param-hints.mjs` 再提交。
4. **CHANGELOG 不直接修改**：把要記錄的變更寫在 `docs-ai/changelog-fragments/<任務 ID>.md`（格式同 `CHANGELOG.md` 的 Added / Changed / Fixed 分類），由整合者合併，避免多個 PR 互相衝突。
5. **參數設計**（AGENTS.md）：
   - 同一概念在所有 Plugin / Layer 用相同名稱、型別、預設值；新增前先搜尋既有命名。
   - 不使用 `null` 表示自動：用 `'auto'`、`'all'`、`'none'`。
   - 顏色用 `xxxColorType: ColorType`、開關用 `xxxVisible: boolean`。
   - multivariate 的維度對應參數一律命名為 `xxxDimensions`（例如 `ohlcDimensions`）。
   - 新增或修改參數時同步更新：型別（`types.ts`）、預設值（`defaults.ts`）、validator、`docs/zh` 與 `docs/en`、受影響的 `demo/` 與 `site/` 範例。
6. **資料圖形 Layer 一律同時提供 svg 與 canvas 兩個版本**（`defineLayer({ setup: { svg, canvas } })`），由所屬 Plugin 的 `graphicRenderer: 'svg' | 'canvas'` 參數切換（預設 `'canvas'`，Plugin config 設定 `layerRenderer: params => params.graphicRenderer`，見 `GridPlot.ts`）。
   - **只需 svg**：座標軸、標籤、輔助線、Legend、Tooltip 等文字與輔助類 Layer。
   - **允許例外**：不適合以 canvas 繪製，或成本過高而效益過低時（例如圖形數量固定且很少、主要由文字或 DOM 互動組成），可以只做 svg，但必須在 PR 說明理由，並在該 Layer 的 JSDoc 與文件註明「僅支援 svg」。
   - 新 Plugin 只要有任一雙版本 Layer，就要提供 `graphicRenderer` 參數（型別、預設值、validator、zh / en 文件比照 GridPlot）。
   - canvas 版的外觀、動畫、highlight、事件 payload 要與 svg 版一致；滑鼠事件一律透過 core 的 `registerCanvasPointerTarget`（或 `utils/canvasHoverEvents.ts`）處理，不直接在 canvas 上監聽。
7. **不得**：修改版本號、發佈 npm、刪除或放寬 validator、為了讓建置通過而忽略型別錯誤。
8. **RxJS**：所有訂閱在 setup 回傳的 cleanup 中解除（`takeUntil(destroy$)`）；不得 complete 共用的 context 資料流。
9. **語言**：程式註解、文件、PR 說明、commit 訊息使用繁體中文；commit 前綴 `feat:` / `fix:` / `docs:` / `chore:`。

## 完成標準（Definition of Done）

每個任務都必須全部符合，PR 說明中逐項附上結果：

- [ ] 建置：依序在 `packages/@orbcharts/core`、`packages/@orbcharts/plugin-basic`、`packages/orbcharts` 執行 `pnpm build`，**沒有型別錯誤**（建置設定在有型別錯誤時會中止）。
- [ ] 發佈前檢查：在三個套件目錄各執行 `node ../../../scripts/check-package-dist.mjs`（`packages/orbcharts` 為 `../../scripts/...`），全部通過。
- [ ] demo 型別檢查：在 `demo/` 執行 `npx tsc --noEmit -p .`，沒有錯誤。
- [ ] 參數提示：在 repo 根目錄執行 `node scripts/generate-param-hints.mjs`（新增或修改參數後重新產生並提交），再執行 `node scripts/generate-param-hints.mjs --check` 通過（檢查對照表是否最新、每個預設參數是否都有型別）。新參數要有精確的型別與 JSDoc 說明。
- [ ] 範例：每個範例編號在 `site/lib/examples/registry.ts` 有一筆範例，`site/messages/zh.json`、`en.json` 有標題；在 `site/` 執行 `pnpm build` 成功。
- [ ] 實際畫面：啟動 demo 或 site 開發伺服器，在瀏覽器確認每個新範例都正確繪製、hover 有 Tooltip、主控台沒有錯誤；有雙版本的 Layer 以 `graphicRenderer` 的 svg 與 canvas 各確認一次，兩者外觀一致，且執行期切換沒有殘留。
- [ ] 測試：執行下方「測試指令」，全部通過；為新增的計算函式（例如統計、迴歸、堆疊）補上單元測試；每個新範例在 `demo/visual-tests/cases.ts` 加入視覺回歸案例（有雙版本的 Layer 設定 `renderers: ['svg', 'canvas']`）並產生基準圖。
- [ ] 文件：`docs/zh` 與 `docs/en` 對應的 Plugin 頁面已加入新 Layer 與參數。
- [ ] CHANGELOG 片段：`docs-ai/changelog-fragments/<任務 ID>.md`。
- [ ] 任務狀態：更新本文件「任務總表」中該任務的狀態與 PR 連結。

## 建議模型

依各模型的一般特性所做的建議，可依實際表現調整；任何模型都要遵守相同的規則與完成標準。

| 模型 | 適合的任務類型 |
|---|---|
| **Claude** | 新 Plugin 骨架與共用 base、需大量遵循既有架構模式與跨檔案一致性的任務、svg / canvas 雙模式的像素與動畫比對、力導向互動 |
| **GPT（Codex）** | 規格明確的計算型 Layer（統計、迴歸、瀑布、K 線）、演算法實作與單元測試、獨立 package 的建置設定 |
| **Gemini** | 需要大量閱讀既有程式並移植 d3 標準版面（hierarchy、polar）的任務、大量範例與 zh / en 文件同步 |

## 任務總表

規劃編號 #1–100 對應的官網範例、視覺案例與驗證結果見[整合驗收紀錄](hundred-charts-acceptance.md)。

狀態：`待開始` / `進行中` / `審查中` / `已完成`。「依賴」欄中的任務完成後才能開始。

| 任務 ID | Wave | 內容 | 範例編號 | 依賴 | 建議模型 | 狀態 | PR |
|---|---|---|---|---|---|---|---|
| INF-1 | 0 | 自動化測試 | — | — | Claude | 已完成 | |
| INF-2 | 0 | 套件體積 | — | — | Claude | 已完成 | |
| INF-5 | 0 | multivariate 類別對齊 | — | — | Claude | 已完成 | |
| INF-3 | 0 | 色彩系統（[提案](proposals/INF-3-color-system.md)） | — | — | Claude | 已完成 | |
| INF-8 | 0 | 數字與日期格式、語系（[提案](proposals/INF-8-format-locale.md)） | — | — | Claude | 已完成 | |
| INF-4 | 0 | 時間軸（[提案](proposals/INF-4-time-axis.md)） | — | — | Claude | 已完成 | [#34](https://github.com/upstairs0102/orbcharts/pull/34) |
| INF-6 | 0 | 類別軸 + multivariate：RangePlot 骨架（[提案](proposals/INF-6-category-multivariate.md)） | — | — | Claude | 已完成 | |
| INF-7 | 0 | 寬表格多數值展開（fold）與依名稱上色（[提案](proposals/INF-7-value-fold.md)） | — | — | Claude | 已完成 | |
| INF-9 | 0 | 跨 Plugin 共用類別軸：縮放、輔助線、對齊、面板（[提案](proposals/INF-9-category-link.md)） | — | — | Claude | 已完成 | |
| T-GRID-1 | 1 | GridPlot 堆疊與長條變型 | 22–28 | Wave 0 | Claude | 已完成 | [#14](https://github.com/upstairs0102/orbcharts/pull/14) |
| T-GRID-2 | 1 | GridPlot 標籤與參考線 | 29、30、34、35、44、45 | Wave 0 | Claude | 已完成 | [#7](https://github.com/upstairs0102/orbcharts/pull/7) |
| T-PART-1 | 1 | PartitionPlot 擴充 | 36–39、54–56 | Wave 0 | GPT | 已完成 | [#1](https://github.com/upstairs0102/orbcharts/pull/1) |
| T-SCAT-1 | 1 | ScatterPlot 標註 | 40、41、65 | Wave 0 | GPT | 已完成 | [#3](https://github.com/upstairs0102/orbcharts/pull/3) |
| T-DIST-1 | 1 | DistributionPlot（新） | 42、66、67 | Wave 0 | Claude | 已完成 | [#4](https://github.com/upstairs0102/orbcharts/pull/4) |
| T-MATRIX-1 | 1 | MatrixPlot（新） | 43、57、58 | INF-3、INF-4 | Claude | 已完成 | [#6](https://github.com/upstairs0102/orbcharts/pull/6) |
| T-HIER-1 | 1 | HierarchyPlot 版面 | 59–63、75、76 | Wave 0 | Gemini | 已完成 | [#2](https://github.com/upstairs0102/orbcharts/pull/2) |
| T-NET-1 | 1 | NetworkPlot 版面 | 64、84–87 | Wave 0 | GPT | 已完成 | [#5](https://github.com/upstairs0102/orbcharts/pull/5) |
| T-GRID-3 | 2 | GridPlot 特殊長條與堆疊 | 31–33、48、50–52、96 | T-GRID-1、T-GRID-2 | GPT | 已完成 | [#25](https://github.com/upstairs0102/orbcharts/pull/25) |
| T-RANGE-1 | 2 | RangePlot：K 線、範圍面積 | 46、47、49 | INF-4、INF-5、INF-6 | Claude | 已完成 | [#9](https://github.com/upstairs0102/orbcharts/pull/9) |
| T-POLAR-1 | 2 | PolarPlot（新） | 68、69、95 | T-GRID-1 | Gemini | 已完成 | [#19](https://github.com/upstairs0102/orbcharts/pull/19) |
| T-TIME-1 | 2 | TimelinePlot（新） | 70、71 | INF-4、T-GRID-2 | GPT | 已完成 | [#28](https://github.com/upstairs0102/orbcharts/pull/28) |
| T-RANK-1 | 2 | RankedPlot 凹凸圖 | 53 | Wave 0 | GPT | 已完成 | [#8](https://github.com/upstairs0102/orbcharts/pull/8) |
| T-FORCE-0 | 2 | 力導向泡泡共用核心 | — | Wave 0 | Claude | 已完成 | [#10](https://github.com/upstairs0102/orbcharts/pull/10) |
| T-ORB-PART | 3 | 分群泡泡、水球、泡泡標籤雲 | 72、82、89 | T-FORCE-0、T-PART-1 | Claude | 已完成 | [#18](https://github.com/upstairs0102/orbcharts/pull/18) |
| T-ORB-DIST | 3 | 蜂群、數值軸泡泡、小提琴、山脊 | 73、74、91、92 | T-FORCE-0、T-DIST-1 | Gemini | 已完成 | [#23](https://github.com/upstairs0102/orbcharts/pull/23) |
| T-ORB-ORBIT | 3 | OrbitPlot（新） | 78、79 | T-FORCE-0 | Claude | 已完成 | [#21](https://github.com/upstairs0102/orbcharts/pull/21) |
| T-ORB-HIER | 3 | 力導向樹 | 77 | T-FORCE-0、T-HIER-1 | Claude | 已完成 | [#24](https://github.com/upstairs0102/orbcharts/pull/24) |
| T-ORB-NET | 3 | 群組外框力導向 | 83 | T-NET-1 | Gemini | 已完成 | [#27](https://github.com/upstairs0102/orbcharts/pull/27) |
| T-ORB-SCAT | 3 | 動態氣泡、等高線、連線散佈 | 81、93、94 | T-SCAT-1 | GPT | 已完成 | [#30](https://github.com/upstairs0102/orbcharts/pull/30) |
| T-ORB-RACE | 3 | 競賽泡泡 | 80 | T-FORCE-0 | Claude | 已完成 | [#26](https://github.com/upstairs0102/orbcharts/pull/26) |
| T-ORB-TIME | 3 | 數值泡泡時間軸 | 90 | T-FORCE-0、T-TIME-1 | Gemini | 已完成 | [#31](https://github.com/upstairs0102/orbcharts/pull/31) |
| T-MATRIX-2 | 3 | 鄰接矩陣 | 88 | T-MATRIX-1 | GPT | 已完成 | [#29](https://github.com/upstairs0102/orbcharts/pull/29) |
| T-EX-WORDCLOUD | 4 | `@orbcharts/plugin-wordcloud` | 97 | Wave 0 | GPT | 已完成 | [#12](https://github.com/upstairs0102/orbcharts/pull/12) |
| T-EX-FLOW | 4 | `@orbcharts/plugin-flow`（桑基） | 98 | Wave 0 | GPT | 已完成 | [#11](https://github.com/upstairs0102/orbcharts/pull/11) |
| T-EX-DENSITY | 4 | `@orbcharts/plugin-density`（六角箱） | 99 | T-SCAT-1 | Gemini | 已完成 | [#17](https://github.com/upstairs0102/orbcharts/pull/17) |
| T-EX-SET | 4 | `@orbcharts/plugin-set`（文氏圖） | 100 | Wave 0 | GPT | 已完成 | [#13](https://github.com/upstairs0102/orbcharts/pull/13) |

同一個 Wave 內，修改同一個 Plugin 目錄的任務（例如 T-GRID-1 與 T-GRID-2）可以並行，但只能依「共同規則 3」在熱點檔案尾端追加；新增的 Layer 與 base 一律放在新檔案。

---

## Wave 0：基礎架構（INF）

> **第一階段已完成**，INF-4 第二階段進度見上方任務總表。第一階段由本專案的主要開發 session 完成，完成前不分派 Wave 1 以後的任務。各項會修改 core，依 AGENTS.md 先提方案、確認後實作。背景與現況見 [chart-roadmap.md](chart-roadmap.md) 第八節。

| ID | 內容 | 交付物 |
|---|---|---|
| INF-1 | 自動化測試 | 單元測試框架與指令（core 資料模型、plugin-basic 計算函式）；demo 頁面的視覺回歸測試（截圖比對）與指令；在本文件補上「測試指令」 |
| INF-2 | 套件體積 | d3 改為子模組引入、設定 `sideEffects`，評估各 Plugin 的獨立入口；量測前後體積 |
| INF-3 | 色彩系統 | Theme 新增連續色盤（sequential、diverging）與語意色（positive、negative，依地區預設）；`Encoding.color.by` 支援 `'value'` 與數值範圍；Legend 支援連續色條 |
| INF-4 | 時間軸 | 類別可為日期；支援連續時間與「依資料點排列、跳過空檔」兩種模式；時間刻度格式與縮放。第一階段（依資料點排列）已完成：`encoding.category.type: 'time'`、`categoryTime`、類別軸時間刻度；第二階段在 GridPlot 以 scaleType 選用連續時間 |
| INF-5 | multivariate 類別對齊 | 跨 series 共用類別順序（同 grid）；series 沒有的類別不補空資料（避免散佈圖出現無效的點），需要時由 Layer 依 `categoryIndex` 處理 |
| INF-6 | 類別軸 + multivariate | 決定新 Plugin（暫稱 RangePlot）或共用 GridPlot 的軸與縮放 Layer，建立骨架與範例 |
| INF-7 | 寬表格多數值 | 評估後改為 encoding 層的 `value.fold`（多個數值欄位展開成 series），並加入依名稱共用色階、`color.assign`、20 色預設色票 |
| INF-8 | 數字與日期格式、語系 | 以 Intl 為基礎的格式化工具與參數（千分位、百分比、日期、縮寫） |
| INF-9 | 跨 Plugin 共用類別軸 | `categoryLink`（同組同步縮放、輔助線、繪圖區對齊）、百分比留白（面板排列）、根 svg 共用的縮放手勢分派；選取、刷選、下鑽未做 |

**測試指令**（INF-1 已完成）：

```bash
# 單元測試（repo 根目錄；Vitest，測試檔放在各套件的 src/test/*.test.ts）
pnpm -r --filter "./packages/**" test

# 視覺回歸測試（demo 目錄；只在本機執行，需要已安裝 Google Chrome）
cd demo && pnpm test:visual

# 新增案例或畫面刻意改變時更新基準圖（PR 中說明原因）
cd demo && pnpm test:visual:update
```

- 視覺回歸案例定義在 `demo/visual-tests/cases.ts`：固定資料、關閉動畫（`styles.transitionDuration: 0`）；測試頁 `demo/app/visual` 以固定種子取代 `Math.random`，讓力導向等隨機初始位置可重現。力導向案例以 `settleMs` 等待模擬收斂。
- 新增案例只需在 `cases.ts` 追加一筆（熱點檔案規則：尾端追加），基準圖會產生在 `demo/visual-tests/__screenshots__/`。
- 同一台電腦上，其他人或 agent 產生的基準圖才能直接比對；基準圖在 macOS 產生，不要在其他作業系統更新。
- PR 會由 CI（`.github/workflows/ci.yml`）自動執行建置、dist 檢查、單元測試與 demo 型別檢查。

---

## Wave 1 任務卡

### T-GRID-1：GridPlot 堆疊與長條變型

- **範例**：#22 正負值長條、#23 橫向堆疊長條、#24 百分比堆疊長條、#25 分組堆疊長條、#26 人口金字塔、#27 堆疊區域、#28 階梯折線
- **可修改範圍**：`plugin-basic/src/plugins/GridPlot/`（熱點檔案依規則 3）、`plugin-basic/src/baseLayers/` 新檔案、`plugin-basic/src/utils/` 新檔案、`docs/*/plugins/grid-plot.mdx`、site 範例與 messages、`demo/app/` 新頁面
- **工作內容**：
  1. 註冊既有的 `BarsPN`（已有 svg / canvas 實作，型別在 `types.ts` 被註解）。
  2. 抽出堆疊計算為共用函式，新增參數 `stackNormalize: boolean`、`stackGroups`、`stackOffset`（`'none' | 'expand' | 'wiggle' | 'silhouette'`），供 StackedBar、StackedLineArea 共用。
  3. 新增 Layer `StackedLineArea`（svg + canvas）。
  4. Bar 新增參數 `mirrorSeries`（指定的 series 往反方向繪製），數值軸對稱。
- **驗收重點**：堆疊數值與 svg / canvas 畫面一致；百分比堆疊每個類別加總 100%；人口金字塔左右對稱、Tooltip 顯示原始正值。

### T-GRID-2：GridPlot 標籤與參考線

- **範例**：#29 數值標籤長條、#30 目標線長條、#34 迷你走勢圖、#35 斜率圖、#44 燃盡圖、#45 子彈圖
- **可修改範圍**：同 T-GRID-1
- **工作內容**：
  1. 新增 base `BaseReferenceLine`、`BaseReferenceArea` 與 GridPlot Layer `ReferenceLine`、`ReferenceArea`（數值位置的水平線、類別位置的垂直線、數值區間底色；支援固定值與 `'mean'` 等統計值）。這兩個 base 之後會給 ScatterPlot、TimelinePlot 使用，請寫成與 Plugin 無關的介面。
  2. 新增 `ValueLabel`、`EndLabel`（線尾 series 名稱，多線時避免重疊）。可參考 RacingPlot 的 ValueLabel 抽出共用 base。
  3. 迷你走勢圖只需範例（不顯示軸、padding 0）。
  4. 標籤的數值格式參數用 `NumberFormat`（預設 `'auto'`，依語系；見「Wave 0 提供的基礎能力」）。
  5. #44 燃盡圖（`date, actual, ideal`）、#45 子彈圖（`item, value, target`）的資料是寬表格：用 `encoding.value.fold` 展開成 series，各 Plugin / Layer 以 `visibleFilter` 選擇要畫的數值，不要要求使用者把資料轉成長表格。
- **驗收重點**：標籤與參考線在縮放（CategoryZoom）、`separateSeries`、橫向 `direction` 下位置正確。

### T-PART-1：PartitionPlot 擴充

- **範例**：#36 鬆餅圖、#37 漏斗圖、#38 進度環、#39 半圓甜甜圈、#54 指針儀表、#55 多層甜甜圈、#56 象形圖
- **可修改範圍**：`plugin-basic/src/plugins/PartitionPlot/`、`baseLayers/` 新檔案、`docs/*/plugins/partition-plot.mdx`、site 範例與 messages
- **工作內容**：註冊既有 `Waffle`、`Indicator`（目前檔案存在但未註冊）；新增 `Funnel`、`ProgressRing`（或 Pie 參數 `remainderValue`，擇一並說明理由）；Waffle 參數 `iconPath`。
- **驗收重點**：Indicator 指向的數值與 Pie 角度一致；漏斗依數值排序並顯示轉換率。

### T-SCAT-1：ScatterPlot 標註

- **範例**：#40 象限圖、#41 趨勢線散佈、#65 標籤散佈
- **可修改範圍**：`plugin-basic/src/plugins/ScatterPlot/`、`baseLayers/`、`utils/` 新檔案、`docs/*/plugins/scatter-plot.mdx`、site 範例與 messages
- **工作內容**：新增 `QuadrantGuide`（中線與四象限底色、標題）、`PointLabel`（以 d3-force 微調避免重疊）、`TrendLine`（線性迴歸，計算函式獨立並有單元測試）。
- **驗收重點**：XZoom 縮放後中線、趨勢線位置正確（XZoom 的手勢已改由 `utils/zoomDispatcher.ts` 分派，不要另外掛 `d3.zoom`）。

### T-DIST-1：DistributionPlot（新 Plugin）

- **範例**：#42 直方圖、#66 箱型圖、#67 抖動點圖
- **資料格式**：multivariate，每筆為一個樣本；series 為組別。
- **可修改範圍**：新目錄 `plugin-basic/src/plugins/DistributionPlot/`、`plugins/index.ts`（尾端追加）、`baseLayers/` 新檔案、新文件 `docs/*/plugins/distribution-plot.mdx`、site 範例與 messages、`site/lib/examples/types.ts` 的 Plugin 清單（尾端追加）
- **工作內容**：依 GridPlot 的檔案結構建立 Plugin（含 `graphicRenderer`、自動留白、軸）；Layer `Histogram`（`binCount: number | 'auto'`）、`BoxPlot`（四分位、離群值；可用 `boxDimensions` 直接輸入統計值）、`Strip`。統計計算獨立成函式並有單元測試。
- **驗收重點**：分箱與四分位結果與 d3 的計算一致。

### T-MATRIX-1：MatrixPlot（新 Plugin）

- **範例**：#43 熱力圖、#57 打卡圖、#58 日曆熱力圖
- **資料格式**：grid（series × category）。
- **依賴**：INF-3（依數值上色、連續色條 Legend）、INF-4（日曆模式的日期）。
- **可修改範圍**：新目錄 `plugin-basic/src/plugins/MatrixPlot/`、`plugins/index.ts`、`baseLayers/` 新檔案、新文件 `docs/*/plugins/matrix-plot.mdx`、site 範例與 messages
- **工作內容**：Layer `HeatCell`（顏色使用 INF-3 的連續色階：`encoding.color.by: 'value'`，Layer 以 `'data'` 取資料的顏色，不在 Layer 自訂色階）、`MatrixBubble`（泡泡尺度與 CategoricalPlot、RankedPlot 一致）、`SeriesAxis`；參數 `layout: 'grid' | 'calendar'`。
- **驗收重點**：深色模式色階正確；Legend 顯示連續色條。

### T-HIER-1：HierarchyPlot 版面

- **範例**：#59 旭日圖、#60 冰柱圖、#61 樹狀圖、#62 放射樹、#63 可下鑽矩形樹狀圖、#75 圓形打包、#76 可縮放圓形打包
- **可修改範圍**：`plugin-basic/src/plugins/HierarchyPlot/`、`baseLayers/` 新檔案、`docs/*/plugins/hierarchy-plot.mdx`、site 範例與 messages
- **工作內容**：以 d3-hierarchy（partition、tree、pack）實作 `Sunburst`、`Icicle`、`Tree`（`layout: 'horizontal' | 'vertical' | 'radial'`）、`CirclePack`；TreeMap 參數 `drilldown`、CirclePack 參數 `zoomable`（點擊放大子層、平滑轉場）。Sunburst 與 Icicle 共用版面計算；弧形繪製可參考 PartitionPlot 的 Pie。canvas 版的文字繪製參考 `HierarchyPlot/layers/TreeMapCanvas.ts`。
- **驗收重點**：下鑽與縮放後 Tooltip、highlight 正確；返回上層可用。

### T-NET-1：NetworkPlot 版面

- **範例**：#64 弦圖、#84 放射狀力導向、#85 自我中心網路、#86 環形網路、#87 弧線圖
- **可修改範圍**：`plugin-basic/src/plugins/NetworkPlot/`、`baseLayers/` 新檔案、`docs/*/plugins/network-plot.mdx`、site 範例與 messages
- **工作內容**：Layer `Chord`（d3.chord）、`ArcDiagram`；ForceDirected / ForceDirectedBubble 參數 `layout: 'force' | 'radial' | 'circular'`、`focusNode`。既有拖曳、縮放、canvas 命中判斷見 `NetworkPlot/layers/forceNetworkCanvas.ts`。
- **驗收重點**：切換 `layout` 時模擬重新收斂、舊模擬已停止（參考 4.1.0 修正的殘留模擬問題）。
- **注意**：NetworkPlot 的縮放目前直接在根 svg 掛 `d3.zoom`（見「已知限制」）；若修改縮放，改用 `registerZoomTarget`。

---

## Wave 2 任務卡

### T-GRID-3：GridPlot 特殊長條與堆疊

- **範例**：#31 瀑布圖、#32 柏拉圖、#33 棒棒糖、#48 啞鈴、#50 百分比堆疊區域、#51 串流圖、#52 雙向橫條、#96 馬賽克
- **依賴**：T-GRID-1（堆疊參數）、T-GRID-2（標籤）
- **工作內容**：Layer `WaterfallBar`、`Lollipop`、`Dumbbell`（與 Lollipop 共用繪製）、`Marimekko`；Line 參數 `accumulate: 'none' | 'sum' | 'percent'`。計算函式（瀑布累計、累計百分比）需單元測試。

### T-RANGE-1：RangePlot（INF-6 已建立骨架）

- **範例**：#46 K 線、#47 K 線 + 成交量、#49 範圍面積
- **資料格式**：multivariate，一筆一根 K 棒（`category` 為日期，維度 open、high、low、close）。
- **依賴**：INF-4（時間軸跳過空檔模式）、INF-5、INF-6、INF-7、INF-9（皆已完成）
- **工作內容**：
  1. Layer `Candlestick`（svg + canvas；參數 `ohlcDimensions`，預設依維度順序；漲跌色使用 INF-3 的 `'positive'`、`'negative'`，預設依語系的紅漲綠跌／綠漲紅跌）。
  2. Layer `RangeArea`（svg + canvas；`rangeDimensions`，與既有 `RangeBar` 相同的維度規則）。
  3. #47：資料為一筆一根 K 棒的寬表格（`date, open, high, low, close, volume`）。K 線用 `encoding.multivariate`（OHLC）給 RangePlot；成交量用 `encoding.value.fold` 給 GridPlot；以百分比 `styles.padding` 排成上下兩個面板；同步縮放、輔助線與對齊由 `categoryLink`（預設 `'auto'`）處理，不需要另外實作。可參考 demo 視覺案例 `linked-panels` 與 site 範例 `range-plot-linked-panels`。
- **驗收重點**：在價格或成交量任一面板都能縮放且兩者同步；輔助線在兩個面板的同一個類別；週末等沒有資料的日期不佔位置。
- **注意**：此 Plugin 是日後股票 module 的基礎，見 chart-roadmap.md 第九節。水平十字線與數值軸上的數值標籤不在此任務範圍（見 INF-9 提案第 10 節）。

### T-POLAR-1：PolarPlot（新 Plugin）

- **範例**：#68 雷達圖、#69 放射長條、#95 放射堆疊長條
- **資料格式**：grid（類別為角度軸）。
- **依賴**：T-GRID-1（堆疊計算）
- **工作內容**：Layer `PolarAxis`、`Radar`（填色與否以參數）、`RadialBar`、`RadialStackedBar`。

### T-TIME-1：TimelinePlot（新 Plugin）

- **範例**：#70 甘特圖、#71 里程碑時間軸
- **資料格式**：multivariate（維度 start、end；category 為任務）。
- **依賴**：INF-4、T-GRID-2（ReferenceLine 的「今天」線）
- **工作內容**：Layer `TimeAxis`、`TaskBar`（`intervalDimensions`）、`Milestone`（標籤避免重疊）。
- **注意**：開始、結束為 multivariate 的時間維度（`type: 'time'`，值為 epoch 毫秒）；時間軸是**連續時間比例尺**，在 TimelinePlot 內以 `d3.scaleTime` 實作 `TimeAxis`，日期格式用 `DateFormat` 與 `createDateFormatter`。若發現需要 core 的支援，在 PR 說明中提出。

### T-RANK-1：RankedPlot 凹凸圖

- **範例**：#53
- **工作內容**：Layer `RankLine`（同 series 跨類別的排名連線，與 RankedBubble 疊合）。

### T-FORCE-0：力導向泡泡共用核心

- **範例**：無（Wave 3 的前置）
- **工作內容**：從 PartitionPlot `Bubble`、NetworkPlot `ForceDirectedBubble` 抽出 `createForceBubbles`（d3-force 模擬、碰撞、拖曳、svg / canvas 雙模式、進出場動畫、模擬的停止與重建），兩個既有 Layer 改用它且行為不變。
- **驗收重點**：既有兩個 Layer 的外觀、互動與改動前一致（以 INF-1 的視覺回歸測試驗證）。

---

## Wave 3 任務卡（Orb 特色與進階）

| 任務 | 範例 | 工作內容 |
|---|---|---|
| T-ORB-PART | #72、#82、#89 | Bubble 參數 `groupBy: 'none' \| 'series'`（切換時動畫重排）；Layer `LiquidFill`（波浪動畫）；Bubble 參數 `labelOnly`（文字泡泡雲） |
| T-ORB-DIST | #73、#74、#91、#92 | Layer `SwarmBubble`（forceX 對齊數值 + forceCollide）、`Beeswarm`、`Violin`、`Ridgeline`（核密度計算需單元測試） |
| T-ORB-ORBIT | #78、#79 | 新 Plugin `OrbitPlot`（series 資料）；Layer `OrbitBubble`、`OrbitRing`；參數 `radiusBy: 'series' \| 'value'`（forceRadial） |
| T-ORB-HIER | #77 | Layer `ForceTree`（可收合子節點） |
| T-ORB-NET | #83 | Layer `GroupHull`（依 series 的凸包，forceX/Y 聚集同群） |
| T-ORB-SCAT | #81、#93、#94 | 參數 `frameDimension` 與 Layer `FramePlayer`（逐幀播放）、`DensityContour`（d3.contourDensity）、`ConnectedLine` |
| T-ORB-RACE | #80 | Layer `RacingBubble`（逐幀以力導向重新排列） |
| T-ORB-TIME | #90 | Layer `TimeBubble`（依時間排列、碰撞避讓） |
| T-MATRIX-2 | #88 | 鄰接矩陣（graph 資料轉矩陣，與 HeatCell 共用繪製；位置依 chart-roadmap.md「待討論」的結論） |

---

## Wave 4 任務卡（需外部函式庫的獨立 module）

- **共同要求**：
  - 新增 `packages/@orbcharts/plugin-<名稱>/`，結構、`package.json`（`files`、`exports`、`prepublishOnly` 掛 `check-package-dist.mjs`、`orbchartsDistCheck.minDtsFiles`）、`vite.config.js`（`afterDiagnostic` 型別錯誤中止）比照 `plugin-basic`。
  - 外部函式庫列為 dependency 並在 PR 說明理由（AGENTS.md：新增 runtime dependency 須說明理由）。
  - 不修改 `plugin-basic` 的依賴。
- **任務**：

| 任務 | 範例 | module | 依賴的函式庫 |
|---|---|---|---|
| T-EX-WORDCLOUD | #97 | `@orbcharts/plugin-wordcloud`（`WordCloudPlot`，series 資料） | d3-cloud |
| T-EX-FLOW | #98 | `@orbcharts/plugin-flow`（`FlowPlot`：`Sankey`、`Alluvial`，graph 資料） | d3-sankey |
| T-EX-DENSITY | #99 | `@orbcharts/plugin-density`（提供 ScatterPlot 使用的 `Hexbin` Layer） | d3-hexbin |
| T-EX-SET | #100 | `@orbcharts/plugin-set`（`SetPlot`：`Venn`） | venn.js |

---

## PR 說明範本

```markdown
## 任務
<任務 ID>：<內容>（範例 #xx、#xx）

## 變更
- 新增 Layer / 參數：...
- 修改的熱點檔案（僅尾端追加）：...

## 完成標準
- [ ] 建置（core、plugin-basic、orbcharts）無型別錯誤
- [ ] check-package-dist 通過
- [ ] demo 型別檢查通過
- [ ] 參數提示對照表已重新產生，`generate-param-hints.mjs --check` 通過
- [ ] site 範例與 build
- [ ] 瀏覽器確認（svg / canvas、Tooltip、主控台無錯誤）
- [ ] 測試指令通過、新增單元測試
- [ ] zh / en 文件
- [ ] CHANGELOG 片段 docs-ai/changelog-fragments/<任務 ID>.md

## 需要整合者決定的事
- ...
```

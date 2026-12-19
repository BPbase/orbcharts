# OrbCharts — Agent & Contributor Guidelines

本文件規範所有 AI agent 與開發者在本 repo 的工作方式。子目錄若有自己的 AGENTS.md，以較近者為準並補充本文件。

## 專案概述
- pnpm monorepo：`packages/@orbcharts/core`（核心、型別、Plugin/Layer 基礎設施）、`packages/@orbcharts/theme-basic`（17 組亮暗主題）、`packages/@orbcharts/plugin-basic`（內建 Plugin）、`packages/orbcharts`（整合 re-export）、`demo/`（開發用範例）、`site/`（官網）、`docs/`（zh/en 文件）。
- 開發環境：Node.js 版本以 `.nvmrc` 為準（目前 26），套件管理使用 pnpm 12；CI（`.github/workflows/`）須與本機版本一致，升版時一併更新。
- 架構說明見 `docs/zh/advanced/architecture.mdx`，自訂 Plugin/Layer 見 `docs/zh/advanced/`。

## 核心精神（不可變更）
所有設計都必須符合以下三點，違反者不予採納：
1. **一種資料格式，畫所有的圖**——圖表不得要求專屬資料格式。
2. **資料與繪圖解耦，換圖不動資料**——換 Plugin/Layer 不需改資料或 Encoding。
3. **為儀表板而生的彈性**——Plugin/Layer 可組合、可在執行期動態開關與更新參數。

## 文件用語
- 「資料格式」指使用者提供的 `RawData`，「資料模型」指 Core 產生的 `ModelData`。入門文件從每列資料的意義與共用欄位出發。繪圖 Plugin 文件先列出使用欄位，區分必要、選用與特定 Layer 的需求，再標註 `ModelType` 並連到[資料模型](docs/zh/advanced/data-models.mdx)。

## 變更原則
- **維持資料欄位的語意。** 設計參數前，先依[資料格式](docs/zh/data-formats/overview.mdx)與 [Encoding](docs/zh/api/encoding.mdx) 核對每個欄位的職責。Plugin 與 Layer 可以用不同方式呈現同一欄位，但不得為了控制版面或互動，要求使用者改變欄位的資料含義。例如 `dataset` 區分資料集、`series` 區分系列、`category` 表示類別、`name` 是資料項目的名稱、`value` 是數值。若新需求需要獨立的資料維度，先討論它與既有欄位的關係，避免讓一個欄位同時承擔兩種彼此獨立的職責。
- **core 變更門檻高**：修改 `@orbcharts/core` 須有充分理由，且必須是**通用能力**，不得為單一 Plugin 的例外情況而存在。
  例：Plugin 預設彼此隔離，但「取得同圖表中其他 Plugin 的資訊」是多個 Plugin 都可能需要的通用需求，可以加入 core。
- **分層依賴**：core 只依賴 RxJS，不得引入 D3 或其他繪圖函式庫；新增 runtime dependency 須說明理由。
- **優先維持向下相容。** 原則上先提供替代 API，為舊 API 加上 JSDoc `@deprecated` 並說明替代方式，在文件標註「不建議使用」，待下一個 major 版本再盤點移除。
- **直接移除的例外。** 若舊 API 使用範圍有限、替代方式明確且遷移成本低，而維持相容會顯著增加架構複雜度或造成狀態不一致，可在討論並確認取捨後直接移除，省略棄用過渡期。須記錄影響範圍、遷移方式及無法等價替代的情境，明列為 breaking change，依 Semantic Versioning 安排在下一個 major 版本發佈。
- 改變預設行為時，視同 breaking change 評估，並在 PR 說明影響範圍。

## 新圖表的跨 Plugin 一致性

- **先查設計規範。** 新增或修改 Plugin、Layer、圖表範例或共用繪製邏輯前，先讀[設計規範索引](docs-ai/design/README.md)及相關文件。依[圖軸](docs-ai/design/axes.md)、[分面](docs-ai/design/faceting.md)與 [Highlight](docs-ai/design/highlight.md) 規範判定預設行為與驗收情境。既有實作與規範有差異時，新設計以規範為準，既有 API 與預設行為的遷移仍依「變更原則」處理。共通設計決議變更時，同步更新規範。
- **設計前先盤點。** 每次新增圖表（包含在既有 Plugin 加入 Layer 或用既有 Layer 組合新範例），先搜尋各 `@orbcharts/plugin-*` 模組中相似的圖型與功能。逐項找出資料圖形、圖軸、標籤及互動控制最接近的既有 Plugin／Layer，查看實作、型別、預設值與範例。同一張新圖可以有多個參照。
- **依既有元素設計。** 相同功能應沿用對應元素的預設外觀、主題色角色、間距、互動與動畫行為，以及參數的名稱、型別、單位、預設值與語意。元素即使內嵌在另一個 Layer，也適用這項規則。例如競賽折線的線尾圓點應比對 GridPlot 的 Point（半徑、填色、描邊、顯示控制），其雙軸則應比對既有類別軸與數值軸（軸線、刻度、字級、格線、`tickPadding` 及繪圖區留白）。
- **優先沿用共用實作。** 實作前先查找共用常數、預設值與函式。已有適用的定義就直接使用，避免在各 Layer 複製數值或邏輯。例如縮放造成的位置變化應讀取 `styles.viewportTransitionDuration`，讓使用者調整速度時，各圖表能一致回應。
- **新的共用需求先討論。** 新特徵若也適用於其他 Plugin、Layer 或繪製方式，而現有共用實作尚未涵蓋，實作前應提出具體使用情境、可共用的部分與需要保留的差異，再一起決定是否抽取及放在哪一層。
- **驗收時核對。** 在相同主題下比對新圖與參照範例的預設畫面，再實測對應參數的效果。涉及互動或動畫時，也要操作兩張圖，比對觸發時機、移動過程與結束狀態。支援 SVG 與 Canvas 的資料圖形兩者都要確認。PR 簡述參照了哪些 Plugin／Layer，以及驗證結果。
- **獨立風格的例外。** 僅限需求明確指定該 Plugin 採用獨立於其他 Plugin 的不同風格時，才可偏離上述一致性要求。PR 須指出該指示及適用範圍，範圍外的元素仍遵循共通設計。

## Plugin / Layer 命名
- 圖表 Plugin **優先**以「資料結構或版面概念 + `Plot`」命名（如 `GridPlot`、`PartitionPlot`、`HierarchyPlot`），避免以單一圖表類型命名——一個 Plugin 應能透過 Layer 組合畫出多種圖。此為優先原則而非硬性規定，確有更清楚的命名時可例外（如 `RacingPlot`、`RankPlot` 以呈現方式命名），但須在 PR 說明理由。
- 非繪圖功能的 Plugin 以功能名詞命名（如 `Legend`、`Tooltip`）。
- Layer 以視覺元素命名（PascalCase，如 `Bar`、`ValueAxis`）。
- 新增命名前，檢查是否與現有命名邏輯一致，並考量未來可能新增的圖表類型不會因此難以命名或產生歧義。

## 繪製方式（svg / canvas）
- 資料圖形 Layer 一律同時提供 svg 與 canvas 版本（`defineLayer({ setup: { svg, canvas } })`），由所屬 Plugin 的 `graphicRenderer: 'svg' | 'canvas'`（預設 `'canvas'`）切換；兩版的外觀、動畫、highlight 與事件須一致。
- 座標軸、標籤、輔助線、Legend、Tooltip 等文字與輔助類 Layer 只需 svg。
- 例外：不適合以 canvas 繪製，或成本過高而效益過低時，資料圖形 Layer 可以只做 svg，但須在 PR 說明理由，並在 Layer 的 JSDoc 與文件註明「僅支援 svg」。
- canvas Layer 的滑鼠事件透過 core 的 `registerCanvasPointerTarget` 處理，不直接在 canvas 上監聽，以免遮住其他 Layer。

## 參數設計一致性
- **優先使用可序列化的參數。** 資料映射、視覺樣式、版面與常用互動優先以可用 JSON 儲存及還原的值表達，讓使用者能在遊樂場直接設定、切換並重現畫面。常用選項應可透過參數完成，避免要求使用者撰寫程式碼。需要自訂邏輯時可提供函式作為進階用法。
- 同一概念在所有 Plugin/Layer 使用相同名稱、型別與預設值（如顏色用 `xxxColorType: ColorType`、顯示開關用 `xxxVisible: boolean`、由函式庫自動決定用 `'auto'`）。
- 參數值**不使用 `null`** 表示「未設定／自動」：由函式庫決定用 `'auto'`、全部用 `'all'`、不使用或不顯示用 `'none'`，讓參數易讀，也能在介面（如遊樂場的輸入框）中設定。例外：值為任意字串（如 series 名稱）或函式的參數，字串值可能與合法值衝突，可保留 `null`，但須在 JSDoc 與文件說明其意義。
- 新增或修改參數時，**必須同步更新**：型別（`types.ts`）、預設值（`defaults.ts`）、validator、`docs/zh` 與 `docs/en` 文件、受影響的 `demo/` 與 `site/` 範例。
- 參數型別要精確：可選的值寫成字串常數的聯集（如 `number | 'auto'`），避免 `any` 或過寬的 `string`；並以 JSDoc 第一段說明用途與各選項。site 遊樂場的參數提示（型別、輸入建議、說明）由這些型別產生。
- 修改參數的型別或 JSDoc 後，建置套件並執行 `node scripts/generate-param-hints.mjs`，提交產生的 `site/lib/playground/param-hints.generated.json`；CI 會檢查它是否最新，以及預設參數是否都有型別。
- 新增或修改後，搜尋其他 Plugin/Layer 是否有相同概念的參數需要一併調整，並在 PR 中說明。

## 程式慣例
- TypeScript，維持既有檔案結構（`<PluginName>.ts` / `types.ts` / `defaults.ts` / `contextObservables.ts` / `layers/`）。
- RxJS：所有訂閱須在 setup 回傳的 cleanup 中解除（`takeUntil(destroy$)`）；不得 complete 共用的 context 資料流。
- 不要為了讓程式通過而刪除或放寬 validator。
- 套件為 `sideEffects: false`、ES 版保留模組結構以支援 tree-shaking：模組頂層不得有全域副作用（修改 `window`、`document`、原型等）；不要以 `(d3 as any)[name]` 這類動態方式存取 d3，需要依名稱取得 d3 函式時使用 `plugin-basic/src/utils/d3Registry.ts` 的對照表。變更打包相關設定後以 `node scripts/measure-bundle-size.mjs` 量測體積。

## 新圖表品質驗收

- **自適應須先試排。** 凡圖軸、標題或圖例會改變繪圖區，沿用共用留白流程。用同一份候選尺寸計算比例尺、刻度與變形；需要文字實際尺寸時，在已掛載且設為 `visibility: hidden` 的 SVG 量測。所有可見軸都回報目前版面、圖例佔位也確定後，再顯示圖層並啟動資料動畫。實作可參照 GridPlot 與 `createAutoPadding.afterInitialAxes`。
- **驗證第一個可見影格。** 首次直接套用最終座標系，保留圖形的進場動畫。以真實 Chrome 逐幀比對首幀與穩定後的圖軸原點及資料圖層座標系；縮放、拖曳或更新資料後，再確認圖形、軸與命中位置同步。支援 SVG、Canvas 時兩者都要驗證。
- **驗證空間與資料邊界。** 測試長標題、旋轉刻度、圖例佔位、窄容器，以及尺寸縮至零再恢復。確認有可用空間時資料能完整顯示、標籤可讀、座標為有限值。依圖表支援的輸入驗證空資料、缺值、零及單筆資料，並實測切換 Layer 與重新掛載。
- **用官網縮圖驗收。** 修改共用版面或進場流程時，在官網 demo 以桌面、手機及欄數切換的臨界寬度重複開啟，並快速捲出再捲回。核對預期圖形數量、首幀位置、空白縮圖與瀏覽器錯誤。在 PR 記錄測試版本、視窗尺寸、次數、成功率與異常；涉及卡頓時另記進場幀間隔，區分延遲顯示與繪製失敗。

## 驗證
- 修改後至少執行受影響套件的 `pnpm build`（在該套件目錄）與下列測試，並在 `demo/` 實際確認畫面：
  - 單元測試：在 repo 根目錄執行 `pnpm -r --filter "./packages/**" test`（Vitest；測試檔放在各套件的 `src/test/*.test.ts`）。新增計算函式（統計、堆疊、刻度、版面等）時補上單元測試。
  - 視覺回歸測試（只在本機執行）：在 `demo/` 執行 `pnpm test:visual`，以 Playwright 開啟 `demo/app/visual` 頁面逐一截圖，與 `demo/visual-tests/__screenshots__` 的基準圖比對；案例定義在 `demo/visual-tests/cases.ts`，有 `graphicRenderer` 的圖 svg 與 canvas 各一張。畫面刻意改變時以 `pnpm test:visual:update` 更新基準圖，並在 PR 說明原因。使用本機的 Google Chrome，demo 開發伺服器未啟動時會自動啟動。
  - PR 會由 `.github/workflows/ci.yml` 自動執行建置、dist 檢查、單元測試與 demo 型別檢查（不含視覺回歸測試）。
- 不得自行發佈 npm 或修改版本號。
- 套件建置時若有型別錯誤會中止（宣告檔不完整），不可忽略；`pnpm publish` 前的 `prepublishOnly` 會以 `scripts/check-package-dist.mjs` 檢查 dist 與型別檔是否完整，未通過即中止發佈。

## 協作
- 需求不明確、或可能涉及 core 變更與 breaking change 時，先提出方案與取捨再實作。
- Commit 訊息使用 `feat:` / `fix:` / `docs:` / `chore:` 前綴，描述可用繁體中文。
- 影響使用者的變更（新增/修改/棄用/移除 API、改變預設行為、修正 bug）須同步更新 `CHANGELOG.md` 的 `[Unreleased]` 區塊，依 Added / Changed / Deprecated / Removed / Fixed 分類；改變預設行為時須寫明對既有使用者的影響。內部重構、文件、範例調整不需記錄。
- 發版時將 `[Unreleased]` 改為版本號與日期並推送 `v*` tag，GitHub Release 會由 `.github/workflows/release.yml` 依 CHANGELOG 自動建立，不要手動撰寫 Release 說明。
- 官網文件以繁體中文（`docs/zh/`）為主，`docs/en/` 同步更新。[內部文件](docs-ai/README.md)使用繁體中文。`docs-ai/design/` 記錄共用設計規範，`docs-ai/proposals/` 只保留仍可考慮或已定案但尚未實作的提案。實作完成後，將持續適用的規則與使用方式分別寫入設計規範與官網文件，再移除已完成的提案。

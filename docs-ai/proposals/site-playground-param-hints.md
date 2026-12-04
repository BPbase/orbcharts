# 遊樂場參數提示（型別說明與輸入建議）提案

> 狀態：**已實作**（依第 7 節的建議；實作時的調整見第 10 節）。
> 相關：`site/components/playground/ObjectTreeEditor.tsx`、根目錄 AGENTS.md「參數設計一致性」

## 1. 問題

遊樂場的 Encoding、Theme、Plugin Params 頁籤可以直接編輯參數，但輸入框不會告訴使用者這個欄位可以填什麼：

- `barWidth` 可以填數字或 `auto`、`ticks` 可以填 `all`、`auto`、數字或 `{ every }`、`direction` 只有四個值，這些都要另外查文件。
- 填錯時不一定看得出問題（validator 的錯誤顯示在主控台頁籤）。

## 2. 現況

- 三個頁籤共用 `ObjectTreeEditor`：結構由**目前的值**推導（`chart.getEncoding()`、`chart.getTheme()`、各 Plugin 的 `getParams()`），布林值為勾選框、函式唯讀、其他為文字輸入；**沒有任何型別資訊**。
- 文字輸入的轉換：原值為數字只接受數字；純數字字串轉為數字；其他維持字串（例如輸入 `auto` 即為 `'auto'`）。
- Plugin Params 每個區塊有 Plugin 名稱（`buildReadback` 的 `p.name`），編輯路徑為 `[參數名]` 或 `[Layer 名稱, 參數名, ...]`。
- 型別的命名規則一致，可以由程式找到每個欄位的型別：
  - Plugin 參數：`<Plugin>PluginParams`（例如 `GridPlotPluginParams`）
  - Layer 參數：`<Plugin>AllLayerParams` 中以 Layer 名稱為 key 的介面（例如 `Bar: GridPlotBarParams`）
  - Encoding、Theme：core 的 `Encoding`、`Theme`
- site 使用套件的 dist（各套件的 `dist/src/**/*.d.ts` 保留與原始碼相同的結構與 JSDoc）。

## 3. 方案比較

### 3.1 提示的形式

| 方案 | 評估 |
|---|---|
| 依型別換成不同控件（下拉選單、數字＋選項切換等） | 不建議：`number \| 'auto'`、`{ every, step? }` 等混合型別需要逐一設計控件，複雜度高 |
| **「?」icon + tooltip 顯示型別與說明** | **採用**：一種元件適用所有欄位 |
| **文字輸入加上輸入建議（`<datalist>`）** | **採用**：型別中有字串常數時（`'auto'`、`'bottom-up'` 等），點進輸入框就列出候選值；仍可自由輸入，混合型別也適用；瀏覽器內建，不需新增元件 |

### 3.2 型別說明的來源

| 方案 | 評估 |
|---|---|
| site 中手寫「欄位 → 型別」對照表 | 不建議：多一份需要同步的資料，必然遺漏 |
| 解析 docs 的 mdx 表格 | 不建議：表格格式改變就失效，且 zh、en 各一份 |
| **由套件的型別宣告產生** | **採用**：`types.ts` 是 AGENTS.md 規定新增參數時必須更新的地方，提示自動跟著型別；JSDoc 可作為說明 |

## 4. 設計

### 4.1 產生型別對照表

新增 `scripts/generate-param-hints.mjs`（以套件已有的 `typescript` 依賴，用 TypeScript compiler API 讀 dist 的 `.d.ts`），輸出 `site/lib/playground/param-hints.generated.json`：

```json
{
  "plugins": {
    "GridPlot": {
      "datasetIndex": { "type": "number", "doc": "…" },
      "styles.padding.top": { "type": "number | `${number}%`" },
      "Bar.barWidth": { "type": "number | 'auto'", "options": ["auto"] },
      "CategoryAxis.ticks": { "type": "number | 'auto' | 'all' | TimeTicksEvery | null", "options": ["auto", "all"] }
    }
  },
  "encoding": { "color.by": { "type": "'index' | 'series' | 'category' | 'dataset' | 'value'", "options": ["index", "series", "category", "dataset", "value"] } },
  "theme": { "colorScheme": { "type": "ColorScheme | 'auto'", "options": ["light", "dark", "auto"] } }
}
```

- **路徑**：與編輯器的編輯路徑相同（以 `.` 連接）；Plugin 參數與 Layer 參數依第 2 節的命名規則找介面，巢狀物件（`styles.padding`、`categoryScale` 等）遞迴展開。陣列項目以 `[]` 表示（例如 `color.domain[]`），第一版可只處理物件。
- **type**：型別文字。`ColorType`、`NumberFormat` 這類別名保留名稱，並另外展開出字串常數放進 `options`（tooltip 同時顯示別名與可用值）。
- **options**：型別中所有字串常數（依宣告順序），作為輸入建議；沒有字串常數時省略。
- **doc**：JSDoc 的第一段（沒有就省略）。
- **函式型別**（如 `visibleFilter`）：只記錄型別，編輯器本來就是唯讀。

### 4.2 編輯器

- 每個葉節點的名稱後面加「?」icon（不佔太多寬度），滑鼠移過或鍵盤聚焦時顯示 tooltip：
  - 型別（等寬字型，可換行）
  - 說明（`doc`，見 4.4 的語系）
  - 「查看文件」連結：Plugin 連到該 Plugin 的文件頁（由既有的 `pluginMeta.docsSlug` 推導），Encoding、Theme 連到 `/docs/api/encoding`、`/docs/api/theme`；第一版不做到參數的錨點
- 有 `options` 的文字輸入掛上 `<datalist>`。候選值不含引號（輸入 `auto` 即為 `'auto'`，與現在的轉換規則一致）。
- 對照表中找不到的路徑不顯示「?」（例如使用者在程式碼中加入的自訂欄位），不影響編輯。
- 物件節點（如 `styles`、`padding`）也可顯示型別名稱（例如 `PaddingParam`），第一版可只做葉節點。

### 4.3 同步與檢查

- **產生時機**：對照表**提交到 repo**（同 lockfile 的做法），開發 site 時不需要額外步驟。
- **CI 檢查**（`.github/workflows/ci.yml`，在建置套件之後）：
  1. 重新產生對照表，與提交的版本不同時失敗（提示執行產生指令）。
  2. 比對各 Plugin 的 `defaults.ts`（dist 中的預設參數物件）：有預設值但對照表找不到型別的參數，視為錯誤。
- **AGENTS.md**：在「參數設計一致性」補上：
  - 參數型別要精確（避免 `any` 或過寬的 `string`，可選值用字串常數的聯集），並寫 JSDoc 第一段說明——遊樂場的提示由此產生。
  - 修改參數後執行 `node scripts/generate-param-hints.mjs` 並提交產生的檔案（CI 會檢查）。
  - 原本「新增或修改參數時必須同步更新型別、預設值、validator、docs、demo 與 site 範例」維持不變。

### 4.4 語系

- 型別文字與語系無關，兩種語系都顯示。
- JSDoc 目前以繁中為主（部分為英文或沒有）。建議：**zh 顯示 `doc`；en 只顯示型別與文件連結**，不顯示中文說明。見待確認 #3。

## 5. 不在本次範圍

- 對照表中有、但目前的值沒有出現的選填欄位（例如沒設定的 `encoding.color.assign`）：編輯器的結構由目前的值推導，這類欄位不會出現；之後可由對照表補上「新增欄位」的功能。
- 依型別即時檢查輸入（目前由 Plugin 的 validator 在主控台頁籤顯示錯誤）。
- docs 的參數表格改由對照表產生（可行，但牽涉 mdx 的寫法與 zh/en 說明，另外評估）。
- 陣列長度的增減、物件的新增 key（例如 `color.assign`、`value.fold`）。

## 6. 需要修改的地方

| 位置 | 內容 |
|---|---|
| `scripts/generate-param-hints.mjs`（新增） | 讀 dist 的 `.d.ts`，輸出對照表；`--check` 模式供 CI 使用（含 defaults 比對） |
| `site/lib/playground/param-hints.generated.json`（新增，產生） | 對照表 |
| `site/lib/playground/param-hints.ts`（新增） | 依區段（encoding、theme、Plugin 名稱）與路徑查詢 |
| `site/components/playground/ObjectTreeEditor.tsx` | 新增 `hints` 屬性；葉節點的「?」與 tooltip、`<datalist>` |
| `site/components/playground/PanelTabs.tsx` | 依頁籤與 Plugin 名稱傳入對應的提示 |
| `site/messages/zh.json`、`en.json` | 「查看文件」等文字 |
| `.github/workflows/ci.yml` | 對照表檢查 |
| `AGENTS.md` | 4.3 的規則 |
| 各套件 `types.ts` | 補上缺少的 JSDoc（檢查時列出缺少的項目，先補常用 Plugin） |

## 7. 待確認的決定

| # | 問題 | 建議 |
|---|---|---|
| 1 | 提示形式 | 「?」icon + tooltip，並以 `<datalist>` 提供字串常數的輸入建議（不做依型別的專用控件） |
| 2 | 型別來源 | 由套件 dist 的 `.d.ts` 產生對照表，提交到 repo，CI 檢查是否最新 |
| 3 | 說明文字的語系 | zh 顯示 JSDoc 說明；en 只顯示型別與文件連結 |
| 4 | 缺少型別的參數 | CI 視為錯誤（以 defaults 比對） |
| 5 | 缺少 JSDoc 的參數 | 不視為錯誤，產生時列出清單，逐步補齊 |

## 8. 預計工作量

產生腳本與 CI 檢查 0.5～1 天、編輯器 0.5 天、AGENTS.md 與補 JSDoc 0.5 天（視缺少的數量）。

## 9. 排程

與 100 張圖的任務互不阻擋；建議在分派多個 AI agent 之前完成，讓之後新增的參數一開始就有型別提示與 CI 檢查。

## 10. 實作紀錄

- **產生腳本**：`scripts/generate-param-hints.mjs`。型別文字取原始碼的寫法；type alias（如 `CategoryLinkParam`、`ColorType`）另外記錄展開後的型別（`expanded`，與原寫法只差在引號或成員順序時省略）；字串常數依宣告順序（穿過 alias）列為 `options`。說明取 JSDoc 第一段（保留換行，tooltip 依換行顯示條列），沒有 JSDoc 時取宣告前的 `//` 註解（略過被註解掉的程式碼）。物件陣列的項目以 `[]` 表示（例如 `multivariate.[].type`）。
- **檢查**：`--check` 比對對照表是否最新，並以各 Plugin 實例的 `getParams()`（含所有 Layer 的預設值）與 core 的 `DEFAULT_DATA_ENCODING`、`DEFAULT_THEME` 檢查每個預設欄位都有型別。首次執行就找到一個不一致：RankedPlot 的 `categoryScale` 預設值帶有 `reverse`（從共用常數展開而來），但型別與實作都不支援，已從 RankedPlot 的預設值移除。
- **缺少說明的欄位**：目前 649 個（`node scripts/generate-param-hints.mjs --list-missing-docs` 列出），不視為錯誤，之後逐步補齊。
- **編輯器**：`ParamHintButton` 以 `position: fixed` 顯示，避免被捲動容器裁切；滑鼠可移入提示框點連結，也支援鍵盤聚焦與 Esc。Plugin 區段以實際的 Plugin 名稱（readback 的 key，去掉 `#2` 序號）查詢，使用者在程式碼中換了 Plugin 時仍正確。第一版只在葉節點顯示「?」。
- **輸入建議的限制**：`<datalist>` 會依輸入框目前的文字過濾候選值（例如值為 `bottom-up` 時只顯示相符的項目），清空輸入框才會列出全部；所有選項也顯示在 tooltip 的型別中。
- **驗證**：site 型別檢查通過；瀏覽器實測 zh、en 的 Plugin Params 與 Encoding 頁籤：「?」與 tooltip（型別、展開型別、條列說明、文件連結）、en 不顯示中文說明、`direction`、`categoryLink`、`graphicRenderer` 等欄位的輸入建議正確。

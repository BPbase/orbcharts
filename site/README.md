# site

OrbCharts 官網（Next.js static export），部署於 GitHub Pages：<https://bpbase.github.io/orbcharts>。

內容包含首頁、文件（docs）、範例（demo）與線上編輯器（playground），支援繁體中文（zh）與英文（en）。

## 環境需求

- Node.js：版本見根目錄 `.nvmrc`
- pnpm 12

## 開始使用

site 透過 pnpm workspace 引用 `packages/` 底下的套件，讀取的是各套件 build 後的 `dist/`，所以要先 build 套件再啟動。以下指令都在 repo 根目錄執行：

```bash
pnpm install
pnpm --filter "./packages/**" build
pnpm --filter site dev
```

開啟 <http://localhost:3000/orbcharts>。網站設定了 `basePath: '/orbcharts'`，所有網址都要加上這個前綴，例如 `/orbcharts/zh/docs`。

如果要和 `demo/` 同時啟動，請改用其他 port：

```bash
pnpm --filter site dev --port 3001
```

## Build

```bash
pnpm --filter site... build
```

`site...` 會連同 site 依賴的 workspace 套件一起 build。輸出在 `out/`，是可直接部署的靜態檔案。

## 部署

push 到 `main`，且 `site/`、`docs/`、`packages/@orbcharts/` 等路徑有變動時，`.github/workflows/deploy-pages.yml` 會自動 build 並部署到 GitHub Pages，不需要手動部署。

## 目錄結構

| 路徑 | 內容 |
| --- | --- |
| `app/[locale]/` | 頁面：首頁、`docs`、`demo`、`playground` |
| `components/` | React 元件（`home`、`docs`、`examples`、`playground`、`layout`、`ui`） |
| `lib/docs.ts` | 讀取 repo 根目錄 `docs/` 的 MDX 文件，產生文件頁面與側欄 |
| `lib/examples/` | 範例圖表的設定（`registry.ts`）與範例資料（`data/`），範例頁與 playground 共用 |
| `lib/i18n/` | next-intl 語系與路由設定 |
| `messages/` | 介面文字翻譯（`zh.json`、`en.json`） |

文件內容不在 site 裡，而是在 repo 根目錄的 `docs/zh`、`docs/en`。修改文件時直接編輯那裡的 `.mdx` 檔即可。

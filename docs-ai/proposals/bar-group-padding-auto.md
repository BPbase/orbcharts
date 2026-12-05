# 長條寬度與間距的自動計算提案

> 狀態：**已實作**（依第 7 節的建議）。
> 範圍：plugin-basic 的 GridPlot `Bar`（含 `DivergingBar`）、`StackedBar`、`TriangleBar`，svg 與 canvas 兩版。不修改 core。

## 1. 問題

類別多、或每個群組的 series 多時，長條會被壓到 1px。例如繪圖區寬約 730px、18 個類別、2 個 series 時，每根長條只剩 1px。

## 2. 現況與原因

計算在 `calcBarWidth`（`BaseBar.ts`，`BaseStackedBar.ts`、`BaseTriangleBar.ts` 各有一份相同邏輯）：

```
s = W / (n - 1)                        // 每個類別的寬度（n：類別數，W：軸長）
barWidth = (s - barGroupPadding) / k - barPadding   // k：群組內的長條數（series 數）
barWidth = max(barWidth, 1)
```

- `barGroupPadding` 是固定像素（Bar 40、TriangleBar 20、StackedBar 10）。類別寬度 `s` 小於或接近 40 時，間距吃掉了所有空間，長條只能停在最小值 1px。
- 縮放（CategoryZoom）是把整個圖形群組依比例放大，長條寬度與間距一起放大，因此上述計算只和「全部類別數」有關，與縮放無關。
- 計算是在縮放前的座標，之後依 `scalePadding`（預設 0.5）縮為 `(n - 1) / n` 倍，因此實際的類別寬度約為 `W / n`。以下的比例都在同一個座標下計算，不受這個縮放影響。

## 3. 三個方向的比較

| 方向 | 做法 | 評估 |
|---|---|---|
| A. 提高最小寬度 | 最小值由 1px 改為例如 4px | 不採用：間距仍然是 40px，長條超出類別寬度時會互相重疊，類別很多時（例如 250 個交易日）整張圖會糊成一片 |
| B. 間距和長條同步縮小 | 間距不超過類別寬度的一定比例 | 採用：類別少時維持現在的外觀，類別多時間距跟著縮小，長條保有一定比例的寬度 |
| C. `barGroupPadding` 新增 `'auto'` 並設為預設值 | 由公式決定間距 | 採用：作為 B 的參數寫法，符合「由函式庫自動決定用 `'auto'`」的參數規則；指定數字時維持現在的固定像素 |

建議 **B + C**：`barGroupPadding: number | 'auto'`，預設 `'auto'`，`'auto'` 以 B 的公式計算。

## 4. `'auto'` 的公式

```
s       = 每個類別的寬度（同現況）
gap     = min(上限, s × 0.3)               // 群組間距：類別寬度的 30%，但不超過上限
slot    = (s - gap) / k                    // 每根長條（含長條間距）可用的寬度
padding = min(barPadding, slot × 0.2)      // 長條間距不超過 slot 的 20%，避免很窄時被間距吃光
barWidth = max(slot - padding, 1)
```

- **上限**沿用各 Layer 現在的預設值：Bar 40、TriangleBar 20、StackedBar 10。類別寬度夠大時（Bar 為 s ≥ 133px、TriangleBar ≥ 67px、StackedBar ≥ 33px），間距和現在完全相同，既有圖表的外觀不變。
- **30%**：間距佔類別寬度的比例。常見圖表套件也以比例決定類別間距，例如 ECharts 的 `barCategoryGap` 預設 `'20%'`、Chart.js 的 `categoryPercentage` 預設 0.8（即間距 20%）——此為依記憶整理，未重新查證最新文件。這裡取 30% 而不是 20%，是為了讓「上限 40px」的切換點落在常見寬度之下，類別少的既有圖表不受影響；類別多時 30% 的間距仍讓長條佔類別寬度的 70%。
- **`barPadding` 的縮小**只在 `barGroupPadding: 'auto'` 時套用；`barGroupPadding` 指定數字時，計算方式和現在完全相同。
- **最小 1px** 保留：只有每根長條的類別寬度小於約 1.8px（例如 730px 的軸上、單一 series 超過約 400 個類別）時才會用到，此時長條相鄰甚至重疊，視覺上接近面積圖，屬合理結果。

### 試算（軸長 W = 730px，Bar）

| 情境 | 類別寬度 s | 現在 | `'auto'` |
|---|---|---|---|
| 6 類別 × 3 series（現有範例） | 146 | 間距 40、長條 34.3 | 間距 40、長條 34.3（不變） |
| 12 類別 × 4 series | 66 | 間距 40、長條 5.6 | 間距 20、長條 10.6 |
| 18 類別 × 2 series（月資料） | 43 | 長條 1（被壓到最小值） | 間距 13、長條 14 |
| 31 類別 × 1 series（一個月的日資料） | 24 | 長條 1 | 間距 7、長條 16 |
| 250 類別 × 1 series（一年的交易日） | 2.9 | 長條 1、間距約 1.9 | 間距 0.9、長條 1.6 |

## 5. 相容性

- 這是**改變預設行為**：只有原本間距超過類別寬度 30% 的圖表（Bar：類別寬度 < 133px）長條會變寬、間距變小，也就是原本長條過窄或被壓到 1px 的情況。CHANGELOG 的 Changed 需寫明影響，以及「指定 `barGroupPadding: 40` 可維持原本的外觀」。
- 明確指定數字的 `barGroupPadding`、明確指定數字的 `barWidth`，行為不變。
- 實作結果：橫向長條圖（`grid-horizontal-bar`）的類別軸為圖表高度，類別寬度不到 133px，長條略變粗、間距略變小，已更新基準圖；其他既有基準圖不變。原本預期現有的視覺回歸基準圖不變（6 個類別，類別寬度約 146px，間距仍為 40）；實作後以 `pnpm test:visual` 確認，時間軸的月資料案例（`time-monthly-bar`）會因此變寬並更新基準圖。

## 6. 需要修改的地方

| 檔案 | 內容 |
|---|---|
| `baseLayers/BaseBar.ts`、`BaseStackedBar.ts`、`BaseTriangleBar.ts` | 三份 `calcBarWidth` 合併為 `utils/barLayout.ts` 的共用函式（svg、canvas 共用），加入 `'auto'` 公式與上限參數 |
| `baseLayers/BaseBarCanvas.ts`、`BaseStackedBarCanvas.ts`、`BaseTriangleBarCanvas.ts` | 改用共用函式 |
| `plugins/GridPlot/types.ts`、`defaults.ts`、各 Layer 的 validator | `barGroupPadding: number \| 'auto'`，預設 `'auto'` |
| `docs/zh`、`docs/en` 的 grid-plot、plugin-api | 參數表與說明 |
| 單元測試 | `src/test/barLayout.test.ts`：上表的試算、上限、指定數字時不變、最小值 |
| 視覺回歸 | 新增「18 類別 × 2 series」與「一年的日資料」長條案例 |
| CHANGELOG | Changed（預設行為與影響） |

其他 Plugin 的同名概念：RacingPlot `RacingBar` 的 `barPadding` 是排名長條之間的距離，長條高度依排名數量另外計算，不在本提案範圍。

## 7. 待確認的決定

| # | 問題 | 建議 |
|---|---|---|
| 1 | 採用的方向 | B + C：`barGroupPadding` 新增 `'auto'` 並設為預設值，間距 = min(上限, 類別寬度 × 30%) |
| 2 | 間距比例 | 30%（讓類別少的既有圖表外觀不變） |
| 3 | 上限 | 沿用各 Layer 現在的預設值（Bar 40、TriangleBar 20、StackedBar 10） |
| 4 | `barPadding` 是否一起縮小 | 是，但只在 `barGroupPadding: 'auto'` 時，且不超過長條可用寬度的 20% |
| 5 | 最小寬度 | 維持 1px |

## 8. 後續可擴充（本次不做）

- `barMaxWidth`：類別很少、只有一個 series 時長條會非常寬（例如 3 個類別約 300px）。常見做法是提供長條最大寬度參數；目前沒有使用者回報，先不加。

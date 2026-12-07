# 競賽折線圖提案

建議在 `@orbcharts/plugin-basic` 的 `RacingPlot` 新增 `RacingLine` 資料圖層。此圖呈現多個系列逐期累積的歷史軌跡；當兩條線交叉，讀者可以看出哪個系列在什麼時間超前。可參考 [Highcharts Line Race](https://www.highcharts.com/demo/highcharts/line-race)。

## 資料與影格

沿用 grid 資料與 encoding。以賽季積分為例，series 是車手、category 是回合、value 是該回合的總積分。每個回合所有系列共用一個影格。若 value 已是累積值，直接使用，避免二次累加。首版沿用 RacingPlot 的有序類別影格；不等距日期可另行評估連續時間軸。

## 圖層與轉場

- 橫軸依回合順序，縱軸顯示實際積分。使用全部回合的固定數值範圍，避免每幀重算座標而讓舊線段跳動。現有競賽長條的 ValueAxis 表示橫向數值，需要另外提供適用於歷史折線的軸組合。
- RacingLine 依系列識別碼保留線段，只從上一個點插值延伸到目前回合。缺值處斷線，實際的零值照畫。線尾可標示系列名稱與目前數值；同分時使用穩定排序與標籤避讓。
- 共用 RacingPlot 的影格、autoplay、loop、frameInterval 與 FrameLabel 播放控制。暫停時應凍結線尾，續播後從當前進度延伸，播完重播則清除歷史顯示進度。
- 保留 SVG 與 Canvas 兩種 renderer；Tooltip 只命中已揭露的觀測。首版不套用競賽長條的 rankedScale.limit，避免名次變化時整條歷史線消失。

## 驗收

用同一份積分資料切換競賽長條與競賽折線，核對每個回合的數值。涵蓋系列超前、同分、缺值、單回合、暫停續播及循環重播；以 SVG 節點身分與 Canvas 連續影格驗證歷史線保留、線尾平滑延伸。此提案不涉及 core 或新的資料格式。

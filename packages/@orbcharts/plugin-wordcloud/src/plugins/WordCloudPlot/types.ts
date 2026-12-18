import type { ModelDatumSeries } from '@orbcharts/core'

export interface WordCloudPlotPluginParams {
  /** 資料集索引，從 0 起算。 */
  datasetIndex: number
  /** 依模型的完整系列名稱選取資料。'all' 顯示所有系列，空陣列不顯示任何系列，再套用 visibleFilter。 */
  visibleSeries: 'all' | string[]
  /** 傳回 true 的資料列才參與排版。 */
  visibleFilter: (datum: ModelDatumSeries) => boolean
  /** Words 圖層的繪製方式，預設使用 Canvas。 */
  graphicRenderer: 'svg' | 'canvas'
  styles: {
    /** 圖形進場與資料變化的動畫時間（毫秒），預設 500。 */
    transitionDuration: number
    /** 視窗縮放與平移的動畫時間（毫秒），預設 100。 */
    viewportTransitionDuration: number
    /** 進入或切換高亮目標的動畫時間（毫秒），預設 0。 */
    highlightEnterDuration: number
    /** 清除高亮、恢復原透明度的動畫時間（毫秒），預設 200。 */
    highlightLeaveDuration: number
    /** 命中單字時，其他詞語的不透明度上限（0–1），預設 0.3。字級與排版維持不變。 */
    unhighlightedOpacity: number
  }
}

export interface WordCloudPlotWordsParams {
  /** 最小與最大字級（像素）。有限正值依平方根映射到此範圍。 */
  fontSizeRange: [number, number]
  /** 排版、測量與繪製共同使用的 CSS 字體家族。 */
  fontFamily: string
  /** 字詞之間的防碰撞留白（像素）。 */
  wordPadding: number
  /** 依資料順序循環套用的旋轉角度，例如 [0, 90]；預設水平。 */
  rotationAngles: number[]
}

export interface WordCloudPlotAllLayerParams {
  Words: WordCloudPlotWordsParams
}

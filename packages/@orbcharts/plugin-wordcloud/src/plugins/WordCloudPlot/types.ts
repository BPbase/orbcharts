import type { ModelDatumSeries } from '@orbcharts/core'

export interface WordCloudPlotPluginParams {
  /** 資料集索引，從 0 起算。 */
  datasetIndex: number
  /** 傳回 true 的資料列才參與排版。 */
  visibleFilter: (datum: ModelDatumSeries) => boolean
  /** Words 圖層的繪製方式，預設使用 Canvas。 */
  graphicRenderer: 'svg' | 'canvas'
  styles: {
    /** 文字進場淡入時間（毫秒），0 表示立即顯示。 */
    transitionDuration: number
    /** 反白時，其他詞語的不透明度，介於 0 與 1。 */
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

import { DEFAULT_VISIBLE_SERIES } from '../../../../../shared/visibleSeries'
import { DEFAULT_MOTION_DURATIONS } from '../../../../../shared/motion'
import type { WordCloudPlotPluginParams, WordCloudPlotWordsParams } from './types'

export const DEFAULT_WORD_CLOUD_PLOT_PLUGIN_PARAMS: WordCloudPlotPluginParams = {
  datasetIndex: 0,
  visibleSeries: DEFAULT_VISIBLE_SERIES,
  visibleFilter: () => true,
  graphicRenderer: 'canvas',
  styles: { ...DEFAULT_MOTION_DURATIONS, unhighlightedOpacity: 0.3 }
}

export const DEFAULT_WORD_CLOUD_PLOT_WORDS_PARAMS: WordCloudPlotWordsParams = {
  fontSizeRange: [12, 64], fontFamily: 'sans-serif', wordPadding: 2, rotationAngles: [0]
}

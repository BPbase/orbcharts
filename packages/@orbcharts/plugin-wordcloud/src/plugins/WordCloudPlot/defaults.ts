import type { WordCloudPlotPluginParams, WordCloudPlotWordsParams } from './types'

export const DEFAULT_WORD_CLOUD_PLOT_PLUGIN_PARAMS: WordCloudPlotPluginParams = {
  datasetIndex: 0,
  visibleFilter: () => true,
  graphicRenderer: 'canvas',
  styles: { transitionDuration: 800, unhighlightedOpacity: 0.3 }
}

export const DEFAULT_WORD_CLOUD_PLOT_WORDS_PARAMS: WordCloudPlotWordsParams = {
  fontSizeRange: [12, 64], fontFamily: 'sans-serif', wordPadding: 2, rotationAngles: [0]
}

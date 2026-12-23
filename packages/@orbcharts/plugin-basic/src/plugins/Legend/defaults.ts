import { DEFAULT_MOTION_DURATIONS } from '../../../../../shared/motion'
import type { LegendLegendParams, LegendPluginParams } from './types'

export const DEFAULT_LEGEND_PLUGIN_PARAMS: LegendPluginParams = {
  styles: {
    padding: {
      top: 60,
      right: 60,
      bottom: 60,
      left: 60
    },
    highlightTarget: 'datum',
    highlightDefault: null,
    unhighlightedOpacity: 0.3,
    ...DEFAULT_MOTION_DURATIONS,
    transitionEase: 'easeCubic'
  },
  visibleFilter: (datum) => true,
  sort: null,
  datasetIndex: 'auto'
}
DEFAULT_LEGEND_PLUGIN_PARAMS.visibleFilter.toString = () => '(datum) => true'

export const DEFAULT_LEGEND_LEGEND_PARAMS: LegendLegendParams = {
  // position: 'right',
  // justify: 'end',
  items: 'auto',
  placement: 'bottom',
  padding: 5,
  // offset: [0, 0],
  backgroundColorType: 'none',
  strokeColorType: 'none',
  gap: 10,
  symbol: 'auto',
  symbolWidth: 'auto',
  symbolHeight: 'auto',
  symbolRectRadius: 0,
  colorBarThickness: 14,
  listRectWidth: 14,
  listRectHeight: 14,
  listRectRadius: 0,
  // highlightEvent: false
  textColorType: 'primary',
  legendType: 'auto',
  valueFormat: 'auto'
}

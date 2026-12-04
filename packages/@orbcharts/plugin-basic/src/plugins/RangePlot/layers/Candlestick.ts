import { validateObject } from '@orbcharts/core'
import { LAYER_INDEX_OF_GRAPHIC } from '../../../const/layerIndex'
import { isDimensionsParam } from '../../../utils/dimensions'
import { DEFAULT_RANGE_PLOT_CANDLESTICK_PARAMS } from '../defaults'
import { candleMarks } from '../rangeGeometry'
import { rangeGraphic } from './rangeGraphic'

export const Candlestick = rangeGraphic({
  name: 'Candlestick', defaultParams: DEFAULT_RANGE_PLOT_CANDLESTICK_PARAMS, initShow: false, layerIndex: LAYER_INDEX_OF_GRAPHIC,
  validator: p => validateObject(p, { ohlcDimensions: { toBe: 'auto | [open, high, low, close]', test: v => isDimensionsParam(v, 4) } })
}, 4, p => p.ohlcDimensions, candleMarks)

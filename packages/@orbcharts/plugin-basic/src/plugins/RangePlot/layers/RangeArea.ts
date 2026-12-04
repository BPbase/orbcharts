import { validateObject } from '@orbcharts/core'
import { LAYER_INDEX_OF_GRAPHIC_GROUND } from '../../../const/layerIndex'
import { isDimensionsParam } from '../../../utils/dimensions'
import { DEFAULT_RANGE_PLOT_RANGE_AREA_PARAMS } from '../defaults'
import { bandMarks } from '../rangeGeometry'
import { rangeGraphic } from './rangeGraphic'

export const RangeArea = rangeGraphic({
  name: 'RangeArea', defaultParams: DEFAULT_RANGE_PLOT_RANGE_AREA_PARAMS, initShow: false, layerIndex: LAYER_INDEX_OF_GRAPHIC_GROUND,
  validator: p => validateObject(p, {
    rangeDimensions: { toBe: 'auto | [low, high]', test: v => isDimensionsParam(v, 2) },
    fillOpacity: { toBe: '0–1', test: v => Number.isFinite(v) && v >= 0 && v <= 1 }
  })
}, 2, p => p.rangeDimensions, (data, params) => bandMarks(data, params.fillOpacity))

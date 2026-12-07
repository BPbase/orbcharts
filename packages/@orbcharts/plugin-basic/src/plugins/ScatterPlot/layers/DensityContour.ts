import { contourDensity, geoPath } from 'd3'
import { defineLayer, validateObject } from '@orbcharts/core'
import { getColor } from '../../../utils/orbchartsUtils'
import { LAYER_INDEX_OF_GRAPHIC_GROUND } from '../../../const/layerIndex'
import { DEFAULT_DENSITY_CONTOUR_PARAMS } from '../defaults'
import { panelPathSetup } from '../panelPaths'
import type { ScatterPoint } from '../annotationPanels'
import type { ScatterPlotExtendContext, ScatterPlotPluginParams, ScatterPlotDensityContourParams } from '../types'

const setup = panelPathSetup<ScatterPlotDensityContourParams>((panel, params, theme) => {
  if (!panel.points.length) return []
  const density = contourDensity<ScatterPoint>()
    .size([panel.width, panel.height]).thresholds(8)
    .x(p => panel.xScale(p.x)).y(p => panel.yScale(p.y))
  if (params.bandwidth !== 'auto') density.bandwidth(params.bandwidth)
  const color = getColor(params.fillColorType, theme)
  const path = geoPath()
  return density(panel.points).map(contour => ({ path: path(contour) ?? '', color, opacity: 0.18 }))
})

export const DensityContour = defineLayer<ScatterPlotExtendContext, ScatterPlotPluginParams, ScatterPlotDensityContourParams>({
  name: 'DensityContour', defaultParams: DEFAULT_DENSITY_CONTOUR_PARAMS, initShow: false, layerIndex: LAYER_INDEX_OF_GRAPHIC_GROUND,
  validator: p => validateObject(p, {
    bandwidth: { toBe: 'positive number | "auto"', test: v => v === 'auto' || (Number.isFinite(v) && v > 0) },
    fillColorType: { toBeOption: 'ColorType' }
  }),
  setup: { svg: setup, canvas: setup }
})

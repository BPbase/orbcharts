import { line } from 'd3'
import { defineLayer, validateObject } from '@orbcharts/core'
import { getDatumColor } from '../../../utils/orbchartsUtils'
import { LAYER_INDEX_OF_GRAPHIC_GROUND } from '../../../const/layerIndex'
import { DEFAULT_CONNECTED_LINE_PARAMS } from '../defaults'
import { orderedTrajectories, isDimension } from '../scatterSequence'
import { panelPathSetup } from '../panelPaths'
import type { ScatterPoint } from '../annotationPanels'
import type { ScatterPlotExtendContext, ScatterPlotPluginParams, ScatterPlotConnectedLineParams } from '../types'

const setup = panelPathSetup<ScatterPlotConnectedLineParams>((panel, params, theme) => {
  const path = line<ScatterPoint>().x(p => panel.xScale(p.x)).y(p => panel.yScale(p.y))
  return orderedTrajectories(panel.points, params.orderDimension).map(points => ({
    path: path(points) ?? '', color: getDatumColor({ datum: points[0].datum, colorType: params.lineColorType, theme }),
    strokeWidth: params.strokeWidth, opacity: 1, members: points.map(p => p.datum)
  }))
})

export const ConnectedLine = defineLayer<ScatterPlotExtendContext, ScatterPlotPluginParams, ScatterPlotConnectedLineParams>({
  name: 'ConnectedLine', defaultParams: DEFAULT_CONNECTED_LINE_PARAMS, initShow: false, layerIndex: LAYER_INDEX_OF_GRAPHIC_GROUND,
  validator: p => validateObject(p, {
    orderDimension: { toBe: 'dimension name or index', test: isDimension },
    lineColorType: { toBeOption: 'ColorType' },
    strokeWidth: { toBe: 'non-negative number', test: v => Number.isFinite(v) && v >= 0 }
  }),
  setup: { svg: setup, canvas: setup }
})

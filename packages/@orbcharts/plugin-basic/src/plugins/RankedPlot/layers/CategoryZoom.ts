import * as d3 from 'd3'
import {
  distinctUntilChanged,
  map
} from 'rxjs'
import type { RankedPlotCategoryZoomParams, RankedPlotPluginParams } from '../types'
import { DEFAULT_RANKED_PLOT_CATEGORY_ZOOM_PARAMS } from '../defaults'
import { LAYER_INDEX_OF_ROOT } from '../../../const/layerIndex'
import { defineSVGLayer } from '@orbcharts/core'
import type { RankedPlotExtendContext } from '../types'
import { createBaseCategoryZoom } from '../../../baseLayers/BaseCategoryZoom'

const pluginName = 'RankedPlot'
const layerName = 'CategoryZoom'

// 類別軸的縮放：手勢與縮放計算見 BaseCategoryZoom；縮放結果透過 categoryLink 同步給同組的 Plugin
export const CategoryZoom = defineSVGLayer<RankedPlotExtendContext, RankedPlotPluginParams, RankedPlotCategoryZoomParams>({
  name: layerName,
  defaultParams: DEFAULT_RANKED_PLOT_CATEGORY_ZOOM_PARAMS,
  layerIndex: LAYER_INDEX_OF_ROOT,
  initShow: false,
  validator: (params) => {
    return { status: 'success', columnName: '', expectToBe: '' }
  },
  setup: ({ pluginParams$, context }) => {
    const rootSelection = d3.select(context.svg)

    const categoryMaxIndex$ = context.computedData$.pipe(
      map(d => d[0] ? d[0].length - 1 : 0),
      distinctUntilChanged()
    )

    const initCategoryAxis$ = pluginParams$.pipe(
      map(d => d.categoryScale)
    )

    // 類別軸固定在水平方向（gridAxesSize.width 為類別軸長度）
    const axisWidth$ = context.gridAxesSize$.pipe(
      map(d => d.width)
    )

    return createBaseCategoryZoom({
      rootSelection,
      pluginName,
      layerName,
      initCategoryAxis$,
      categoryMaxIndex$,
      axisWidth$,
      categoryLink: context.categoryLink
    })
  }
})

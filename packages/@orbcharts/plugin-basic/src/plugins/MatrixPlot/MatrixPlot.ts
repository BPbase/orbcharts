import { legendLayers, reportLegendKeys } from '../../../../../shared/legendSymbols'
import { VISIBLE_SERIES_RULE, seriesFilter } from '../../../../../shared/visibleSeries'
import { MOTION_VALIDATOR_RULES } from '../../../../../shared/motion'
import { tap, combineLatest, distinctUntilChanged, map, shareReplay, switchMap } from 'rxjs'
import { definePlotPlugin, validateObject } from '@orbcharts/core'
import { createAutoPadding } from '../../utils/autoPadding'
import { createCategoryLink, resolveCategoryLinkGroup } from '../../utils/categoryLink'
import { layoutObservable, plotHighlightState } from '../../utils/observables'
import { PADDING_VALIDATOR_RULES } from '../../utils/requiredPadding'
import { adjacencyLayout, matrixLayout } from './layout'
import { DEFAULT_MATRIX_PLOT_PARAMS } from './defaults'
import { HeatCell } from './layers/HeatCell'
import { MatrixBubble } from './layers/MatrixBubble'
import { CategoryAxis, SeriesAxis } from './layers/axes'
import type { MatrixPlotExtendContext, MatrixPlotPluginParams, MatrixPlotAllLayerParams } from './types'

const legend = /* @__PURE__ */ legendLayers({ HeatCell: 'rect', MatrixBubble: 'circle' })

/** 以 grid 資料繪製系列 × 類別矩陣或日曆，以 graph 資料繪製鄰接矩陣。 */
export const MatrixPlot = definePlotPlugin<MatrixPlotExtendContext, MatrixPlotPluginParams, MatrixPlotAllLayerParams>({
  name: 'MatrixPlot',
  defaultParams: DEFAULT_MATRIX_PLOT_PARAMS,
  dataLayers: legend.dataLayers,
  layers: [HeatCell, MatrixBubble, SeriesAxis, CategoryAxis],
  layerRenderer: p => p.graphicRenderer,
  validator: (p) => {
    const result = validateObject(p, {
      layout: { toBe: 'grid | calendar | adjacency', test: v => v === 'grid' || v === 'calendar' || v === 'adjacency' },
      categoryLink: { toBeTypes: ['string'] },
      graphicRenderer: { toBe: 'svg | canvas', test: v => v === 'svg' || v === 'canvas' },
      datasetIndex: { toBe: 'non-negative integer', test: v => Number.isInteger(v) && v >= 0 },
      styles: { toBeTypes: ['object'] },
      visibleSeries: VISIBLE_SERIES_RULE, visibleFilter: { toBeTypes: ['Function'] }
    })
    if (result.status === 'error' || !p.styles) return result
    const styles = validateObject(p.styles, {
      padding: { toBeTypes: ['object'] }, highlightTarget: { toBeTypes: ['string'] },
      highlightDefault: { toBeTypes: ['string', 'null'] }, unhighlightedOpacity: { toBeTypes: ['number'] },
      ...MOTION_VALIDATOR_RULES, transitionEase: { toBeTypes: ['string'] }
    })
    return styles.status === 'error' || !p.styles.padding ? styles : validateObject(p.styles.padding, PADDING_VALIDATOR_RULES)
  },
  setup: props => {
    legend.publish(props.updateShared)
    const { context, pluginParams$, updateShared } = props
    const categoryLink$ = pluginParams$.pipe(map(p => p.layout === 'grid' ? p.categoryLink : 'none'), distinctUntilChanged())
    const padding = createAutoPadding({ waitForInitialLegend: true, pluginName: 'MatrixPlot', size$: context.size$, plugins$: context.plugins$, updateShared,
      padding$: pluginParams$.pipe(map(p => p.styles.padding)), categoryLink$: categoryLink$.pipe(map(resolveCategoryLinkGroup)) })
    const layout$ = layoutObservable({ size$: context.size$, padding$: padding.padding$ })
    const link = createCategoryLink({ pluginName: 'MatrixPlot', categoryLink$, layout$, plugins$: context.plugins$,
      event$: context.event$, eventTrigger$: context.eventTrigger$, updateShared })
    const adjacency$ = pluginParams$.pipe(map(p => p.layout === 'adjacency'), distinctUntilChanged())
    const datasetIndex$ = pluginParams$.pipe(map(p => p.datasetIndex), distinctUntilChanged())
    const rows$ = combineLatest([context.gridData$, datasetIndex$]).pipe(map(([data, i]) => data[i] ?? []))
    const graph$ = combineLatest([context.graphData$, datasetIndex$]).pipe(map(([data, i]) => data[i]))
    const matrix$ = adjacency$.pipe(
      switchMap(adjacency => adjacency
        ? combineLatest([graph$, pluginParams$]).pipe(map(([graph, p]) => adjacencyLayout(graph, seriesFilter(p))))
        : combineLatest([rows$, pluginParams$, context.locale$, link.zoomScaleDomain$]).pipe(
          map(([rows, params, locale, domain]) => matrixLayout(rows, params, locale, domain)))),
      tap(matrix => reportLegendKeys(props.updateShared, matrix.cells.map(cell => cell.datum), true)),
      shareReplay({ bufferSize: 1, refCount: true }))
    const highlight$ = plotHighlightState(props, matrix$.pipe(map(matrix =>
      matrix.cells.map(cell => cell.datum)
    ))).pipe(map(state => state.rows))
    const graphicLayout$ = layout$.pipe(padding.afterInitialAxes(layout$, {
      CategoryAxis: ['CategoryAxis'], SeriesAxis: ['SeriesAxis']
    }, props.layerGroups))
    props.context = { ...context, matrix$, layout$, graphicLayout$, highlight$, updateAxisRequiredPadding: padding.updateRequiredPadding }
    return () => { link.destroy(); padding.destroy() }
  }
})

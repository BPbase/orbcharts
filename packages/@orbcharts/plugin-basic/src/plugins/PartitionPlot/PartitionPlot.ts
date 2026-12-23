import { legendLayers, reportLegendGroups } from '../../../../../shared/legendSymbols'
import { VISIBLE_SERIES_RULE } from '../../../../../shared/visibleSeries'
import { panelHeaderHeight } from '../../utils/panel/layout'
import { PARTITION_MODES, separateByRule } from '../../utils/panel/grouping'
import { MOTION_VALIDATOR_RULES } from '../../../../../shared/motion'
import { centerPanel } from './centerOffset'
import { tap, filter } from 'rxjs'
import * as d3 from 'd3'
import { PADDING_VALIDATOR_RULES } from '../../utils/requiredPadding'
import {
  shareReplay,
  map,
  combineLatest,
  debounceTime,
  distinctUntilChanged} from 'rxjs'

import type { PartitionPlotExtendContext, PartitionPlotPluginParams, PartitionPlotAllLayerParams } from './types'
import { definePlotPlugin } from '@orbcharts/core'
import { validateObject } from '@orbcharts/core'
import { DEFAULT_PARTITION_PLOT_PLUGIN_PARAMS } from './defaults'
import {
  categoryDataMapObservable,
  containerSizeObservable,
  layoutObservable,
  fontSizePxObservable,
  plotHighlightState,
  seriesDataMapObservable
} from '../../utils/observables'
import {
  datumContainerPositionMapObservable,
  datumLabelsObservable,
  partitionPanels,
  seriesComputedDataObservable,
  seriesContainerPositionObservable,
  seriesLabelsObservable,
  seriesVisibleComputedDataObservable
} from './contextObservables'
import { PanelLabel } from './layers/PanelLabel'
import { Bubble } from './layers/Bubble'
import { Pie } from './layers/Pie'
import { CenterText } from './layers/CenterText'
import { PieLabel } from './layers/PieLabel'
import { Rose } from './layers/Rose'
import { RoseLabel } from './layers/RoseLabel'
import { GaugeNeedle } from './layers/GaugeNeedle'
import { Waffle } from './layers/Waffle'
import { Funnel } from './layers/Funnel'
import { ProgressRing } from './layers/ProgressRing'
import { LiquidFill } from './layers/LiquidFill'
import { createAutoPadding } from '../../utils/autoPadding'

let nextInstance = 0

const legend = /* @__PURE__ */ legendLayers({
  Bubble: 'circle', Pie: 'rect', Rose: 'rect',
  Waffle: 'rect', GaugeNeedle: 'indicator', Funnel: 'rect',
  ProgressRing: 'hollowCircle', LiquidFill: 'circle'
})

export const PartitionPlot = definePlotPlugin<
  PartitionPlotExtendContext,
  PartitionPlotPluginParams,
  PartitionPlotAllLayerParams
>({
  name: 'PartitionPlot',
  defaultParams: DEFAULT_PARTITION_PLOT_PLUGIN_PARAMS,
  dataLayers: legend.dataLayers,
  layers: [PanelLabel, Bubble, Pie, CenterText, PieLabel, Rose, RoseLabel, Waffle, GaugeNeedle, Funnel, ProgressRing, LiquidFill],
  layerRenderer: params => params.graphicRenderer,
  setup: (props) => {
    legend.publish(props.updateShared)
    // props.context.seriesData$.subscribe(seriesData => {
    //   console.log('PartitionPlot seriesData', seriesData)
    // })
    const selectedSeriesData$ = combineLatest({
      seriesData: props.context.seriesData$,
      datasetIndex: props.pluginParams$.pipe(
        map(pluginParams => pluginParams.datasetIndex),
        distinctUntilChanged()
      )
    }).pipe(
      debounceTime(0),
      map(({ seriesData, datasetIndex }) => seriesData[datasetIndex]),
      distinctUntilChanged(),
      shareReplay(1)
    )

    // -- 自動留白 --
    // 避開 Legend 等佔用的邊
    const autoPadding = createAutoPadding({
      waitForInitialLegend: true,
      pluginName: 'PartitionPlot',
      size$: props.context.size$,
      padding$: props.pluginParams$.pipe(map(pluginParams => pluginParams.styles.padding)),
      plugins$: props.context.plugins$,
      updateShared: props.updateShared
    })

    const layout$ = layoutObservable({
      size$: props.context.size$,
      padding$: autoPadding.padding$
    }).pipe(
      shareReplay(1)
    )

    // combineLatest({
    //   layout: layout$,
    //   plugins: props.context.plugins$
    // }).pipe(
    //   debounceTime(0)
    // ).subscribe(data => {
    //   d3
    //     .select(props.context.svg)
    //     .selectAll(':scope > g') // 所有 layer
    //     .attr('transform', `translate(${data.layout.left}, ${data.layout.top})`)
    // })

    // const layoutSubscription = layout$.subscribe(layout => {
    //   props.svg.setAttribute('transform', `translate(${layout.left}, ${layout.top})`)
    // })

    const computedData$ = seriesComputedDataObservable({
      selectedSeriesData$,
      pluginParams$: props.pluginParams$
    }).pipe(
      tap(data => reportLegendGroups(props.updateShared, data)),
      shareReplay({ bufferSize: 1, refCount: true })
    )

    const fontSizePx$ = fontSizePxObservable(props.context.theme$).pipe(
      shareReplay(1)
    )

    const datumLabels$ = datumLabelsObservable({
      selectedSeriesData$
    }).pipe(
      shareReplay(1)
    )

    const mode$ = props.pluginParams$.pipe(map(params => params.separateBy), distinctUntilChanged())
    const separateSeries$ = mode$.pipe(map(mode => mode === 'series'))
    const separateName$ = mode$.pipe(map(mode => mode === 'name'))
    const computedSortedData$ = combineLatest([computedData$, mode$]).pipe(
      map(([series, mode]) => partitionPanels(series, mode)),
      shareReplay(1)
    )

    const visibleComputedSortedData$ = seriesVisibleComputedDataObservable({
      seriesComputedData$: computedSortedData$,
    }).pipe(
      shareReplay(1)
    )

    const datumList$ = computedData$.pipe(
      map(d => d.flat())
    ).pipe(
      shareReplay(1)
    )

    const seriesHighlight$ = plotHighlightState(props, visibleComputedSortedData$.pipe(map(groups => groups.flat()))).pipe(
      map(state => state.rows)
    )

    const seriesLabels$ = seriesLabelsObservable({
      selectedSeriesData$,
    }).pipe(
      shareReplay(1)
    )

    const SeriesDataMap$ = seriesDataMapObservable({
      datumList$
    }).pipe(
      shareReplay(1)
    )

    const basePositions$ = seriesContainerPositionObservable({
      computedSortedData$: computedSortedData$,
      pluginParams$: props.pluginParams$,
      layout$: layout$,
    }).pipe(
      shareReplay(1)
    )

    const instance = ++nextInstance
    props.updateShared({ partitionInstance: instance })
    const layers$ = props.context.plugins$.pipe(
      map(list => list.find(p => p.shared.partitionInstance === instance)),
      filter(p => !!p),
      map(p => Object.fromEntries(p.shownLayers.map(key => [key, p.params[key]])) as Partial<PartitionPlotAllLayerParams>),
      distinctUntilChanged((a, b) => Object.keys(a).length === Object.keys(b).length &&
        Object.keys(a).every(k => a[k as keyof typeof a] === b[k as keyof typeof b]))
    )
    const seriesContainerPosition$ = combineLatest({
      boxes: basePositions$, layers: layers$, params: props.pluginParams$, rows: visibleComputedSortedData$, font: fontSizePx$
    }).pipe(debounceTime(0), map(({ boxes, layers, params, rows, font }) =>
      boxes.map((box, i) => {
        const header = layers.PanelLabel && params.separateBy !== 'none' ? panelHeaderHeight(font, box.height) : 0
        const plot = { ...box, height: box.height - header, startY: box.startY + header, centerY: box.centerY + header / 2 }
        return centerPanel(plot, params.centerOffset, layers, rows[i] ?? [], props.context.svg!, font)
      })
    ), shareReplay({ bufferSize: 1, refCount: true }))

    const DatumContainerPositionMap$ = datumContainerPositionMapObservable({
      seriesContainerPosition$: seriesContainerPosition$,
      computedSortedData$: computedSortedData$,
    }).pipe(
      shareReplay(1)
    )

    const extendsContext: PartitionPlotExtendContext = {
      layout$,
      panelBoxes$: basePositions$,
      computedData$,
      fontSizePx$,
      datumLabels$,
      separateSeries$,
      separateName$,
      computedSortedData$,
      visibleComputedSortedData$,
      datumList$,
      seriesHighlight$,
      seriesLabels$,
      SeriesDataMap$,
      seriesContainerPosition$,
      DatumContainerPositionMap$,
    }

    props.context = {
      ...props.context,
      ...extendsContext,
    }
    
    return () => {
      autoPadding.destroy()
      // layoutSubscription.unsubscribe()
    }
  },
  validator: (params) => {
    const result = validateObject(params, {
      centerOffset: { toBe: 'auto | [x, y]', test: v => v === 'auto' || Array.isArray(v) && v.length === 2 && v.every(Number.isFinite) },
      graphicRenderer: {
        toBe: '"svg" | "canvas"',
        test: value => value === 'svg' || value === 'canvas'
      },
      styles: {
        toBeTypes: ['object'],
      },
      visibleSeries: VISIBLE_SERIES_RULE,
      visibleFilter: {
        toBeTypes: ['Function', 'null']
      },
      sort: {
        toBeTypes: ['Function', 'null']
      },
      container: {
        toBeTypes: ['object']
      },
      separateBy: separateByRule(PARTITION_MODES),
      datasetIndex: {
        toBeTypes: ['number']
      }
    })
    if (result.status === 'error') {
      return result
    }
    if (params.styles) {
      const stylesResult = validateObject(params.styles, {
        padding: {
          toBeTypes: ['object']
        },
        highlightTarget: {
          toBeTypes: ['string']
        },
        highlightDefault: {
          toBeTypes: ['string', 'null']
        },
        unhighlightedOpacity: {
          toBeTypes: ['number']
        },
        ...MOTION_VALIDATOR_RULES,
        transitionEase: {
          toBeTypes: ['string']
        }
      })
      if (stylesResult.status === 'error') {
        return stylesResult
      }
      if (params.styles.padding) {
        const paddingResult = validateObject(params.styles.padding, PADDING_VALIDATOR_RULES)
        if (paddingResult.status === 'error') {
          return paddingResult
        }
      }
    }
    if (params.container) {
      const containerResult = validateObject(params.container, {
        columns: {
          toBeTypes: ['number']
        },
        rows: {
          toBeTypes: ['number']
        },
        columnGap: {
          toBe: 'number | "auto"',
          test: (value: any) => typeof value === 'number' || value === 'auto'
        },
        rowGap: {
          toBe: 'number | "auto"',
          test: (value: any) => typeof value === 'number' || value === 'auto'
        }
      })
      if (containerResult.status === 'error') {
        return containerResult
      }
    }
    
    return result
  },
})
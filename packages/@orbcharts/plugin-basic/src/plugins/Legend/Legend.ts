import { MOTION_VALIDATOR_RULES } from '../../../../../shared/motion'
import { combineLatest, distinctUntilChanged, map, shareReplay } from 'rxjs'
import { defineSVGPlugin, validateObject } from '@orbcharts/core'
import { PADDING_VALIDATOR_RULES, ZERO_PADDING } from '../../utils/requiredPadding'
import type { LegendExtendContext, LegendPluginParams, LegendAllLayerParams, LegendShared } from './types'
import type { Padding } from '../../types/PluginParams'
import { DEFAULT_LEGEND_PLUGIN_PARAMS } from './defaults'
import {
  layoutObservable,
  fontSizePxObservable,
  seriesDataMapObservable,
  categoryDataMapObservable
} from '../../utils/observables'
import {
  seriesComputedDataObservable,
} from './contextObservables'
import { Legend as LegendLayer } from './layers/Legend'

export const Legend = defineSVGPlugin<
  LegendExtendContext,
  LegendPluginParams,
  LegendAllLayerParams
>({
  name: 'Legend',
  defaultParams: DEFAULT_LEGEND_PLUGIN_PARAMS,
  layers: [LegendLayer],
  setup: (props) => {

    const datasetIndices$ = combineLatest([props.pluginParams$, props.context.plugins$]).pipe(
      map(([params, plugins]) => {
        if (params.datasetIndex !== 'auto') return [params.datasetIndex]
        const indices = plugins
          .filter(p => p.hasVisibleDataLayer)
          .map(p => p.params.datasetIndex)
          .filter((index): index is number => Number.isInteger(index) && index >= 0)
        return [...new Set(indices)].sort((a, b) => a - b)
      }),
      distinctUntilChanged((a, b) => a.length === b.length && a.every((v, i) => v === b[i])),
      shareReplay({ bufferSize: 1, refCount: true })
    )
    const selectedSeriesData$ = combineLatest([props.context.seriesData$, datasetIndices$]).pipe(
      map(([datasets, indices]) => indices.map(datasetIndex => ({ datasetIndex, data: datasets[datasetIndex] ?? [] })))
    )

    const layout$ = layoutObservable({
      size$: props.context.size$,
      padding$: props.pluginParams$.pipe(
        map(pluginParams => pluginParams.styles.padding)
      )
    }).pipe(
      shareReplay({ bufferSize: 1, refCount: true })
    )

    const computedData$ = seriesComputedDataObservable({
      selectedSeriesData$,
      pluginParams$: props.pluginParams$
    }).pipe(
      shareReplay({ bufferSize: 1, refCount: true })
    )

    const fontSizePx$ = fontSizePxObservable(props.context.theme$).pipe(
      shareReplay({ bufferSize: 1, refCount: true })
    )

    const datumList$ = computedData$.pipe(
      map(d => d.flat()),
      shareReplay({ bufferSize: 1, refCount: true })
    )

    const SeriesDataMap$ = seriesDataMapObservable({
      datumList$
    }).pipe(
      shareReplay({ bufferSize: 1, refCount: true })
    )

    const CategoryDataMap$ = categoryDataMapObservable({
      datumList$
    }).pipe(
      shareReplay({ bufferSize: 1, refCount: true })
    )

    // 公開 Legend 佔用的空間，讓同一張圖的圖表 Plugin 避開
    const updateOccupiedPadding = (padding: Padding | null) => {
      const shared: LegendShared = { occupiedPadding: padding ?? ZERO_PADDING }
      props.updateShared({ ...shared })
    }

    const extendsContext: LegendExtendContext = {
      layout$,
      datasetIndices$,
      fontSizePx$,
      SeriesDataMap$,
      CategoryDataMap$,
      updateOccupiedPadding,
    }

    props.context = {
      ...props.context,
      ...extendsContext,
    }
    
    return () => {}
  },
  validator: (params) => {
    const result = validateObject(params, {
      styles: {
        toBeTypes: ['object'],
      },
      datasetIndex: {
        toBe: "non-negative integer | 'auto'",
        test: value => value === 'auto' || (Number.isInteger(value) && value >= 0)
      }
    })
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
    
    return result
  },
})
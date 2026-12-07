import { getColor } from '../../../utils/orbchartsUtils'
import { withNumberFormats } from '../../../utils/format'
import * as d3 from 'd3'
import {
  combineLatest,
  map,
  filter,
  switchMap,
  takeUntil,
  distinctUntilChanged,
  shareReplay,
  debounceTime,
  Observable,
  Subject, 
  BehaviorSubject} from 'rxjs'
import type { LegendExtendContext, LegendPluginParams, LegendLegendParams } from "../types"
import { defineSVGLayer } from '@orbcharts/core'
import { resolveThemeColors, validateObject } from '@orbcharts/core'
import { createBaseLegend } from "../../../baseLayers/BaseLegend"
import { createBaseContinuousLegend } from '../../../baseLayers/BaseContinuousLegend'
import type { ContinuousLegendScale } from '../../../baseLayers/BaseContinuousLegend'
import type { ModelType } from '@orbcharts/core'

// 連續色條採用哪個資料模型的數值範圍（依序找第一個有值的）；series 放最後，因為 Legend 本身也會使用 series 資料
const CONTINUOUS_DOMAIN_MODEL_ORDER: ModelType[] = ['grid', 'multivariate', 'tree', 'graph', 'series']
import { DEFAULT_LEGEND_LEGEND_PARAMS } from "../defaults"
import { LAYER_INDEX_OF_INFO } from '../../../const/layerIndex'

const pluginName = 'Legend'
const layerName = 'Legend'

export const Legend = defineSVGLayer<LegendExtendContext, LegendPluginParams, LegendLegendParams>({
  name: layerName,
  defaultParams: DEFAULT_LEGEND_LEGEND_PARAMS,
  layerIndex: LAYER_INDEX_OF_INFO,
  initShow: true,
  validator: (params) => {
    const result = validateObject(params, {
      placement: {
        toBe: '"top" | "top-start" | "top-end" | "bottom" | "bottom-start" | "bottom-end" | "left" | "left-start" | "left-end" | "right" | "right-start" | "right-end"',
        test: (value) => {
          return [
            'top', 'top-start', 'top-end',
            'bottom', 'bottom-start', 'bottom-end',
            'left', 'left-start', 'left-end',
            'right', 'right-start', 'right-end'
          ].includes(value)
        }
      },
      padding: {
        toBeTypes: ['number']
      },
      backgroundColorType: {
        toBeOption: 'ColorType',
      },
      strokeColorType: {
        toBeOption: 'ColorType',
      },
      gap: {
        toBeTypes: ['number']
      },
      listRectWidth: {
        toBeTypes: ['number']
      },
      listRectHeight: {
        toBeTypes: ['number']
      },
      listRectRadius: {
        toBeTypes: ['number']
      },
      textColorType: {
        toBeOption: 'ColorType',
      },
      items: {
        toBe: 'auto | { label, colorType }[]',
        test: value => value === 'auto' || Array.isArray(value) && value.every(item =>
          item && typeof item.label === 'string' && typeof item.colorType === 'string' &&
          validateObject({ colorType: item.colorType }, { colorType: { toBeOption: 'ColorType' } }).status === 'success')
      },
      legendType: {
        toBe: '"auto" | "category" | "continuous"',
        test: (value: any) => value === 'auto' || value === 'category' || value === 'continuous'
      },
      valueFormat: {
        toBeTypes: ['string', 'Function', 'object']
      }
    })
    return result
  },
  setup: ({ svgG, pluginParams$, layerParams$: rawLayerParams$, context }) => {
    // 數字格式依圖表語系解析（'auto'、'compact'、Intl 物件等寫法換成格式化函式）
    const layerParams$ = withNumberFormats(rawLayerParams$, context.locale$, ['valueFormat'])

    const destroy$ = new Subject()

    // Legend 顯示的項目跟著 encoding.color.by 走：color.by 是 'category' 就依類別分組上色，
    // 其他情況（'series'、'dataset'、'index'）沒有對應的離散分組可用，一律 fallback 依系列分組，
    // 確保跟圖表實際的上色依據（datum.color）一致，而不是自己另外算一套顏色。
    const legendItems$: Observable<{ label: string; color: string }[]> = combineLatest({
      items: layerParams$.pipe(map(p => p.items)),
      theme: context.theme$,
      colorBy: context.encoding$.pipe(map(encoding => encoding.color.by), distinctUntilChanged()),
      seriesDataMap: context.SeriesDataMap$,
      categoryDataMap: context.CategoryDataMap$,
    }).pipe(
      takeUntil(destroy$),
      map(({ items, theme, colorBy, seriesDataMap, categoryDataMap }) => {
        if (Array.isArray(items)) return items.map(item => ({ label: item.label, color: getColor(item.colorType, theme) }))
        const dataMap = colorBy === 'category' ? categoryDataMap : seriesDataMap
        return Array.from(dataMap.entries()).map(([label, items]) => ({
          label,
          color: items[0]?.color ?? ''
        }))
      })
    )

    // 全部列點矩型使用相同樣式參數
    const baseLegendParams$ = layerParams$.pipe(
      takeUntil(destroy$),
      map(d => {
        const labelList = [
          {
            listRectWidth: d.listRectWidth,
            listRectHeight: d.listRectHeight,
            listRectRadius: d.listRectRadius,
          }
        ]
        return {
          ...d,
          labelList
        }
      })
    )

    // 圖例類型：依數值上色（encoding.color.by: 'value'）時顯示連續色條，否則顯示分類圖例
    const continuousScale$: Observable<ContinuousLegendScale | null> = combineLatest({
      colorScale: context.colorScale$,
      theme: context.theme$,
      domains: context.plugins$.pipe(
        map(plugins => plugins.filter(p => Array.isArray(p.shared?.countDomain))
          .map(p => ({ dataset: p.params.datasetIndex ?? 0, domain: p.shared.countDomain as [number, number] }))),
        distinctUntilChanged((a, b) => a.length === b.length && a.every((v, i) =>
          v.dataset === b[i].dataset && v.domain[0] === b[i].domain[0] && v.domain[1] === b[i].domain[1]))
      ),
      datasetIndex: context.datasetIndices$.pipe(map(indices => indices[0]), distinctUntilChanged())
    }).pipe(
      takeUntil(destroy$),
      map(({ colorScale, datasetIndex, domains, theme }): ContinuousLegendScale | null => {
        if (datasetIndex === undefined) return null
        const counts = domains.find(d => d.dataset === datasetIndex)
        if (counts) return { domain: counts.domain, scale: 'sequential', colors: resolveThemeColors(theme).sequential, midpoint: 0 }
        if (!colorScale) {
          return null
        }
        // 圖例本身會使用 series 資料，因此優先採用圖表 Plugin 使用的其他資料模型的範圍
        const modelType = CONTINUOUS_DOMAIN_MODEL_ORDER.find(type => colorScale.domains[type]?.length)
        const domain = modelType ? colorScale.domains[modelType]![datasetIndex] ?? colorScale.domains[modelType]![0] : null
        if (!domain) {
          return null
        }
        return { scale: colorScale.scale, colors: colorScale.colors, domain, midpoint: colorScale.midpoint }
      }),
      shareReplay(1)
    )

    const mode$ = combineLatest({
      legendType: layerParams$.pipe(map(params => params.legendType)),
      continuousScale: continuousScale$
    }).pipe(
      takeUntil(destroy$),
      map(({ legendType, continuousScale }) => legendType !== 'category' && continuousScale ? 'continuous' : 'category'),
      distinctUntilChanged()
    )

    let unsubscribeBaseLegend: () => void = () => {}
    mode$.subscribe(mode => {
      unsubscribeBaseLegend()
      d3.select(svgG).selectAll('*').remove()
      if (mode === 'continuous') {
        unsubscribeBaseLegend = createBaseContinuousLegend({
          pluginName,
          layerName,
          selection: d3.select(svgG),
          scale$: continuousScale$.pipe(filter((scale): scale is ContinuousLegendScale => scale !== null)),
          params$: layerParams$.pipe(map(params => ({ ...params, barThickness: params.listRectHeight }))),
          layout$: context.layout$,
          theme$: context.theme$,
          fontSizePx$: context.fontSizePx$,
          onOccupiedPaddingChange: padding => context.updateOccupiedPadding(padding)
        })
      } else {
        unsubscribeBaseLegend = createBaseLegend({
          pluginName,
          layerName,
          selection: d3.select(svgG),
          legendItems$,
          baseLegendParams$,
          layout$: context.layout$,
          theme$: context.theme$,
          fontSizePx$: context.fontSizePx$,
          // 回報 Legend 佔用的空間，圖表 Plugin 會據以加大留白
          onOccupiedPaddingChange: padding => context.updateOccupiedPadding(padding)
        })
      }
    })

    return () => {
      destroy$.next(undefined)
      unsubscribeBaseLegend()
      d3.select(svgG).selectAll('*').remove()
      // layer 關閉時撤回佔用的空間
      context.updateOccupiedPadding(null)
    }
  }
})
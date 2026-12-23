import { getColor } from '../../../utils/orbchartsUtils'
import { withNumberFormats } from '../../../utils/format'
import * as d3 from 'd3'
import {
  combineLatest,
  map,
  filter,
  takeUntil,
  distinctUntilChanged,
  shareReplay,
  type Observable,
  Subject
} from 'rxjs'
import { isLegendSymbol, legendSources, sameSymbol, resolveLegendParams, symbolLookup, type LegendEntry } from '../symbols'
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

const nonNegative = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0
const dimension = { toBe: "non-negative number | 'auto'", test: (v: unknown) => v === 'auto' || nonNegative(v) }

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
      symbol: { toBe: 'LegendSymbol', test: isLegendSymbol },
      symbolWidth: dimension,
      symbolHeight: dimension,
      symbolRectRadius: { toBe: 'non-negative number', test: nonNegative },
      colorBarThickness: { toBe: 'non-negative number', test: nonNegative },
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
        toBe: 'auto | { label, colorType, symbol? }[]',
        test: value => value === 'auto' || Array.isArray(value) && value.every(item =>
          item && typeof item.label === 'string' && typeof item.colorType === 'string' &&
          (item.symbol === undefined || isLegendSymbol(item.symbol)) &&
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
  setup: ({ svgG, layerParams$: rawLayerParams$, context }) => {
    // 數字格式依圖表語系解析（'auto'、'compact'、Intl 物件等寫法換成格式化函式）
    const layerParams$ = withNumberFormats(rawLayerParams$.pipe(map(resolveLegendParams)), context.locale$, ['valueFormat'])

    const destroy$ = new Subject()

    // 僅追蹤影響圖示的資訊，避免 hover、圖軸與 Legend 自己的留白觸發重排。
    const sources$ = context.plugins$.pipe(
      map(legendSources),
      distinctUntilChanged((a, b) => a.length === b.length && a.every((p, i) =>
        p.dataset === b[i].dataset && p.keys === b[i].keys && p.series === b[i].series &&
        sameSymbol(p.symbol, b[i].symbol)))
    )
    const legendItems$ = combineLatest({
      params: layerParams$,
      theme: context.theme$,
      byCategory: context.encoding$.pipe(map(e => e.color.by === 'category'), distinctUntilChanged()),
      seriesDataMap: context.SeriesDataMap$,
      categoryDataMap: context.CategoryDataMap$,
      sources: sources$
    }).pipe(
      map(({ params: { items, symbol }, theme, byCategory, seriesDataMap, categoryDataMap, sources }): LegendEntry[] => {
        if (Array.isArray(items)) return items.map(item => ({
          label: item.label,
          color: getColor(item.colorType, theme),
          shape: item.symbol && item.symbol !== 'auto' ? item.symbol : symbol === 'auto' ? 'rect' : symbol
        }))
        const lookup = symbolLookup(sources, byCategory)
        const dataMap = byCategory ? categoryDataMap : seriesDataMap
        return Array.from(dataMap, ([label, rows]) => ({
          label, color: rows[0]?.color ?? '',
          ...(symbol === 'auto' ? lookup(rows) : { shape: symbol })
        }))
      }),
      takeUntil(destroy$)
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
          params$: layerParams$.pipe(map(params => ({ ...params, barThickness: params.colorBarThickness }))),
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
          baseLegendParams$: layerParams$,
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
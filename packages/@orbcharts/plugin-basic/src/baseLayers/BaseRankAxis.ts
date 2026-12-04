import * as d3 from 'd3'
import {
  combineLatest,
  map,
  of,
  switchMap,
  takeUntil,
  distinctUntilChanged,
  Subject,
  Observable,
  debounceTime
} from 'rxjs'
import type { Theme } from '@orbcharts/core'
import type { ComputedDatumGrid } from '../types/ComputedData'
import type { ContainerPositionScaled, ContainerSize, GraphicStyles, Layout, Padding } from '../types'
import { fontSizePxObservable } from '../utils/observables'
import { measureTextWidth } from '../utils/commonUtils'
import { ZERO_PADDING, labelOverflowPaddingObservable, combineRequiredPaddingObservable } from '../utils/requiredPadding'
import type { RankedPlotRankAxisParams } from '../plugins/RankedPlot/types'
import { getColor, createClassName, createUniID } from '../utils/orbchartsUtils'
import { getD3TransitionEase } from '../utils/d3Utils'

// ---- Types ----

type ClipPathDatum = {
  id: string
  width: number
  height: number
}

export interface BaseRankAxisContext {
  selection: d3.Selection<any, unknown, any, unknown>
  pluginName: string
  layerName: string
  computedData$: Observable<ComputedDatumGrid[][]>
  rankedSeriesData$: Observable<ComputedDatumGrid[][]>
  fullParams$: Observable<RankedPlotRankAxisParams>
  styles$: Observable<GraphicStyles>
  rankingAxisLabel$: Observable<string>
  rankingScaleList$: Observable<d3.ScalePoint<string>[]>
  rankMode$?: Observable<'total' | 'category'>
  containerPosition$: Observable<ContainerPositionScaled[]>
  containerSize$: Observable<ContainerSize>
  theme$: Observable<Theme>
  // Optional: 回報此軸需要的留白，供 plugin 自動調整 layout
  onRequiredPaddingChange?: (padding: Padding) => void
  // Optional: 繪圖區 layout（selection 的原點即繪圖區左上角），用於量測軸標題超出繪圖區的距離
  layout$?: Observable<Layout>
}

// ---- Render helpers ----

function renderClipPath ({
  defsSelection,
  clipPathData
}: {
  defsSelection: d3.Selection<SVGDefsElement, any, any, any>
  clipPathData: ClipPathDatum[]
}) {
  defsSelection
    .selectAll<SVGClipPathElement, ClipPathDatum>('clipPath')
    .data(clipPathData)
    .join(
      enter => enter.append('clipPath'),
      update => update,
      exit => exit.remove()
    )
    .attr('id', d => d.id)
    .each((d, i, g) => {
      d3.select(g[i])
        .selectAll<SVGRectElement, ClipPathDatum>('rect')
        .data([d])
        .join(enter => enter.append('rect'), update => update, exit => exit.remove())
        .attr('x', _d => -_d.width)
        .attr('y', 0)
        .attr('width', _d => _d.width * 2)
        .attr('height', _d => _d.height)
    })
}

function renderAxisLabel ({
  labelSelection,
  axisLabel,
  fullParams,
  theme
}: {
  labelSelection: d3.Selection<SVGGElement, any, any, any>
  axisLabel: string
  fullParams: RankedPlotRankAxisParams
  containerSize: ContainerSize
  theme: Theme
}) {
  const offsetX = fullParams.labelOffset[0]
  const offsetY = fullParams.labelOffset[1]

  labelSelection
    .selectAll<SVGTextElement, string>('text.axis-label')
    .data([axisLabel])
    .join(
      enter => enter.append('text').attr('class', 'axis-label'),
      update => update,
      exit => exit.remove()
    )
    .attr('text-anchor', 'end')
    .attr('dominant-baseline', 'auto')
    .attr('x', -offsetX)
    .attr('y', -offsetY)
    .attr('font-size', theme.fontSize)
    .style('fill', getColor(fullParams.labelColorType, theme))
    .text(d => d)
}

function renderSeriesLabels ({
  labelsSelection,
  seriesLabelClassName,
  rankingScale,
  rankedSeriesData,
  rankMode,
  fullParams,
  transitionDuration,
  transitionEase,
  theme
}: {
  labelsSelection: d3.Selection<SVGGElement, any, any, any>
  seriesLabelClassName: string
  rankingScale: d3.ScalePoint<string>
  rankedSeriesData: ComputedDatumGrid[][]
  rankMode: 'total' | 'category'
  fullParams: RankedPlotRankAxisParams
  transitionDuration: number
  transitionEase: string
  theme: Theme
}) {
  const padding = fullParams.seriesLabelPadding
  const labelItems = rankedSeriesData
    .map((categoryArr, idx) => {
      const first = categoryArr[0]
      if (!first) return null
      const y = rankingScale(first.series) ?? 0
      return rankMode === 'category'
        ? { key: `rank-${idx + 1}`, text: `#${idx + 1}`, y }
        : { key: first.series, text: first.series, y }
    })
    .filter((d): d is { key: string, text: string, y: number } => d !== null)

  labelsSelection
    .selectAll<SVGTextElement, { key: string, text: string, y: number }>(`text.${seriesLabelClassName}`)
    .data(labelItems, d => d.key)
    .join(
      enter => enter
        .append('text')
        .attr('class', seriesLabelClassName)
        .style('pointer-events', 'none')
        .attr('x', -padding)
        .attr('y', d => d.y),
      update => update
        .transition()
        .duration(transitionDuration)
        .ease(getD3TransitionEase(transitionEase))
        .attr('y', d => d.y),
      exit => exit.remove()
    )
    .attr('text-anchor', 'end')
    .attr('dominant-baseline', 'middle')
    .attr('x', -padding)
    .attr('font-size', theme.fontSize)
    .style('fill', () => getColor(fullParams.seriesLabelColorType, theme))
    .text(d => d.text)
}

// ---- Main export ----

export function createBaseRankAxis ({
  selection,
  pluginName,
  layerName,
  rankedSeriesData$,
  fullParams$,
  styles$,
  rankingAxisLabel$,
  rankingScaleList$,
  rankMode$,
  containerPosition$,
  containerSize$,
  theme$,
  computedData$,
  onRequiredPaddingChange,
  layout$
}: BaseRankAxisContext) {
  const destroy$ = new Subject<void>()

  const clipPathID = createUniID(pluginName, layerName, 'clipPath-box')
  const containerClassName = createClassName(pluginName, layerName, 'container')
  const seriesLabelClassName = createClassName(pluginName, layerName, 'series-label')
  const axisLabelClassName = createClassName(pluginName, layerName, 'axis-label-g')

  // 軸標題繪製完成通知（用於量測軸標題佔用的空間）
  const labelRendered$ = new Subject<void>()

  // ---- container selection (single container) ----
  const containerG = selection
    .selectAll<SVGGElement, any>(`g.${containerClassName}`)
    .data([null])
    .join('g')
    .classed(containerClassName, true)
    .attr('clip-path', `url(#${clipPathID})`)

  containerPosition$.pipe(takeUntil(destroy$)).subscribe(positions => {
    const pos = positions[0]
    if (pos) {
      containerG.attr('transform', `translate(${pos.translate[0]}, ${pos.translate[1]})`)
    }
  })

  // Sub-group selections
  const labelsG = containerG
    .selectAll<SVGGElement, any>('g.labels-g')
    .data([null])
    .join('g')
    .classed('labels-g', true)

  const axisLabelG = containerG
    .selectAll<SVGGElement, any>(`g.${axisLabelClassName}`)
    .data([null])
    .join('g')
    .classed(axisLabelClassName, true)

  // ---- clip path ----
  const defsSelection = selection
    .selectAll<SVGDefsElement, any>('defs')
    .data([clipPathID])
    .join('defs')

  containerSize$.pipe(takeUntil(destroy$)).subscribe(size => {
    renderClipPath({
      defsSelection,
      clipPathData: [{ id: clipPathID, width: size.width, height: size.height }]
    })
  })

  const effectiveRankMode$ = rankMode$ ?? of<'total' | 'category'>('total')

  // ---- series labels ----
  combineLatest({
    rankedSeriesData: rankedSeriesData$,
    rankingScaleList: rankingScaleList$,
    rankMode: effectiveRankMode$,
    fullParams: fullParams$,
    transitionDuration: styles$.pipe(map(d => d.transitionDuration), distinctUntilChanged()),
    transitionEase: styles$.pipe(map(d => d.transitionEase), distinctUntilChanged()),
    theme: theme$
  }).pipe(
    takeUntil(destroy$),
    switchMap(async d => d)
  ).subscribe(data => {
    const rankingScale = data.rankingScaleList[0]
    if (!rankingScale) return

    renderSeriesLabels({
      labelsSelection: labelsG,
      seriesLabelClassName,
      rankingScale,
      rankedSeriesData: data.rankedSeriesData,
      rankMode: data.rankMode,
      fullParams: data.fullParams,
      transitionDuration: data.transitionDuration,
      transitionEase: data.transitionEase,
      theme: data.theme
    })
  })

  // ---- axis label ----
  combineLatest({
    axisLabel: rankingAxisLabel$,
    fullParams: fullParams$,
    containerSize: containerSize$,
    theme: theme$
  }).pipe(
    takeUntil(destroy$),
    switchMap(async d => d)
  ).subscribe(data => {
    renderAxisLabel({
      labelSelection: axisLabelG,
      axisLabel: data.axisLabel,
      fullParams: data.fullParams,
      containerSize: data.containerSize,
      theme: data.theme
    })

    labelRendered$.next()
  })

  // 計算需要的留白：
  // - series 標籤位於繪圖區左側（靠右對齊），以「所有」series 名稱的最大寬度計算，排名變動時不會跳動；
  //   上下各保留半個字高（首末列的標籤以列的中線置中）
  // - 軸標題以實際繪製結果量測超出繪圖區的距離
  if (onRequiredPaddingChange) {
    const seriesLabelRequiredPadding$ = combineLatest({
      computedData: computedData$,
      rankMode: effectiveRankMode$,
      fullParams: fullParams$,
      fontSizePx: fontSizePxObservable(theme$)
    }).pipe(
      debounceTime(0),
      map(data => {
        const seriesLabels = Array.from(new Set(data.computedData.flat().map(d => d.series)))
        if (!seriesLabels.length) {
          return ZERO_PADDING
        }
        const displayLabels = data.rankMode === 'category'
          ? seriesLabels.map((_, idx) => `#${idx + 1}`)
          : seriesLabels
        const maxWidth = displayLabels.reduce((max, label) => Math.max(max, measureTextWidth(String(label), data.fontSizePx)), 0)
        // 標籤以每列的中線上下置中，第一列與最後一列會往繪圖區外凸出半個字高
        const halfLineHeight = Math.ceil(data.fontSizePx / 2)
        return {
          ...ZERO_PADDING,
          top: halfLineHeight,
          bottom: halfLineHeight,
          left: Math.ceil(data.fullParams.seriesLabelPadding + maxWidth)
        } as Padding
      })
    )

    const labelRequiredPadding$ = labelOverflowPaddingObservable({
      rendered$: labelRendered$,
      layout$,
      label$: rankingAxisLabel$,
      getSvgG: () => selection.node(),
      getLabelNodes: () => axisLabelG.selectAll<SVGTextElement, unknown>('text').nodes()
    })

    combineRequiredPaddingObservable([seriesLabelRequiredPadding$, labelRequiredPadding$]).pipe(
      takeUntil(destroy$)
    ).subscribe(padding => onRequiredPaddingChange(padding))
  }

  return () => {
    destroy$.next()
    destroy$.complete()
  }
}

import * as d3 from 'd3'
import {
  combineLatest,
  map,
  switchMap,
  takeUntil,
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
import type { RacingPlotSeriesLabelParams } from '../plugins/RacingPlot/types'
import { createClassName, createUniID, getColor, getDatumColor } from '../utils/orbchartsUtils'
import { getD3TransitionEase } from '../utils/d3Utils'

// ---- Types ----

type ClipPathDatum = {
  id: string
  width: number
  height: number
}

export interface BaseRacingSeriesLabelContext {
  selection: d3.Selection<any, unknown, any, unknown>
  pluginName: string
  layerName: string
  racingRankedSeriesData$: Observable<ComputedDatumGrid[][]>
  currentFrameIndex$: Observable<number>
  xScale$: Observable<(n: number) => number>
  fullParams$: Observable<RacingPlotSeriesLabelParams>
  styles$: Observable<GraphicStyles>
  rankingAxisLabel$: Observable<string>
  rankedScaleList$: Observable<d3.ScalePoint<string>[]>
  containerPosition$: Observable<ContainerPositionScaled[]>
  containerSize$: Observable<ContainerSize>
  theme$: Observable<Theme>
  // Optional: 回報需要的留白（series 標籤在外側時的寬度、軸標題），供 plugin 自動調整 layout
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
  containerSize,
  theme
}: {
  labelSelection: d3.Selection<SVGGElement, any, any, any>
  axisLabel: string
  fullParams: RacingPlotSeriesLabelParams
  containerSize: ContainerSize
  theme: Theme
}) {
  const offsetX = fullParams.titleOffset[0]
  const offsetY = fullParams.titleOffset[1]

  labelSelection
    .attr('transform', `translate(0, ${containerSize.height})`)
    .selectAll<SVGTextElement, string>('text.axis-label')
    .data([axisLabel])
    .join(
      enter => enter.append('text').attr('class', 'axis-label').style('font-weight', 'bold'),
      update => update,
      exit => exit.remove()
    )
    .attr('text-anchor', 'end')
    .attr('dominant-baseline', 'auto')
    .attr('x', -offsetX)
    .attr('y', -offsetY)
    .attr('font-size', theme.fontSize)
    .style('fill', getColor(fullParams.titleColorType, theme))
    .text(d => d)
}

function renderSeriesLabels ({
  labelsG,
  seriesLabelClassName,
  rankingScale,
  rankedSeriesData,
  currentFrameIndex,
  xScale,
  fullParams,
  transitionDuration,
  transitionEase,
  theme
}: {
  labelsG: d3.Selection<SVGGElement, any, any, any>
  seriesLabelClassName: string
  rankingScale: d3.ScalePoint<string>
  rankedSeriesData: ComputedDatumGrid[][]
  currentFrameIndex: number
  xScale: (n: number) => number
  fullParams: RacingPlotSeriesLabelParams
  transitionDuration: number
  transitionEase: string
  theme: Theme
}) {
  const labelData = rankedSeriesData
    .map(seriesData => seriesData[currentFrameIndex])
    .filter(Boolean) as ComputedDatumGrid[]
  const padding = fullParams.seriesLabelPadding
  const position = fullParams.seriesLabelPosition

  const getX = (d: ComputedDatumGrid) => {
    if (position === 'outside') {
      return -padding
    }
    if (position === 'inside-right') {
      return Math.max(padding, xScale(d.value ?? 0) - padding)
    }
    return padding
  }

  const textAnchor = position === 'outside' || position === 'inside-right' ? 'end' : 'start'

  const textSelection = labelsG
    .selectAll<SVGTextElement, ComputedDatumGrid>(`text.${seriesLabelClassName}`)
    .data(labelData, d => d.series)
    .join(
      enter => enter
        .append('text')
        .attr('class', seriesLabelClassName)
        .style('pointer-events', 'none')
        .attr('x', d => getX(d))
        .attr('y', d => rankingScale(d.series) ?? 0),
      update => update,
      exit => exit.remove()
    )

  textSelection
    .attr('text-anchor', textAnchor)
    .attr('dominant-baseline', 'middle')
    .attr('font-size', theme.fontSize)
    .style('fill', d => getDatumColor({
      datum: d,
      colorType: fullParams.seriesLabelColorType,
      theme
    }))
    .text(d => d.series)

  textSelection
    .transition()
    .duration(transitionDuration)
    .ease(getD3TransitionEase(transitionEase))
    .attr('x', d => getX(d))
    .attr('y', d => rankingScale(d.series) ?? 0)
}

// ---- Main export ----

export function createBaseRacingSeriesLabel ({
  selection,
  pluginName,
  layerName,
  racingRankedSeriesData$,
  currentFrameIndex$,
  xScale$,
  fullParams$,
  styles$,
  rankingAxisLabel$,
  rankedScaleList$,
  containerPosition$,
  containerSize$,
  theme$,
  onRequiredPaddingChange,
  layout$
}: BaseRacingSeriesLabelContext) {
  const destroy$ = new Subject<void>()

  // 軸標題繪製完成通知（用於量測軸標題佔用的空間）
  const labelRendered$ = new Subject<void>()

  const clipPathID = createUniID(pluginName, layerName, 'clipPath-box')
  const containerClassName = createClassName(pluginName, layerName, 'container')
  const seriesLabelClassName = createClassName(pluginName, layerName, 'series-label')
  const axisLabelClassName = createClassName(pluginName, layerName, 'axis-label-g')

  // ---- single container ----
  const containerG = selection
    .selectAll<SVGGElement, any>(`g.${containerClassName}`)
    .data([null])
    .join('g')
    .classed(containerClassName, true)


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
    .attr('clip-path', `url(#${clipPathID})`)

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

  containerSize$.pipe(takeUntil(destroy$)).subscribe(containerSize => {
    renderClipPath({
      defsSelection,
      clipPathData: [{ id: clipPathID, width: containerSize.width, height: containerSize.height }]
    })
  })

  // ---- series labels ----
  combineLatest({
    racingRankedSeriesData: racingRankedSeriesData$,
    currentFrameIndex: currentFrameIndex$,
    xScale: xScale$,
    fullParams: fullParams$,
    rankedScaleList: rankedScaleList$,
    transitionDuration: styles$.pipe(map(d => d.transitionDuration)),
    transitionEase: styles$.pipe(map(d => d.transitionEase)),
    theme: theme$
  }).pipe(
    takeUntil(destroy$),
    switchMap(async d => d)
  ).subscribe(data => {
    const rankingScale = data.rankedScaleList[0]
    if (!rankingScale) return

    renderSeriesLabels({
      labelsG,
      seriesLabelClassName,
      rankingScale,
      rankedSeriesData: data.racingRankedSeriesData,
      currentFrameIndex: data.currentFrameIndex,
      xScale: data.xScale,
      fullParams: data.fullParams,
      transitionDuration: data.transitionDuration,
      transitionEase: data.transitionEase,
      theme: data.theme
    })
  })

  // ---- axis label ----
  combineLatest({
    rankingAxisLabel: rankingAxisLabel$,
    fullParams: fullParams$,
    containerSize: containerSize$,
    theme: theme$
  }).pipe(
    takeUntil(destroy$),
    switchMap(async d => d)
  ).subscribe(data => {
    renderAxisLabel({
      labelSelection: axisLabelG,
      axisLabel: data.rankingAxisLabel,
      fullParams: data.fullParams,
      containerSize: data.containerSize,
      theme: data.theme
    })

    labelRendered$.next()
  })

  // 計算需要的留白：
  // - seriesLabelPosition 為 'outside' 時，series 標籤位於繪圖區左側，以「所有」series 名稱的最大寬度計算（排名變動時不會跳動）
  // - 軸標題以實際繪製結果量測超出繪圖區的距離
  if (onRequiredPaddingChange) {
    const seriesLabelRequiredPadding$ = combineLatest({
      racingRankedSeriesData: racingRankedSeriesData$,
      fullParams: fullParams$,
      fontSizePx: fontSizePxObservable(theme$)
    }).pipe(
      debounceTime(0),
      map(data => {
        if (data.fullParams.seriesLabelPosition !== 'outside') {
          return ZERO_PADDING
        }
        const seriesLabels = Array.from(new Set(data.racingRankedSeriesData.flat().map(d => d.series)))
        const maxWidth = seriesLabels.reduce((max, label) => Math.max(max, measureTextWidth(String(label), data.fontSizePx)), 0)
        return {
          ...ZERO_PADDING,
          left: seriesLabels.length ? Math.ceil(data.fullParams.seriesLabelPadding + maxWidth) : 0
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

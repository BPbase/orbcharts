import { highlightOpacity } from '../utils/highlightOpacity'
import { renderAxisTitle } from '../utils/axisTitle'
import { farTitlePosition } from '../utils/axis/titleLayout'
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
import { ZERO_PADDING } from '../utils/requiredPadding'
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
  gridHighlight$: Observable<ComputedDatumGrid[]>
  xScale$: Observable<(n: number) => number>
  fullParams$: Observable<RacingPlotSeriesLabelParams>
  styles$: Observable<GraphicStyles>
  partnerSide$: Observable<'top' | 'bottom'>
  rankedScaleList$: Observable<d3.ScalePoint<string>[]>
  containerPosition$: Observable<ContainerPositionScaled[]>
  containerSize$: Observable<ContainerSize>
  theme$: Observable<Theme>
  // Optional: 回報需要的留白（series 標籤在外側時的寬度、軸標題），供 plugin 自動調整 layout
  onRequiredPaddingChange?: (padding: Padding, layout?: Layout) => void
  // Optional: 繪圖區 layout（selection 的原點即繪圖區左上角），用於量測軸標題超出繪圖區的距離
  layout$: Observable<Layout>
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
  gridHighlight$,
  xScale$,
  fullParams$,
  styles$,
  partnerSide$,
  rankedScaleList$,
  containerPosition$,
  containerSize$,
  theme$,
  onRequiredPaddingChange,
  layout$
}: BaseRacingSeriesLabelContext) {
  const destroy$ = new Subject<void>()
  const rendered$ = new Subject<void>()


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
    rendered$.next()
  })

  combineLatest([rendered$, gridHighlight$, styles$]).pipe(takeUntil(destroy$)).subscribe(([, rows, styles]) => {
    const ids = new Set(rows.map(d => d.id))
    const labels = labelsG.selectAll<SVGTextElement, ComputedDatumGrid>(`text.${seriesLabelClassName}`)
    highlightOpacity(labels, ids.size > 0, styles, d => !ids.size || ids.has(d.id) ? 1 : styles.unhighlightedOpacity)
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

    // Measure against all series, independently of the animated rank slots.
    combineLatest([seriesLabelRequiredPadding$, fullParams$, partnerSide$, theme$, layout$])
      .pipe(debounceTime(0), takeUntil(destroy$))
      .subscribe(([ticks, params, partner, theme, layout]) => {
        const [dx, dy] = params.titleOffset
        const padding = renderAxisTitle(axisLabelG.node()!, params, theme,
          { ...layout, left: 0, top: 0 }, ticks, 'left', farTitlePosition(partner), [-dx, -dy])
        onRequiredPaddingChange(padding, layout)
      })
  }

  return () => {
    destroy$.next()
    destroy$.complete()
  }
}

import { renderAxisTitle } from '../utils/axisTitle'
import { farTitlePosition } from '../utils/axis/titleLayout'
import { clearAxisLines, renderAxisLines } from '../utils/axis/renderLines'
import type { ResolvedAxisStyle } from '../types/AxisParams'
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
import { axisRequiredPadding, ZERO_PADDING } from '../utils/requiredPadding'
import type { RankPlotRankAxisParams } from '../plugins/RankPlot/types'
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
  fullParams$: Observable<RankPlotRankAxisParams & ResolvedAxisStyle>
  styles$: Observable<GraphicStyles>
  partnerSide$: Observable<'top' | 'bottom'>
  rankingScaleList$: Observable<d3.ScalePoint<string>[]>
  rankMode$?: Observable<'total' | 'category'>
  containerPosition$: Observable<ContainerPositionScaled[]>
  containerSize$: Observable<ContainerSize>
  theme$: Observable<Theme>
  // Optional: 回報此軸需要的留白，供 plugin 自動調整 layout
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
  fullParams: RankPlotRankAxisParams
  transitionDuration: number
  transitionEase: string
  theme: Theme
}) {
  const padding = fullParams.tickPadding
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
    .data(fullParams.tickTextVisible ? labelItems : [], d => d.key)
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
    .style('fill', () => getColor(fullParams.tickTextColorType, theme))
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
  partnerSide$,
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


  // ---- container selection (single container) ----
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
  const ticksG = containerG.selectAll<SVGGElement, null>('g.rank-ticks')
    .data([null]).join('g').attr('class', 'rank-ticks')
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
    size: containerSize$,
    rankMode: effectiveRankMode$,
    fullParams: fullParams$,
    transitionDuration: styles$.pipe(map(d => d.transitionDuration), distinctUntilChanged()),
    transitionEase: styles$.pipe(map(d => d.transitionEase), distinctUntilChanged()),
    theme: theme$
  }).pipe(
    switchMap(async d => d),
    takeUntil(destroy$)
  ).subscribe(data => {
    const rankingScale = data.rankingScaleList[0]
    // Lines mark rank slots. Only the series names move between slots.
    const positions = rankingScale?.domain().map(name => rankingScale(name)!)
      .filter(y => y >= 0 && y <= data.size.height) ?? []
    ticksG.selectAll<SVGGElement, number>('g.tick').data(positions).join('g')
      .attr('class', 'tick').attr('transform', y => `translate(0,${y})`)
    renderAxisLines(selection.node(), ticksG.nodes(), {
      ...data.size, style: data.fullParams, horizontal: false, theme: data.theme,
      scale: d3.scaleLinear(), tickScale: 1, duration: 0
    })
    if (!rankingScale) {
      labelsG.selectAll('text').remove()
      return
    }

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
        const padding = axisRequiredPadding({
          position: 'left', texts: displayLabels, fontSizePx: data.fontSizePx, rotate: 0,
          tickPadding: data.fullParams.tickPadding, lineStyle: data.fullParams
        })
        const halfLineHeight = data.fullParams.tickTextVisible ? Math.ceil(data.fontSizePx / 2) : 0
        return { ...padding, top: halfLineHeight, bottom: halfLineHeight }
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
    clearAxisLines(selection.node())
    labelsG.selectAll('text').interrupt()
  }
}

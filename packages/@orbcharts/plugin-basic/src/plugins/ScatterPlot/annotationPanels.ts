import { select, type Selection, type ScaleLinear } from 'd3'
import { combineLatest, debounceTime, map } from 'rxjs'
import type { ChartContext } from '@orbcharts/core'
import type { ComputedDatumMultivariate } from '../../types/ComputedData'
import type { ScatterPlotExtendContext } from './types'

export interface ScatterPoint {
  x: number
  y: number
  datum: ComputedDatumMultivariate
}

export interface AnnotationPanel {
  points: ScatterPoint[]
  left: number
  top: number
  width: number
  height: number
  xScale: ScaleLinear<number, number>
  yScale: ScaleLinear<number, number>
}

// 軸的比例尺已包含縮放與面板大小。保留視窗外的資料以固定迴歸線與分界值。
export function annotationPanels(context: ChartContext<ScatterPlotExtendContext>) {
  return combineLatest({
    groups: context.visibleComputedXYData$, separate: context.isSeriesSeprate$,
    layout: context.layout$, positions: context.containerPosition$, size: context.containerSize$,
    indices: context.xyValueIndex$, xScale: context.xScale$, yScale: context.yScale$
  }).pipe(debounceTime(0), map(state => {
    if (!state.xScale || !state.yScale || state.size.width <= 0 || state.size.height <= 0) return []
    const groups = state.separate ? state.groups : [state.groups.flat()]
    return groups.flatMap((group, i): AnnotationPanel[] => {
      const position = state.positions[i]
      if (!position) return []
      const points = group.flatMap(datum => {
        const x = datum.multivariate[state.indices[0]]?.value
        const y = datum.multivariate[state.indices[1]]?.value
        return x != null && y != null && Number.isFinite(x) && Number.isFinite(y) ? [{ x, y, datum }] : []
      })
      return [{
        points, left: state.layout.left + position.translate[0], top: state.layout.top + position.translate[1],
        ...state.size, xScale: state.xScale, yScale: state.yScale
      }]
    })
  }))
}

export function panelViewports(root: SVGGElement, panels: AnnotationPanel[]): Selection<SVGSVGElement, AnnotationPanel, SVGGElement, unknown> {
  return select(root).selectAll<SVGSVGElement, AnnotationPanel>('svg').data(panels).join('svg')
    .attr('x', d => d.left).attr('y', d => d.top)
    .attr('width', d => d.width).attr('height', d => d.height)
    .attr('overflow', 'hidden').attr('pointer-events', 'none')
}

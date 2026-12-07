import { axisTitleRules, defaultAxisTitle, renderAxisTitle, type AxisTitleParams } from '../../../utils/axisTitle'
import { select } from 'd3'
import { combineLatest, debounceTime, Subject, takeUntil } from 'rxjs'
import { defineSVGLayer, validateObject } from '@orbcharts/core'
import { LAYER_INDEX_OF_AXIS } from '../../../const/layerIndex'
import { measureTextWidth } from '../../../utils/commonUtils'
import { fontSizePxObservable } from '../../../utils/observables'
import { getColor } from '../../../utils/orbchartsUtils'
import { resolveTimeCategoryTicks } from '../../../utils/timeTicks'
import { matrixBounds } from '../layout'
import type { MatrixPlotExtendContext, MatrixPlotPluginParams } from '../types'

function matrixAxis(name: 'SeriesAxis' | 'CategoryAxis') {
  const horizontal = name === 'CategoryAxis'
  return defineSVGLayer<MatrixPlotExtendContext, MatrixPlotPluginParams, AxisTitleParams>({
    name, defaultParams: defaultAxisTitle, initShow: true, layerIndex: LAYER_INDEX_OF_AXIS,
    validator: p => validateObject(p, axisTitleRules),
    setup: ({ context, svgG, layerParams$ }) => {
      const destroy$ = new Subject<void>()
      const root = select(svgG).append('g').attr('pointer-events', 'none')
        .attr('text-anchor', horizontal ? 'middle' : 'end').attr('dominant-baseline', 'central')
      combineLatest([context.matrix$, context.layout$, context.theme$, fontSizePxObservable(context.theme$), context.locale$, layerParams$])
        .pipe(debounceTime(0), takeUntil(destroy$)).subscribe(([data, layout, theme, fontSize, locale, params]) => {
          const b = matrixBounds(data, layout)
          let labels = horizontal ? data.xTicks : data.yTicks
          if (horizontal && data.categoryTimes.length) {
            const time = resolveTimeCategoryTicks({ ticks: 'auto', rotate: 0, scaleDomain: [-0.5, data.columns - 0.5],
              times: data.categoryTimes, axisLength: layout.width, fontSizePx: fontSize, isVerticalAxis: false, format: 'auto', locale })
            labels = time.tickValues.map((index, i) => ({ index, label: time.labels[i] }))
          }
          const ticks = labels.map(tick => ({
            ...tick, width: measureTextWidth(tick.label, fontSize),
            x: horizontal ? b.left + (tick.index + 0.5) * b.width : b.left - 6,
            y: horizontal ? b.top + data.rows * b.height + fontSize / 2 + 5 : b.top + (tick.index + 0.5) * b.height
          }))
          const width = ticks.reduce((max, t) => Math.max(max, t.width), 0)
          context.updateAxisRequiredPadding(name, renderAxisTitle(root.node()!, params, theme, layout, { top: 0, left: Math.ceil(horizontal ? (ticks[0]?.width ?? 0) / 2 : width + 8),
            bottom: horizontal ? fontSize + 8 : 0, right: horizontal ? Math.ceil((ticks.at(-1)?.width ?? 0) / 2) : 0 }, horizontal ? 'bottom' : 'left'), layout)
          let lastEnd = -Infinity
          const visible = ticks.filter(t => {
            const center = horizontal ? t.x : t.y
            const half = (horizontal ? t.width : fontSize) / 2
            if (center - half < lastEnd + 3) return false
            lastEnd = center + half
            return true
          })
          root.attr('fill', getColor('primary', theme)).attr('font-size', fontSize)
          root.selectAll('text.tick').data(visible).join('text').attr('class', 'tick').attr('x', t => t.x).attr('y', t => t.y).text(t => t.label)
        })
      return () => {
        destroy$.next()
        root.remove()
        context.updateAxisRequiredPadding(name, null)
      }
    }
  })
}
export const SeriesAxis = matrixAxis('SeriesAxis')
export const CategoryAxis = matrixAxis('CategoryAxis')

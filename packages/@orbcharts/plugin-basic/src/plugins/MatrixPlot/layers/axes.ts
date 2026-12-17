import { DEFAULT_MATRIX_AXIS_PARAMS } from '../defaults'
import { axisRequiredPadding } from '../../../utils/requiredPadding'
import { tickAnchor } from '../../../utils/axis/tickAnchor'
import { axisStyleRules } from '../../../utils/axis/validator'
import { resolveVisibility } from '../../../utils/axis/resolveParams'
import { clearAxisLines, renderPositionedTicks } from '../../../utils/axis/renderLines'
import { positionedAxisTitleRules, renderAxisTitle } from '../../../utils/axisTitle'
import { select } from 'd3'
import { combineLatest, debounceTime, Subject, takeUntil } from 'rxjs'
import { defineSVGLayer, validateObject } from '@orbcharts/core'
import { LAYER_INDEX_OF_AXIS } from '../../../const/layerIndex'
import { measureTextWidth } from '../../../utils/commonUtils'
import { fontSizePxObservable } from '../../../utils/observables'
import { getColor } from '../../../utils/orbchartsUtils'
import { resolveTimeCategoryTicks } from '../../../utils/timeTicks'
import { matrixBounds } from '../layout'
import type { MatrixAxisParams, MatrixPlotExtendContext, MatrixPlotPluginParams } from '../types'

function matrixAxis(name: 'SeriesAxis' | 'CategoryAxis') {
  const horizontal = name === 'CategoryAxis'
  return defineSVGLayer<MatrixPlotExtendContext, MatrixPlotPluginParams, MatrixAxisParams>({
    name, defaultParams: DEFAULT_MATRIX_AXIS_PARAMS, initShow: true, layerIndex: LAYER_INDEX_OF_AXIS,
    validator: p => validateObject(p, { ...positionedAxisTitleRules, ...axisStyleRules }),
    setup: ({ context, svgG, layerParams$ }) => {
      const destroy$ = new Subject<void>()
      const root = select(svgG).append('g').attr('pointer-events', 'none')
        .attr('text-anchor', horizontal ? 'middle' : 'end').attr('dominant-baseline', horizontal ? 'hanging' : 'central')
      const lines = root.append('g')
      combineLatest([context.matrix$, context.layout$, context.theme$, fontSizePxObservable(context.theme$), context.locale$, layerParams$])
        .pipe(debounceTime(0), takeUntil(destroy$)).subscribe(([data, layout, theme, fontSize, locale, params]) => {
          const b = matrixBounds(data, layout)
          let labels = horizontal ? data.xTicks : data.yTicks
          if (horizontal && data.categoryTimes.length) {
            const time = resolveTimeCategoryTicks({ ticks: 'auto', rotate: 0, scaleDomain: [-0.5, data.columns - 0.5],
              times: data.categoryTimes, axisLength: layout.width, fontSizePx: fontSize, isVerticalAxis: false, format: 'auto', locale })
            labels = time.tickValues.map((index, i) => ({ index, label: time.labels[i] }))
          }
          const position = horizontal ? 'bottom' : 'left'
          const { textX, textY } = tickAnchor(position, params.tickPadding)
          const ticks = labels.map(tick => ({
            ...tick, width: measureTextWidth(tick.label, fontSize),
            x: horizontal ? b.left + (tick.index + 0.5) * b.width : b.left + textX,
            y: horizontal ? b.top + data.rows * b.height + textY : b.top + (tick.index + 0.5) * b.height
          }))
          let lastEnd = -Infinity
          const visible = ticks.filter(t => {
            const center = horizontal ? t.x : t.y
            const half = (horizontal ? t.width : fontSize) / 2
            if (center - half < lastEnd + 3) return false
            lastEnd = center + half
            return true
          })
          const style = { ...params, ...resolveVisibility(params, 'discrete') }
          const width = b.width * data.columns, height = b.height * data.rows
          lines.attr('transform', `translate(${b.left},${b.top + (horizontal ? height : 0)})`)
          renderPositionedTicks(lines.node()!, visible.map(t => horizontal ? t.x - b.left : t.y - b.top),
            { style, horizontal, width, height, theme })
          const text = params.tickTextVisible ? visible : []
          const padding = axisRequiredPadding({ position, texts: visible.map(t => t.label), fontSizePx: fontSize,
            rotate: 0, tickPadding: style.tickPadding, lineStyle: style })
          if (horizontal && text.length) {
            padding.left = Math.ceil(text[0].width / 2)
            padding.right = Math.ceil(text[text.length - 1].width / 2)
          }
          context.updateAxisRequiredPadding(name, renderAxisTitle(root.node()!, params, theme, layout,
            padding, position), layout)
          root.attr('fill', getColor(params.tickTextColorType, theme)).attr('font-size', fontSize)
          root.selectAll('text.tick').data(text).join('text').attr('class', 'tick').attr('x', t => t.x).attr('y', t => t.y).text(t => t.label)
        })
      return () => {
        destroy$.next()
        clearAxisLines(lines.node()!)
        root.remove()
        context.updateAxisRequiredPadding(name, null)
      }
    }
  })
}
export const SeriesAxis = matrixAxis('SeriesAxis')
export const CategoryAxis = matrixAxis('CategoryAxis')

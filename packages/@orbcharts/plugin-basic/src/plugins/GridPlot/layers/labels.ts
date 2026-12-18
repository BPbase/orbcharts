import { combineLatest, Subject, takeUntil, type Observable } from 'rxjs'
import { hasHighlightMember } from '../../../../../../shared/highlight'
import type { GraphicStyles, HighlightSelection } from '../../../types/PluginParams'
import { highlightOpacity } from '../../../utils/highlightOpacity'
import { select } from 'd3'
import { defineSVGLayer, validateObject } from '@orbcharts/core'
import { LAYER_INDEX_OF_LABEL } from '../../../const/layerIndex'
import { createNumberFormatter } from '../../../utils/format'
import { getDatumColor } from '../../../utils/orbchartsUtils'
import { measureTextWidth } from '../../../utils/commonUtils'
import { spreadLabelCenters } from '../../../utils/referenceValues'
import { DEFAULT_GRID_END_LABEL_PARAMS, DEFAULT_GRID_VALUE_LABEL_PARAMS } from '../defaults'
import type { GridPlotExtendContext, GridPlotPluginParams, GridPlotEndLabelParams, GridPlotValueLabelParams } from '../types'
import { annotationSetup } from './annotationFrame'

interface Label {
  key: string
  members?: { id: string }[]
  x: number
  y: number
  anchor: 'start' | 'middle' | 'end'
  text: string
  fill: string
}

// Highlight changes must not trigger measurement or change axis padding.
function labelRenderer(state$: Observable<HighlightSelection>, params$: Observable<{ styles: GraphicStyles }>) {
  const destroy$ = new Subject<void>()
  const root$ = new Subject<SVGGElement>()
  combineLatest([root$, state$, params$]).pipe(takeUntil(destroy$)).subscribe(([root, { ids }, { styles }]) => {
    const text = select(root).selectAll<SVGTextElement, Label>('text')
    highlightOpacity(text, ids.size > 0, styles, l =>
      !ids.size || (l.members ? hasHighlightMember(l.members, ids) : ids.has(l.key)) ? 1 : styles.unhighlightedOpacity)
  })
  return {
    draw(root: SVGGElement, labels: Label[], fontSize: number) {
      select(root).selectAll<SVGTextElement, Label>('text').data(labels, l => l.key).join('text')
        .attr('x', l => l.x).attr('y', l => l.y).attr('text-anchor', l => l.anchor)
        .attr('dominant-baseline', 'central').attr('fill', l => l.fill).attr('font-size', fontSize).text(l => l.text)
      root$.next(root)
    },
    stop: () => destroy$.next()
  }
}

const padding = { toBe: 'non-negative number', test: (v: number) => Number.isFinite(v) && v >= 0 }

export const ValueLabel = defineSVGLayer<GridPlotExtendContext, GridPlotPluginParams, GridPlotValueLabelParams>({
  name: 'ValueLabel', defaultParams: DEFAULT_GRID_VALUE_LABEL_PARAMS, initShow: false, layerIndex: LAYER_INDEX_OF_LABEL,
  validator: p => validateObject(p, { padding, colorType: { toBeOption: 'ColorType' }, valueFormat: { toBeTypes: ['string', 'Function', 'object'] } }),
  setup: props => {
    const renderer = labelRenderer(props.context.gridHighlightState$, props.pluginParams$)
    const stop = annotationSetup(props, (root, frame, params) => {
      const format = createNumberFormatter(params.valueFormat, frame.locale)
      const positive = frame.direction === 'bottom-up' || frame.direction === 'right-left' ? -1 : 1
      const labels = frame.panels.flatMap(panel => panel.points.flatMap(point => {
        const c = point.category + point.barOffset
        if (c < 0 || c > frame.width || point.value < 0 || point.value > frame.height) return []
        const pos = panel.project(c, point.value)
        const value = point.datum.value!
        const sign = positive * (value < 0 ? -1 : 1)
        return [{ key: point.datum.id, text: format(value), fill: getDatumColor({ datum: point.datum, colorType: params.colorType, theme: frame.theme }),
          x: pos.x + (frame.horizontal ? sign * params.padding : 0), y: pos.y + (frame.horizontal ? 0 : sign * params.padding),
          anchor: (frame.horizontal ? sign > 0 ? 'start' : 'end' : 'middle') as Label['anchor'] }]
      }))
      const maxWidth = labels.reduce((w, l) => Math.max(w, measureTextWidth(l.text, frame.fontSize)), 0)
      const side = Math.ceil(frame.horizontal ? params.padding + maxWidth : maxWidth / 2)
      const end = Math.ceil(frame.horizontal ? frame.fontSize / 2 : params.padding + frame.fontSize / 2)
      props.context.updateAxisRequiredPadding('ValueLabel', { top: end, bottom: end, left: side, right: side })
      renderer.draw(root, labels, frame.fontSize)
    })
    return () => { stop(); renderer.stop(); props.context.updateAxisRequiredPadding('ValueLabel', null) }
  }
})

export const EndLabel = defineSVGLayer<GridPlotExtendContext, GridPlotPluginParams, GridPlotEndLabelParams>({
  name: 'EndLabel', defaultParams: DEFAULT_GRID_END_LABEL_PARAMS, initShow: false, layerIndex: LAYER_INDEX_OF_LABEL,
  validator: p => validateObject(p, { padding, colorType: { toBeOption: 'ColorType' } }),
  setup: props => {
    const renderer = labelRenderer(props.context.gridHighlightState$, props.pluginParams$)
    const stop = annotationSetup(props, (root, frame, params) => {
      const sign = frame.reverse ? -1 : 1
      const labels: Label[] = []
      let gutter = 0
      let crossPadding = 0
      for (const panel of frame.panels) {
        const members = new Map<string, { id: string }[]>()
        const ends = new Map<string, typeof panel.points[number]>()
        for (const point of panel.points) {
          if (point.value < 0 || point.value > frame.height) continue
          const row = members.get(point.datum.series) ?? []
          row.push(point.datum)
          members.set(point.datum.series, row)
          const prev = ends.get(point.datum.series)
          if (!prev || point.datum.categoryIndex >= prev.datum.categoryIndex) ends.set(point.datum.series, point)
        }
        const group: Label[] = Array.from(ends.values(), point => {
          const pos = panel.project(point.category, point.value)
          return { key: point.datum.id, members: members.get(point.datum.series), x: pos.x + (frame.horizontal ? 0 : sign * params.padding),
            y: pos.y + (frame.horizontal ? sign * (params.padding + frame.fontSize / 2) : 0),
            anchor: frame.horizontal ? 'middle' : sign > 0 ? 'start' : 'end', text: point.datum.series,
            fill: getDatumColor({ datum: point.datum, colorType: params.colorType, theme: frame.theme }) }
        })
        const textWidth = group.reduce((w, l) => Math.max(w, measureTextWidth(l.text, frame.fontSize)), 0)
        crossPadding = Math.max(crossPadding, (frame.horizontal ? textWidth : frame.fontSize) / 2)
        gutter = Math.max(gutter, params.padding + (frame.horizontal ? frame.fontSize : textWidth))
        const axis = frame.horizontal ? 'x' : 'y'
        const a = panel.project(0, 0)[axis], b = panel.project(0, frame.height)[axis]
        const centers = spreadLabelCenters(group.map(l => l[axis]), Math.min(a, b), Math.max(a, b),
          (frame.horizontal ? textWidth : frame.fontSize) + 2)
        group.forEach((l, i) => { l[axis] = centers[i] })
        labels.push(...group)
      }
      const edge = frame.horizontal ? sign > 0 ? 'bottom' : 'top' : sign > 0 ? 'right' : 'left'
      const side = frame.horizontal ? Math.ceil(crossPadding) : 0
      const end = frame.horizontal ? 0 : Math.ceil(crossPadding)
      props.context.updateAxisRequiredPadding('EndLabel', { left: side, right: side, top: end, bottom: end, [edge]: Math.ceil(gutter + 2) })
      renderer.draw(root, labels, frame.fontSize)
    })
    return () => { stop(); renderer.stop(); props.context.updateAxisRequiredPadding('EndLabel', null) }
  }
})

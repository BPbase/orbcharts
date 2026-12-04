import { defineSVGLayer, validateObject } from '@orbcharts/core'
import { LAYER_INDEX_OF_AUX, LAYER_INDEX_OF_BG } from '../../../const/layerIndex'
import { renderReferenceAreas } from '../../../baseLayers/BaseReferenceArea'
import { renderReferenceLines, type ReferenceSegment } from '../../../baseLayers/BaseReferenceLine'
import { getColor } from '../../../utils/orbchartsUtils'
import { isLineDashArray, isReferenceValue, resolveReferenceValue } from '../../../utils/referenceValues'
import { DEFAULT_GRID_REFERENCE_AREA_PARAMS, DEFAULT_GRID_REFERENCE_LINE_PARAMS } from '../defaults'
import type { GridPlotExtendContext, GridPlotPluginParams, GridPlotReferenceAreaParams, GridPlotReferenceLineParams } from '../types'
import { annotationSetup, type AnnotationFrame, type AnnotationPanel } from './annotationFrame'

function segment(panel: AnnotationPanel, key: string, c1: number, v1: number, c2: number, v2: number): ReferenceSegment {
  const a = panel.project(c1, v1)
  const b = panel.project(c2, v2)
  return { key: panel.key + '/' + key, x1: a.x, y1: a.y, x2: b.x, y2: b.y }
}

function linesForPanel(panel: AnnotationPanel, frame: AnnotationFrame, p: GridPlotReferenceLineParams) {
  if (p.axis === 'category') {
    const c = frame.categoryAt(p.category)
    return c != null && c >= 0 && c <= frame.width ? [segment(panel, 'category', c, 0, c, frame.height)] : []
  }
  if (p.value === 'data') {
    const half = frame.categoryStep * 0.28
    return panel.points.filter(d => d.value >= 0 && d.value <= frame.height).map(d =>
      segment(panel, d.datum.id, Math.max(0, d.category - half), d.value, Math.min(frame.width, d.category + half), d.value))
  }
  const value = resolveReferenceValue(p.value, panel.points.map(d => d.datum.value!))
  if (value === undefined) return []
  const v = frame.valueAt(value)
  return v >= 0 && v <= frame.height ? [segment(panel, 'value', 0, v, frame.width, v)] : []
}

export const ReferenceLine = defineSVGLayer<GridPlotExtendContext, GridPlotPluginParams, GridPlotReferenceLineParams>({
  name: 'ReferenceLine', defaultParams: DEFAULT_GRID_REFERENCE_LINE_PARAMS, initShow: false, layerIndex: LAYER_INDEX_OF_AUX,
  validator: p => validateObject(p, {
    axis: { toBe: 'value | category', test: v => v === 'value' || v === 'category' },
    value: { toBe: 'number | statistic | data', test: v => v === 'data' || isReferenceValue(v) },
    category: { toBe: 'name | index', test: v => typeof v === 'string' || (Number.isInteger(v) && v >= 0) },
    label: { toBeTypes: ['string'] }, lineColorType: { toBeOption: 'ColorType' },
    lineDashArray: { toBe: 'none | dash lengths', test: isLineDashArray },
    lineWidth: { toBe: 'non-negative number', test: v => Number.isFinite(v) && v >= 0 }
  }),
  setup: props => annotationSetup(props, (root, frame, params) => {
    renderReferenceLines(root, frame.panels.flatMap(panel => linesForPanel(panel, frame, params)),
      { stroke: getColor(params.lineColorType, frame.theme), width: params.lineWidth, dash: params.lineDashArray,
        label: params.label, fontSize: frame.fontSize })
  })
})

export const ReferenceArea = defineSVGLayer<GridPlotExtendContext, GridPlotPluginParams, GridPlotReferenceAreaParams>({
  name: 'ReferenceArea', defaultParams: DEFAULT_GRID_REFERENCE_AREA_PARAMS, initShow: false, layerIndex: LAYER_INDEX_OF_BG,
  validator: p => validateObject(p, {
    from: { toBe: 'number | statistic', test: isReferenceValue }, to: { toBe: 'number | statistic', test: isReferenceValue },
    fillColorType: { toBeOption: 'ColorType' }, fillOpacity: { toBe: '0–1', test: v => Number.isFinite(v) && v >= 0 && v <= 1 }
  }),
  setup: props => annotationSetup(props, (root, frame, params) => {
    const regions = frame.panels.flatMap(panel => {
      const samples = panel.points.map(d => d.datum.value!)
      const a = resolveReferenceValue(params.from, samples)
      const b = resolveReferenceValue(params.to, samples)
      if (a === undefined || b === undefined) return []
      const from = Math.max(0, Math.min(frame.valueAt(a), frame.valueAt(b)))
      const to = Math.min(frame.height, Math.max(frame.valueAt(a), frame.valueAt(b)))
      return to > from ? [segment(panel, 'area', 0, from, frame.width, to)] : []
    })
    renderReferenceAreas(root, regions, getColor(params.fillColorType, frame.theme), params.fillOpacity)
  })
})

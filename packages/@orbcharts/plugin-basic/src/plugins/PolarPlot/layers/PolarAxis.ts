import { positionedAxisTitleRules, renderAxisTitle } from '../../../utils/axisTitle'
import * as d3 from 'd3'
import { combineLatest, debounceTime, Subject, takeUntil } from 'rxjs'
import { defineSVGLayer, getExplicitLayerParams, validateObject } from '@orbcharts/core'
import { LAYER_INDEX_OF_AUX } from '../../../const/layerIndex'
import { createNumberFormatter } from '../../../utils/format'
import { createClassName, getColor } from '../../../utils/orbchartsUtils'
import { DEFAULT_POLAR_AXIS_PARAMS } from '../defaults'
import {
  computeCategoryAngles,
  computePolarTicks,
  computeSpokeAngles,
  createRadialScale,
  polarToCartesian
} from '../polarLayout'
import type {
  PolarPlotExtendContext,
  PolarPlotPluginParams,
  PolarPlotPolarAxisParams
} from '../types'

const pluginName = 'PolarPlot'
const layerName = 'PolarAxis'

function estimateTextWidth (text: string, fontSizePx: number): number {
  let width = 0
  for (const ch of text) {
    // CJK 字元約為 1em，拉丁數字約為 0.62em
    width += ch.charCodeAt(0) > 0x2e80 ? fontSizePx : fontSizePx * 0.62
  }
  return width
}

export const PolarAxis = defineSVGLayer<
  PolarPlotExtendContext,
  PolarPlotPluginParams,
  PolarPlotPolarAxisParams
>({
  name: layerName,
  defaultParams: DEFAULT_POLAR_AXIS_PARAMS,
  layerIndex: LAYER_INDEX_OF_AUX,
  initShow: true,
  validator: (params) => {
    return validateObject(params, {
      gridShape: {
        toBe: '"auto" | "circle" | "polygon"',
        test: v => v === 'auto' || v === 'circle' || v === 'polygon'
      },
      ...positionedAxisTitleRules,
      gridLineVisible: { toBeTypes: ['boolean'] },
      spokeLineVisible: { toBeTypes: ['boolean'] },
      gridLineColorType: { toBeTypes: ['string'] },
      gridLineDashArray: { toBeTypes: ['string'] },
      ticks: {
        toBe: 'number | "auto"',
        test: v => v === 'auto' || (typeof v === 'number' && Number.isFinite(v) && v >= 2)
      },
      tickTextVisible: { toBeTypes: ['boolean'] },
      tickTextColorType: { toBeOption: 'ColorType' },
      tickVisible: { toBeTypes: ['boolean'] },
      tickFormat: { toBeTypes: ['string', 'object', 'Function'] },
      tickColorType: { toBeTypes: ['string'] },
      tickAngle: { toBeTypes: ['number'] },
      categoryLabelVisible: { toBeTypes: ['boolean'] },
      categoryLabelColorType: { toBeTypes: ['string'] },
      categoryLabelPadding: { toBeTypes: ['number'] }
    })
  },
  setup: ({ svgG, layerParams$, context }) => {
    const destroy$ = new Subject<void>()
    const rootG = d3.select(svgG)
      .append('g')
      .classed(createClassName(pluginName, layerName, 'group'), true)
      .style('pointer-events', 'none')
    const gridG = rootG.append('g').classed(createClassName(pluginName, layerName, 'grid'), true)
    const spokeG = rootG.append('g').classed(createClassName(pluginName, layerName, 'spokes'), true)
    const tickG = rootG.append('g').classed(createClassName(pluginName, layerName, 'ticks'), true)
    const labelG = rootG.append('g').classed(createClassName(pluginName, layerName, 'labels'), true)

    // The radial geometry waits for the first padding report. Measure labels
    // in the mounted SVG independently of the radius to avoid a feedback loop.
    const probe = rootG.append('g').attr('visibility', 'hidden')
    combineLatest({
      categoryLabels: context.categoryLabels$,
      fontSizePx: context.fontSizePx$,
      layerParams: layerParams$, layout: context.layout$, theme: context.theme$
    }).pipe(
      debounceTime(0),
      takeUntil(destroy$)
    ).subscribe(({ categoryLabels, fontSizePx, layerParams, layout, theme }) => {
      const maxLabelW = categoryLabels.reduce(
        (max, label) => Math.max(max, estimateTextWidth(label, fontSizePx)),
        0
      )
      const pad = Math.max(0, layerParams.categoryLabelPadding)
      const showLabels = layerParams.categoryLabelVisible && categoryLabels.length > 0
      let vPad = showLabels ? Math.ceil(pad + fontSizePx * 1.25) : 0
      let hPad = showLabels ? Math.ceil(pad + Math.min(maxLabelW, 96) * 0.72) : 0
      if (layerParams.title && showLabels) {
        const labels = probe.selectAll<SVGTextElement, string>('text').data(categoryLabels).join('text')
          .attr('font-size', Math.max(11, Math.round(fontSizePx * 0.92))).text(d => d)
        const box = probe.node()!.getBBox()
        vPad = Math.max(vPad, Math.ceil(pad + box.height))
        hPad = Math.max(hPad, Math.ceil(pad + box.width))
        labels.remove()
      }
      context.updateAxisRequiredPadding(layerName, renderAxisTitle(rootG.node()!, layerParams, theme, layout, {
        top: vPad,
        bottom: vPad,
        left: hPad,
        right: hPad
      }, 'top'), layout)
    })

    combineLatest({
      geometry: context.polarGeometry$,
      valueDomain: context.valueDomain$,
      categoryLabels: context.categoryLabels$,
      isRadarMode: context.isRadarMode$,
      isNormalizedStack: context.isNormalizedStack$,
      layerParams: layerParams$,
      theme: context.theme$,
      fontSizePx: context.fontSizePx$,
      locale: context.locale$
    }).pipe(
      debounceTime(0),
      takeUntil(destroy$)
    ).subscribe(({
      geometry,
      valueDomain,
      categoryLabels,
      isRadarMode,
      isNormalizedStack,
      layerParams,
      theme,
      fontSizePx,
      locale
    }) => {
      const { cx, cy, innerRadius, outerRadius, startAngle, endAngle } = geometry
      if (outerRadius <= 0) {
        gridG.selectAll('*').remove()
        spokeG.selectAll('*').remove()
        tickG.selectAll('*').remove()
        labelG.selectAll('*').remove()
        return
      }

      const categoryCount = categoryLabels.length
      const align: 'vertex' | 'sector' = isRadarMode ? 'vertex' : 'sector'
      const resolvedShape: 'circle' | 'polygon' =
        layerParams.gridShape === 'auto'
          ? (isRadarMode ? 'polygon' : 'circle')
          : layerParams.gridShape

      const tickCount = layerParams.ticks === 'auto' ? 5 : layerParams.ticks
      const ticks = computePolarTicks(valueDomain, tickCount)
      const rScale = createRadialScale(valueDomain, geometry)

      const gridColor = getColor(layerParams.gridLineColorType, theme)
      const explicit = getExplicitLayerParams(layerParams)
      const tickColor = getColor(explicit.tickTextColorType ?? explicit.tickColorType ?? layerParams.tickTextColorType, theme)
      const categoryColor = getColor(layerParams.categoryLabelColorType, theme)
      const bgColor = getColor('background', theme)
      const dashArray = layerParams.gridLineDashArray === 'none' ? null : layerParams.gridLineDashArray

      const effectiveFormat = layerParams.tickFormat === 'auto' && isNormalizedStack
        ? 'percent'
        : layerParams.tickFormat
      const formatTick = createNumberFormatter(effectiveFormat, locale)

      const span = endAngle - startAngle
      const isFullCircle = Math.abs(span) >= Math.PI * 2 - 1e-6

      // 1. 同心網格線（圓形 / 弧形 / 多邊形）
      gridG.selectAll('*').remove()
      if (layerParams.gridLineVisible) {
        const vertexAngles = computeCategoryAngles(categoryCount, startAngle, endAngle, 'vertex')

        ticks.forEach((tickVal, idx) => {
          const r = rScale(tickVal)
          if (r <= 0.5) return
          const isOuter = idx === ticks.length - 1
          const opacity = isOuter ? 0.7 : 0.4

          if (resolvedShape === 'polygon' && categoryCount >= 3) {
            const pts = vertexAngles.map(a => polarToCartesian(cx, cy, r, a))
            const pathD = pts
              .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`)
              .join(' ') + (isFullCircle ? ' Z' : '')
            gridG.append('path')
              .attr('d', pathD)
              .attr('fill', 'none')
              .attr('stroke', gridColor)
              .attr('stroke-width', 1)
              .attr('stroke-opacity', opacity)
              .attr('stroke-dasharray', dashArray)
          } else if (isFullCircle) {
            gridG.append('circle')
              .attr('cx', cx)
              .attr('cy', cy)
              .attr('r', r)
              .attr('fill', 'none')
              .attr('stroke', gridColor)
              .attr('stroke-width', 1)
              .attr('stroke-opacity', opacity)
              .attr('stroke-dasharray', dashArray)
          } else {
            const arcPath = d3.arc()({
              innerRadius: r,
              outerRadius: r,
              startAngle,
              endAngle
            }) ?? ''
            gridG.append('path')
              .attr('transform', `translate(${cx}, ${cy})`)
              .attr('d', arcPath)
              .attr('fill', 'none')
              .attr('stroke', gridColor)
              .attr('stroke-width', 1)
              .attr('stroke-opacity', opacity)
              .attr('stroke-dasharray', dashArray)
          }
        })
      }

      // 2. 放射軸線（Spokes）
      spokeG.selectAll('*').remove()
      if (layerParams.spokeLineVisible && categoryCount > 0) {
        const spokeAngles = computeSpokeAngles(categoryCount, startAngle, endAngle, align)
        const spokeStartR = isRadarMode ? 0 : innerRadius
        spokeAngles.forEach(angle => {
          const p0 = polarToCartesian(cx, cy, spokeStartR, angle)
          const p1 = polarToCartesian(cx, cy, outerRadius, angle)
          spokeG.append('line')
            .attr('x1', p0.x)
            .attr('y1', p0.y)
            .attr('x2', p1.x)
            .attr('y2', p1.y)
            .attr('stroke', gridColor)
            .attr('stroke-width', 1)
            .attr('stroke-opacity', 0.4)
        })
      }

      // 3. 徑向刻度數值標籤
      tickG.selectAll('*').remove()
      if (explicit.tickTextVisible ?? explicit.tickVisible ?? layerParams.tickTextVisible) {
        const tickFontSize = Math.max(10, Math.round(fontSizePx * 0.82))
        // Radar 頂點在軸線上，文字略偏右避開圓點；長條圖扇區留白在軸線上，置中對齊軸線
        const tickOffsetX = isRadarMode ? 6 : 0
        const tickAnchor = isRadarMode ? 'start' : 'middle'
        ticks.forEach((tickVal, idx) => {
          const r = rScale(tickVal)
          // 若內圓為 0 且該刻度為 0，省略避免壓在正中央交點
          if (idx === 0 && r < 2) return
          const pos = polarToCartesian(cx, cy, r, layerParams.tickAngle)
          tickG.append('text')
            .attr('x', pos.x + tickOffsetX)
            .attr('y', pos.y)
            .attr('fill', tickColor)
            .attr('font-size', `${tickFontSize}px`)
            .attr('text-anchor', tickAnchor)
            .attr('dominant-baseline', 'central')
            .style('paint-order', 'stroke')
            .style('stroke', bgColor)
            .style('stroke-width', '3px')
            .style('stroke-linejoin', 'round')
            .style('pointer-events', 'none')
            .text(formatTick(tickVal))
        })
      }

      // 4. 外圍類別標籤
      labelG.selectAll('*').remove()
      if (layerParams.categoryLabelVisible && categoryCount > 0) {
        const labelAngles = computeCategoryAngles(categoryCount, startAngle, endAngle, align)
        const labelR = outerRadius + Math.max(0, layerParams.categoryLabelPadding)
        const labelFontSize = Math.max(11, Math.round(fontSizePx * 0.92))

        categoryLabels.forEach((label, idx) => {
          const angle = labelAngles[idx]
          const pos = polarToCartesian(cx, cy, labelR, angle)
          const sinA = Math.sin(angle)
          const cosA = Math.cos(angle)

          const textAnchor = Math.abs(sinA) < 0.18
            ? 'middle'
            : (sinA > 0 ? 'start' : 'end')
          const dominantBaseline = cosA > 0.75
            ? 'auto'
            : (cosA < -0.75 ? 'hanging' : 'central')

          labelG.append('text')
            .attr('x', pos.x)
            .attr('y', pos.y)
            .attr('fill', categoryColor)
            .attr('font-size', `${labelFontSize}px`)
            .attr('text-anchor', textAnchor)
            .attr('dominant-baseline', dominantBaseline)
            .style('pointer-events', 'none')
            .text(label)
        })
      }
    })

    return () => {
      destroy$.next()
      context.updateAxisRequiredPadding(layerName, null)
      rootG.remove()
    }
  }
})

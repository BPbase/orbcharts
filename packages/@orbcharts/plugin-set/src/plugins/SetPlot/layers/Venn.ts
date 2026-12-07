import * as d3 from 'd3'
import {
  combineLatest,
  debounceTime,
  map,
  Subject,
  takeUntil
} from 'rxjs'
import { defineLayer, validateObject } from '@orbcharts/core'
import type { Theme } from '@orbcharts/core'
import type {
  SetPlotExtendContext,
  SetPlotPluginParams,
  SetPlotVennParams
} from '../types'
import { DEFAULT_SET_PLOT_VENN_PARAMS } from '../defaults'
import type { VennIntersectionDatum, VennSetCircleDatum } from '../vennLayout'
import { computeVennLayout, formatVennValue } from '../vennLayout'
import { getD3Ease, getDatumColor, getThemeColor } from '../../../utils/setUtils'
import { createVennCanvas } from './VennCanvas'

const pluginName = 'SetPlot'
const layerName = 'Venn'
const LAYER_INDEX_OF_GRAPHIC = 4

export const Venn = defineLayer<SetPlotExtendContext, SetPlotPluginParams, SetPlotVennParams>({
  name: layerName,
  defaultParams: DEFAULT_SET_PLOT_VENN_PARAMS,
  layerIndex: LAYER_INDEX_OF_GRAPHIC,
  initShow: true,
  validator: (params) => {
    return validateObject(params, {
      intersectionSeparator: {
        toBe: 'non-empty string',
        test: (v: any) => typeof v === 'string' && v.length > 0
      },
      fillOpacity: {
        toBe: 'number (0 ~ 1)',
        test: (v: any) => typeof v === 'number' && v >= 0 && v <= 1
      },
      strokeWidth: {
        toBe: 'number >= 0',
        test: (v: any) => typeof v === 'number' && v >= 0
      },
      strokeColorType: { toBeOption: 'ColorType' },
      intersectionHighlightStrokeWidth: {
        toBe: 'number >= 0',
        test: (v: any) => typeof v === 'number' && v >= 0
      },
      orientation: { toBeTypes: ['number'] },
      labelVisible: { toBeTypes: ['boolean'] },
      valueLabelVisible: { toBeTypes: ['boolean'] },
      labelColorType: { toBeOption: 'ColorType' }
    })
  },
  setup: {
    svg: ({ svgG, pluginParams$, layerParams$, context }) => {
      const destroy$ = new Subject<void>()

      const selection = d3.select(svgG)
      const circlesG = selection.selectAll<SVGGElement, null>('g.venn-circles').data([null]).join('g').classed('venn-circles', true)
      const intersectionsG = selection.selectAll<SVGGElement, null>('g.venn-intersections').data([null]).join('g').classed('venn-intersections', true)
      const labelsG = selection.selectAll<SVGGElement, null>('g.venn-labels').data([null]).join('g').classed('venn-labels', true)

      let currentCircles: VennSetCircleDatum[] = []
      let currentIntersections: VennIntersectionDatum[] = []
      let currentParams: SetPlotVennParams | null = null
      let currentTheme: Theme | null = null
      let highlightIds = new Set<string>()
      let unhighlightedOpacity = 0.25

      const applyHighlight = (duration: number) => {
        if (!currentParams || !currentTheme) return
        const hasHl = highlightIds.size > 0
        const activeSetNames = new Set<string>()
        const activeIntersectionIds = new Set<string>()

        if (hasHl) {
          for (const c of currentCircles) {
            if (highlightIds.has(c.id)) activeSetNames.add(c.setName)
          }
          for (const inter of currentIntersections) {
            if (highlightIds.has(inter.id)) {
              activeIntersectionIds.add(inter.id)
              for (const s of inter.sets) activeSetNames.add(s)
            }
          }
        }

        const circleEls = circlesG.selectAll<SVGCircleElement, VennSetCircleDatum>('circle.venn-circle')
        const interEls = intersectionsG.selectAll<SVGPathElement, VennIntersectionDatum>('path.venn-intersection')
        const circleLabels = labelsG.selectAll<SVGGElement, VennSetCircleDatum>('g.venn-set-label')
        const interLabels = labelsG.selectAll<SVGTextElement, VennIntersectionDatum>('text.venn-intersection-label')

        circleEls.interrupt('highlight')
        interEls.interrupt('highlight')
        circleLabels.interrupt('highlight')
        interLabels.interrupt('highlight')

        const baseFillOpacity = currentParams.fillOpacity
        const hlColor = getThemeColor('primary', currentTheme)

        if (!hasHl) {
          if (duration) {
            circleEls.transition('highlight').duration(duration)
              .attr('fill-opacity', baseFillOpacity)
              .attr('stroke-opacity', 1)
            interEls.transition('highlight').duration(duration)
              .attr('fill-opacity', 0)
              .attr('stroke-opacity', 0)
            circleLabels.transition('highlight').duration(duration).style('opacity', 1)
            interLabels.transition('highlight').duration(duration).style('opacity', 0.9)
          } else {
            circleEls.attr('fill-opacity', baseFillOpacity).attr('stroke-opacity', 1)
            interEls.attr('fill-opacity', 0).attr('stroke-opacity', 0)
            circleLabels.style('opacity', 1)
            interLabels.style('opacity', 0.9)
          }
          return
        }

        const circleElsMotion = duration ? circleEls.transition('highlight').duration(duration) : circleEls
        circleElsMotion
          .attr('fill-opacity', d => {
            if (!activeSetNames.has(d.setName)) return baseFillOpacity * unhighlightedOpacity
            return highlightIds.has(d.id) ? Math.min(0.85, baseFillOpacity + 0.15) : baseFillOpacity
          })
        circleElsMotion.attr('stroke-opacity', d => activeSetNames.has(d.setName) ? 1 : unhighlightedOpacity)

        const interElsMotion = duration ? interEls.transition('highlight').duration(duration) : interEls
        interEls
          .attr('fill', hlColor)
          .attr('stroke', hlColor)
          .attr('stroke-width', currentParams.intersectionHighlightStrokeWidth)
        interElsMotion.attr('fill-opacity', d => activeIntersectionIds.has(d.id) ? 0.2 : 0)
        interElsMotion.attr('stroke-opacity', d => activeIntersectionIds.has(d.id) ? 0.9 : 0)

        const circleLabelsMotion = duration ? circleLabels.transition('highlight').duration(duration) : circleLabels
        circleLabelsMotion.style('opacity', d => activeSetNames.has(d.setName) ? 1 : unhighlightedOpacity)
        const interLabelsMotion = duration ? interLabels.transition('highlight').duration(duration) : interLabels
        interLabelsMotion.style('opacity', d =>
          activeIntersectionIds.has(d.id) || d.sets.every(s => activeSetNames.has(s)) ? 0.9 : unhighlightedOpacity
        )
      }

      context.layout$
        .pipe(takeUntil(destroy$))
        .subscribe(layout => {
          selection.attr('transform', `translate(${layout.left}, ${layout.top})`)
        })

      const styles$ = pluginParams$.pipe(map(p => p.styles))

      combineLatest({
        layout: context.layout$,
        visibleComputedData: context.visibleComputedData$,
        layerParams: layerParams$,
        styles: styles$,
        theme: context.theme$,
        fontSizePx: context.fontSizePx$
      }).pipe(
        takeUntil(destroy$),
        debounceTime(0)
      ).subscribe(data => {
        currentParams = data.layerParams
        currentTheme = data.theme

        const venn = computeVennLayout({
          layout: data.layout,
          visibleComputedData: data.visibleComputedData,
          layerParams: data.layerParams
        })
        currentCircles = venn.circles
        currentIntersections = venn.intersections

        const duration = data.styles.transitionDuration
        const ease = getD3Ease(data.styles.transitionEase)

        // 1. 單一集合圓形
        const circleEls = circlesG
          .selectAll<SVGCircleElement, VennSetCircleDatum>('circle.venn-circle')
          .data(venn.circles, d => d.setName)
          .join(
            enter => {
              const el = enter
                .append('circle')
                .classed('venn-circle', true)
                .style('cursor', 'pointer')
                .attr('cx', d => d.cx)
                .attr('cy', d => d.cy)
                .attr('r', duration > 0 ? 0 : d => d.r)
                .attr('fill-opacity', data.layerParams.fillOpacity)
              if (duration > 0) {
                el.transition().duration(duration).ease(ease).attr('r', d => d.r)
              }
              return el
            },
            update => update,
            exit => exit.remove()
          )
          .attr('fill', d => d.datum.color)
          .attr('stroke', d => getDatumColor({
            colorType: data.layerParams.strokeColorType,
            datumColor: d.datum.color,
            theme: data.theme
          }))
          .attr('stroke-width', data.layerParams.strokeWidth)

        if (duration > 0) {
          circleEls
            .transition()
            .duration(duration)
            .ease(ease)
            .attr('cx', d => d.cx)
            .attr('cy', d => d.cy)
            .attr('r', d => d.r)
        } else {
          circleEls
            .attr('cx', d => d.cx)
            .attr('cy', d => d.cy)
            .attr('r', d => d.r)
        }

        circleEls
          .on('mouseover', (event: MouseEvent, d) => {
            context.eventTrigger$.next({ eventName: 'mouseover', pluginName, layerName, target: d.datum, event })
          })
          .on('mousemove', (event: MouseEvent, d) => {
            context.eventTrigger$.next({ eventName: 'mousemove', pluginName, layerName, target: d.datum, event })
          })
          .on('mouseout', (event: MouseEvent, d) => {
            context.eventTrigger$.next({ eventName: 'mouseout', pluginName, layerName, target: d.datum, event })
          })
          .on('click', (event: MouseEvent, d) => {
            context.eventTrigger$.next({ eventName: 'click', pluginName, layerName, target: d.datum, event })
          })

        // 2. 交集互動命中與高亮外框區域（位於圓形上方，高階交集在上）
        const interEls = intersectionsG
          .selectAll<SVGPathElement, VennIntersectionDatum>('path.venn-intersection')
          .data(venn.intersections, d => d.setKey)
          .join(
            enter => enter
              .append('path')
              .classed('venn-intersection', true)
              .style('cursor', 'pointer')
              .attr('fill', 'transparent')
              .attr('fill-opacity', 0)
              .attr('stroke-opacity', 0),
            update => update,
            exit => exit.remove()
          )
          .attr('d', d => d.path)

        interEls
          .on('mouseover', (event: MouseEvent, d) => {
            context.eventTrigger$.next({ eventName: 'mouseover', pluginName, layerName, target: d.datum, event })
          })
          .on('mousemove', (event: MouseEvent, d) => {
            context.eventTrigger$.next({ eventName: 'mousemove', pluginName, layerName, target: d.datum, event })
          })
          .on('mouseout', (event: MouseEvent, d) => {
            context.eventTrigger$.next({ eventName: 'mouseout', pluginName, layerName, target: d.datum, event })
          })
          .on('click', (event: MouseEvent, d) => {
            context.eventTrigger$.next({ eventName: 'click', pluginName, layerName, target: d.datum, event })
          })

        // 3. 標籤
        const textColor = getThemeColor(data.layerParams.labelColorType, data.theme)
        const valueFontSize = Math.max(10, Math.round(data.fontSizePx * 0.85))
        const showSetGroup = data.layerParams.labelVisible || data.layerParams.valueLabelVisible

        const setLabelGroups = labelsG
          .selectAll<SVGGElement, VennSetCircleDatum>('g.venn-set-label')
          .data(showSetGroup ? venn.circles : [], d => d.setName)
          .join(
            enter => enter
              .append('g')
              .classed('venn-set-label', true)
              .style('pointer-events', 'none'),
            update => update,
            exit => exit.remove()
          )
          .attr('transform', d => `translate(${d.labelX}, ${d.labelY})`)

        setLabelGroups.each(function (d) {
          const g = d3.select(this)
          const fill = data.layerParams.labelColorType === 'data' ? d.datum.color : textColor
          const lines: { text: string, y: number, fontSize: number, weight: string, opacity: number }[] = []
          if (data.layerParams.labelVisible && data.layerParams.valueLabelVisible) {
            lines.push({ text: d.setName, y: -data.fontSizePx * 0.55, fontSize: data.fontSizePx, weight: '600', opacity: 1 })
            lines.push({ text: formatVennValue(d.size), y: data.fontSizePx * 0.55, fontSize: valueFontSize, weight: 'normal', opacity: 0.85 })
          } else if (data.layerParams.labelVisible) {
            lines.push({ text: d.setName, y: 0, fontSize: data.fontSizePx, weight: '600', opacity: 1 })
          } else if (data.layerParams.valueLabelVisible) {
            lines.push({ text: formatVennValue(d.size), y: 0, fontSize: valueFontSize, weight: 'normal', opacity: 1 })
          }

          g.selectAll<SVGTextElement, typeof lines[number]>('text')
            .data(lines)
            .join('text')
            .attr('text-anchor', 'middle')
            .attr('dominant-baseline', 'middle')
            .attr('x', 0)
            .attr('y', l => l.y)
            .attr('font-size', l => l.fontSize)
            .attr('font-weight', l => l.weight)
            .attr('fill', fill)
            .attr('fill-opacity', l => l.opacity)
            .text(l => l.text)
        })

        labelsG
          .selectAll<SVGTextElement, VennIntersectionDatum>('text.venn-intersection-label')
          .data(data.layerParams.valueLabelVisible ? venn.intersections : [], d => d.setKey)
          .join(
            enter => enter
              .append('text')
              .classed('venn-intersection-label', true)
              .style('pointer-events', 'none')
              .attr('text-anchor', 'middle')
              .attr('dominant-baseline', 'middle'),
            update => update,
            exit => exit.remove()
          )
          .attr('x', d => d.labelX)
          .attr('y', d => d.labelY)
          .attr('font-size', valueFontSize)
          .attr('fill', textColor)
          .text(d => formatVennValue(d.size))

        applyHighlight(0)
      })

      combineLatest({
        highlight: context.seriesHighlight$.pipe(map(list => list.map(d => d.id))),
        styles: styles$
      }).pipe(
        takeUntil(destroy$),
        debounceTime(0)
      ).subscribe(data => {
        const hadHl = highlightIds.size > 0
        highlightIds = new Set(data.highlight)
        unhighlightedOpacity = data.styles.unhighlightedOpacity
        applyHighlight(highlightIds.size ? data.styles.highlightEnterDuration : hadHl ? data.styles.highlightLeaveDuration : 0)
      })

      return () => {
        destroy$.next()
        destroy$.complete()
      }
    },
    canvas: ({ canvas, pluginParams$, layerParams$, context }) => {
      return createVennCanvas({
        canvas,
        pluginName,
        layerName,
        size$: context.size$,
        layout$: context.layout$,
        visibleComputedData$: context.visibleComputedData$,
        layerParams$,
        styles$: pluginParams$.pipe(map(p => p.styles)),
        theme$: context.theme$,
        fontSizePx$: context.fontSizePx$,
        seriesHighlight$: context.seriesHighlight$,
        eventTrigger$: context.eventTrigger$
      })
    }
  }
})

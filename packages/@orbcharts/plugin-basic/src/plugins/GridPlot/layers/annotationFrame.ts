import { select } from 'd3'
import { combineLatest, debounceTime, Subject, takeUntil } from 'rxjs'
import type { LayerSetupProps, Theme } from '@orbcharts/core'
import { calcBarWidth, makeBarScale } from '../../../baseLayers/BaseBar'
import { getVisibleSeriesLabels } from '../../../utils/barLayout'
import { createValueToAxisScale } from '../../../utils/d3Scale'
import type { ComputedLayoutDatumGrid, GridPlotExtendContext, GridPlotPluginParams } from '../types'

interface AnnotationPoint {
  datum: ComputedLayoutDatumGrid
  category: number
  value: number
  barOffset: number
}
export interface AnnotationPanel {
  key: number
  points: AnnotationPoint[]
  project: (category: number, value: number) => DOMPoint
}
export interface AnnotationFrame {
  panels: AnnotationPanel[]
  width: number
  height: number
  categoryAt: (category: number | string) => number | undefined
  categoryStep: number
  horizontal: boolean
  reverse: boolean
  direction: GridPlotPluginParams['direction']
  valueAt: (value: number) => number
  theme: Theme
  locale: string
  fontSize: number
}

type Setup<P extends object> = LayerSetupProps<'svg', GridPlotExtendContext, GridPlotPluginParams, P>

// 註記與 Bar、Line 共用相同的容器、軸與圖形變形；文字直接定位在螢幕座標，維持原字級與方向。
export function annotationSetup<P extends object>(props: Setup<P>,
  draw: (root: SVGGElement, frame: AnnotationFrame, params: P) => void) {
  const { context } = props
  const root = select(props.svgG).append('g').attr('pointer-events', 'none').node()!
  const destroy$ = new Subject<void>()
  combineLatest({
    all: context.computedAxesData$, visible: context.visibleComputedAxesData$, domain: context.categoryScaleDomainValue$,
    limits: context.filteredMinMaxValue$, layout: context.layout$, axes: context.gridAxesTransform$, graphic: context.gridGraphicTransform$,
    size: context.gridAxesSize$, containers: context.gridContainerPosition$, bar: context.activeBarParams$, series: context.seriesLabels$,
    plugin: props.pluginParams$, params: props.layerParams$, theme: context.theme$, locale: context.locale$, fontSize: context.fontSizePx$
  }).pipe(debounceTime(0), takeUntil(destroy$)).subscribe(state => {
    const { all, visible, domain, limits, layout, axes, graphic, size, containers, bar, series, plugin, params, theme, locale, fontSize } = state
    const count = all[0]?.length ?? 0
    let offset = (_series: string) => 0
    if (bar && !plugin.separateSeries && visible.length > 1) {
      const width = typeof bar.barWidth === 'number' && bar.barWidth > 0 ? bar.barWidth : calcBarWidth({
        axisWidth: size.width, groupAmount: count, barAmountOfGroup: visible.length,
        barPadding: bar.barPadding, barGroupPadding: bar.barGroupPadding
      })
      const scale = makeBarScale(width, getVisibleSeriesLabels(series, visible), bar)
      offset = name => (scale(name) ?? 0) * graphic.scale[0]
    }
    const panels = new Map<number, AnnotationPanel>()
    // 資料圖層依可見系列的順序配置容器，整個系列被篩掉時要使用同一索引。
    for (const [index, rows] of visible.entries()) {
      const container = containers[index]
      if (!container) continue
      let panel = panels.get(container.slotIndex)
      if (!panel) {
        const transform = new DOMMatrix().translate(layout.left + container.translate[0], layout.top + container.translate[1])
          .scale(...container.scale).multiply(new DOMMatrix(axes.value))
        panel = { key: container.slotIndex, points: [], project: (x, y) => transform.transformPoint({ x, y }) }
        panels.set(container.slotIndex, panel)
      }
      for (const datum of rows) {
        if (datum.categoryIndex < domain[0] || datum.categoryIndex > domain[1] || datum.value == null || !Number.isFinite(datum.value)) continue
        panel.points.push({ datum, category: graphic.translate[0] + datum.axisX * graphic.scale[0],
          value: graphic.translate[1] + datum.axisY * graphic.scale[1], barOffset: offset(datum.series) })
      }
    }
    const valueAt = createValueToAxisScale({ minValue: limits[0], maxValue: limits[1] === 0 && limits[0] === 0 ? 1 : limits[1],
      axisWidth: size.height, scaleDomain: plugin.valueScale.scaleDomain, scaleRange: plugin.valueScale.scaleRange })
    draw(root, { panels: Array.from(panels.values()), width: size.width, height: size.height, valueAt,
      categoryAt: category => {
        const datum = all[0]?.find(d => typeof category === 'number' ? d.categoryIndex === category : d.category === category)
        return datum ? graphic.translate[0] + graphic.scale[0] * datum.axisX : undefined
      },
      categoryStep: size.width / (domain[1] - domain[0] || 1), horizontal: plugin.direction === 'left-right' || plugin.direction === 'right-left',
      reverse: plugin.categoryScale.reverse, direction: plugin.direction, theme, locale, fontSize }, params)
  })
  return () => {
    destroy$.next()
    root.remove()
  }
}

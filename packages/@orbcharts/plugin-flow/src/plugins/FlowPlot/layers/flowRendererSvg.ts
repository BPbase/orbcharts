import { dimOpacity } from '../../../../../../shared/highlight'
import { DEFAULT_FLOW_PLOT_PLUGIN_PARAMS } from '../defaults'
import { flowHighlight } from '../flowHighlight'
import * as d3 from 'd3'
import {
  combineLatest,
  debounceTime,
  map,
  Subject,
  takeUntil
} from 'rxjs'
import type { Observable } from 'rxjs'
import type { EventData, Theme } from '@orbcharts/core'
import type {
  ComputedDatumGraphEdge,
  ComputedDatumGraphNode,
  ComputedGraphData,
  GraphicStyles,
  Layout
} from '../types'
import type { FlowLayerParams, FlowLinkDatum, FlowNodeDatum } from '../flowLayout'
import {
  computeFlowLabelPosition,
  computeFlowLayout,
  createFlowLinkEventTarget
} from '../flowLayout'
import {
  createUniId,
  getD3Ease,
  getDatumColor,
  getThemeColor
} from '../../../utils/flowUtils'

export interface FlowSvgRendererContext {
  svgG: SVGGElement
  pluginName: string
  layerName: string
  layout$: Observable<Layout>
  visibleComputedData$: Observable<ComputedGraphData>
  layerParams$: Observable<FlowLayerParams>
  styles$: Observable<GraphicStyles>
  theme$: Observable<Theme>
  fontSizePx$: Observable<number>
  graphHighlightNodes$: Observable<ComputedDatumGraphNode[]>
  graphHighlightEdges$: Observable<ComputedDatumGraphEdge[]>
  eventTrigger$: Subject<EventData>
}

export function createFlowSvg ({
  svgG,
  pluginName,
  layerName,
  layout$,
  visibleComputedData$,
  layerParams$,
  styles$,
  theme$,
  fontSizePx$,
  graphHighlightNodes$,
  graphHighlightEdges$,
  eventTrigger$
}: FlowSvgRendererContext) {
  const destroy$ = new Subject<void>()

  const selection = d3.select(svgG)
  const defs = selection.selectAll<SVGDefsElement, null>('defs').data([null]).join('defs')
  const linksG = selection.selectAll<SVGGElement, null>('g.flow-links').data([null]).join('g').classed('flow-links', true)
  const hitsG = selection.selectAll<SVGGElement, null>('g.flow-link-hits').data([null]).join('g').classed('flow-link-hits', true)
  const nodesG = selection.selectAll<SVGGElement, null>('g.flow-nodes').data([null]).join('g').classed('flow-nodes', true)
  const labelsG = selection.selectAll<SVGGElement, null>('g.flow-labels').data([null]).join('g').classed('flow-labels', true)

  const gradientPrefix = createUniId(`${pluginName}-${layerName}-grad`)

  let currentLinks: FlowLinkDatum[] = []
  let currentNodes: FlowNodeDatum[] = []
  let currentParams: FlowLayerParams | null = null
  let highlightNodeIds = new Set<string>()
  let highlightEdgeIds = new Set<string>()
  let unhighlightedOpacity = DEFAULT_FLOW_PLOT_PLUGIN_PARAMS.styles.unhighlightedOpacity

  const applyHighlight = (duration: number) => {
    if (!currentParams) return
    const { hasHl, activeNodeIds, activeLinkIds } = flowHighlight(currentNodes, currentLinks, highlightNodeIds, highlightEdgeIds)

    // Match Canvas paint order while keeping the hit paths in layout order.
    const ordered = hasHl
      ? [...currentLinks.filter(d => !activeLinkIds.has(d.id)), ...currentLinks.filter(d => activeLinkIds.has(d.id))]
      : currentLinks
    const linkPaths = linksG.selectAll<SVGPathElement, FlowLinkDatum>('path.flow-link')
      .data(ordered, d => d.id).order()
    const nodeRects = nodesG.selectAll<SVGRectElement, FlowNodeDatum>('rect.flow-node')
    const labelTexts = labelsG.selectAll<SVGTextElement, FlowNodeDatum>('text.flow-label')

    linkPaths.interrupt('highlight')
    nodeRects.interrupt('highlight')
    labelTexts.interrupt('highlight')

    const baseLinkOpacity = currentParams.linkOpacity
    const hlLinkOpacity = currentParams.linkHighlightOpacity

    if (!hasHl) {
      if (duration) {
        linkPaths.transition('highlight').duration(duration).attr('stroke-opacity', baseLinkOpacity)
        nodeRects.transition('highlight').duration(duration).attr('fill-opacity', 1)
        labelTexts.transition('highlight').duration(duration).attr('fill-opacity', 1)
      } else {
        linkPaths.attr('stroke-opacity', baseLinkOpacity)
        nodeRects.attr('fill-opacity', 1)
        labelTexts.attr('fill-opacity', 1)
      }
      return
    }

    const linkPathsMotion = duration ? linkPaths.transition('highlight').duration(duration) : linkPaths
    linkPathsMotion
      .attr('stroke-opacity', d => activeLinkIds.has(d.id) ? hlLinkOpacity : dimOpacity(baseLinkOpacity, unhighlightedOpacity))
    const nodeRectsMotion = duration ? nodeRects.transition('highlight').duration(duration) : nodeRects
    nodeRectsMotion.attr('fill-opacity', d => activeNodeIds.has(d.id) ? 1 : unhighlightedOpacity)
    const labelTextsMotion = duration ? labelTexts.transition('highlight').duration(duration) : labelTexts
    labelTextsMotion.attr('fill-opacity', d => activeNodeIds.has(d.id) ? 1 : unhighlightedOpacity)
  }

  layout$
    .pipe(takeUntil(destroy$))
    .subscribe(layout => {
      selection.attr('transform', `translate(${layout.left}, ${layout.top})`)
    })

  combineLatest({
    layout: layout$,
    visibleComputedData: visibleComputedData$,
    layerParams: layerParams$,
    styles: styles$,
    theme: theme$,
    fontSizePx: fontSizePx$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0)
  ).subscribe(data => {
    currentParams = data.layerParams
    const flow = computeFlowLayout({
      layout: data.layout,
      visibleComputedData: data.visibleComputedData,
      layerParams: data.layerParams
    })
    currentNodes = flow.nodes
    currentLinks = flow.links

    const duration = data.styles.transitionDuration
    const ease = getD3Ease(data.styles.transitionEase)

    // 1. 漸層定義（linkColorMode === 'gradient' 時建立）
    const gradData = data.layerParams.linkColorMode === 'gradient' ? flow.links : []
    const grads = defs
      .selectAll<SVGLinearGradientElement, FlowLinkDatum>('linearGradient')
      .data(gradData, d => d.id)
      .join('linearGradient')
      .attr('id', (d, i) => `${gradientPrefix}-${i}`)
      .attr('gradientUnits', 'userSpaceOnUse')
      .attr('x1', d => d.sourceNode.x1)
      .attr('x2', d => d.targetNode.x0)
      .attr('y1', d => d.y0)
      .attr('y2', d => d.y1)

    grads.each(function (d) {
      const sourceColor = getDatumColor({ colorType: data.layerParams.nodeColorType, datumColor: d.sourceNode.datum.color, theme: data.theme })
      const targetColor = getDatumColor({ colorType: data.layerParams.nodeColorType, datumColor: d.targetNode.datum.color, theme: data.theme })
      d3.select(this)
        .selectAll<SVGStopElement, { offset: string, color: string }>('stop')
        .data([
          { offset: '0%', color: sourceColor },
          { offset: '100%', color: targetColor }
        ])
        .join('stop')
        .attr('offset', s => s.offset)
        .attr('stop-color', s => s.color)
    })

    const linkStroke = (d: FlowLinkDatum, i: number): string => {
      if (data.layerParams.linkColorMode === 'gradient') {
        return `url(#${gradientPrefix}-${i})`
      }
      if (data.layerParams.linkColorMode === 'target') {
        return getDatumColor({ colorType: data.layerParams.nodeColorType, datumColor: d.targetNode.datum.color, theme: data.theme })
      }
      if (data.layerParams.linkColorMode === 'data') {
        return d.edgeDatum.color
      }
      return getDatumColor({ colorType: data.layerParams.nodeColorType, datumColor: d.sourceNode.datum.color, theme: data.theme })
    }

    // 2. 流量帶（links）
    linksG
      .selectAll<SVGPathElement, FlowLinkDatum>('path.flow-link')
      .data(flow.links, d => d.id)
      .join(
        enter => {
          const el = enter
            .append('path')
            .classed('flow-link', true)
            .attr('fill', 'none')
            .attr('pointer-events', 'none')
            .attr('d', d => d.path)
            .attr('stroke-width', d => d.width)
            .attr('opacity', duration > 0 ? 0 : 1)
          if (duration > 0) {
            el.transition('enter').duration(duration).ease(ease).attr('opacity', 1)
          }
          return el
        },
        update => update,
        exit => exit.remove()
      )
      .attr('stroke', (d, i) => linkStroke(d, i))

    // Reordering a hovered SVG path can lose its mouseout. Keep hit testing
    // independent from paint order, including while a band is raised.
    const hits = hitsG.selectAll<SVGPathElement, FlowLinkDatum>('path')
      .data(flow.links, d => d.id)
      .join(enter => enter.append('path')
        .attr('fill', 'none')
        .attr('stroke', 'transparent')
        .style('cursor', 'pointer')
        .attr('d', d => d.path)
        .attr('stroke-width', d => Math.max(4, d.width)))

    for (const group of [linksG, hitsG]) {
      const paths = group.selectAll<SVGPathElement, FlowLinkDatum>('path')
      const geometry = duration > 0 ? paths.transition().duration(duration).ease(ease) : paths
      geometry.attr('d', d => d.path)
      geometry.attr('stroke-width', d => group === hitsG ? Math.max(4, d.width) : d.width)
    }

    hits
      .on('mouseover', (event: MouseEvent, d) => {
        eventTrigger$.next({ eventName: 'mouseover', pluginName, layerName, target: createFlowLinkEventTarget(d), event })
      })
      .on('mousemove', (event: MouseEvent, d) => {
        eventTrigger$.next({ eventName: 'mousemove', pluginName, layerName, target: createFlowLinkEventTarget(d), event })
      })
      .on('mouseout', (event: MouseEvent, d) => {
        eventTrigger$.next({ eventName: 'mouseout', pluginName, layerName, target: createFlowLinkEventTarget(d), event })
      })
      .on('click', (event: MouseEvent, d) => {
        eventTrigger$.next({ eventName: 'click', pluginName, layerName, target: createFlowLinkEventTarget(d), event })
      })

    // 3. 節點矩形（nodes）
    const nodeRects = nodesG
      .selectAll<SVGRectElement, FlowNodeDatum>('rect.flow-node')
      .data(flow.nodes, d => d.id)
      .join(
        enter => {
          const el = enter
            .append('rect')
            .classed('flow-node', true)
            .style('cursor', 'pointer')
            .attr('x', d => d.x0)
            .attr('y', d => d.y0)
            .attr('width', d => Math.max(1, d.x1 - d.x0))
            .attr('height', d => Math.max(1, d.y1 - d.y0))
            .attr('rx', data.layerParams.nodeBorderRadius)
            .attr('ry', data.layerParams.nodeBorderRadius)
            .attr('opacity', duration > 0 ? 0 : 1)
          if (duration > 0) {
            el.transition('enter').duration(duration).ease(ease).attr('opacity', 1)
          }
          return el
        },
        update => update,
        exit => exit.remove()
      )
      .attr('fill', d => getDatumColor({ colorType: data.layerParams.nodeColorType, datumColor: d.datum.color, theme: data.theme }))
      .attr('rx', data.layerParams.nodeBorderRadius)
      .attr('ry', data.layerParams.nodeBorderRadius)

    if (duration > 0) {
      nodeRects
        .transition()
        .duration(duration)
        .ease(ease)
        .attr('x', d => d.x0)
        .attr('y', d => d.y0)
        .attr('width', d => Math.max(1, d.x1 - d.x0))
        .attr('height', d => Math.max(1, d.y1 - d.y0))
    } else {
      nodeRects
        .attr('x', d => d.x0)
        .attr('y', d => d.y0)
        .attr('width', d => Math.max(1, d.x1 - d.x0))
        .attr('height', d => Math.max(1, d.y1 - d.y0))
    }

    nodeRects
      .on('mouseover', (event: MouseEvent, d) => {
        eventTrigger$.next({ eventName: 'mouseover', pluginName, layerName, target: d.datum, event })
      })
      .on('mousemove', (event: MouseEvent, d) => {
        eventTrigger$.next({ eventName: 'mousemove', pluginName, layerName, target: d.datum, event })
      })
      .on('mouseout', (event: MouseEvent, d) => {
        eventTrigger$.next({ eventName: 'mouseout', pluginName, layerName, target: d.datum, event })
      })
      .on('click', (event: MouseEvent, d) => {
        eventTrigger$.next({ eventName: 'click', pluginName, layerName, target: d.datum, event })
      })

    // 4. 節點標籤（labels）
    const labelData = data.layerParams.labelVisible ? flow.nodes : []
    const labelColor = getThemeColor(data.layerParams.labelColorType, data.theme)
    const labelTexts = labelsG
      .selectAll<SVGTextElement, FlowNodeDatum>('text.flow-label')
      .data(labelData, d => d.id)
      .join(
        enter => enter
          .append('text')
          .classed('flow-label', true)
          .style('pointer-events', 'none')
          .attr('dominant-baseline', 'middle'),
        update => update,
        exit => exit.remove()
      )
      .attr('font-size', data.fontSizePx)
      .attr('fill', d => data.layerParams.labelColorType === 'data' ? d.datum.color : labelColor)
      .text(d => d.datum.name)

    labelTexts.each(function (d) {
      const pos = computeFlowLabelPosition(d, data.layout.width, data.layerParams.labelOffset, data.layerParams.labelPosition)
      d3.select(this)
        .attr('x', pos.x)
        .attr('y', pos.y)
        .attr('text-anchor', pos.anchor)
    })

    applyHighlight(0)
  })

  combineLatest({
    highlightNodes: graphHighlightNodes$.pipe(map(list => list.map(d => d.id))),
    highlightEdges: graphHighlightEdges$.pipe(map(list => list.map(d => d.id))),
    styles: styles$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0)
  ).subscribe(data => {
    const hadHl = highlightNodeIds.size > 0 || highlightEdgeIds.size > 0
    highlightNodeIds = new Set(data.highlightNodes)
    highlightEdgeIds = new Set(data.highlightEdges)
    unhighlightedOpacity = data.styles.unhighlightedOpacity
    const nowHl = highlightNodeIds.size > 0 || highlightEdgeIds.size > 0
    applyHighlight(nowHl ? data.styles.highlightEnterDuration : hadHl ? data.styles.highlightLeaveDuration : 0)
  })

  return () => {
    destroy$.next()
    destroy$.complete()
  }
}

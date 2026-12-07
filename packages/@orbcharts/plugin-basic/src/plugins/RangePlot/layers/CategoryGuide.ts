import * as d3 from 'd3'
import {
  debounceTime,
  combineLatest,
  switchMap,
  map,
  takeUntil,
  distinctUntilChanged,
  shareReplay,
  Subject,
  Observable
} from 'rxjs'
import type { RangePlotCategoryGuideParams, RangePlotPluginParams } from '../types'
import { DEFAULT_RANGE_PLOT_CATEGORY_AUX_PARAMS } from '../defaults'
import { LAYER_INDEX_OF_AUX } from '../../../const/layerIndex'
import { defineSVGLayer } from '@orbcharts/core'
import type { RangePlotExtendContext } from '../types'
import { validateObject } from '@orbcharts/core'
import { createClassName, getColor } from '../../../utils/orbchartsUtils'
import { gridSelectionsObservable } from '../../../utils/gridObservables'
import { parseTickFormatValue } from '../../../utils/d3Utils'
import { measureTextWidth } from '../../../utils/commonUtils'
import { renderTspansOnAxis } from '../../../utils/d3Graphics'
import type { Theme } from '@orbcharts/core'
import { d3EventObservable } from '../../../utils/observables'
import { renderAxisAlignedLabel, formatCategoryLabel } from '../../../baseLayers/BaseCategoryGuide'

interface LineDatum {
  id: string
  x1: number
  x2: number
  y1: number
  y2: number
}

interface LabelDatum {
  id: string
  text: string
  textArr: string[]
  textWidth: number
  textHeight: number
  x: number
  y: number
}

import { categoryGuideLinkObservables, isCategoryGuideLabelVisible, rootPointerMoveObservable } from '../../../utils/categoryLink'
const pluginName = 'RangePlot'
const layerName = 'CategoryGuide'

const labelClassName = createClassName(pluginName, layerName, 'label-box')

const rectPaddingWidth = 6
const rectPaddingHeight = 3

function createLineData ({ categoryLabel, axisX, axisHeight, layerParams }: {
  categoryLabel: string
  axisX: number
  axisHeight: number
  layerParams: RangePlotCategoryGuideParams
}): LineDatum[] {
  return layerParams.lineVisible && categoryLabel
    ? [{
      id: categoryLabel,
      x1: axisX,
      x2: axisX,
      y1: 0,
      y2: axisHeight
    }]
    : []
}

function createLabelData ({ categoryLabel, categoryTime, axisX, layerParams, textSizePx, rows, locale }: {
  categoryLabel: string
  categoryTime: number | null
  axisX: number
  layerParams: RangePlotCategoryGuideParams
  textSizePx: number
  rows: number
  locale: string
}) {
  const text = formatCategoryLabel(categoryLabel, categoryTime, layerParams.labelTextFormat, locale)
  const textArr = text.split('\n')
  const maxLengthText = textArr.reduce((acc, current) => current.length > acc.length ? current : acc, '')
  const textWidth = measureTextWidth(maxLengthText, textSizePx)
  const textHeight = textSizePx * textArr.length
  return layerParams.labelVisible && categoryLabel
    ? [{
      id: categoryLabel,
      x: axisX,
      y: - layerParams.labelPadding * rows,
      text,
      textArr,
      textWidth,
      textHeight
    }]
    : []
}

function renderLine ({ viewportDuration, selection, lineData, layerParams, theme }: {
  viewportDuration: number
  selection: d3.Selection<any, string, any, unknown>
  lineData: LineDatum[]
  layerParams: RangePlotCategoryGuideParams
  theme: Theme
}) {
  const gClassName = createClassName(pluginName, layerName, 'auxline')
  const auxLineSelection = selection
    .selectAll<SVGLineElement, LineDatum>(`line.${gClassName}`)
    .data(lineData)
    .join(
      enter => enter
        .append('line')
        .classed(gClassName, true)
        .style('stroke-width', 1)
        .style('pointer-events', 'none')
        .style('vector-effect', 'non-scaling-stroke')
        .attr('x1', d => d.x1)
        .attr('y1', d => d.y1)
        .attr('x2', d => d.x2)
        .attr('y2', d => d.y2),
      update => update
        .transition().duration(viewportDuration)
        .attr('x1', d => d.x1)
        .attr('y1', d => d.y1)
        .attr('x2', d => d.x2)
        .attr('y2', d => d.y2),
      exit => exit.remove()
    )
    .style('stroke', () => getColor(layerParams.lineColorType, theme))
    .style('stroke-dasharray', layerParams.lineDashArray ?? 'none')
  return auxLineSelection
}

function removeLine (selection: d3.Selection<any, string, any, unknown>) {
  selection.selectAll<SVGLineElement, LineDatum>('line').data([]).exit().remove()
}

function renderLabel ({ viewportDuration, selection, labelData, layerParams, theme, textReverseTransformWithRotate, fontSizePx }: {
  viewportDuration: number
  selection: d3.Selection<any, string, any, unknown>
  labelData: LabelDatum[]
  layerParams: RangePlotCategoryGuideParams
  theme: Theme
  textReverseTransformWithRotate: string
  fontSizePx: number
}) {
  const axisLabelSelection = selection
    .selectAll<SVGGElement, LabelDatum>(`g.${labelClassName}`)
    .data(labelData)
    .join(
      enter => enter
        .append('g')
        .classed(labelClassName, true)
        .style('cursor', 'pointer')
        .attr('transform', d => `translate(${d.x}, ${d.y})`),
      update => update
        .transition().duration(viewportDuration)
        .attr('transform', d => `translate(${d.x}, ${d.y})`),
      exit => exit.remove()
    )
    .each((datum, i, n) => {
      const gSelection = d3.select(n[i])
      const rectWidth = datum.textWidth + rectPaddingWidth * 2
      const rectHeight = datum.textHeight + rectPaddingHeight * 2
      // 'bottom' branch positioning
      const labelRotate = layerParams.labelRotate === 'auto' ? 0 : layerParams.labelRotate
      const rectX = labelRotate ? - rectWidth + rectHeight : - rectWidth / 2
      const rectY = 2
      const x = rectX
      const y = rectY - 3

      gSelection.selectAll<SVGRectElement, LabelDatum>('rect')
        .data([datum])
        .join(
          enter => enter.append('rect').style('cursor', 'pointer').attr('rx', 5).attr('ry', 5),
          update => update,
          exit => exit.remove()
        )
        .attr('width', `${rectWidth}px`)
        .attr('height', `${rectHeight}px`)
        .attr('fill', () => getColor(layerParams.labelColorType, theme))
        .attr('x', x)
        .attr('y', y)
        .style('transform', textReverseTransformWithRotate)

      const textEl = gSelection.selectAll<SVGTextElement, LabelDatum>('text')
        .data([datum])
        .join(
          enter => enter.append('text').style('dominant-baseline', 'hanging').style('cursor', 'pointer'),
          update => update,
          exit => exit.remove()
        )
        .style('transform', textReverseTransformWithRotate)
        .attr('fill', () => getColor(layerParams.labelTextColorType, theme))
        .attr('font-size', theme.fontSize)
        .attr('x', x + rectPaddingWidth)
        .attr('y', y + rectPaddingHeight)
        .each((d, i, n) => {
          renderTspansOnAxis(d3.select(n[i]), {
            textArr: datum.textArr,
            textSizePx: fontSizePx,
            categoryAxisPosition: 'bottom',
            isContainerRotated: false
          })
        })

      let textWidthArr: number[] = []
      textEl.selectAll('tspan').each((d, i, n) => {
        const node = d3.select(n[i]).node() as SVGTextElement
        if (node?.getBBox) textWidthArr.push(node.getBBox().width)
      })
      const maxW = Math.max(...textWidthArr)
      if (maxW > 0) {
        gSelection.selectAll<SVGRectElement, LabelDatum>('rect')
          .attr('width', maxW + rectPaddingWidth * 2)
      }
    })
  return axisLabelSelection
}

function removeLabel (selection: d3.Selection<any, string, any, unknown>) {
  selection.selectAll<SVGGElement, LabelDatum>(`g.${labelClassName}`).data([]).exit().remove()
}

export const CategoryGuide = defineSVGLayer<RangePlotExtendContext, RangePlotPluginParams, RangePlotCategoryGuideParams>({
  name: layerName,
  defaultParams: DEFAULT_RANGE_PLOT_CATEGORY_AUX_PARAMS,
  layerIndex: LAYER_INDEX_OF_AUX,
  initShow: false,
  validator: (params) => {
    return validateObject(params, {
      lineVisible: { toBeTypes: ['boolean'] },
      labelVisible: { toBe: "boolean | 'auto'", test: isCategoryGuideLabelVisible },
      lineDashArray: { toBeTypes: ['string'] },
      lineColorType: { toBeOption: 'ColorType' },
      labelColorType: { toBeOption: 'ColorType' },
      labelTextColorType: { toBeOption: 'ColorType' },
      labelTextFormat: { toBeTypes: ['string', 'Function', 'object'] },
      labelPadding: { toBeTypes: ['number'] },
      labelRotate: {
        toBe: 'number | "auto"',
        test: (value: any) => typeof value === 'number' || value === 'auto'
      }
    })
  },
  setup: ({ svgG, pluginParams$, layerParams$: rawLayerParams$, context }) => {
    const destroy$ = new Subject()

    // 共用類別軸：滑鼠在同組任一繪圖區內才顯示；labelVisible 'auto' 依是否顯示 CategoryAxis
    const guideLink = categoryGuideLinkObservables({
      rootNode: context.svg,
      categoryLink: context.categoryLink,
      layerParams$: rawLayerParams$
    })
    const layerParams$ = guideLink.layerParams$

    context.layout$.pipe(takeUntil(destroy$)).subscribe(layout => {
      d3.select(svgG).attr('transform', `translate(${layout.left}, ${layout.top})`)
    })

    let isLabelMouseover = false
    let lastIsAxisAligned = false

    const rootSelection = d3.select(svgG.parentElement)

    const rootRectSelection: d3.Selection<SVGRectElement, any, any, any> = rootSelection
      .insert('rect', 'g')
      .classed(createClassName(pluginName, layerName, 'rect'), true)
      .attr('opacity', 0)

    const { axesSelection$ } = gridSelectionsObservable({
      destroy$,
      styles$: pluginParams$.pipe(map(p => p.styles)),
      selection: d3.select(svgG),
      pluginName,
      layerName,
      clipPathID: 'aux-clip',
      seriesLabels$: context.seriesLabels$.pipe(map(d => [d[0] ?? ''])),
      gridContainerPosition$: context.gridContainerPosition$,
      gridAxesTransform$: context.gridAxesTransform$,
      gridGraphicTransform$: context.gridAxesTransform$
    })

    context.layout$.pipe(takeUntil(destroy$)).subscribe(d => {
      rootRectSelection.attr('width', d.rootWidth).attr('height', d.rootHeight)
    })

    // 滑鼠位置：在 document 監聽，滑鼠在同組其他 Plugin 的圖形上時也能取得
    const rootMousemove$ = rootPointerMoveObservable(context.svg).pipe(
      takeUntil(destroy$)
    )

    // ---- detect hovered category from screen X coordinate ----
    // Category axis is horizontal at the bottom, so we detect by mouse X position.
    const hoveredSeriesInfo$ = combineLatest({
      rootMousemove: rootMousemove$,
      ordinalScale: context.ordinalScale$,
      categoryLabels: context.categoryLabels$,
      categoryList: context.categoryList$,
      layout: context.layout$,
      categoryScaleDomainValue: context.categoryScaleDomainValue$
    }).pipe(
      takeUntil(destroy$),
      switchMap(async d => d),
      map(data => {
        const relativeX = data.rootMousemove.x - data.layout.left
        // invert the ordinal scale to get the nearest categoryIndex
        const rawIndex = data.ordinalScale.invert(relativeX)
        const categoryCount = data.categoryLabels.length
        const categoryIndex = Math.max(0, Math.min(categoryCount - 1, Math.round(rawIndex)))
        const categoryLabel = data.categoryLabels[categoryIndex] ?? ''
        // 類別為時間時，標籤依日期格式顯示
        const categoryTime = data.categoryList[categoryIndex]?.time ?? null
        // axisX is the X position of this category (vertical aux line drawn here)
        const axisX = data.ordinalScale(categoryIndex) ?? 0
        return { categoryIndex, categoryLabel, categoryTime, axisX }
      }),
      shareReplay(1)
    )

    const groupScale$ = combineLatest({
      categoryScaleDomainValue: context.categoryScaleDomainValue$,
      gridAxesSize: context.gridAxesSize$
    }).pipe(
      takeUntil(destroy$),
      debounceTime(0),
      map(data => d3.scaleLinear()
        .domain(data.categoryScaleDomainValue)
        .range([0, data.gridAxesSize.width])
      )
    )

    const textReverseTransform$ = combineLatest({
      gridAxesReverseTransform: context.gridAxesReverseTransform$,
      gridContainerPosition: context.gridContainerPosition$
    }).pipe(
      takeUntil(destroy$),
      debounceTime(0),
      map(data => {
        const rotXY = `rotateX(${data.gridAxesReverseTransform.rotateX}deg) rotateY(${data.gridAxesReverseTransform.rotateY}deg)`
        const rot = `rotate(${data.gridAxesReverseTransform.rotate}deg)`
        const scale = `scale(${1 / data.gridContainerPosition[0].scale[0]}, ${1 / data.gridContainerPosition[0].scale[1]})`
        return `${rotXY} ${rot} ${scale}`
      }),
      distinctUntilChanged()
    )

    const textReverseTransformWithRotate$ = combineLatest({
      textReverseTransform: textReverseTransform$,
      layerParams: layerParams$
    }).pipe(
      takeUntil(destroy$),
      debounceTime(0),
      map(data => `${data.textReverseTransform} rotate(${data.layerParams.labelRotate === 'auto' ? 0 : data.layerParams.labelRotate}deg)`)
    )

    const rows$ = context.gridContainerPosition$.pipe(
      takeUntil(destroy$),
      map(pos => pos.reduce((acc, cur) => cur.rowIndex > acc ? cur.rowIndex : acc, 0) + 1),
      distinctUntilChanged()
    )

    combineLatest({
      viewportDuration: pluginParams$.pipe(map(p => p.styles.viewportTransitionDuration)),
      axesSelection: axesSelection$,
      rows: rows$,
      hoveredSeriesInfo: guideLink.gate(hoveredSeriesInfo$),
      gridAxesSize: context.gridAxesSize$,
      layerParams: layerParams$,
      theme: context.theme$,
      textReverseTransformWithRotate: textReverseTransformWithRotate$,
      textReverseTransform: textReverseTransform$,
      tickLabelLayout: context.categoryAxisTickLabelLayout$,
      fontSizePx: context.fontSizePx$,
      locale: context.locale$
    }).pipe(
      takeUntil(destroy$),
      switchMap(async d => d)
    ).subscribe(data => {
      const { categoryLabel, axisX } = data.hoveredSeriesInfo

      renderLine({
        viewportDuration: data.viewportDuration,
        selection: data.axesSelection,
        lineData: createLineData({
          categoryLabel,
          axisX,
          axisHeight: data.gridAxesSize.height,
          layerParams: data.layerParams
        }),
        layerParams: data.layerParams,
        theme: data.theme
      })

      const labelData = createLabelData({
        categoryLabel,
        categoryTime: data.hoveredSeriesInfo.categoryTime,
        axisX,
        layerParams: data.layerParams,
        textSizePx: data.fontSizePx,
        rows: data.rows,
        locale: data.locale
      })
      // labelRotate 'auto'：以類別軸刻度文字相同的排版繪製，蓋住軸上的刻度文字；兩種繪製方式切換時先移除舊的標籤
      const isAxisAligned = data.layerParams.labelRotate === 'auto' && !!data.tickLabelLayout
      if (isAxisAligned !== lastIsAxisAligned) {
        removeLabel(data.axesSelection)
        lastIsAxisAligned = isAxisAligned
      }
      const labelSelection = isAxisAligned && data.tickLabelLayout
        ? renderAxisAlignedLabel({
          viewportDuration: data.viewportDuration,
          selection: data.axesSelection,
          labelClassName,
          labelData,
          categoryAxisPosition: 'bottom',
          layerParams: data.layerParams,
          theme: data.theme,
          tickLabelLayout: data.tickLabelLayout,
          textReverseTransform: data.textReverseTransform,
          fontSizePx: data.fontSizePx
        })
        : renderLabel({
          viewportDuration: data.viewportDuration,
          selection: data.axesSelection,
          labelData,
          layerParams: data.layerParams,
          textReverseTransformWithRotate: data.textReverseTransformWithRotate,
          theme: data.theme,
          fontSizePx: data.fontSizePx
        })

      labelSelection
        .on('mouseover', (event: MouseEvent) => {
          event.stopPropagation()
          isLabelMouseover = true
          context.eventTrigger$.next({ eventName: 'mouseover', pluginName, layerName, target: null, event })
        })
        .on('mousemove', (event: MouseEvent) => {
          event.stopPropagation()
          context.eventTrigger$.next({ eventName: 'mousemove', pluginName, layerName, target: null, event })
        })
        .on('mouseout', (event: MouseEvent) => {
          event.stopPropagation()
          isLabelMouseover = false
          context.eventTrigger$.next({ eventName: 'mouseout', pluginName, layerName, target: null, event })
        })
        .on('click', (event: MouseEvent) => {
          event.stopPropagation()
          context.eventTrigger$.next({ eventName: 'click', pluginName, layerName, target: null, event })
        })
    })

    const rootRectMouseout$ = d3EventObservable(rootRectSelection, 'mouseout').pipe(takeUntil(destroy$))

    combineLatest({
      rootRectMouseout: rootRectMouseout$,
      axesSelection: axesSelection$
    }).pipe(
      takeUntil(destroy$),
      switchMap(async d => d)
    ).subscribe(data => {
      setTimeout(() => {
        if (isLabelMouseover) return
        removeLine(data.axesSelection)
        removeLabel(data.axesSelection)
      })
    })

    // 滑鼠離開同組的繪圖區時清除
    combineLatest({
      clear: guideLink.clear$,
      axesSelection: axesSelection$
    }).pipe(
      takeUntil(destroy$)
    ).subscribe(data => {
      removeLine(data.axesSelection)
      removeLabel(data.axesSelection)
    })

    return () => {
      destroy$.next(undefined)
      rootRectSelection.remove()
    }
  }
})


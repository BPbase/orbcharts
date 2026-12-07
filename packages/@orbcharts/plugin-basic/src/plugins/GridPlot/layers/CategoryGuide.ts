import * as d3 from 'd3'
import {
  filter,
  iif,
  combineLatest,
  switchMap,
  shareReplay,
  map,
  debounceTime,
  takeUntil,
  distinctUntilChanged,
  of,
  merge,
  Subject
} from 'rxjs'
import type { GridPlotCategoryGuideParams, GridPlotPluginParams } from '../types'
import { DEFAULT_CATEGORY_AUX_PARAMS } from '../defaults'
import { LAYER_INDEX_OF_AUX } from '../../../const/layerIndex'
import { defineSVGLayer, validateObject } from '@orbcharts/core'
import type { GridPlotExtendContext } from '../types'
import { gridSelectionsObservable, gridCategoryPositionObservable } from '../../../utils/gridObservables'
import { createClassName } from '../../../utils/orbchartsUtils'
import { d3EventObservable } from '../../../utils/observables'
import { createBaseCategoryGuide } from '../../../baseLayers/BaseCategoryGuide'
import { categoryGuideLinkObservables, isCategoryGuideLabelVisible } from '../../../utils/categoryLink'

const pluginName = 'GridPlot'
const layerName = 'CategoryGuide'

export const CategoryGuide = defineSVGLayer<GridPlotExtendContext, GridPlotPluginParams, GridPlotCategoryGuideParams>({
  name: layerName,
  defaultParams: DEFAULT_CATEGORY_AUX_PARAMS,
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

    const rootSelection = d3.select(context.svg)

    const rootRectSelection = rootSelection
      .insert('rect', 'g')
      .classed(createClassName(pluginName, layerName, 'rect'), true)
      .attr('opacity', 0)

    const { axesSelection$ } = gridSelectionsObservable({
      destroy$,
      styles$: pluginParams$.pipe(map(p => p.styles)),
      selection: d3.select(svgG),
      pluginName,
      layerName,
      clipPathID: 'category-guide-clip',
      seriesLabels$: context.isSeriesSeprate$.pipe(
        switchMap(isSeriesSeprate =>
          iif(() => isSeriesSeprate, context.seriesLabels$, context.seriesLabels$.pipe(map(d => [d[0]])))
        )
      ),
      gridContainerPosition$: context.gridContainerPosition$,
      gridAxesTransform$: context.gridAxesTransform$,
      gridGraphicTransform$: context.gridGraphicTransform$
    })

    context.layout$.pipe(takeUntil(destroy$)).subscribe(d => {
      rootRectSelection.attr('width', d.rootWidth).attr('height', d.rootHeight)
    })

    // ---- Fix: pass zoomedCategoryAxis$ so the guide position stays correct after zoom ----
    const gridGroupPosition$ = gridCategoryPositionObservable({
      rootSelection,
      pluginParams$,
      zoomedCategoryAxis$: context.zoomedCategoryAxis$,
      gridAxesContainerSize$: context.gridAxesContainerSize$,
      computedData$: context.computedData$,
      gridContainerPosition$: context.gridContainerPosition$,
      layout$: context.layout$
    }).pipe(takeUntil(destroy$), shareReplay({ bufferSize: 1, refCount: true }))

    // Zoom-aware scale: category index -> X/Y pixel position on axes
    const groupScale$ = combineLatest({
      categoryScaleDomainValue: context.categoryScaleDomainValue$,
      gridAxesSize: context.gridAxesSize$,
      pluginParams: pluginParams$
    }).pipe(
      takeUntil(destroy$),
      debounceTime(0),
      map(data => {
        const reverse = data.pluginParams.categoryScale.reverse ?? false
        return d3.scaleLinear()
          .domain(data.categoryScaleDomainValue)
          .range(reverse ? [data.gridAxesSize.width, 0] : [0, data.gridAxesSize.width])
      })
    )

    // Combine position + zoom-aware axis pixel to get the full categoryPosition
    // 類別為時間時，標籤依日期格式顯示
    const categoryTimes$ = context.computedData$.pipe(
      map(computedData => (computedData[0] ?? []).map(d => d.categoryTime ?? null))
    )

    const categoryPosition$ = combineLatest({
      gridGroupPosition: gridGroupPosition$,
      groupScale: groupScale$,
      axis: context.zoomedCategoryAxis$,
      categoryTimes: categoryTimes$
    }).pipe(
      filter(data => data.gridGroupPosition.categoryIndex >= 0),
      map(data => ({
        categoryIndex: data.gridGroupPosition.categoryIndex,
        categoryLabel: data.gridGroupPosition.categoryLabel,
        categoryTime: data.categoryTimes[data.gridGroupPosition.categoryIndex] ?? null,
        axisX: data.groupScale(data.axis.scaleType === 'time' ? data.categoryTimes[data.gridGroupPosition.categoryIndex]! : data.gridGroupPosition.categoryIndex) ?? 0
      }))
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

    // Use mouseleave (not mouseout) so moving over graphic elements inside doesn't clear the guide
    const clearTrigger$ = merge(
      d3EventObservable(rootSelection, 'mouseleave'),
      gridGroupPosition$.pipe(filter(position => position.categoryIndex < 0)),
      guideLink.clear$
    ).pipe(
      takeUntil(destroy$)
    )

    const unsubscribe = createBaseCategoryGuide({
      viewportDuration$: pluginParams$.pipe(map(p => p.styles.viewportTransitionDuration)),
      selection$: axesSelection$,
      pluginName,
      layerName,
      categoryPosition$: guideLink.gate(categoryPosition$),
      clearTrigger$,
      gridAxesSize$: context.gridAxesSize$,
      layerParams$,
      categoryAxisPosition$: context.categoryAxisPosition$,
      textReverseTransformWithRotate$,
      tickLabelLayout$: context.categoryAxisTickLabelLayout$,
      textReverseTransform$,
      rows$,
      fontSizePx$: context.fontSizePx$,
      theme$: context.theme$,
      eventTrigger$: context.eventTrigger$,
      locale$: context.locale$
    })

    return () => {
      destroy$.next(undefined)
      rootRectSelection.remove()
      unsubscribe()
    }
  }
})

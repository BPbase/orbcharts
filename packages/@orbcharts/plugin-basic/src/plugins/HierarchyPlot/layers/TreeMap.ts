import * as d3 from 'd3'
import {
  combineLatest,
  map,
  of,
  debounceTime,
  takeUntil,
  Subject,
  BehaviorSubject
} from 'rxjs'
import type { Theme } from '@orbcharts/core'
import type { HierarchyPlotPluginParams, HierarchyPlotExtendContext, HierarchyPlotTreeMapParams } from '../types'
import { defineLayer } from '@orbcharts/core'
import { createTreeMapCanvas } from './TreeMapCanvas'
import { validateObject } from '@orbcharts/core'
import { DEFAULT_HIERARCHY_PLOT_TREE_MAP_PARAMS } from '../defaults'
import { getDatumColor } from '../../../utils/orbchartsUtils'
import { createClassName } from '../../../utils/orbchartsUtils'
import { getD3TransitionEase } from '../../../utils/d3Utils'
import type { ComputedData, ComputedDatumTree } from '../../../types/ComputedData'
import type { GraphicStyles, Layout } from '../../../types/PluginParams'
import { LAYER_INDEX_OF_GRAPHIC } from '../../../const/layerIndex'
import {
  computeDrilldownTreeMap,
  computeBreadcrumbLayout,
  type DrilldownTreeMapCell
} from '../hierarchyLayout'
import { renderBreadcrumbSvg } from '../breadcrumbUtils'

const pluginName = 'HierarchyPlot'
const layerName = 'TreeMap'

const treeClassName = createClassName(pluginName, layerName, 'tree')
const tileClassName = createClassName(pluginName, layerName, 'tile')
const breadcrumbClassName = createClassName(pluginName, layerName, 'breadcrumb')
const drillBadgeClassName = createClassName(pluginName, layerName, 'drill-badge')

/**
 * 標籤自動斷行（svg 與 canvas 版共用）：以空白分割文字，逐字加入目前這一行，
 * 超過 maxWidth 時換到下一行（單一字過長時不截斷）。
 * 與原本 tspan 斷行行為完全相同：第一個字就超過寬度時，第一行會是空字串。
 */
export function wrapTreeMapLabel (name: string, maxWidth: number, measure: (text: string) => number): string[] {
  const words = name.split(/\s+/).reverse() // 以空隔分割字串
  const lines: string[] = []
  let word: string | undefined
  let line: string[] = []
  let current = '' // 目前這一行（tspan）的文字
  while (word = words.pop()) {
    line.push(word)
    current = line.join(' ')
    if (measure(current) > maxWidth) {
      line.pop()
      lines.push(line.join(' '))
      line = [word]
      current = word
    }
  }
  lines.push(current)
  return lines
}

/**
 * 計算 treemap 的葉節點（svg 與 canvas 版共用，drilldown: false 時使用）
 */
export function computeTreeMapLeaves ({ layout, visibleComputedData, layerParams }: {
  layout: Layout
  visibleComputedData: ComputedData<'tree'>
  layerParams: HierarchyPlotTreeMapParams
}): d3.HierarchyRectangularNode<ComputedDatumTree>[] {
  const treemap = d3.treemap()
    .size([layout.width, layout.height])
    .paddingInner(layerParams.paddingInner)
    .paddingOuter(layerParams.paddingOuter)
    .round(true)
    .tile(d3.treemapSquarify.ratio(layerParams.squarifyRatio))

  const root = d3.hierarchy(visibleComputedData)
    .sum(d => d.value ?? 0)
    .sort(layerParams.sort as (a: any, b: any) => number)

  treemap(root)

  return root.leaves() as any
}

/**
 * 每個方塊的位移（svg 與 canvas 版共用）：x0 或 y0 為 0 時不位移（沿用原本 svg 版的行為）
 */
export function getTreeMapCellTranslate (d: { x0: number, y0: number }): [number, number] {
  return !d.x0 || !d.y0 ? [0, 0] : [d.x0, d.y0]
}

interface TreeMapRenderCell {
  id: string
  tx: number
  ty: number
  width: number
  height: number
  hasChildren: boolean
  datum: ComputedDatumTree
  /** 非 drilldown 時沿用原本的 !x0 || !y0 規則 */
  useLegacyTranslate: boolean
}

function renderCells ({ selection, cells, layerParams, theme, fontSizePx, styles, animate }: {
  selection: d3.Selection<any, any, any, any>
  cells: TreeMapRenderCell[]
  layerParams: HierarchyPlotTreeMapParams
  theme: Theme
  fontSizePx: number
  styles: GraphicStyles
  animate: boolean
}) {
  const padding = fontSizePx / 2
  const lineHeight = fontSizePx // 行高
  const duration = animate ? styles.transitionDuration : 0
  const ease = getD3TransitionEase(styles.transitionEase)

  const cell = selection.selectAll<SVGGElement, TreeMapRenderCell>(`g.${treeClassName}`)
    .data(cells, d => d.id)
    .join(
      enter => {
        const g = enter.append('g')
          .attr('class', treeClassName)
          .attr('transform', d => d.useLegacyTranslate && (!d.tx || !d.ty) ? null : `translate(${d.tx},${d.ty})`)
        if (duration > 0) {
          g.style('opacity', 0)
            .transition()
            .duration(duration)
            .ease(ease)
            .style('opacity', 1)
        }
        return g
      },
      update => {
        if (duration > 0) {
          update
            .transition()
            .duration(duration)
            .ease(ease)
            .attr('transform', d => `translate(${d.tx},${d.ty})`)
            .style('opacity', 1)
        } else {
          update
            .attr('transform', d => d.useLegacyTranslate && (!d.tx || !d.ty) ? null : `translate(${d.tx},${d.ty})`)
        }
        return update
      },
      exit => exit.remove()
    )

  cell.each((d, i, nodes) => {
    const eachCell = d3.select(nodes[i])

    const tile = eachCell
      .selectAll<SVGRectElement, TreeMapRenderCell>(`rect.${tileClassName}`)
      .data([d], item => item.id)
      .join('rect')
      .attr('id', item => item.id)
      .attr('class', tileClassName)
      .attr('cursor', 'pointer')
      .attr('fill', item => item.datum.color)
      .attr('data-name', item => item.datum.name)
      .attr('data-category', item => item.datum.series)
      .attr('data-value', item => item.datum.value)

    if (duration > 0) {
      tile
        .transition()
        .duration(duration)
        .ease(ease)
        .attr('width', item => item.width)
        .attr('height', item => item.height)
    } else {
      tile
        .attr('width', item => item.width)
        .attr('height', item => item.height)
    }

    const label = eachCell
      .selectAll('g.treemap-label-g')
      .data([d])
      .join('g')
      .attr('class', 'treemap-label-g')

    label.each((item, _i, labelNodes) => {
      const eachLabel = d3.select(labelNodes[_i])
      const text = eachLabel
        .selectAll('text')
        .data([item])
        .join('text')
        .text(datum => datum.datum.name)
        .attr('dominant-baseline', 'hanging')
        .attr('x', padding)
        .attr('y', padding)
        .attr('font-size', theme.fontSize)
        .each(function (datum) {
          // -- tspan（自動斷行），斷行規則與 canvas 版共用 wrapTreeMapLabel --
          const textElement = d3.select(this)
          const x = textElement.attr('x')
          const y = textElement.attr('y')
          const fill = getDatumColor({
            colorType: layerParams.labelColorType,
            datum: datum.datum,
            theme
          })
          const appendTspan = () => textElement
            .append('tspan')
            .attr('cursor', 'pointer')
            .attr('fill', fill)
            .attr('font-size', theme.fontSize)
            .attr('x', x)
            .attr('y', y)

          const maxTextWidth = datum.hasChildren && layerParams.drilldown
            ? Math.max(0, datum.width - padding * 2 - fontSizePx)
            : datum.width - padding

          textElement.text(null)
          const firstTspan = appendTspan()
          const lines = wrapTreeMapLabel(
            datum.datum.name,
            maxTextWidth,
            (str: string) => firstTspan.text(str).node()!.getComputedTextLength()
          )
          lines.forEach((line, lineIndex) => {
            if (lineIndex === 0) {
              firstTspan.text(line)
            } else {
              appendTspan()
                .attr('dy', lineIndex * lineHeight + 'px')
                .text(line)
            }
          })
        })
      // 保留參考避免 linter 警告
      void text
    })

    // 下鑽模式可展開符號（僅在有子節點且方塊空間足夠時顯示）
    const showBadge = layerParams.drilldown && d.hasChildren && d.width >= fontSizePx * 2.5 && d.height >= fontSizePx * 1.8
    eachCell
      .selectAll<SVGTextElement, TreeMapRenderCell>(`text.${drillBadgeClassName}`)
      .data(showBadge ? [d] : [])
      .join('text')
      .attr('class', drillBadgeClassName)
      .attr('x', item => item.width - padding)
      .attr('y', padding)
      .attr('dominant-baseline', 'hanging')
      .attr('text-anchor', 'end')
      .attr('font-size', fontSizePx)
      .attr('fill', item => getDatumColor({
        colorType: layerParams.labelColorType,
        datum: item.datum,
        theme
      }))
      .attr('opacity', 0.75)
      .style('pointer-events', 'none')
      .text('›')
  })

  return cell
}

function highlight ({ selection, ids, styles }: {
  selection: d3.Selection<any, TreeMapRenderCell, any, any>
  ids: string[]
  styles: GraphicStyles
}) {
  selection.interrupt('highlight')

  if (!ids.length) {
    // remove highlight
    selection
      .transition('highlight')
      .duration(200)
      .style('opacity', 1)
    return
  }

  selection
    .each((d, i, n) => {
      if (ids.includes(d.id)) {
        d3.select(n[i])
          .style('opacity', 1)
      } else {
        d3.select(n[i])
          .style('opacity', styles.unhighlightedOpacity)
      }
    })
}

export const TreeMap = defineLayer<HierarchyPlotExtendContext, HierarchyPlotPluginParams, HierarchyPlotTreeMapParams>({
  name: layerName,
  defaultParams: DEFAULT_HIERARCHY_PLOT_TREE_MAP_PARAMS,
  layerIndex: LAYER_INDEX_OF_GRAPHIC,
  initShow: true,
  validator: (params) => {
    const result = validateObject(params, {
      paddingInner: {
        toBeTypes: ['number']
      },
      paddingOuter: {
        toBeTypes: ['number']
      },
      labelColorType: {
        toBeOption: 'ColorType'
      },
      squarifyRatio: {
        toBeTypes: ['number']
      },
      sort: {
        toBeTypes: ['Function']
      },
      drilldown: {
        toBeTypes: ['boolean']
      }
    })
    return result
  },
  // 依 HierarchyPlot 的 graphicRenderer 參數使用 svg 或 canvas 繪製
  setup: {
    svg: ({ svgG, pluginParams$, layerParams$, context }) => {
      const destroy$ = new Subject<void>()
      const focusId$ = new BehaviorSubject<string | null>(null)
      const selection = d3.select(svgG)

      context.layout$
        .pipe(takeUntil(destroy$))
        .subscribe(layout => {
          selection.attr('transform', `translate(${layout.left}, ${layout.top})`)
        })

      // 當 drilldown 關閉時重設焦點
      layerParams$
        .pipe(takeUntil(destroy$))
        .subscribe(params => {
          if (!params.drilldown && focusId$.getValue() !== null) {
            focusId$.next(null)
          }
        })

      const cellSelection$ = combineLatest({
        selection: of(selection),
        layout: context.layout$,
        visibleComputedData: context.visibleComputedData$,
        layerParams: layerParams$,
        theme: context.theme$,
        fontSizePx: context.fontSizePx$,
        styles: pluginParams$.pipe(map(p => p.styles)),
        focusId: focusId$
      }).pipe(
        takeUntil(destroy$),
        debounceTime(0),
        map(data => {
          if (!data.layerParams.drilldown) {
            // 清除麵包屑（若從 drilldown: true 切換過來）
            selection.selectAll(`g.${breadcrumbClassName}`).remove()
            const leaves = computeTreeMapLeaves({
              layout: data.layout,
              visibleComputedData: data.visibleComputedData,
              layerParams: data.layerParams
            })
            const cells: TreeMapRenderCell[] = leaves.map(d => {
              const [tx, ty] = getTreeMapCellTranslate(d)
              return {
                id: d.data.id,
                tx,
                ty,
                width: d.x1 - d.x0,
                height: d.y1 - d.y0,
                hasChildren: false,
                datum: d.data,
                useLegacyTranslate: true
              }
            })
            return {
              cellSelection: renderCells({
                selection,
                cells,
                layerParams: data.layerParams,
                theme: data.theme,
                fontSizePx: data.fontSizePx,
                styles: data.styles,
                animate: false
              }),
              drilldown: false
            }
          }

          // 下鑽模式
          const headerGap = 6
          const breadcrumbHeight = Math.round(data.fontSizePx + 14)
          const headerHeight = breadcrumbHeight + headerGap

          const drill = computeDrilldownTreeMap({
            layout: data.layout,
            visibleComputedData: data.visibleComputedData,
            layerParams: data.layerParams,
            focusId: data.focusId,
            headerHeight
          })

          const { items } = computeBreadcrumbLayout({
            ancestors: drill.ancestors,
            width: data.layout.width,
            fontSizePx: data.fontSizePx
          })

          renderBreadcrumbSvg({
            selection,
            className: breadcrumbClassName,
            items,
            theme: data.theme,
            fontSizePx: data.fontSizePx,
            onSelect: (item) => {
              const rootId = drill.ancestors[0]?.data.id
              focusId$.next(item.id === rootId ? null : item.id)
            }
          })

          const cells: TreeMapRenderCell[] = drill.cells.map((c: DrilldownTreeMapCell) => ({
            id: c.id,
            tx: c.x,
            ty: c.y,
            width: c.width,
            height: c.height,
            hasChildren: c.hasChildren,
            datum: c.datum,
            useLegacyTranslate: false
          }))

          return {
            cellSelection: renderCells({
              selection,
              cells,
              layerParams: data.layerParams,
              theme: data.theme,
              fontSizePx: data.fontSizePx,
              styles: data.styles,
              animate: true
            }),
            drilldown: true
          }
        })
      )

      cellSelection$.subscribe(({ cellSelection, drilldown }) => {
        cellSelection
          .on('mouseover', (event, cell) => {
            event.stopPropagation()
            context.eventTrigger$.next({
              eventName: 'mouseover',
              pluginName,
              layerName,
              target: cell.datum,
              event
            })
          })
          .on('mousemove', (event, cell) => {
            event.stopPropagation()
            context.eventTrigger$.next({
              eventName: 'mousemove',
              pluginName,
              layerName,
              target: cell.datum,
              event
            })
          })
          .on('mouseout', (event, cell) => {
            event.stopPropagation()
            context.eventTrigger$.next({
              eventName: 'mouseout',
              pluginName,
              layerName,
              target: cell.datum,
              event
            })
          })
          .on('click', (event, cell) => {
            event.stopPropagation()
            context.eventTrigger$.next({
              eventName: 'click',
              pluginName,
              layerName,
              target: cell.datum,
              event
            })
            if (drilldown && cell.hasChildren) {
              // 清除目前懸停狀態，避免下鑽後殘留舊 Tooltip
              context.eventTrigger$.next({
                eventName: 'mouseout',
                pluginName,
                layerName,
                target: cell.datum,
                event
              })
              focusId$.next(cell.id)
            }
          })
      })

      combineLatest({
        rendered: cellSelection$,
        highlight: context.treeHighlight$.pipe(
          map(data => data.map(d => d.id))
        ),
        styles: pluginParams$.pipe(map(p => p.styles))
      }).pipe(
        takeUntil(destroy$),
        debounceTime(0)
      ).subscribe(data => {
        highlight({
          selection: data.rendered.cellSelection,
          ids: data.highlight,
          styles: data.styles
        })
      })

      return () => {
        destroy$.next(undefined)
        focusId$.complete()
      }
    },
    canvas: ({ canvas, pluginParams$, layerParams$, context }) => {
      return createTreeMapCanvas({
        canvas,
        pluginName,
        layerName,
        size$: context.size$,
        layout$: context.layout$,
        visibleComputedData$: context.visibleComputedData$,
        layerParams$,
        theme$: context.theme$,
        fontSizePx$: context.fontSizePx$,
        treeHighlight$: context.treeHighlight$,
        styles$: pluginParams$.pipe(map(p => p.styles)),
        eventTrigger$: context.eventTrigger$
      })
    }
  }
})

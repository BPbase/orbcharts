import * as d3 from 'd3'
import { createForceBubbles, bubbleSimulation } from '../../../utils/createForceBubbles'
import {
  combineLatest,
  map,
  of,
  switchMap,
  takeUntil,
  distinctUntilChanged,
  shareReplay,
  debounceTime,
  Observable,
  Subject, 
  filter,
  first,
  iif} from 'rxjs'
import type { DefinePluginConfig, Theme } from '@orbcharts/core'
import type { PartitionPlotExtendContext, PartitionPlotPluginParams, PartitionPlotBubbleParams } from "../types"
import { defineSVGLayer } from '@orbcharts/core'
import { validateObject } from '@orbcharts/core'
import { DEFAULT_PARTITION_PLOT_BUBBLE_PARAMS } from "../defaults"
import { seriesCenterSelectionObservable } from "../../../utils/seriesObservables"
import { getDatumColor } from '../../../utils/orbchartsUtils'
import { createClassName } from '../../../utils/orbchartsUtils'
import type { ComputedDatumSeries } from '../../../types/ComputedData'
import type { ContainerPosition } from '../../../types/PluginParams'
import { LAYER_INDEX_OF_GRAPHIC } from '../../../const/layerIndex'
import { renderCircleText } from '../../../utils/d3Graphics'
import { calcBubbleGroupCenters, calcBubbleGroupRadiusScale } from '../bubbleGroups'

interface BubblesDatum extends ComputedDatumSeries {
  x: number
  y: number
  r: number
  renderLabel: string
  _originR: number // 紀錄變化前的r
}

type BubblesSimulationDatum = BubblesDatum & d3.SimulationNodeDatum

const pluginName = 'PartitionPlot'
const layerName = 'Bubble'
const baseLineHeight = 12 // 未變形前的字體大小（代入計算用而已，數字多少都不會有影響）
const groupPadding = 12 // groupBy: 'series' 時群之間的間距（像素）

function createSimulation (params: PartitionPlotBubbleParams) {
  const { velocityDecay, collisionSpacing, strength } = params.force
  return bubbleSimulation(velocityDecay, {
    collision: d3.forceCollide<BubblesDatum>().radius(d => d.r + collisionSpacing),
    charge: d3.forceManyBody<BubblesDatum>().strength(d => -(d.r ** 2) * strength)
  })
}

function renderBubbles ({ selection, bubblesData, fullParams, theme }: {
  selection: d3.Selection<SVGGElement, any, any, any>
  bubblesData: BubblesDatum[]
  fullParams: PartitionPlotBubbleParams
  theme: Theme
}) {
  const bubblesSelection = selection.selectAll<SVGGElement, BubblesDatum>("g")
    .data(bubblesData, (d) => d.id)
    .join(
      enter => {
        const enterSelection = enter
          .append('g')
          .attr('cursor', 'pointer')
          .attr('font-size', baseLineHeight)
          .style('fill', '#ffffff')
          .attr("text-anchor", "middle")
        
        enterSelection
          .append("circle")
          .attr("class", "node")
          .attr("cx", 0)
          .attr("cy", 0)
          // .attr("r", 1e-6)
          .attr('fill', (d) => d.color)
          // .transition()
          // .duration(500)
            
        enterSelection
          .append('text')
          .style('opacity', 0.8)
          .attr('pointer-events', 'none')

        return enterSelection
      },
      update => {
        return update
      },
      exit => {
        return exit
          .remove()
      }
    )
    .attr("transform", (d) => {
      return `translate(${d.x},${d.y})`
    })

  bubblesSelection.select('circle')
    .transition()
    .duration(200)
    // .ease(d3.easeLinear)
    // labelOnly（泡泡標籤雲）不填滿泡泡；以透明填色保留滑鼠事件的範圍
    .attr('fill', (d) => fullParams.labelOnly ? 'transparent' : d.color)
  bubblesSelection
    .each((d,i,g) => {
      const gSelection = d3.select(g[i])
      const text = d.renderLabel

      gSelection.call(renderCircleText, {
        text,
        radius: d.r * fullParams.bubbleLabel.fillRate,
        lineHeight: baseLineHeight * fullParams.bubbleLabel.lineHeight,
        // labelOnly（標籤雲）不逐字斷行，文字保持完整
        isBreakAll: fullParams.labelOnly || text.length <= fullParams.bubbleLabel.maxLineLength
          ? false
          : fullParams.bubbleLabel.wordBreakAll
      })

      // -- text color --（labelOnly 時沒有泡泡底色，文字使用資料色）
      gSelection.select('text')
        .style('opacity', fullParams.labelOnly ? 1 : 0.8)
        .attr('fill', _ => fullParams.labelOnly
          ? d.color
          : getDatumColor({
            datum: d,
            colorType: fullParams.bubbleLabel.colorType,
            theme
          }))

    })

  return bubblesSelection
}

// 每筆資料的聚集中心：groupBy 'none' 為所在容器的中心；'series' 為所在容器中該 series 的群中心
function calcBubbleTargets ({ bubblesData, fullParams, DatumContainerPositionMap }: {
  bubblesData: BubblesDatum[]
  fullParams: PartitionPlotBubbleParams
  DatumContainerPositionMap: Map<string, ContainerPosition>
}): { targets: Map<string, { x: number, y: number }>, radiusScale: number } {
  const targets = new Map<string, { x: number, y: number }>()
  const fallback = DatumContainerPositionMap.get(Array.from(DatumContainerPositionMap.keys())[0])
  // 有時候可能會因為時間差而找不到，這時候取第一筆
  const positionOf = (d: BubblesDatum) => DatumContainerPositionMap.get(d.id) ?? fallback
  if (fullParams.groupBy !== 'series') {
    bubblesData.forEach(d => {
      const position = positionOf(d)
      if (position) targets.set(d.id, { x: position.centerX, y: position.centerY })
    })
    return { targets, radiusScale: 1 }
  }
  const groupSizes: { radii: number[], groupRadius: number }[] = []
  // 依容器分組，各容器內再依 series 計算群中心（群的大小依泡泡面積總和）
  const containers = new Map<ContainerPosition, Map<string, BubblesDatum[]>>()
  bubblesData.forEach(d => {
    const position = positionOf(d)
    if (!position) return
    const seriesMap = containers.get(position) ?? new Map<string, BubblesDatum[]>()
    containers.set(position, seriesMap)
    const list = seriesMap.get(d.series) ?? []
    list.push(d)
    seriesMap.set(d.series, list)
  })
  containers.forEach((seriesMap, position) => {
    const centers = calcBubbleGroupCenters(
      Array.from(seriesMap, ([series, list]) => ({ series, area: d3.sum(list, d => Math.PI * d._originR * d._originR) })),
      position,
      groupPadding
    )
    seriesMap.forEach((list, series) => {
      const center = centers.get(series) ?? { x: position.centerX, y: position.centerY, r: 0 }
      list.forEach(d => targets.set(d.id, { x: center.x, y: center.y }))
      groupSizes.push({ radii: list.map(d => d._originR), groupRadius: center.r })
    })
  })
  // 泡泡在群內無法完全密合，依群的大小縮小泡泡，讓每群都放得進自己的範圍
  const radiusScale = calcBubbleGroupRadiusScale(groupSizes, fullParams.force.collisionSpacing)
  return { targets, radiusScale }
}

function groupBubbles ({ _simulation, fullParams, targets }: {
  _simulation: d3.Simulation<d3.SimulationNodeDatum, undefined>
  fullParams: PartitionPlotBubbleParams
  targets: Map<string, { x: number, y: number }>
}) {
  _simulation!
    .force('x', d3.forceX().strength(fullParams.force.strength).x((data: BubblesSimulationDatum) => {
      return targets.get(data.id)?.x ?? null
    }))
    .force('y', d3.forceY().strength(fullParams.force.strength).y((data: BubblesSimulationDatum) => {
      return targets.get(data.id)?.y ?? null
    }))
}

function highlight ({ bubblesSelection, highlightIds, pluginParams }: {
  bubblesSelection: d3.Selection<SVGGElement, BubblesDatum, any, any>
  pluginParams: PartitionPlotPluginParams
  highlightIds: string[]
}) {
  bubblesSelection.interrupt('highlight')

  if (!highlightIds.length) {
    bubblesSelection
      .transition('highlight')
      .style('opacity', 1)
    return
  }

  bubblesSelection.each((d, i, n) => {
    const segment = d3.select(n[i])

    if (highlightIds.includes(d.id)) {
      segment
        .style('opacity', 1)
        .transition('highlight')
        .ease(d3.easeElastic)
        .duration(500)
    } else {
      // 取消放大
      segment
        .style('opacity', pluginParams.styles.unhighlightedOpacity)        
    }
  })
}



export const Bubble = defineSVGLayer<PartitionPlotExtendContext, PartitionPlotPluginParams, PartitionPlotBubbleParams>({
  name: layerName,
  defaultParams: DEFAULT_PARTITION_PLOT_BUBBLE_PARAMS,
  layerIndex: LAYER_INDEX_OF_GRAPHIC,
  initShow: true,
  validator: (params) => {
    const result = validateObject(params, {
      force: {
        toBeTypes: ['object']
      },
      bubbleLabel: {
        toBeTypes: ['object']
      },
      arcScaleType: {
        toBe: '"area" | "radius"',
        test: (value) => value === 'area' || value === 'radius'
      },
      groupBy: {
        toBe: '"none" | "series"',
        test: (value) => value === 'none' || value === 'series'
      },
      labelOnly: {
        toBeTypes: ['boolean']
      }
    })
    if (params.force) {
      const forceResult = validateObject(params.force, {
        velocityDecay: {
          toBeTypes: ['number']
        },
        collisionSpacing: {
          toBeTypes: ['number']
        },
        strength: {
          toBeTypes: ['number']
        },
      })
      if (forceResult.status === 'error') {
        return forceResult
      }
    }
    if (params.bubbleLabel) {
      const bubbleLabelResult = validateObject(params.bubbleLabel, {
        labelFn: {
          toBeTypes: ['Function'],
        },
        colorType: {
          toBeOption: 'ColorType'
        },
        fillRate: {
          toBeTypes: ['number']
        },
        lineHeight: {
          toBeTypes: ['number']
        },
        maxLineLength: {
          toBeTypes: ['number']
        },
      })
      if (bubbleLabelResult.status === 'error') {
        return bubbleLabelResult
      }
    }
    return result
  },
  setup: ({ svgG, pluginParams$, layerParams$, context }) => {

    const destroy$ = new Subject()

    context.layout$
      .pipe(
        takeUntil(destroy$)
      )
      .subscribe(layout => {
        d3.select(svgG)
          .attr('transform', `translate(${layout.left}, ${layout.top})`)
      })

    const bubbles = createForceBubbles<BubblesDatum>('reheat')

    
    const scaleType$ = layerParams$.pipe(
      takeUntil(destroy$),
      map(d => d.arcScaleType),
      distinctUntilChanged(),
      shareReplay(1)
    )

    // 虛擬大圓（所有小圓聚合起來的大圓）的半徑
    const totalR$ = context.layout$.pipe(
      takeUntil(destroy$),
      map(d => Math.min(d.width, d.height) / 2),
      distinctUntilChanged(),
      shareReplay(1)
    )

    const totalValue$ = context.visibleComputedSortedData$.pipe(
      takeUntil(destroy$),
      map(d => d.flat().reduce((acc, current) => acc + current.value, 0)),
      distinctUntilChanged(),
      shareReplay(1)
    )

    // 半徑比例尺
    const radiusScale$ = combineLatest({
      totalR: totalR$,
      totalValue: totalValue$,
      scaleType: scaleType$
    }).pipe(
      takeUntil(destroy$),
      switchMap(async (d) => d),
      map(data => {
        return d3.scalePow()
          .domain([0, data.totalValue])
          .range([0, data.totalR])
          .exponent(data.scaleType === 'area'
            ? 0.5 // 數值映射面積（0.5為取平方根）
            : 1 // 數值映射半徑
          )
      }),
      shareReplay(1)
    )

    // 縮放比例 - 確保多個小圓的總面積等於大圓的面積
    const scaleFactor$ = scaleType$.pipe(
      takeUntil(destroy$),
      switchMap(scaleType => {
        return iif(
          () => scaleType === 'area',
          of(1),
          combineLatest({
            totalR: totalR$,
            radiusScale: radiusScale$,
            visibleComputedSortedData: context.visibleComputedSortedData$
          }).pipe(
            switchMap(async (d) => d),
            map(data => {
              // 當數值映射半徑時，多個小圓的總面積會小於大圓的面積，所以要計算縮放比例
              const totalArea = data.totalR * data.totalR * Math.PI
              return Math.sqrt(totalArea / d3.sum(data.visibleComputedSortedData.flat(), d => Math.PI * Math.pow(data.radiusScale(d.value), 2)))
            })
          )
        )
      })
    )

    const DatumRMap$ = combineLatest({
      visibleComputedSortedData: context.visibleComputedSortedData$,
      radiusScale: radiusScale$,
      scaleFactor: scaleFactor$
    }).pipe(
      takeUntil(destroy$),
      switchMap(async (d) => d),
      map(data => {
        // 調整係數 - 因為圓和圓之間的空隙造成聚合起來的大圓會略大，所以稍作微調
        const adjustmentFactor = 0.9

        return new Map<string, number>(
          data.visibleComputedSortedData
            .flat()
            .map(d => [d.id, data.radiusScale(d.value ?? 0) * data.scaleFactor * adjustmentFactor])
        )
      }),
      shareReplay(1)
    )

    // 初始座標
    const DatumInitXYMap$ = context.DatumContainerPositionMap$.pipe(
      takeUntil(destroy$),
      filter(data => data.size > 0), // 至少要有一筆資料
      map(data => {
        return new Map<string, { x: number, y: number }>(
          Array.from(data).map(([id, position]) => {
            return [
              id,
              {
                x: position.startX + (position.width * Math.random()),
                y: position.startY + (position.height * Math.random())
              }
            ]
          })
        )
      }),
      first(), // 只算一次
      shareReplay(1)
    )

    const bubblesData$ = combineLatest({
      visibleComputedSortedData: context.visibleComputedSortedData$,
      DatumRMap: DatumRMap$,
      DatumInitXYMap: DatumInitXYMap$,
      fullParams: layerParams$,
    }).pipe(
      takeUntil(destroy$),
      switchMap(async (d) => d),
      map(data => {
        return data.visibleComputedSortedData
          .flat()
          .map(_d => {
            // 傳址，附加計算的欄位資料會 reference 到始資料上
            const d: BubblesDatum = _d as BubblesDatum

            // 第一次計算時沒有 x, y 座標，取得預設座標。第二次之後計算使用原有的座標
            if (d.x === undefined || d.y === undefined) {
              let xy = data.DatumInitXYMap.get(d.id)!
              if (!xy) {
                xy = data.DatumInitXYMap.get(Array.from(data.DatumInitXYMap.keys())[0])
              }
              d.x = xy.x
              d.y = xy.y
            }
            d.r = data.DatumRMap.get(d.id)!
            d._originR = d.r
            d.renderLabel = data.fullParams.bubbleLabel.labelFn(d)
            return d
          })
      }),
      shareReplay(1)
    )

    const bubblesSelection$ = combineLatest({
      bubblesData: bubblesData$,
      fullParams: layerParams$,
      theme: context.theme$,
      DatumContainerPositionMap: context.DatumContainerPositionMap$,
    }).pipe(
      takeUntil(destroy$),
      switchMap(async (d) => d),
      map(data => {
        // 聚集中心與分群時的半徑縮放（groupBy 切換時半徑也以動畫變化）
        const bubbleLayout = calcBubbleTargets({
          bubblesData: data.bubblesData,
          fullParams: data.fullParams,
          DatumContainerPositionMap: data.DatumContainerPositionMap
        })
        data.bubblesData.forEach(d => {
          d.r = d._originR * bubbleLayout.radiusScale
        })

        const bubblesSelection = renderBubbles({
          selection: d3.select(svgG),
          bubblesData: data.bubblesData,
          fullParams: data.fullParams,
          theme: data.theme,
        })
        
        bubbles.rebuild(() => createSimulation(data.fullParams))
        const circles = new Map<string, SVGCircleElement>()
        bubblesSelection.select<SVGCircleElement>('circle').each(function (d) { circles.set(d.id, this) })
        bubbles.animateRadii(data.bubblesData, d => d.r, 200, 0, frames => {
          for (const { node, radius } of frames) circles.get(node.id).setAttribute('r', String(radius))
        })
        bubbles.update(data.bubblesData, () => {
          bubblesSelection.attr('transform', d => `translate(${d.x},${d.y})`)
        }, 1, simulation => groupBubbles({
          _simulation: simulation,
          fullParams: data.fullParams,
          targets: bubbleLayout.targets
        }))

        return bubblesSelection
      }),
      shareReplay(1)
    )
    
    combineLatest({
      bubblesSelection: bubblesSelection$,
      computedData: context.computedData$,
      // SeriesDataMap: context.SeriesDataMap$,
      // highlightTarget: highlightTarget$,
    }).pipe(
      takeUntil(destroy$),
      switchMap(async (d) => d)
    ).subscribe(data => {

      data.bubblesSelection
        .on('mouseover', (event, datum) => {
          // this.tooltip!.setDatum({
          //   data: d,
          //   x: d3.event.clientX,
          //   y: d3.event.clientY
          // })
          
          context.eventTrigger$.next({
            // type: 'series',
            // eventName: 'mouseover',
            // pluginName: name,
            // highlightTarget: data.highlightTarget,
            // datum,
            // series: data.SeriesDataMap.get(datum.seriesLabel)!,
            // seriesIndex: datum.seriesIndex,
            // seriesLabel: datum.seriesLabel,
            // event,
            // data: data.computedData
            eventName: 'mouseover',
            pluginName,
            layerName,
            target: datum,
            event,
          })
        })
        .on('mousemove', (event, datum) => {
          // this.tooltip!.setDatum({
          //   x: d3.event.clientX,
          //   y: d3.event.clientY
          // })

          context.eventTrigger$.next({
            // type: 'series',
            // eventName: 'mousemove',
            // pluginName: name,
            // highlightTarget: data.highlightTarget,
            // datum,
            // series: data.SeriesDataMap.get(datum.seriesLabel)!,
            // seriesIndex: datum.seriesIndex,
            // seriesLabel: datum.seriesLabel,
            // event,
            // data: data.computedData
            eventName: 'mousemove',
            pluginName,
            layerName,
            target: datum,
            event,
          })
        })
        .on('mouseout', (event, datum) => {
          // this.tooltip!.remove()

          context.eventTrigger$.next({
            // type: 'series',
            // eventName: 'mouseout',
            // pluginName: name,
            // highlightTarget: data.highlightTarget,
            // datum,
            // series: data.SeriesDataMap.get(datum.seriesLabel)!,
            // seriesIndex: datum.seriesIndex,
            // seriesLabel: datum.seriesLabel,
            // event,
            // data: data.computedData
            eventName: 'mouseout',
            pluginName,
            layerName,
            target: datum,
            event,
          })
        })
        .on('click', (event, datum) => {

          context.eventTrigger$.next({
            // type: 'series',
            // eventName: 'click',
            // pluginName: name,
            // highlightTarget: data.highlightTarget,
            // datum,
            // series: data.SeriesDataMap.get(datum.seriesLabel)!,
            // seriesIndex: datum.seriesIndex,
            // seriesLabel: datum.seriesLabel,
            // event,
            // data: data.computedData
            eventName: 'click',
            pluginName,
            layerName,
            target: datum,
            event,
          })
        })
        .call(bubbles.svgDrag())

      
    })

    combineLatest({
      bubblesSelection: bubblesSelection$,
      // bubblesData: bubblesData$,
      highlight: context.seriesHighlight$.pipe(
        map(data => data.map(d => d.id))
      ),
      pluginParams: pluginParams$,
      // fullParams: layerParams$,
      // sumSeries: sumSeries$,
      // // layout: observer.layout$,
      // DatumContainerPositionMap: observer.DatumContainerPositionMap$,
    }).pipe(
      takeUntil(destroy$),
      debounceTime(0)
    ).subscribe(data => {
      highlight({
        bubblesSelection: data.bubblesSelection,
        highlightIds: data.highlight,
        pluginParams: data.pluginParams
      })

    })

    return () => {
      destroy$.next(undefined)
      bubbles.destroy()
    }
  }
})
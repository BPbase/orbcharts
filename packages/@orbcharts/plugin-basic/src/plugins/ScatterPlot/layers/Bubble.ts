import * as d3 from 'd3'
import {
  combineLatest,
  map,
  filter,
  switchMap,
  debounceTime,
  takeUntil,
  distinctUntilChanged,
  shareReplay,
  Observable,
  Subject
} from 'rxjs'
import type { Theme, EventData } from '@orbcharts/core'
import type { ScatterPlotPluginParams, ScatterPlotExtendContext, ScatterPlotBubbleParams, ComputedXYDataMultivariate, ComputedXYDatumMultivariate } from '../types'
import { defineLayer } from '@orbcharts/core'
import { createBaseScatterCircleCanvas } from '../../../baseLayers/BaseScatterCircleCanvas'
import { validateObject } from '@orbcharts/core'
import { DEFAULT_SCATTER_PLOT_BUBBLE_PARAMS } from "../defaults"
import { multivariateSelectionsObservable } from "../../../utils/multivariateObservables"
import { getDatumColor } from '../../../utils/orbchartsUtils'
import { createClassName, createUniID } from '../../../utils/orbchartsUtils'
import type { ComputedDatumMultivariate, ComputedDatumSeries } from '../../../types/ComputedData'
import type { ContainerPosition, GraphicStyles, Layout } from '../../../types/PluginParams'
import { LAYER_INDEX_OF_GRAPHIC_COVER } from '../../../const/layerIndex'
import { getD3TransitionEase } from '../../../utils/d3Utils'
import { getMinMax } from '../../../utils/commonUtils'

type ClipPathDatum = {
  id: string;
  // x: number;
  // y: number;
  width: number;
  height: number;
}

interface BubbleDatum extends ComputedXYDatumMultivariate {
  r: number
  opacity: number
}

const pluginName = 'ScatterPlot'
const layerName = 'Bubble'

// 調整係數 - 因為圓和圓之間的空隙造成聚合起來的大圓會略大，所以稍作微調
const adjustmentFactor = 0.9

function renderDots ({ graphicGSelection, circleGClassName, circleClassName, bubbleData, layerParams, styles, theme, radiusTargets }: {
  graphicGSelection: d3.Selection<SVGGElement, any, any, any>
  circleGClassName: string
  circleClassName: string
  // visibleComputedXYData: ComputedXYDataMultivariate
  bubbleData: BubbleDatum[][]
  layerParams: ScatterPlotBubbleParams
  styles: GraphicStyles
  theme: Theme
  radiusTargets: WeakMap<SVGCircleElement, number>
}) {
  const createEnterDuration = (enter: d3.Selection<d3.EnterElement, ComputedDatumMultivariate, SVGGElement, any>) => {
    const enterSize = enter.size()
    const eachDuration = styles.transitionDuration / enterSize
    return eachDuration
  }
  // enterDuration
  let enterDuration = 0

  graphicGSelection
    .each((categoryData, categoryIndex, g) => {
      d3.select(g[categoryIndex])
        .selectAll<SVGGElement, ComputedDatumMultivariate>('g')
        .data(bubbleData[categoryIndex], d => d.id)
        .join(
          enter => {
            // enterDuration
            enterDuration = createEnterDuration(enter)
    
            return enter
              .append('g')
              .classed(circleGClassName, true)     
          },
          update => update,
          exit => exit.remove()
        )
        .attr('transform', d => `translate(${d.axisX}, ${d.axisY})`)
        .each((d, i, g) => {
          const circle = d3.select(g[i])
            .selectAll<SVGCircleElement, BubbleDatum>('circle')
            .data([d])
            .join<SVGCircleElement>(
              enter => {
                const mark = enter.append<SVGCircleElement>('circle')
                  .style('cursor', 'pointer')
                  .style('vector-effect', 'non-scaling-stroke')
                  .classed(circleClassName, true)
                  .attr('opacity', 0)
                mark.transition()
                  .delay((_d, _i) => {
                    return i * enterDuration
                  })
                  .attr('opacity', _d => _d.opacity)
                return mark
              },
              update => {
                update
                  .transition()
                  .duration(styles.transitionDuration)
                  // .attr('cx', d => d.axisX)
                  // .attr('cy', d => d.axisY)
                  .attr('opacity', _d => _d.opacity)
                return update
              },
              exit => exit.remove()
            )
            .attr('fill', (d, i) => getDatumColor({ datum: d, colorType: layerParams.fillColorType, theme }))
            .attr('stroke', (d, i) => getDatumColor({ datum: d, colorType: layerParams.strokeColorType, theme }))
            .attr('stroke-width', layerParams.strokeWidth)
            .style('transform', 'var(--orb-series-inverse, scale(1)) var(--orb-graphic-inverse, scale(1))')
          circle.each(function (datum) {
            const previous = radiusTargets.get(this)
            if (previous === datum.r && styles.transitionDuration > 0) return
            radiusTargets.set(this, datum.r)
            const mark = d3.select(this).interrupt('radius')
            if (previous === undefined || styles.transitionDuration === 0) mark.attr('r', datum.r)
            else mark.transition('radius').duration(styles.transitionDuration)
              .ease(getD3TransitionEase(styles.transitionEase)).attr('r', datum.r)
          })
        })
    })

  const graphicCircleSelection: d3.Selection<SVGRectElement, BubbleDatum, SVGGElement, unknown>  = graphicGSelection.selectAll(`circle.${circleClassName}`)

  return graphicCircleSelection
}

function highlightBubbles ({ selection, ids, styles }: {
  selection: d3.Selection<SVGGElement, BubbleDatum, any, any>
  ids: string[]
  styles: GraphicStyles
}) {
  selection.interrupt('highlight')
  if (!ids.length) {
    // remove highlight
    selection
      .transition('highlight')
      .duration(200)
      .style('opacity', d => d.opacity)
    // selection
    //   .attr('stroke-width', layerParams.strokeWidth)

    return
  }
  
  selection
    .each((d, i, n) => {
      if (ids.includes(d.id)) {
        const dot = d3.select<SVGGElement, BubbleDatum>(n[i])
        dot
          .style('opacity', d => d.opacity)
          .transition('highlight')
          .duration(200)
        // dot
        //   .attr('stroke-width', layerParams.strokeWidthWhileHighlight)
      } else {
        const dot = d3.select(n[i])
        dot
          .style('opacity', styles.unhighlightedOpacity)
          .transition('highlight')
          .duration(200)
        // dot
        //   .attr('stroke-width', layerParams.strokeWidth)
        
      }
    })
}

function renderClipPath ({ defsSelection, clipPathData }: {
  defsSelection: d3.Selection<SVGDefsElement, any, any, any>
  clipPathData: ClipPathDatum[]
}) {
  const clipPath = defsSelection
    .selectAll<SVGClipPathElement, Layout>('clipPath')
    .data(clipPathData)
    .join(
      enter => {
        return enter
          .append('clipPath')
      },
      update => update,
      exit => exit.remove()
    )
    .attr('id', d => d.id)
    .each((d, i, g) => {
      const rect = d3.select(g[i])
        .selectAll<SVGRectElement, typeof d>('rect')
        .data([d])
        .join('rect')
        .attr('x', 0)
        .attr('y', 0)
        .attr('width', _d => _d.width)
        .attr('height', _d => _d.height)
    })

}


// 泡泡的半徑與透明度（svg 與 canvas 版共用）
function bubbleDataObservable ({ context, layerParams$, destroy$ }: {
  context: ScatterPlotExtendContext
  layerParams$: Observable<ScatterPlotBubbleParams>
  destroy$: Subject<unknown>
}): Observable<BubbleDatum[][]> {
  const filteredValueList$ = context.filteredXYMinMaxData$.pipe(
    takeUntil(destroy$),
    map(data => data.datumList.flat().map(d => d.multivariate[2]?.value ?? 0)),
    shareReplay(1)
  )

  const filteredMinMaxValue$ = context.filteredXYMinMaxData$.pipe(
    takeUntil(destroy$),
    map(data => {
      return getMinMax(data.datumList.flat().map(d => d.multivariate[2]?.value ?? 0))
    })
  )

  const opacityScale$ = combineLatest({
    filteredMinMaxValue: filteredMinMaxValue$,
    layerParams: layerParams$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0),
    map(data => {
      return d3.scaleLinear()
        .domain(data.filteredMinMaxValue)
        .range(data.layerParams.opacityRange)
    })
  )

  // 虛擬大圓（所有小圓聚合起來的大圓）的半徑
  const totalR$ = combineLatest({
    layout: context.layout$,
    layerParams: layerParams$
  }).pipe(
    takeUntil(destroy$),
    map(data => {
      // 場景最短邊
      const fullRadius = Math.min(...[data.layout.width, data.layout.height]) / 2
      return fullRadius * data.layerParams.sizeFactor
    })
  )

  const totalValue$ = filteredValueList$.pipe(
    takeUntil(destroy$),
    map(data => {
      return data.reduce((acc, current) => acc + current, 0)
    }),
    filter(data => data > 0) // 避免後續計算scale的時候發生問題
  )

  const radiusScale$ = combineLatest({
    totalR: totalR$,
    totalValue: totalValue$,
    layerParams: layerParams$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0),
    map(data => {
      // console.log({ totalR: data.totalR, totalValue: data.totalValue })
      return d3.scalePow()
        .domain([0, data.totalValue])
        .range([0, data.totalR])
        .exponent(data.layerParams.sizeScaleType === 'area'
          ? 0.5 // 數值映射面積（0.5為取平方根）
          : 1 // 數值映射半徑
        )
    })
  )

  const scaleFactor$ = combineLatest({
    radiusScale: radiusScale$,
    layerParams: layerParams$,
    totalR: totalR$,
    filteredValueList: filteredValueList$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0),
    map(data => {
      return data.layerParams.sizeScaleType === 'area'
        ? 1
        // 當數值映射半徑時，多個小圓的總面積會小於大圓的面積，所以要計算縮放比例
        : (() => {
          const totalArea = data.totalR * data.totalR * Math.PI
          return Math.sqrt(totalArea / d3.sum(data.filteredValueList, d => Math.PI * Math.pow(data.radiusScale(d), 2)))
        })()
    })
  )

  const bubbleData$ = combineLatest({
    visibleComputedXYData: context.visibleComputedXYData$,
    opacityScale: opacityScale$,
    radiusScale: radiusScale$,
    scaleFactor: scaleFactor$,
    layerParams: layerParams$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0),
    map(data => {
      return data.visibleComputedXYData.map(category => {
        return category.map(_d => {
          const d: BubbleDatum = _d as BubbleDatum
          d.r = data.radiusScale(d.multivariate[2].value) * data.scaleFactor * adjustmentFactor
          d.opacity = data.opacityScale(d.multivariate[2].value)
          return d
        })
      })
    })
  )

  return bubbleData$
}

// 每個 category 的 reverseScale（同 SVG 版）
function graphicReverseScaleObservable (context: ScatterPlotExtendContext, destroy$: Subject<unknown>): Observable<[number, number][]> {
  return combineLatest({
    computedData: context.computedData$,
    graphicReverseScale: context.graphicReverseScale$
  }).pipe(
    takeUntil(destroy$),
    debounceTime(0),
    map(data => {
      return data.computedData.map((series, categoryIndex) => {
        return data.graphicReverseScale[categoryIndex]
      })
    })
  )
}

export const Bubble = defineLayer<ScatterPlotExtendContext, ScatterPlotPluginParams, ScatterPlotBubbleParams>({
  name: layerName,
  reuseSetupOnParamsChange: true,
  defaultParams: DEFAULT_SCATTER_PLOT_BUBBLE_PARAMS,
  layerIndex: LAYER_INDEX_OF_GRAPHIC_COVER,
  initShow: false,
  validator: (params) => {
    const result = validateObject(params, {
      // radius: {
      //   toBeTypes: ['number']
      // },
      fillColorType: {
        toBeOption: 'ColorType',
      },
      strokeColorType: {
        toBeOption: 'ColorType',
      },
      strokeWidth: {
        toBeTypes: ['number']
      },
      opacityRange: {
        toBeTypes: ['number[]']
      },
      sizeScaleType: {
        toBe: 'SizeScaleType',
        test: (value) => {
          return value === 'area' || value === 'radius'
        }
      },
      sizeFactor: {
        toBeTypes: ['number']
      }
    })
    return result
  },
  setup: {
    svg: ({ svgG, pluginParams$, layerParams$, context }) => {

      // const subscription = layerParams$.subscribe((params) => {
      //   // Handle params update
      // })

      // context.seriesData$.subscribe((data) => {
      //   // Handle series data update
      //   console.log(data)
      // })
      const destroy$ = new Subject()

      context.layout$
        .pipe(
          takeUntil(destroy$)
        )
        .subscribe(layout => {
          d3.select(svgG)
            .attr('transform', `translate(${layout.left}, ${layout.top})`)
        })

      const clipPathID = createUniID(pluginName, layerName, 'clipPath-box')
      const circleGClassName = createClassName(pluginName, layerName, 'circleG')
      const circleClassName = createClassName(pluginName, layerName, 'circle')

      const {
        seriesSelection$,
        axesSelection$,
        defsSelection$,
        graphicGSelection$
      } = multivariateSelectionsObservable({
        selection: d3.select(svgG),
        pluginName,
        layerName,
        clipPathID,
        seriesLabels$: context.seriesLabels$,
        containerPosition$: context.containerPosition$,
        graphicTransform$: context.graphicTransform$,
        screenSpaceRadius: true
      })

      const radiusTargets = new WeakMap<SVGCircleElement, number>()

      const clipPathSubscription = combineLatest({
        defsSelection: defsSelection$,
        layout: context.layout$,
      }).pipe(
        takeUntil(destroy$),
        debounceTime(0),
      ).subscribe(data => {
        // 外層的遮罩
        const clipPathData = [{
          id: clipPathID,
          width: data.layout.width,
          height: data.layout.height
        }]
        renderClipPath({
          defsSelection: data.defsSelection,
          clipPathData,
        })
      })

      const bubbleData$ = bubbleDataObservable({ context, layerParams$, destroy$ })


      const graphicSelection$ = combineLatest({
        graphicGSelection: graphicGSelection$,
        // visibleComputedLayoutData: context.visibleComputedLayoutData$,
        bubbleData: bubbleData$,
        theme: context.theme$,
        styles: pluginParams$.pipe(
          map(params => params.styles)
        ),
        layerParams: layerParams$,
      }).pipe(
        takeUntil(destroy$),
        debounceTime(0),
        map(data => {
          return renderDots({
            graphicGSelection: data.graphicGSelection,
            circleGClassName,
            circleClassName,
            bubbleData: data.bubbleData,
            layerParams: data.layerParams,
            styles: data.styles,
            theme: data.theme,
            radiusTargets
          })
        })
      )

      const valueLabels$ = context.encoding$.pipe(
        takeUntil(destroy$),
        map(encoding => {
          return [
            encoding.multivariate[0].name ?? 'X',
            encoding.multivariate[1].name ?? 'Y',
            encoding.multivariate[2].name ?? 'Value'
          ]
        }),
        distinctUntilChanged((a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2])
      )

      const highlightTarget$ = pluginParams$.pipe(
        takeUntil(destroy$),
        map(d => d.styles.highlightTarget),
        distinctUntilChanged()
      )

      combineLatest({
        graphicSelection: graphicSelection$,
        computedData: context.computedData$,
        // CategoryDataMap: context.CategoryDataMap$,
        highlightTarget: highlightTarget$,
        valueLabels: valueLabels$
      }).pipe(
        takeUntil(destroy$),
        debounceTime(0),
      ).subscribe(data => {

        data.graphicSelection
          .on('mouseover', (event, datum) => {
            // event.stopPropagation()
            // console.log({
            //   type: 'multivariate',
            //   eventName: 'mouseover',
            //   pluginName,
            //   highlightTarget: data.highlightTarget,
            //   datum,
            //   category: data.CategoryDataMap.get(datum.categoryLabel)!,
            //   categoryIndex: datum.categoryIndex,
            //   categoryLabel: datum.categoryLabel,
            //   data: data.computedData,
            //   event,
            // })
            context.eventTrigger$.next({
              // type: 'multivariate',
              // eventName: 'mouseover',
              // pluginName,
              // highlightTarget: data.highlightTarget,
              // valueDetail: [
              //   {
              //     value: datum.value[0],
              //     valueIndex: 0,
              //     valueLabel: data.valueLabels[0]
              //   },
              //   {
              //     value: datum.value[1],
              //     valueIndex: 1,
              //     valueLabel: data.valueLabels[1]
              //   },
              //   {
              //     value: datum.value[2],
              //     valueIndex: 2,
              //     valueLabel: data.valueLabels[2]
              //   }
              // ],
              // datum,
              // category: data.CategoryDataMap.get(datum.categoryLabel)!,
              // categoryIndex: datum.categoryIndex,
              // categoryLabel: datum.categoryLabel,
              // data: data.computedData,
              // event,
              eventName: 'mouseover',
              pluginName,
              layerName,
              target: datum,
              event
            })
          })
          .on('mousemove', (event, datum) => {
            // event.stopPropagation()

            context.eventTrigger$.next({
              // type: 'multivariate',
              // eventName: 'mousemove',
              // pluginName,
              // highlightTarget: data.highlightTarget,
              // valueDetail: [
              //   {
              //     value: datum.value[0],
              //     valueIndex: 0,
              //     valueLabel: data.valueLabels[0]
              //   },
              //   {
              //     value: datum.value[1],
              //     valueIndex: 1,
              //     valueLabel: data.valueLabels[1]
              //   },
              //   {
              //     value: datum.value[2],
              //     valueIndex: 2,
              //     valueLabel: data.valueLabels[2]
              //   }
              // ],
              // datum,
              // category: data.CategoryDataMap.get(datum.categoryLabel)!,
              // categoryIndex: datum.categoryIndex,
              // categoryLabel: datum.categoryLabel,
              // data: data.computedData,
              // event,
              eventName: 'mousemove',
              pluginName,
              layerName,
              target: datum,
              event
            })
          })
          .on('mouseout', (event, datum) => {
            // event.stopPropagation()

            context.eventTrigger$.next({
              // type: 'multivariate',
              // eventName: 'mouseout',
              // pluginName,
              // highlightTarget: data.highlightTarget,
              // valueDetail: [
              //   {
              //     value: datum.value[0],
              //     valueIndex: 0,
              //     valueLabel: data.valueLabels[0]
              //   },
              //   {
              //     value: datum.value[1],
              //     valueIndex: 1,
              //     valueLabel: data.valueLabels[1]
              //   },
              //   {
              //     value: datum.value[2],
              //     valueIndex: 2,
              //     valueLabel: data.valueLabels[2]
              //   }
              // ],
              // datum,
              // category: data.CategoryDataMap.get(datum.categoryLabel)!,
              // categoryIndex: datum.categoryIndex,
              // categoryLabel: datum.categoryLabel,
              // data: data.computedData,
              // event,
              eventName: 'mouseout',
              pluginName,
              layerName,
              target: datum,
              event
            })
          })
          .on('click', (event, datum) => {
            // event.stopPropagation()

            context.eventTrigger$.next({
              // type: 'multivariate',
              // eventName: 'click',
              // pluginName,
              // highlightTarget: data.highlightTarget,
              // valueDetail: [
              //   {
              //     value: datum.value[0],
              //     valueIndex: 0,
              //     valueLabel: data.valueLabels[0]
              //   },
              //   {
              //     value: datum.value[1],
              //     valueIndex: 1,
              //     valueLabel: data.valueLabels[1]
              //   },
              //   {
              //     value: datum.value[2],
              //     valueIndex: 2,
              //     valueLabel: data.valueLabels[2]
              //   }
              // ],
              // datum,
              // category: data.CategoryDataMap.get(datum.categoryLabel)!,
              // categoryIndex: datum.categoryIndex,
              // categoryLabel: datum.categoryLabel,
              // data: data.computedData,
              // event,
              eventName: 'click',
              pluginName,
              layerName,
              target: datum,
              event
            })
          })

      })

      combineLatest({
        graphicSelection: graphicSelection$,
        highlight: context.highlight$.pipe(
          map(data => data.map(d => d.id))
        ),
        styles: pluginParams$.pipe(
          map(params => params.styles)
        ),
      }).pipe(
        takeUntil(destroy$),
        switchMap(async d => d)
      ).subscribe(data => {
        highlightBubbles({
          selection: data.graphicSelection,
          ids: data.highlight,
          styles: data.styles
        })
      })

      // graphicGSelection$.subscribe(data => {
      //   console.log('graphicGSelection$', data)
      // })

      // context.visibleComputedLayoutData$.subscribe(data => {
      //   console.log('visibleComputedLayoutData$', data)
      // })

      // context.fullChartParams$.subscribe(data => {
      //   console.log('fullChartParams$', data)
      // })

      // layerParams$.subscribe(data => {
      //   console.log('layerParams$', data)
      // })

      return () => {
        destroy$.next(undefined)
        d3.select(svgG).selectAll('circle').interrupt('radius')
      }
    },
    canvas: ({ canvas, pluginParams$, layerParams$, context }) => {
      const destroy$ = new Subject()
      const bubbleData$ = bubbleDataObservable({ context, layerParams$, destroy$ })
      const unsubscribe = createBaseScatterCircleCanvas<BubbleDatum>({
        canvas,
        animateRadius: true,
        pluginName,
        layerName,
        size$: context.size$,
        layout$: context.layout$,
        seriesLabels$: context.seriesLabels$,
        containerPosition$: context.containerPosition$,
        graphicTransform$: context.graphicTransform$,
        graphicReverseScale$: graphicReverseScaleObservable(context, destroy$),
        circleData$: bubbleData$.pipe(
          map(data => data.map(category => category.map(d => ({ datum: d, r: d.r, opacity: d.opacity }))))
        ),
        params$: layerParams$,
        theme$: context.theme$,
        styles$: pluginParams$.pipe(
          map(params => params.styles)
        ),
        highlight$: context.highlight$,
        eventTrigger$: context.eventTrigger$
      })
      return () => {
        destroy$.next(undefined)
        unsubscribe()
      }
    }
  }
})

'use client'

import { useState, useEffect, useRef } from 'react'
import type { RawData } from '@orbcharts/core'
import { classic } from '@orbcharts/theme-basic'
import { OrbCharts } from '@orbcharts/core'
import { ScatterPlot, Tooltip, Legend } from '@orbcharts/plugin-basic'

const rawData: RawData = [
  { series: 'A', x: 30, y: 10, z: 10, category: 'North', name: 'a' },
  { series: 'A', x: 50, y: 20, z: 20, category: 'South', name: 'b' },
  { series: 'B', x: 70, y: 30, z: 30, category: 'North', name: 'c' },
  { series: 'A', x: 20, y: 40, z: 40, category: 'North', name: 'd' },
  { series: 'C', x: 45, y: 50, z: 50, category: 'North', name: 'e' },
  { series: 'D', x: 85, y: 60, z: 60, category: 'North', name: 'f' },
  { series: 'C', x: 45, y: 50, z: 50, category: 'South', name: 'g' },
  { series: 'D', x: 85, y: 60, z: 60, category: 'South', name: 'h' },
]

export default function ScatterPlotPage() {

  const domRef = useRef<HTMLDivElement | null>(null)
  const chartRef = useRef<OrbCharts | null>(null)

  useEffect(() => {
    
    // console.log(domRef.current)

    const scatterPlugin = new ScatterPlot({
      separateBy: 'category',
      container: { columns: 2, rows: 1 },
      PanelLabel: {},
      Bubble: {},
      XYAxes: {
        xAxis: { title: 'X' },
        yAxis: { title: 'Y', titlePosition: 'center' }
      },
      XYGuide: {},
      XZoom: {}
      // styles: {
      //   padding: {
      //     top: 60,
      //     right: 60,
      //     bottom: 60,
      //     left: 60
      //   },
      //   highlightTarget: 'datum',
      //   highlightDefault: null,
      //   unhighlightedOpacity: 0.3,
      //   transitionDuration: 800,
      //   transitionEase: 'easeCubic'
      // },
      // visibleFilter: (datum: any) => true,
      // sort: null,
      // // seriesLabels: [],
      // container: {
      //   columns: 1,
      //   rows: 1,
      //   columnGap: 'auto',
      //   rowGap: 'auto',
      // },
      // // sumSeries: false,
      // datasetIndex: 0
    })

    const tooltip = new Tooltip({
      Tooltip: {}
    })

    const legend = new Legend({
      Legend: {}
    })

    const chart = new OrbCharts(domRef.current!, {
      data: rawData,
      encoding: {
        // value: {
        //   sort: 'asc'
        // },
        // color: {
        //   from: 'category'
        // }
      },
      // plugins: [],
      theme: classic,
      plugins: [scatterPlugin, tooltip, legend]
    })

    // seriesPlugin.updateParams({
    //   Pie: {
    //     outerRadius: 0.85,
    //     innerRadius: 0.5,
    //     outerRadiusWhileHighlight: 0.9,
    //     startAngle: 0,
    //     endAngle: 6.283185307179586,
    //     padAngle: 0,
    //     strokeColorType: "background",
    //     strokeWidth: 1,
    //     cornerRadius: 0
    //   },
    // })

    // seriesPlugin.showOnly(['Pie'])
    
    // chart.updateEncoding({})
    // chart.updateTheme({})
    // chart.setPlugins([seriesPlugin])
    // chart.setData(rawData)
    const subscription = chart.context.seriesData$.subscribe(data => {
      console.log('Series Data Updated:', data)
    })

    // chart.context.encoding$.subscribe(encoding => {
    //   console.log('Encoding Updated:', encoding)
    // })
    
    // console.log(chart)

    return () => {
      subscription.unsubscribe()
      chart.destroy()
    }

  }, [])

  return <div ref={domRef}></div>
}
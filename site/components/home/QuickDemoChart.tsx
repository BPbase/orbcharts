'use client'

import { useEffect, useRef } from 'react'
import { useLocale } from 'next-intl'
import { OrbCharts } from '@orbcharts/core'
import { pulsar } from '@orbcharts/theme-basic'
import type { PluginEntity } from '@orbcharts/core'
import {
  GridPlot,
  PartitionPlot,
  ScatterPlot,
  PolarPlot,
  NetworkPlot,
  HierarchyPlot,
  Tooltip,
  Legend,
} from '@orbcharts/plugin-basic'
import {
  homeDemoData,
  demoViews,
  companyAxes,
  financialAxes,
  defaultEncoding,
  type DemoViewKey,
} from '@/lib/home-demo-data'

interface Props {
  view: DemoViewKey
}

/** 每個展示視圖對應的資料 + Encoding + Plugin 組合；切換視圖時一併替換 */
const viewConfig: Record<
  DemoViewKey,
  { plugins: (locale: string) => PluginEntity<any, any, any>[] }
> = {
  bar: {
    plugins: locale => [new GridPlot({ Bar: {}, ...companyAxes(locale) }), new Tooltip(), new Legend()],
  },
  bubble: {
    plugins: () => [new PartitionPlot({ Bubble: {} }), new Tooltip(), new Legend()],
  },
  xyBubble: {
    plugins: locale => [new ScatterPlot({ Bubble: {}, ...financialAxes(locale) }), new Tooltip(), new Legend()],
  },
  categoricalBubble: {
    plugins: locale => [
      new GridPlot({ CategoryBubble: {}, ...companyAxes(locale) }),
      new Tooltip(),
      new Legend(),
    ],
  },
  radar: {
    plugins: locale => [new PolarPlot({ Radar: {}, PolarAxis: companyAxes(locale).ValueAxis }), new Tooltip(), new Legend()],
  },
  waffle: {
    plugins: () => [new PartitionPlot({ Waffle: {} }), new Tooltip(), new Legend()],
  },
  rose: {
    plugins: () => [new PartitionPlot({ Rose: {}, RoseLabel: {} }), new Tooltip(), new Legend()],
  },
  networkBubble: {
    plugins: () => [new NetworkPlot({ graphicRenderer: 'svg', ForceDirectedBubble: {} }), new Tooltip(), new Legend()],
  },
  treeMap: {
    plugins: () => [new HierarchyPlot(), new Tooltip(), new Legend()],
  },
}

/**
 * 快速展示圖表本體：建立一次 OrbCharts 實例，
 * 切換視圖時以 setData() + setPlugins() 同時換資料與圖表類型——
 * 具象化「同一組資料，切換出 9 種圖表」。
 * 本元件以 next/dynamic（ssr: false）載入，僅在 client 執行。
 */
export default function QuickDemoChart({ view }: Props) {
  const viewInfo = demoViews.find(item => item.key === view)!
  const locale = useLocale()
  const data = homeDemoData(locale)[viewInfo.dataset]
  const encoding = 'encoding' in viewInfo ? viewInfo.encoding : defaultEncoding
  const domRef = useRef<HTMLDivElement | null>(null)
  const chartRef = useRef<InstanceType<typeof OrbCharts> | null>(null)

  // 建立圖表（一次）
  useEffect(() => {
    if (!domRef.current) return
    const chart = new OrbCharts(domRef.current, {
      data,
      encoding,
      theme: pulsar,
      plugins: viewConfig[view].plugins(locale),
    })
    chartRef.current = chart
    return () => {
      chartRef.current = null
      chart.destroy()
    }
  }, [])

  // 切換視圖：同時替換資料與 Plugin（掛載後的初始視圖已由上方的建立效果處理，
  // 這裡只處理「之後」的切換，藉此驗證 createChart.ts 的 destroy() 修正是否已
  // 讓建構子自己的初始渲染變得可靠，不必再靠這個效果補一次）
  const isFirstView = useRef(true)
  useEffect(() => {
    if (isFirstView.current) {
      isFirstView.current = false
      return
    }
    const chart = chartRef.current
    if (!chart) return
    chart.setData(data)
    chart.updateEncoding(encoding)
    chart.setPlugins(viewConfig[view].plugins(locale))
  }, [view, data, encoding, locale])

  // relative：OrbCharts 的 SVG 為 position:absolute，容器必須是 positioned ancestor
  return <div ref={domRef} className="relative h-full w-full" />
}

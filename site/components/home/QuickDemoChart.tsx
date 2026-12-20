'use client'

import { useAppearance } from '@/components/layout/useAppearance'
import { useEffect, useEffectEvent, useRef } from 'react'
import { useHomeData } from './HomeData'
import { useLocale } from 'next-intl'
import { OrbCharts } from '@orbcharts/core'
import { pulsar } from '@orbcharts/theme-basic'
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
  homeEncoding,
  demoViews,
  companyAxes,
  financialAxes,

  type DemoViewKey,
} from '@/lib/home-demo-data'

interface Props {
  view: DemoViewKey
}

/** 每個展示視圖對應的資料 + Encoding + Plugin 組合；切換視圖時一併替換 */
const viewConfig: Record<
  DemoViewKey,
  { plugins: (locale: string) => Parameters<OrbCharts['setPlugins']>[0] }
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
  const data = useHomeData().datasets[viewInfo.dataset]
  const installed = useRef<{ locale: string, view: DemoViewKey } | null>(null)
  const domRef = useRef<HTMLDivElement | null>(null)
  const { mode } = useAppearance()
  const chartRef = useRef<InstanceType<typeof OrbCharts> | null>(null)

  // 只在建立時取當前視圖，後續更新沿用同一個圖表實例。
  const initialView = useEffectEvent(() => ({ locale, view, mode }))
  useEffect(() => {
    if (!domRef.current) return
    const { locale, view, mode } = initialView()
    const chart = new OrbCharts(domRef.current, {
      encoding: homeEncoding(locale, view),
      theme: { ...pulsar, colorScheme: mode },
      plugins: viewConfig[view].plugins(locale),
    })
    installed.current = { locale, view }
    chartRef.current = chart
    return () => {
      chartRef.current = null
      chart.destroy()
    }
  }, [])

  useEffect(() => {
    const chart = chartRef.current
    if (chart && chart.getTheme().colorScheme !== mode) chart.updateTheme({ colorScheme: mode })
  }, [mode])
  useEffect(() => { chartRef.current?.setData(data) }, [data])
  useEffect(() => {
    const chart = chartRef.current
    if (!chart || (installed.current?.locale === locale && installed.current.view === view)) return
    installed.current = { locale, view }
    chart.updateEncoding(homeEncoding(locale, view))
    chart.setPlugins(viewConfig[view].plugins(locale))
  }, [locale, view])

  // relative：OrbCharts 的 SVG 為 position:absolute，容器必須是 positioned ancestor
  return <div ref={domRef} className="relative h-full w-full" />
}

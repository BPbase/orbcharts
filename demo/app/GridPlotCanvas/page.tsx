'use client'

// GridPlot 的 graphicRenderer 參數：大量資料時以 canvas 繪製 Bar，可在執行期切換 svg / canvas 比較
import { useEffect, useRef, useState } from 'react'
import type { RawData } from '@orbcharts/core'
import { classic } from '@orbcharts/theme-basic'
import { OrbCharts } from '@orbcharts/core'
import { GridPlot, Tooltip } from '@orbcharts/plugin-basic'

function makeData (categories: number, series: number): RawData {
  const data: { series: string, category: string, value: number }[] = []
  for (let s = 0; s < series; s++) {
    for (let c = 0; c < categories; c++) {
      data.push({ series: `S${s}`, category: `C${c}`, value: Math.round(50 + 40 * Math.sin(c / 37 + s) + 10 * Math.sin(c * 1.7 + s * 3)) })
    }
  }
  return data
}

export default function GridPlotCanvasPage () {
  const domRef = useRef<HTMLDivElement | null>(null)
  const plotRef = useRef<InstanceType<typeof GridPlot> | null>(null)
  const chartRef = useRef<OrbCharts | null>(null)
  const [renderer, setRenderer] = useState<'svg' | 'canvas'>('canvas')
  const [categories, setCategories] = useState(5000)

  useEffect(() => {
    const gridPlot = new GridPlot({
      Bar: {},
      CategoryAxis: { ticks: 'auto' },
      ValueAxis: {},
      CategoryZoom: {},
      graphicRenderer: 'canvas'
    })
    const chart = new OrbCharts(domRef.current!, {
      theme: classic,
      data: makeData(5000, 3),
      plugins: [gridPlot, new Tooltip()]
    })
    plotRef.current = gridPlot
    chartRef.current = chart
    return () => chart.destroy()
  }, [])

  const switchRenderer = (value: 'svg' | 'canvas') => {
    setRenderer(value)
    plotRef.current?.updateParams({ graphicRenderer: value })
  }

  const switchCategories = (value: number) => {
    setCategories(value)
    chartRef.current?.setData(makeData(value, 3))
  }

  return (
    <div>
      <div style={{ display: 'flex', gap: 8, padding: 8 }}>
        graphicRenderer:
        {(['svg', 'canvas'] as const).map(value => (
          <button key={value} onClick={() => switchRenderer(value)} style={{ fontWeight: renderer === value ? 'bold' : 'normal' }}>{value}</button>
        ))}
        categories × 3 series:
        {[100, 5000, 20000].map(value => (
          <button key={value} onClick={() => switchCategories(value)} style={{ fontWeight: categories === value ? 'bold' : 'normal' }}>{value}</button>
        ))}
        （滑鼠滾輪縮放）
      </div>
      <div ref={domRef} style={{ width: '100%', height: '80vh' }} />
    </div>
  )
}

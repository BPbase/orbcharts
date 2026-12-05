'use client'

// RacingPlot 的 RacingBubble（T-ORB-RACE，範例 #80）：競賽泡泡，逐幀變大、以力導向重新聚集
// 可在執行期切換 graphicRenderer（svg / canvas），也可暫停自動播放後逐幀檢查
import { useEffect, useRef, useState } from 'react'
import type { RawData } from '@orbcharts/core'
import { classic } from '@orbcharts/theme-basic'
import { OrbCharts } from '@orbcharts/core'
import { RacingPlot, Tooltip } from '@orbcharts/plugin-basic'

const years = Array.from({ length: 12 }, (_, i) => String(2014 + i))
// 各城市的人口（萬人），以不同的成長率逐年變化
const cities: [string, number, number][] = [
  ['台北', 270, 0.98], ['新北', 390, 1.01], ['桃園', 205, 1.03], ['台中', 270, 1.02],
  ['台南', 188, 0.995], ['高雄', 278, 0.99], ['新竹', 80, 1.04], ['基隆', 37, 0.985],
  ['嘉義', 27, 0.99], ['宜蘭', 46, 1.0]
]
const data: RawData = cities.flatMap(([city, base, rate]) => years.map((year, i) => ({
  series: city,
  category: year,
  value: Math.round(base * Math.pow(rate, i) * (1 + i * 0.04))
})))

export default function RacingBubblePage () {
  const domRef = useRef<HTMLDivElement | null>(null)
  const plotRef = useRef<InstanceType<typeof RacingPlot> | null>(null)
  const [renderer, setRenderer] = useState<'svg' | 'canvas'>('canvas')

  useEffect(() => {
    const plot = new RacingPlot({ RacingBubble: {}, CounterText: {}, graphicRenderer: 'canvas', autoplay: true, loop: true })
    const chart = new OrbCharts(domRef.current!, {
      theme: classic,
      data,
      plugins: [plot, new Tooltip()]
    })
    plotRef.current = plot
    return () => chart.destroy()
  }, [])

  const update = (params: Record<string, any>) => plotRef.current?.updateParams(params)

  return (
    <div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, padding: 8, alignItems: 'center' }}>
        graphicRenderer:
        {(['svg', 'canvas'] as const).map(value => (
          <button key={value} data-renderer={value} onClick={() => { setRenderer(value); update({ graphicRenderer: value }) }} style={{ fontWeight: renderer === value ? 'bold' : 'normal' }}>{value}</button>
        ))}
        autoplay:
        <button data-autoplay="true" onClick={() => update({ autoplay: true })}>播放</button>
        <button data-autoplay="false" onClick={() => update({ autoplay: false })}>暫停</button>
      </div>
      <div ref={domRef} style={{ width: '100%', height: '80vh' }} />
    </div>
  )
}

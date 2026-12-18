'use client'

import { useEffect, useRef } from 'react'
import type { RawData } from '@orbcharts/core'
import { classic } from '@orbcharts/theme-basic'
import { OrbCharts } from '@orbcharts/core'
import { RangePlot, Tooltip, Legend } from '@orbcharts/plugin-basic'

// 每月的最低～最高氣溫（示意資料）
const months = ['2025-01', '2025-02', '2025-03', '2025-04', '2025-05', '2025-06', '2025-07', '2025-08', '2025-09', '2025-10', '2025-11', '2025-12']
const data: RawData = [
  { city: '台北', low: [13, 14, 15, 19, 22, 25, 26, 26, 25, 21, 18, 14], high: [19, 20, 22, 26, 29, 32, 34, 34, 32, 28, 24, 21] },
  { city: '台中', low: [12, 13, 15, 19, 22, 24, 25, 25, 24, 21, 17, 13], high: [22, 23, 25, 28, 30, 32, 33, 33, 32, 30, 27, 23] }
].flatMap(row => months.map((month, i) => ({
  series: row.city,
  category: month,
  low: row.low[i],
  high: row.high[i]
})))

export default function RangePlotPage () {
  const domRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const rangePlot = new RangePlot({
      separateBy: 'series',
      container: { columns: 2, rows: 1 },
      PanelLabel: {},
      RangeBar: {
        rangeDimensions: ['low', 'high'],
        barRadius: true
      },
      CategoryAxis: { title: '月份' },
      CategoryGuide: {},
      CategoryZoom: {},
      ValueAxis: { title: '氣溫（°C）' }
    })

    const chart = new OrbCharts(domRef.current!, {
      theme: classic,
      data,
      encoding: {
        category: { type: 'time' },
        multivariate: [
          { from: 'low', name: 'low' },
          { from: 'high', name: 'high' }
        ]
      },
      plugins: [rangePlot, new Tooltip(), new Legend()]
    })

    return () => chart.destroy()
  }, [])

  return <div ref={domRef} style={{ width: '100%', height: '100vh' }}></div>
}

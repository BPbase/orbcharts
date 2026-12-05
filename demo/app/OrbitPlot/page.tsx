'use client'

// OrbitPlot（T-ORB-ORBIT，範例 #78、#79）：軌道泡泡圖（radiusBy: 'series'）、中心輻射泡泡圖（radiusBy: 'value'）
// 可在執行期切換 graphicRenderer（svg / canvas）與 radiusBy，確認兩版一致、切換時以動畫重新排列
import { useEffect, useRef, useState } from 'react'
import type { RawData } from '@orbcharts/core'
import { OrbitPlot, Tooltip, Legend } from '@orbcharts/plugin-basic'
import { classic } from '@orbcharts/theme-basic'
import { OrbCharts } from '@orbcharts/core'

// 太陽系概念的資料：三個軌道（內、中、外）上的專案，數值為人數
const orbitData: RawData = [
  ...[['核心團隊', 12], ['架構', 8], ['設計系統', 6]].map(([name, value]) => ({ series: '核心', name, value })),
  ...[['官網', 9], ['App', 14], ['後台', 7], ['資料', 10], ['客服', 5]].map(([name, value]) => ({ series: '產品', name, value })),
  ...[['合作夥伴', 4], ['社群', 6], ['講座', 3], ['開源', 5], ['媒體', 2], ['顧問', 3], ['外包', 8]].map(([name, value]) => ({ series: '外部', name, value }))
] as RawData

// 中心輻射：關注度越高越靠近中心
const radialData: RawData = [
  ['效能', 92], ['易用性', 85], ['文件', 70], ['價格', 64], ['整合', 58], ['客服', 45],
  ['穩定性', 88], ['安全性', 76], ['擴充性', 52], ['社群', 38], ['授權', 30], ['在地化', 24]
].map(([name, value], i) => ({ series: i % 2 ? '技術' : '服務', name, value })) as RawData

interface Example {
  id: string
  title: string
  data: RawData
  params: Record<string, any>
}

const examples: Example[] = [
  { id: '78', title: '#78 軌道泡泡圖（radiusBy: series）', data: orbitData, params: { OrbitRing: {}, OrbitBubble: {}, radiusBy: 'series' } },
  { id: '79', title: '#79 中心輻射泡泡圖（radiusBy: value）', data: radialData, params: { OrbitRing: {}, OrbitBubble: {}, radiusBy: 'value' } }
]

export default function OrbitPlotPage () {
  const domRef = useRef<HTMLDivElement | null>(null)
  const plotRef = useRef<InstanceType<typeof OrbitPlot> | null>(null)
  const [exampleId, setExampleId] = useState('78')
  const [renderer, setRenderer] = useState<'svg' | 'canvas'>('canvas')

  const example = examples.find(e => e.id === exampleId) ?? examples[0]

  useEffect(() => {
    const plot = new OrbitPlot({ ...example.params, graphicRenderer: renderer })
    const chart = new OrbCharts(domRef.current!, {
      theme: classic,
      data: example.data,
      plugins: [plot, new Tooltip(), new Legend()]
    })
    plotRef.current = plot
    return () => chart.destroy()
    // renderer 以 updateParams 在執行期切換，不重建圖表
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exampleId])

  const update = (params: Record<string, any>) => plotRef.current?.updateParams(params)

  return (
    <div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, padding: 8, alignItems: 'center' }}>
        <select value={exampleId} onChange={e => setExampleId(e.target.value)}>
          {examples.map(e => <option key={e.id} value={e.id}>{e.title}</option>)}
        </select>
        graphicRenderer:
        {(['svg', 'canvas'] as const).map(value => (
          <button key={value} data-renderer={value} onClick={() => { setRenderer(value); update({ graphicRenderer: value }) }} style={{ fontWeight: renderer === value ? 'bold' : 'normal' }}>{value}</button>
        ))}
        radiusBy:
        {(['series', 'value'] as const).map(value => (
          <button key={value} data-radius-by={value} onClick={() => update({ radiusBy: value })}>{value}</button>
        ))}
      </div>
      <div ref={domRef} style={{ width: '100%', height: '80vh' }} />
    </div>
  )
}

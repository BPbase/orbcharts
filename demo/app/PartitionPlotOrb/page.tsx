'use client'

// PartitionPlot 的 Orb 特色範例（T-ORB-PART，範例 #72、#82、#89）：
// 分群泡泡（Bubble 的 groupBy，執行期切換時以動畫重排）、水球（LiquidFill）、泡泡標籤雲（Bubble 的 labelOnly）
import { useEffect, useRef, useState } from 'react'
import type { RawData } from '@orbcharts/core'
import { classic } from '@orbcharts/theme-basic'
import { OrbCharts } from '@orbcharts/core'
import { PartitionPlot, Tooltip, Legend } from '@orbcharts/plugin-basic'

// 各部門的專案預算（三個 series）
const groupData: RawData = [
  ...[['官網改版', 320], ['App 開發', 540], ['會員系統', 260], ['金流串接', 180], ['資料平台', 420]]
    .map(([name, value]) => ({ series: '研發', name, value })),
  ...[['品牌活動', 280], ['社群經營', 160], ['廣告投放', 380], ['展覽', 120]]
    .map(([name, value]) => ({ series: '行銷', name, value })),
  ...[['客服中心', 240], ['教育訓練', 90], ['設備採購', 300], ['辦公室', 150], ['法務', 110], ['稽核', 70]]
    .map(([name, value]) => ({ series: '營運', name, value }))
] as RawData

// 單一百分比（完成 68%）
const liquidData: RawData = [{ series: '完成率', name: '已完成', value: 68 }]
// 多個 series 時每個 series 一個水球（separateSeries）
const liquidMultiData: RawData = [
  { series: '北區', name: '北區', value: 82 },
  { series: '中區', name: '中區', value: 47 },
  { series: '南區', name: '南區', value: 63 }
]

// 文字標籤雲：關鍵字與出現次數
const tagData: RawData = [
  ['資料視覺化', 120], ['儀表板', 96], ['力導向', 72], ['泡泡圖', 68], ['RxJS', 55], ['D3', 88],
  ['TypeScript', 80], ['Canvas', 46], ['SVG', 52], ['Plugin', 64], ['Layer', 40], ['動畫', 34],
  ['Tooltip', 28], ['Legend', 26], ['色彩', 30], ['語系', 18], ['時間軸', 22], ['縮放', 24]
].map(([name, value]) => ({ series: '關鍵字', category: name, name, value })) as RawData

interface Example {
  id: string
  title: string
  data: RawData
  params: Record<string, any>
  encoding?: Record<string, any>
}

const examples: Example[] = [
  { id: '72', title: '#72 分群泡泡圖（groupBy）', data: groupData, params: { Bubble: { groupBy: 'series' } } },
  { id: 'ranked', title: '排名泡泡圖', data: groupData, params: { Bubble: { groupBy: 'datum', groupLayout: 'grid', gridColumns: 5 } } },
  { id: 'grouped-ranked', title: '分群排名泡泡圖', data: groupData, params: { separateSeries: true, container: { columnAmount: 1, rowAmount: 3, rowGap: 8 }, Bubble: { groupBy: 'datum', groupLayout: 'grid', gridColumns: 6 } } },
  { id: '82', title: '#82 水球圖（LiquidFill）', data: liquidData, params: { LiquidFill: {} } },
  { id: '82-multi', title: '水球圖：多個 series（separateSeries）', data: liquidMultiData, params: { LiquidFill: {}, separateSeries: true, container: { columnAmount: 3, rowAmount: 1 } } },
  // 只有一個 series：每個關鍵字為一個 category，依 category 上色讓每個關鍵字不同色
  { id: '89', title: '#89 泡泡標籤雲（labelOnly）', data: tagData, params: { Bubble: { labelOnly: true } }, encoding: { color: { by: 'category' } } }
]

export default function PartitionPlotOrbPage () {
  const domRef = useRef<HTMLDivElement | null>(null)
  const plotRef = useRef<InstanceType<typeof PartitionPlot> | null>(null)
  const chartRef = useRef<OrbCharts | null>(null)
  const [exampleId, setExampleId] = useState('72')
  const [renderer, setRenderer] = useState<'svg' | 'canvas'>('canvas')

  const example = examples.find(e => e.id === exampleId) ?? examples[0]

  useEffect(() => {
    const plot = new PartitionPlot({ ...example.params, graphicRenderer: renderer })
    const chart = new OrbCharts(domRef.current!, {
      theme: classic,
      data: example.data,
      encoding: example.encoding,
      plugins: [plot, new Tooltip(), new Legend()]
    })
    plotRef.current = plot
    chartRef.current = chart
    return () => chart.destroy()
    // renderer 以 updateParams 在執行期切換，不重建圖表
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exampleId])

  const updatePlugin = (params: Record<string, any>) => plotRef.current?.updateParams(params)

  return (
    <div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, padding: 8, alignItems: 'center' }}>
        <select value={exampleId} onChange={e => setExampleId(e.target.value)}>
          {examples.map(e => <option key={e.id} value={e.id}>{e.title}</option>)}
        </select>
        graphicRenderer:
        {(['svg', 'canvas'] as const).map(value => (
          <button key={value} data-renderer={value} onClick={() => { setRenderer(value); updatePlugin({ graphicRenderer: value }) }} style={{ fontWeight: renderer === value ? 'bold' : 'normal' }}>{value}</button>
        ))}
        Bubble groupBy:
        {(['none', 'series', 'datum'] as const).map(value => (
          <button key={value} data-group={value} onClick={() => updatePlugin({ Bubble: { groupBy: value } })}>{value}</button>
        ))}
        {example.params.Bubble && <>
          排列：
          {(['natural', 'grid'] as const).map(value => (
            <button key={value} onClick={() => updatePlugin({ Bubble: { groupLayout: value } })}>{value}</button>
          ))}
          排名：
          {(['asc', 'desc'] as const).map(value => (
            <button key={value} onClick={() => updatePlugin({ Bubble: { sortOrder: value } })}>{value === 'asc' ? '由小到大' : '由大到小'}</button>
          ))}
          半徑比例尺：
          {(['area', 'radius'] as const).map(value => (
            <button key={value} onClick={() => updatePlugin({ Bubble: { arcScaleType: value } })}>{value}</button>
          ))}
        </>}
        水位：
        {[0, 30, 68, 100, 120].map(value => (
          <button key={value} data-level={value} onClick={() => chartRef.current?.setData([{ series: '完成率', name: '已完成', value }])}>{value}</button>
        ))}
      </div>
      <div ref={domRef} style={{ width: '100%', height: '80vh' }} />
    </div>
  )
}

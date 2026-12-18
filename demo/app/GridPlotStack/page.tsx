'use client'

// GridPlot 堆疊與長條變型（T-GRID-1，範例 #22–#28）：
// DivergingBar、StackedBar（stackNormalize、stackGroups、stackOffset）、StackedArea、mirrorSeries、階梯折線
// 可在執行期切換 graphicRenderer（svg / canvas）與堆疊參數，確認兩版一致、切換沒有殘留
import { useEffect, useRef, useState } from 'react'
import type { RawData } from '@orbcharts/core'
import { classic } from '@orbcharts/theme-basic'
import { OrbCharts } from '@orbcharts/core'
import { GridPlot, Tooltip, Legend } from '@orbcharts/plugin-basic'

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const quarters = ['2024Q1', '2024Q2', '2024Q3', '2024Q4', '2025Q1', '2025Q2']
const ageGroups = ['80+', '70-79', '60-69', '50-59', '40-49', '30-39', '20-29', '10-19', '0-9']

const toData = (series: string, categories: string[], values: number[]) =>
  values.map((value, i) => ({ series, category: categories[i], value }))

const profitLossData: RawData = [
  ...toData('Income', months, [420, 380, 460, 510, 490, 560, 610, 580, 530, 600, 650, 720]),
  ...toData('Expense', months, [-310, -350, -330, -380, -420, -400, -450, -470, -440, -430, -480, -520])
]

const channelData: RawData = [
  ...toData('Online', quarters, [1250, 1380, 1520, 1610, 1490, 1730]),
  ...toData('Marketplace', quarters, [980, 1050, 1190, 1260, 1310, 1420]),
  ...toData('Retail', quarters, [860, 820, 790, 850, 780, 760]),
  ...toData('Wholesale', quarters, [540, 610, 580, 640, 700, 690])
]

const groupedStackData: RawData = [
  ...toData('North-Online', quarters, [620, 680, 720, 790, 760, 840]),
  ...toData('North-Retail', quarters, [410, 400, 430, 470, 450, 460]),
  ...toData('South-Online', quarters, [480, 520, 560, 610, 640, 700]),
  ...toData('South-Retail', quarters, [520, 500, 490, 530, 510, 500])
]

const populationData: RawData = [
  ...toData('Male', ageGroups, [260, 640, 1480, 1830, 1920, 1790, 1530, 1210, 980]),
  ...toData('Female', ageGroups, [390, 760, 1560, 1870, 1930, 1760, 1460, 1130, 920])
]

// 含負值與缺值，確認堆疊的正負分開累加與分段
const mixedData: RawData = [
  ...toData('A', quarters, [300, 200, -150, 250, 400, 350]),
  ...toData('B', quarters, [-120, 180, 220, -200, 150, 100]),
  { series: 'C', category: '2024Q1', value: 150 },
  { series: 'C', category: '2024Q2', value: null as any },
  ...toData('C', quarters.slice(2), [180, 160, -90, 210])
]

interface Example {
  id: string
  title: string
  data: RawData
  params: Record<string, any>
}

const examples: Example[] = [
  { id: '22', title: '#22 正負值長條圖（DivergingBar）', data: profitLossData, params: { DivergingBar: {}, CategoryAxis: {}, ValueAxis: {}, CategoryZoom: {} } },
  { id: '23', title: '#23 橫向堆疊長條圖', data: channelData, params: { StackedBar: {}, CategoryAxis: {}, StackedValueAxis: {}, CategoryZoom: {}, direction: 'left-right' } },
  { id: '24', title: '#24 百分比堆疊長條圖（stackNormalize）', data: channelData, params: { StackedBar: {}, CategoryAxis: {}, StackedValueAxis: {}, CategoryZoom: {}, stackNormalize: true, valueScale: { scaleDomain: ['auto', 'auto'], scaleRange: [0, 1] } } },
  {
    id: '25',
    title: '#25 分組堆疊長條圖（stackGroups）',
    data: groupedStackData,
    params: { StackedBar: {}, CategoryAxis: {}, StackedValueAxis: {}, CategoryZoom: {}, stackGroups: [['North-Online', 'North-Retail'], ['South-Online', 'South-Retail']] }
  },
  { id: '26', title: '#26 人口金字塔（DivergingBar + mirrorSeries）', data: populationData, params: { DivergingBar: {}, CategoryAxis: {}, ValueAxis: {}, direction: 'left-right', mirrorSeries: ['Male'] } },
  { id: '27', title: '#27 堆疊區域圖（StackedArea）', data: channelData, params: { StackedArea: {}, CategoryAxis: {}, StackedValueAxis: {}, CategoryGuide: {}, CategoryZoom: {} } },
  { id: '28', title: '#28 階梯折線圖（curveStepAfter）', data: channelData, params: { Line: { lineCurve: 'curveStepAfter' }, Point: {}, CategoryAxis: {}, ValueAxis: {}, CategoryGuide: {}, CategoryZoom: {} } },
  { id: 'mixed-bar', title: '負值與缺值的堆疊長條', data: mixedData, params: { StackedBar: {}, CategoryAxis: {}, StackedValueAxis: {}, CategoryZoom: {} } },
  { id: 'mixed-area', title: '負值與缺值的堆疊區域', data: mixedData, params: { StackedArea: {}, CategoryAxis: {}, StackedValueAxis: {}, CategoryZoom: {} } }
]

const offsets = ['none', 'expand', 'wiggle', 'silhouette'] as const

export default function GridPlotStackPage () {
  const domRef = useRef<HTMLDivElement | null>(null)
  const plotRef = useRef<InstanceType<typeof GridPlot> | null>(null)
  const [exampleId, setExampleId] = useState('22')
  const [renderer, setRenderer] = useState<'svg' | 'canvas'>('canvas')
  const [separateBy, setSeparateBy] = useState<'none' | 'series'>('none')

  const example = examples.find(e => e.id === exampleId) ?? examples[0]

  useEffect(() => {
    const gridPlot = new GridPlot({ ...example.params, graphicRenderer: renderer })
    const chart = new OrbCharts(domRef.current!, {
      theme: classic,
      data: example.data,
      plugins: [gridPlot, new Tooltip(), new Legend()]
    })
    plotRef.current = gridPlot
    setSeparateBy('none')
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
        stackOffset:
        {offsets.map(value => (
          <button key={value} data-offset={value} onClick={() => update({ stackOffset: value })}>{value}</button>
        ))}
        stackNormalize:
        <button onClick={() => update({ stackNormalize: true })}>true</button>
        <button onClick={() => update({ stackNormalize: false })}>false</button>
        <label>
          separateBy
          <select value={separateBy} onChange={e => {
            const mode = e.target.value === 'series' ? 'series' : 'none'
            setSeparateBy(mode)
            update({ separateBy: mode, container: { columns: 2, rows: 2 } })
          }}>
            <option value="none">none</option>
            <option value="series">series</option>
          </select>
        </label>
      </div>
      <div ref={domRef} style={{ width: '100%', height: '80vh' }} />
    </div>
  )
}

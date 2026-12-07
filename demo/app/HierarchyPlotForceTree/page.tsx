'use client'

// HierarchyPlot 的 ForceTree（T-ORB-HIER，範例 #77）：力導向樹，點擊有子節點的節點收合或展開
// 可在執行期切換 graphicRenderer（svg / canvas）與 expandDepth，確認兩版一致、切換沒有殘留
import { useEffect, useRef, useState } from 'react'
import type { RawData } from '@orbcharts/core'
import { classic } from '@orbcharts/theme-basic'
import { OrbCharts } from '@orbcharts/core'
import { HierarchyPlot, Tooltip } from '@orbcharts/plugin-basic'

// 公司組織：公司 → 部門 → 團隊 → 成員（以 parent 欄位表達層級）
const treeData: RawData = [
  { id: 'company', name: '公司', value: null },
  ...[['eng', '研發'], ['design', '設計'], ['sales', '業務'], ['ops', '營運']]
    .map(([id, name]) => ({ id, name, parent: 'company', value: null as number | null, series: name })),
  ...[
    ['web', '網站', 'eng'], ['app', 'App', 'eng'], ['data', '資料', 'eng'],
    ['ux', 'UX', 'design'], ['brand', '品牌', 'design'],
    ['north', '北區', 'sales'], ['south', '南區', 'sales'],
    ['hr', '人資', 'ops'], ['finance', '財務', 'ops'], ['it', 'IT', 'ops']
  ].map(([id, name, parent]) => ({ id, name, parent, value: null as number | null })),
  ...[
    ['web', 4], ['app', 5], ['data', 3], ['ux', 3], ['brand', 2], ['north', 4], ['south', 3], ['hr', 2], ['finance', 2], ['it', 3]
  ].flatMap(([team, count]) => Array.from({ length: count as number }, (_, i) => ({
    id: `${team}-${i + 1}`, name: `${team}${i + 1}`, parent: team as string, value: 1
  })))
] as RawData

export default function HierarchyPlotForceTreePage () {
  const domRef = useRef<HTMLDivElement | null>(null)
  const plotRef = useRef<InstanceType<typeof HierarchyPlot> | null>(null)
  const [renderer, setRenderer] = useState<'svg' | 'canvas'>('canvas')

  useEffect(() => {
    const plot = new HierarchyPlot({ ForceTree: {}, graphicRenderer: 'canvas' })
    const chart = new OrbCharts(domRef.current!, {
      theme: classic,
      data: treeData,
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
        expandDepth:
        {(['all', 0, 1, 2] as const).map(value => (
          <button key={value} data-depth={value} onClick={() => update({ ForceTree: { expandDepth: value } })}>{String(value)}</button>
        ))}
        （點擊有子節點的節點收合 / 展開）
      </div>
      <div ref={domRef} style={{ width: '100%', height: '80vh' }} />
    </div>
  )
}

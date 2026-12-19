'use client'

// 視覺回歸測試專用頁面：/visual?case=<id>&renderer=<svg|canvas>
// 案例定義在 visual-tests/cases.ts；繪製完成後在 window.__visualReady 設為 true
import { useEffect, useRef, useState } from 'react'
import { classic, pulsar } from '@orbcharts/theme-basic'
import { OrbCharts } from '@orbcharts/core'
import { GridPlot, Legend, NetworkPlot } from '@orbcharts/plugin-basic'
import { visualCases } from '../../visual-tests/cases'
import type { Renderer } from '../../visual-tests/cases'

// 固定種子的亂數（mulberry32）
function createSeededRandom (seed: number) {
  let state = seed
  return () => {
    state = (state + 0x6D2B79F5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

declare global {
  interface Window {
    __visualSetSeparateBy?: (mode: 'none' | 'category' | 'name' | 'series') => void
    __visualShowWaffle?: () => void
    __visualShowValueAxis?: (visible: boolean, index?: number) => void
    __visualShowPanelLabel?: (visible: boolean) => void
    __visualShowCategoryAxis?: (visible: boolean) => void
    __visualShowHistogram?: (visible: boolean) => void
    __visualShowRankLine?: (visible: boolean) => void
    __visualShowLine?: (visible: boolean) => void
    __visualUpdatePlot?: (params: Record<string, unknown>, index?: number) => void
    __visualSetData?: OrbCharts['setData']
  }
}

export default function VisualPage () {
  const domRef = useRef<HTMLDivElement | null>(null)
  const [message, setMessage] = useState('')

  useEffect(() => {
    // 部分圖表（如 PartitionPlot 的 Bubble）以 Math.random 決定初始位置，測試時改用固定種子讓結果可重現
    const originalRandom = Math.random
    Math.random = createSeededRandom(1)
    const params = new URLSearchParams(window.location.search)
    const visualCase = visualCases.find(c => c.id === params.get('case'))
    if (!visualCase) {
      setMessage(`找不到案例：${params.get('case')}`)
      return
    }
    // 深色模式的案例以黑色背景截圖
    if (visualCase.theme?.colorScheme === 'dark') {
      domRef.current!.style.background = '#000000'
    }
    const renderer = (params.get('renderer') as Renderer | null) ?? null
    const plugins = visualCase.createPlugins(visualCase.renderers ? (renderer ?? 'canvas') : null)
    if (params.has('twoNetworks') && visualCase.id === 'network-arc-diagram') {
      plugins.splice(0, plugins.length, ...[0, 1].map(datasetIndex => new NetworkPlot({
        datasetIndex,
        graphicRenderer: renderer ?? 'canvas',
        styles: {
          highlightTarget: 'datum', highlightDefault: datasetIndex === 1 ? 'A' : null,
          transitionDuration: 0, highlightLeaveDuration: 0,
          padding: { top: 20, bottom: 20, left: datasetIndex ? 420 : 20, right: datasetIndex ? 20 : 420 }
        },
        ArcDiagram: { labelVisible: false, sortBy: 'none' }
      })))
    }
    if (params.has('overlayGrid') && visualCase.id === 'grid-multiple-bar') {
      plugins.splice(0, plugins.length,
        new GridPlot({ styles: { transitionDuration: 0 }, separateBy: 'series', container: { columns: 1 }, Bar: {}, CategoryAxis: {}, ValueAxis: {} }),
        new GridPlot({ styles: { transitionDuration: 0 }, Line: {}, CategoryAxis: {}, ValueAxis: {} }))
    }
    if (params.has('panelZoom') && visualCase.id === 'grid-multiple-line') {
      plugins[0].updateParams({ container: { columnGap: 100 } })
      plugins[0].showOnly(['Line', 'Point', 'CategoryAxis', 'ValueAxis', 'CategoryZoom', 'CategoryGuide', 'PanelLabel', 'ValueLabel', 'ReferenceLine'])
    }
    if (params.has('axisTitles') && ['grid-horizontal-bar', 'grid-multiple-bar'].includes(visualCase.id)) {
      plugins[0].updateParams({
        CategoryAxis: { title: 'Quarter' },
        ValueAxis: { title: 'Revenue (USD thousands)' }
      })
    }
    if (params.has('axisTitles') && visualCase.id === 'grid-stacked-bar') {
      plugins[0].updateParams({
        CategoryAxis: { title: 'Quarter' },
        StackedValueAxis: {
          title: 'Total revenue (USD thousands)',
          titlePosition: params.get('axisTitles') === 'center' ? 'center' : 'auto'
        }
      })
    }
    if (params.get('legend') === 'left') plugins.push(new Legend({ Legend: { placement: 'left' } }))
    if (params.has('animatePie') && visualCase.id.startsWith('partition-')) {
      plugins[0].updateParams({ styles: { transitionDuration: 800 } })
    }
    const offset = params.get('centerOffset')
    if (offset && visualCase.id.startsWith('partition-')) {
      const [x, y] = offset.split(',').map(Number)
      if (Number.isFinite(x) && Number.isFinite(y)) plugins[0].updateParams({ centerOffset: [x, y] })
    }
    if (visualCase.id === 'racing-line' && params.has('largeTip')) {
      plugins[0].updateParams({ RacingLine: { pointRadius: 16 }, frameInterval: 2000 })
    }
    const chart = new OrbCharts(domRef.current!, {
      data: visualCase.data,
      encoding: visualCase.encoding,
      theme: params.get('theme') === 'pulsar' ? pulsar : visualCase.theme ?? classic,
      locale: visualCase.locale,
      plugins
    })
    if (['partition-grouped-pie', 'partition-category-pie'].includes(visualCase.id)) {
      window.__visualSetSeparateBy = separateBy => plugins[0].updateParams({ separateBy })
      window.__visualShowWaffle = () => plugins[0].showOnly(['Waffle', 'PanelLabel'])
    }
    if (visualCase.id === 'grid-bar-line') {
      window.__visualShowLine = visible => plugins[1].showOnly(visible ? ['ValueAxis', 'Line'] : ['ValueAxis'])
    }
    if (visualCase.id === 'distribution-box-plot') {
      window.__visualShowHistogram = visible => visible ? plugins[0].show('Histogram') : plugins[0].hide('Histogram')
    }
    if (visualCase.id === 'ranked-bubble') {
      window.__visualShowRankLine = visible => visible ? plugins[0].show('RankLine') : plugins[0].hide('RankLine')
    }
    if (visualCase.id.startsWith('grid-') || visualCase.id === 'fold-with-multivariate') {
      window.__visualShowValueAxis = (visible, index = 0) => visible ? plugins[index].show('ValueAxis') : plugins[index].hide('ValueAxis')
      window.__visualShowCategoryAxis = visible => visible ? plugins[0].show('CategoryAxis') : plugins[0].hide('CategoryAxis')
    }
    if (/^(grid|scatter|partition|range)-/.test(visualCase.id) || visualCase.id === 'fold-with-multivariate') {
      window.__visualShowPanelLabel = visible => visible ? plugins[0].show('PanelLabel') : plugins[0].hide('PanelLabel')
    }
    window.__visualUpdatePlot = (params, index = 0) => plugins[index].updateParams(params)
    window.__visualSetData = chart.setData
    const timer = window.setTimeout(() => {
      (window as any).__visualReady = true
    }, visualCase.settleMs ?? 1500)
    return () => {
      window.clearTimeout(timer)
      delete window.__visualSetSeparateBy
      delete window.__visualShowWaffle
      delete window.__visualShowValueAxis
      delete window.__visualShowPanelLabel
      delete window.__visualShowCategoryAxis
      delete window.__visualShowHistogram
      delete window.__visualShowRankLine
      delete window.__visualShowLine
      delete window.__visualUpdatePlot
      delete window.__visualSetData
      chart.destroy()
      Math.random = originalRandom
    }
  }, [])

  return (
    <div style={{ background: '#ffffff' }}>
      {message}
      <div ref={domRef} data-visual-chart style={{ width: 800, height: 500 }} />
    </div>
  )
}

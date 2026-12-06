'use client'

import { Fragment, useEffect, useRef } from 'react'
import { useTranslations } from 'next-intl'
import { OrbCharts } from '@orbcharts/core'
import { GridPlot, PartitionPlot, Tooltip, Legend } from '@orbcharts/plugin-basic'
import { pulsar } from '@orbcharts/theme-basic'
import { useDemoCarousel } from './useDemoCarousel'
import { entities } from '@/lib/home-demo-data'
import { DemoLayout, DemoPanel } from './DemoLayout'

const sales = [
  { id: 'sale-1', region: 'North', product: 'Mobile', amount: 42 },
  { id: 'sale-2', region: 'South', product: 'Mobile', amount: 26 },
  { id: 'sale-3', region: 'North', product: 'Tablet', amount: 18 },
  { id: 'sale-4', region: 'South', product: 'Tablet', amount: 35 },
  { id: 'sale-5', region: 'North', product: 'Mobile', amount: 12 },
]

function barView(index: number) {
  const split = index === 2
  return {
    encoding: {
      series: { from: index === 1 ? 'region' : 'product', ignore: index === 0 || index === 3 },
      category: { from: index === 1 ? 'product' : 'region' },
      value: { from: 'amount', aggregate: index === 3 ? 'mean' as const : 'sum' as const },
    },
    params: { separateSeries: split, direction: split ? 'left-right' as const : 'bottom-up' as const },
  }
}

const bubbles = entities.map(({ id, name, series, value }) => ({ id, name, series, value }))
const layouts = [
  { groupBy: 'none', groupLayout: 'natural' },
  { groupBy: 'series', groupLayout: 'natural' },
  { groupBy: 'datum', groupLayout: 'grid' },
  { groupBy: 'series', groupLayout: 'grid' },
] as const

function demoCode(motion: boolean, index: number) {
  const view = barView(index)
  return motion
    ? 'plot.updateParams(' + JSON.stringify({ Bubble: { ...layouts[index], gridRows: 1 } }, null, 2) + ')'
    : 'chart.updateEncoding(' + JSON.stringify(view.encoding, null, 2) + ')\nplot.updateParams(' + JSON.stringify(view.params, null, 2) + ')'
}

export function ChangingDemo({ kind }: { kind: 'encoding' | 'motion' }) {
  const t = useTranslations(`Home.${kind}`)
  const common = useTranslations('Home.QuickDemo')
  const el = useRef<HTMLDivElement>(null)
  const update = useRef<(index: number) => void>(() => {})
  const motion = kind === 'motion'
  const labels: string[] = t.raw('labels')
  const { viewIndex: index, rootRef, select } = useDemoCarousel(labels.length)
  const data = motion ? bubbles : sales

  useEffect(() => {
    if (!el.current) return
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
    const initial = barView(0)
    const plot = motion
      ? new PartitionPlot({ graphicRenderer: 'svg', Bubble: { ...layouts[0], gridRows: 1 }, styles: { transitionDuration: reducedMotion ? 0 : 600 } })
      : new GridPlot({ Bar: {}, CategoryAxis: {}, ValueAxis: {}, ...initial.params,
          // Reserve the largest axis and legend gutters across the four views.
          styles: { ...(reducedMotion ? { transitionDuration: 0 } : {}), padding: { top: 40, right: 20, bottom: 88, left: 72 } } })
    const legend = new Legend()
    if (!motion) legend.hide('Legend')
    const chart = new OrbCharts(el.current, { data, theme: pulsar,
      encoding: motion ? { color: { by: 'series' } } : initial.encoding,
      plugins: [plot, legend, new Tooltip()] })
    let previous = 0
    update.current = i => {
      if (previous === i) return
      if (motion) plot.updateParams({ Bubble: layouts[i] })
      else {
        const view = barView(i)
        const last = barView(previous)
        if (view.encoding.series.ignore !== last.encoding.series.ignore) {
          if (view.encoding.series.ignore) legend.hide('Legend')
          else legend.show('Legend')
        }
        chart.updateEncoding(view.encoding)
        if (view.params.separateSeries !== last.params.separateSeries || view.params.direction !== last.params.direction) {
          plot.updateParams(view.params)
        }
      }
      previous = i
    }
    return () => chart.destroy()
  }, [motion, data])

  useEffect(() => {
    update.current(index)
  }, [index])

  const variants = labels.map((_, i) => demoCode(motion, i).split('\n'))
  const lines = variants[index]
  return (
    <DemoLayout rootRef={rootRef} labels={labels} groupLabel={t('heading')} viewIndex={index}
      select={select}
      chart={<div ref={el} className="relative h-full w-full" />}>
      <DemoPanel title={common('dataTitle')}><code>{data.map(row => JSON.stringify(row)).join('\n')}</code></DemoPanel>
      <DemoPanel title={t('code')}><code>{lines.map((line, i) => (
        <Fragment key={i}>
          {i > 0 && '\n'}
          {variants.some(other => other[i] !== line)
            ? <span className="rounded bg-brand/10 px-1 py-0.5 font-semibold text-brand">{line}</span>
            : line}
        </Fragment>
      ))}</code></DemoPanel>
    </DemoLayout>
  )
}

'use client'

import { themeExpression } from '@/lib/appearance'
import { useAppearance } from '@/components/layout/useAppearance'
import { Fragment, useEffect, useRef } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { OrbCharts } from '@orbcharts/core'
import { GridPlot, PartitionPlot, Tooltip, Legend } from '@orbcharts/plugin-basic'
import { pulsar } from '@orbcharts/theme-basic'
import { useDemoCarousel } from './useDemoCarousel'
import { fields, homeEncoding, companyAxes } from '@/lib/home-demo-data'
import { useHomeData } from './HomeData'
import { DemoLayout } from './DemoLayout'

// Measured with all four views, including wrapped tick labels and the bottom legend.
const barLayout = {
  en: { padding: { top: 44, right: 56, bottom: 124, left: 84 }, columnGap: 132, facetMinWidth: 600 },
  zh: { padding: { top: 44, right: 40, bottom: 84, left: 72 }, columnGap: 112, facetMinWidth: 520 },
}

function barLayoutFor(locale: string) {
  return barLayout[locale === 'en' ? 'en' : 'zh']
}

function barView(index: number, locale: string) {
  const f = fields(locale)
  const split = index === 2
  const axes = companyAxes(locale, split ? 'market' : 'sector', index === 3)
  const layout = barLayoutFor(locale)
  const titlePosition: 'center' | 'auto' = split ? 'center' : 'auto'
  return {
    encoding: {
      series: { from: index === 1 ? f.market : f.sector, ignore: index === 0 || index === 3 },
      category: { from: split ? f.market : f.sector },
      value: { from: f.revenue, aggregate: index === 3 ? 'mean' as const : 'sum' as const },
    },
    params: {
      CategoryAxis: { ...axes.CategoryAxis, tickPadding: 8 },
      ValueAxis: { ...axes.ValueAxis, titlePosition, tickPadding: 8 },
      container: { columnGap: layout.columnGap },
      separateBy: split ? 'series' as const : 'none' as const,
      direction: split ? 'left-right' as const : 'bottom-up' as const,
    },
  }
}

const layouts = [
  { groupBy: 'none', groupLayout: 'natural' },
  { groupBy: 'series', groupLayout: 'natural' },
  { groupBy: 'datum', groupLayout: 'grid' },
  { groupBy: 'series', groupLayout: 'grid' },
] as const

function demoCode(motion: boolean, index: number, locale: string) {
  const view = barView(index, locale)
  return motion
    ? 'plot.updateParams(' + JSON.stringify({ Bubble: { ...layouts[index], gridRows: 1 } }, null, 2) + ')'
    : 'chart.updateEncoding(' + JSON.stringify(view.encoding, null, 2) + ')\nplot.updateParams(' + JSON.stringify(view.params, null, 2) + ')'
}

export function ChangingDemo({ kind }: { kind: 'encoding' | 'motion' }) {
  const t = useTranslations(`Home.${kind}`)
  const el = useRef<HTMLDivElement>(null)
  const update = useRef<(index: number) => void>(() => {})
  const motion = kind === 'motion'
  const labels: string[] = t.raw('labels')
  const { viewIndex: index, rootRef, select, codeOpen, setCodeOpen } = useDemoCarousel(labels.length)
  const locale = useLocale()
  const { tables } = useHomeData()
  const data = tables.entities
  const { mode } = useAppearance()
  const chartRef = useRef<InstanceType<typeof OrbCharts> | null>(null)

  useEffect(() => {
    if (!el.current) return
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
    const initial = barView(0, locale)
    const plot = motion
      ? new PartitionPlot({ graphicRenderer: 'svg', Bubble: { ...layouts[0], gridRows: 1 }, styles: { transitionDuration: reducedMotion ? 0 : 600 } })
      : new GridPlot({ Bar: {}, ...initial.params,
          styles: { ...(reducedMotion ? { transitionDuration: 0 } : {}), padding: barLayoutFor(locale).padding } })
    const legend = new Legend()
    if (!motion) legend.hide('Legend')
    const chart = new OrbCharts(el.current, { theme: pulsar,
      encoding: motion ? homeEncoding(locale) : initial.encoding,
      plugins: [plot, legend, new Tooltip()] })
    chartRef.current = chart
    let previous = 0
    update.current = i => {
      if (previous === i) return
      if (motion) plot.updateParams({ Bubble: layouts[i] })
      else {
        const view = barView(i, locale)
        const last = barView(previous, locale)
        if (view.encoding.series.ignore !== last.encoding.series.ignore) {
          if (view.encoding.series.ignore) legend.hide('Legend')
          else legend.show('Legend')
        }
        chart.updateEncoding(view.encoding)
        if (view.params.separateBy !== last.params.separateBy || view.params.ValueAxis.title !== last.params.ValueAxis.title) {
          plot.updateParams(view.params)
        }
      }
      previous = i
    }
    return () => chart.destroy()
  }, [motion, locale])

  useEffect(() => {
    update.current(index)
  }, [index])

  useEffect(() => {
    chartRef.current?.updateTheme({ colorScheme: mode })
  }, [mode, locale])
  useEffect(() => { chartRef.current?.setData(data) }, [data, locale])

  const variants = labels.map((_, i) => demoCode(motion, i, locale).split('\n'))
  const lines = variants[index]
  return (
    <DemoLayout codeOpen={codeOpen} setCodeOpen={setCodeOpen} rootRef={rootRef} labels={labels} groupLabel={t('heading')} viewIndex={index}
      select={select}
      chart={motion ? <div ref={el} className="relative h-full w-full" /> : <div className="h-full w-full overflow-x-auto">
        <div ref={el} className="relative h-full w-full"
          style={index === 2 ? { minWidth: barLayoutFor(locale).facetMinWidth } : undefined} />
      </div>}>
      <code>
        {`import { OrbCharts, pulsar, ${motion ? 'PartitionPlot' : 'GridPlot'}, Tooltip, Legend } from 'orbcharts'\n\n`}
        {'const data = getData()\n\n'}
        {motion ? 'const plot = new PartitionPlot({ graphicRenderer: "svg", Bubble: {}, styles: { transitionDuration: 600 } })\n'
          : `const plot = new GridPlot({ Bar: {}, styles: { padding: ${JSON.stringify(barLayoutFor(locale).padding)} } })\n`}
        {'const legend = new Legend()\n'}
        {!motion && barView(index, locale).encoding.series.ignore && "legend.hide('Legend')\n"}
        {'const chart = new OrbCharts(el, { data, theme: ' + themeExpression('pulsar', mode) + ', ' + (motion ? 'encoding: ' + JSON.stringify(homeEncoding(locale)) + ', ' : '') + 'plugins: [plot, legend, new Tooltip()] })\n\n'}
        {lines.map((line, i) => (
        <Fragment key={i}>
          {i > 0 && '\n'}
          {variants.some(other => other[i] !== line)
            ? <span className="rounded bg-brand/10 px-1 py-0.5 font-semibold text-brand">{line}</span>
            : line}
        </Fragment>
      ))}{'\n\nfunction getData() {\n  return ' + JSON.stringify(data, null, 2).replace(/\n/g, '\n  ') + '\n}'}
      </code>
    </DemoLayout>
  )
}

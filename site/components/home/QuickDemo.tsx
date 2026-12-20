'use client'

import { themeExpression } from '@/lib/appearance'
import { useAppearance } from '@/components/layout/useAppearance'
import { useHomeData } from './HomeData'
import dynamic from 'next/dynamic'
import { useDemoCarousel } from './useDemoCarousel'
import { useLocale, useTranslations } from 'next-intl'
import { DemoLayout } from './DemoLayout'
import { demoViews, homeEncoding, type DemoViewKey } from '@/lib/home-demo-data'

// 圖表僅在 client 渲染（orbcharts 操作 DOM），並隨本區塊進入視口才載入
const QuickDemoChart = dynamic(() => import('./QuickDemoChart'), {
  ssr: false,
  loading: () => (
    <div aria-hidden="true" className="h-full w-full animate-pulse rounded-lg bg-muted/50" />
  ),
})

export function QuickDemo() {
  const { mode } = useAppearance()
  const t = useTranslations('Home.QuickDemo')
  const { viewIndex, rootRef, select, hasEnteredView, codeOpen, setCodeOpen } = useDemoCarousel(demoViews.length)

  const viewLabels: Record<DemoViewKey, string> = {
    bar: t('viewBar'),
    bubble: t('viewBubble'),
    xyBubble: t('viewXYBubble'),
    categoricalBubble: t('viewCategoricalBubble'),
    radar: t('viewRadar'),
    waffle: t('viewWaffle'),
    rose: t('viewRose'),
    networkBubble: t('viewNetworkBubble'),
    treeMap: t('viewTreemap'),
  }
  const view = demoViews[viewIndex]
  const locale = useLocale()
  const { datasets } = useHomeData()
  const data = datasets[view.dataset]
  const encoding = homeEncoding(locale, view.key)


  return (
    <DemoLayout codeOpen={codeOpen} setCodeOpen={setCodeOpen} rootRef={rootRef} labels={demoViews.map(v => viewLabels[v.key])}
      groupLabel={t('tablistAriaLabel')} viewIndex={viewIndex} select={select}
      caption={view.key === 'networkBubble' ? t('ownership') : view.key === 'xyBubble' ? t('financialAxes') : view.key === 'radar' ? t('radarAxes') : undefined}
      chart={hasEnteredView ? <QuickDemoChart view={view.key} /> : null}>
        <code>
            {`import { OrbCharts, pulsar, ${(typeof view.code === 'function' ? view.code(locale) : view.code).split('(')[0].slice(4)}, Tooltip, Legend } from 'orbcharts'\n\n`}
            {'const data = getData()\n\n'}
            {'const encoding = '}
            <span className="rounded bg-brand/10 px-1 py-0.5 font-semibold text-brand">{JSON.stringify(encoding, null, 2)}</span>
            {'\nconst chart = new OrbCharts(el, { theme: ' + themeExpression('pulsar', mode) + ', data, encoding })\n\n'}
            {'chart.setPlugins([\n  '}
            <span className="rounded bg-brand/10 px-1 py-0.5 font-semibold text-brand">
              {typeof view.code === 'function' ? view.code(locale) : view.code}
            </span>
            {',\n  new Tooltip(),\n  new Legend(),\n])'}
          {'\n\nfunction getData() {\n  return ' + JSON.stringify(data, null, 2).replace(/\n/g, '\n  ') + '\n}'}
      </code>

    </DemoLayout>
  )
}

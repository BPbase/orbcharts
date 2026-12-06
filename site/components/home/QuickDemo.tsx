'use client'

import dynamic from 'next/dynamic'
import { useDemoCarousel } from './useDemoCarousel'
import { useTranslations } from 'next-intl'
import { DemoLayout, DemoPanel } from './DemoLayout'
import { demoViews, entities, treeGroups, edges, type DemoViewKey } from '@/lib/home-demo-data'

// 圖表僅在 client 渲染（orbcharts 操作 DOM），並隨本區塊進入視口才載入
const QuickDemoChart = dynamic(() => import('./QuickDemoChart'), {
  ssr: false,
  loading: () => (
    <div aria-hidden="true" className="h-full w-full animate-pulse rounded-lg bg-muted/50" />
  ),
})

/** 將資料物件格式化為 TS 物件字面值文字，用於程式碼面板顯示 */
function toObjectLiteral(record: Record<string, unknown>): string {
  const parts = Object.entries(record).map(([key, value]) => {
    if (value === null) return `${key}: null`
    if (typeof value === 'string') return `${key}: '${value}'`
    return `${key}: ${value}`
  })
  return `{ ${parts.join(', ')} }`
}

export function QuickDemo() {
  const t = useTranslations('Home.QuickDemo')
  const { viewIndex, rootRef, select, hasEnteredView } = useDemoCarousel(demoViews.length)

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

  const baseDataText = `const data = [\n${entities.map((d) => `  ${toObjectLiteral(d)},`).join('\n')}\n]`
  const extraData =
    view.dataset === 'tree'
      ? { comment: t('extraTree'), records: treeGroups }
      : view.dataset === 'graph'
        ? { comment: t('extraGraph'), records: edges }
        : null

  return (
    <DemoLayout rootRef={rootRef} labels={demoViews.map(v => viewLabels[v.key])}
      groupLabel={t('tablistAriaLabel')} viewIndex={viewIndex} select={select}
      chart={hasEnteredView ? <QuickDemoChart view={view.key} /> : null}>
        <DemoPanel title={t('dataTitle')}>
          <code>
            {baseDataText}
            {extraData ? (
              <>
                {'\n\n'}
                <span className="text-muted-foreground">{`// ${extraData.comment}`}</span>
                {'\n'}
                <span className="rounded bg-brand/10 px-1 py-0.5 font-semibold text-brand">
                  {`data.push(\n${extraData.records
                    .map((r) => `  ${toObjectLiteral(r)},`)
                    .join('\n')}\n)`}
                </span>
              </>
            ) : null}
          </code>
        </DemoPanel>
        <DemoPanel title={t('codeTitle')}>
          <code>
            {'import { OrbCharts, pulsar } from \'orbcharts\'\n\nconst chart = new OrbCharts(el, { theme: pulsar, data })\n\n'}
            {'encodingCode' in view ? (
              <>
                <span className="rounded bg-brand/10 px-1 py-0.5 font-semibold text-brand">
                  {view.encodingCode}
                </span>
                {'\n\n'}
              </>
            ) : null}
            {'chart.setPlugins([\n  '}
            <span className="rounded bg-brand/10 px-1 py-0.5 font-semibold text-brand">
              {view.code}
            </span>
            {',\n  new Tooltip(),\n  new Legend(),\n])'}
          </code>
        </DemoPanel>
    </DemoLayout>
  )
}

'use client'

import { useLayoutEffect, useRef, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { fields } from '@/lib/home-demo-data'
import { useHomeData, type TableKey } from './HomeData'

const tabs: TableKey[] = ['entities', 'edges', 'treeGroups']

export function CompanyTable() {
  const locale = useLocale()
  const t = useTranslations('Home.companyTable')
  const { tables, edit } = useHomeData()
  const [tab, setTab] = useState<TableKey>('entities')
  const rail = useRef<HTMLElement>(null)
  const card = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const track = rail.current!
    const box = card.current!
    const grid = track.closest('[data-demo-grid]')!
    const charts = grid.querySelectorAll<HTMLElement>('[data-demo-card]')
    if (charts.length !== 3) return
    const measure = () => {
      const start = charts[0].getBoundingClientRect().top
      const last = charts[2].getBoundingClientRect().top
      const origin = grid.getBoundingClientRect().top + parseFloat(getComputedStyle(grid).paddingTop)
      track.style.setProperty('--start', (start - origin) + 'px')
      track.style.setProperty('--travel', (last - start + box.offsetHeight) + 'px')
      track.style.setProperty('--half-card', box.offsetHeight / 2 + 'px')
    }
    const observer = new ResizeObserver(measure)
    grid.querySelectorAll('section, [data-demo-card]').forEach(el => observer.observe(el))
    observer.observe(box)
    measure()
    return () => observer.disconnect()
  }, [])
  const f = fields(locale)
  const columns = tab === 'entities'
    ? ['name', f.sector, f.revenue, f.market, f.capital, f.profit, f.margin, 'id', 'parent']
    : tab === 'edges' ? ['source', 'target', f.revenue, 'name'] : ['name', 'id', 'parent', f.revenue]
  const labels: Record<string, string> = {
    id: t('id'), name: tab === 'entities' ? t('name') : t('label'), parent: t('parent'),
    source: t('source'), target: t('target'), [f.sector]: t('sector'), [f.market]: t('market'),
    [f.revenue]: tab === 'entities' ? t('revenue') : tab === 'edges' ? t('percentage') : t('value'),
    [f.capital]: t('capital'), [f.profit]: t('profit'), [f.margin]: t('margin'),
  }
  return (
    <aside ref={rail} className="min-w-0 lg:col-start-2 lg:row-start-1 lg:mt-[var(--start)] lg:h-[var(--travel)] lg:self-start">
      <div ref={card} className="overflow-hidden rounded-xl border bg-card lg:sticky lg:top-[calc(50svh_-_var(--half-card))]">
        <div className="flex items-baseline justify-between gap-3 px-4 py-3">
          <h2 className="font-semibold">{t('title')}</h2>
          {tab === 'entities' && <span className="text-xs text-muted-foreground">{t('units')}</span>}
        </div>
        <div role="group" aria-label={t('title')} className="flex gap-1 border-b px-3">
          {tabs.map(key => <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)}
            className="border-b-2 border-transparent px-2 py-2 text-sm text-muted-foreground aria-pressed:border-brand aria-pressed:text-brand">{t(key)}</button>)}
        </div>
        <div key={tab} tabIndex={0} role="region" aria-label={t(tab)} className="max-h-[55svh] overflow-auto">
          <table className="w-full border-collapse text-left text-sm tabular-nums">
            <thead className="sticky top-0 z-20 bg-muted text-xs text-muted-foreground">
              <tr>{columns.map(key => <th key={key} scope="col" className="whitespace-nowrap border-b px-3 py-2">{labels[key]}</th>)}</tr>
            </thead>
            <tbody>{tables[tab].map((row, i) => <tr key={i} className="border-b last:border-0 hover:bg-muted/40">
              {columns.map(key => {
                const value = row[key]
                const label = labels[key] + ' · ' + (i + 1)
                const cls = 'rounded bg-transparent px-1 py-1 focus:bg-background focus:outline-brand'
                let cell
                if (key === 'source' || key === 'target' || (key === 'parent' && tab === 'entities')) {
                  const options = key === 'parent' ? tables.treeGroups.filter(r => r.parent) : tables.entities
                  cell = <select aria-label={label} className={cls} value={String(value)} onChange={e => edit(tab, i, key, e.target.value)}>
                    {options.map(opt => <option key={String(opt.id)} value={String(opt.id)}>{String(opt.id)}</option>)}
                  </select>
                } else if (value == null || key === 'id' || key === 'parent' || key === f.margin || (tab === 'edges' && key === 'name')) {
                  cell = value == null ? '—' : String(value)
                } else {
                  const numeric = typeof value === 'number'
                  cell = <input aria-label={label} type={numeric ? 'number' : 'text'} step={numeric ? 'any' : undefined}
                    className={cls + (numeric ? ' w-20' : ' w-32')} defaultValue={value}
                    onChange={e => {
                      const input = e.currentTarget
                      if (input.value.trim() && (!numeric || Number.isFinite(input.valueAsNumber))) edit(tab, i, key, numeric ? input.valueAsNumber : input.value)
                    }} onBlur={e => { e.currentTarget.value = String(row[key]) }} />
                }
                return <td key={key} className="whitespace-nowrap px-2 py-1">{cell}</td>
              })}
            </tr>)}</tbody>
          </table>
        </div>
      </div>
    </aside>
  )
}

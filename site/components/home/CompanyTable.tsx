'use client'

import { useLayoutEffect, useRef, useState } from 'react'
import { Table2 } from 'lucide-react'
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { useLocale, useTranslations } from 'next-intl'
import { fields } from '@/lib/home-demo-data'
import { useHomeData, type TableKey } from './HomeData'
import styles from './CompanyTable.module.css'

const tabs: TableKey[] = ['entities', 'edges', 'treeGroups']

export function CompanyTable() {
  const t = useTranslations('Home.companyTable')
  const { editorOpen, setEditorOpen } = useHomeData()
  const [mobile, setMobile] = useState(false)
  const [tab, setTab] = useState<TableKey>('entities')
  const rail = useRef<HTMLElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const drawer = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const media = window.matchMedia('(width < 64rem)')
    const sync = () => {
      setMobile(media.matches)
      if (!media.matches) setEditorOpen(false)
    }
    sync()
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [setEditorOpen])

  useLayoutEffect(() => {
    const track = rail.current!
    const box = card.current
    const grid = track.closest('[data-demo-grid]')!
    const charts = grid.querySelectorAll<HTMLElement>('[data-demo-card]')
    if (!charts.length) return

    // 頁籤只在展示區中段可用，避免在 Hero 或頁尾露出一截。
    const updateVisibility = () => {
      const { top, bottom } = track.getBoundingClientRect()
      track.toggleAttribute('inert', top > window.innerHeight * .65 || bottom < window.innerHeight * .41)
    }
    const measure = () => {
      const start = charts[0].getBoundingClientRect().top
      const last = charts[charts.length - 1].getBoundingClientRect()
      const origin = grid.getBoundingClientRect().top
      if (box) {
        // 桌面表格在 grid 內容區內，滑到最後一張圖時與其上緣對齊。
        track.style.setProperty('--start', (start - origin - parseFloat(getComputedStyle(grid).paddingTop)) + 'px')
        track.style.setProperty('--travel', (last.top - start + box.offsetHeight) + 'px')
        track.style.setProperty('--half-card', box.offsetHeight / 2 + 'px')
      } else {
        track.style.setProperty('--start', (start - origin) + 'px')
        track.style.setProperty('--travel', (last.bottom - start) + 'px')
        updateVisibility()
      }
    }
    const observer = new ResizeObserver(measure)
    grid.querySelectorAll('section, [data-demo-card]').forEach(el => observer.observe(el))
    if (box) observer.observe(box)
    if (mobile) {
      window.addEventListener('scroll', updateVisibility, { passive: true })
      window.addEventListener('resize', measure)
    }
    measure()
    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', updateVisibility)
      window.removeEventListener('resize', measure)
      track.removeAttribute('inert')
    }
  }, [mobile])

  // 以頁籤最近的卡片為準，讓使用者在抽屜上方看見修改結果。
  const alignChart = () => {
    const grid = rail.current?.closest('[data-demo-grid]')
    const trigger = rail.current?.querySelector('button')?.getBoundingClientRect()
    if (!grid || !trigger || !drawer.current) return
    const y = trigger.top + trigger.height / 2
    const distance = (el: Element) => {
      const r = el.getBoundingClientRect()
      return Math.max(0, r.top - y, y - r.bottom)
    }
    const nearest = Array.from(grid.querySelectorAll('[data-demo-card]'))
      .sort((a, b) => distance(a) - distance(b))[0]
    const plot = nearest?.querySelector('[role="img"]')?.getBoundingClientRect()
    if (!plot) return
    const top = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0
    // 圖表較高時先縮短抽屜，至少保留分頁和幾列可捲動的資料。
    drawer.current.style.maxHeight = `max(250px, 100dvh - ${top + plot.height + 16}px)`
    const space = window.innerHeight - drawer.current.offsetHeight - top
    window.scrollBy(0, plot.top - top - Math.max(0, (space - plot.height) / 2))
  }

  const units = tab === 'entities' && <span className="text-xs text-muted-foreground">{t('units')}</span>
  const table = <TableEditor tab={tab} setTab={setTab} />
  if (mobile) {
    return (
      <aside ref={rail} className={styles.rail}>
        <Sheet open={editorOpen} onOpenChange={setEditorOpen}>
          <SheetTrigger className={styles.trigger}>
            <Table2 size={16} aria-hidden="true" />
            <span>{t('edit')}</span>
          </SheetTrigger>
          <SheetContent ref={drawer} side="bottom" showCloseButton={false} onOpenAutoFocus={alignChart}
            overlayClassName="bg-black/[.07] motion-reduce:animate-none"
            className="h-[min(54dvh,475px)] gap-0 rounded-t-[20px] bg-card pb-[env(safe-area-inset-bottom)] motion-reduce:animate-none">
            <div className="flex shrink-0 items-center gap-3 px-4 pt-3">
              <SheetTitle className="text-[17px]">{t('edit')}</SheetTitle>
              {units}
              <SheetClose className="ml-auto min-h-10 shrink-0 cursor-pointer px-1.5 text-sm font-semibold text-brand">{t('done')}</SheetClose>
            </div>
            <SheetDescription className="mx-4 mb-1.5 text-xs">{t('shared')}</SheetDescription>
            {table}
          </SheetContent>
        </Sheet>
      </aside>
    )
  }

  return (
    <aside ref={rail} className="hidden min-w-0 lg:col-start-2 lg:row-start-1 lg:mt-[var(--start)] lg:block lg:h-[var(--travel)] lg:self-start">
      <div ref={card} className="overflow-hidden rounded-xl border bg-card lg:sticky lg:top-[calc(50svh_-_var(--half-card))]">
        <div className="flex items-baseline justify-between gap-3 px-4 py-3">
          <h2 className="font-semibold">{t('title')}</h2>
          {units}
        </div>
        {table}
      </div>
    </aside>
  )
}

function TableEditor({ tab, setTab }: { tab: TableKey; setTab: (key: TableKey) => void }) {
  const locale = useLocale()
  const t = useTranslations('Home.companyTable')
  const { tables, edit } = useHomeData()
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
    <>
      <div role="group" aria-label={t('title')} className="flex shrink-0 gap-1 border-b px-3">
        {tabs.map(key => <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)}
          className="border-b-2 border-transparent px-2 py-2 text-sm text-muted-foreground aria-pressed:border-brand aria-pressed:text-brand">{t(key)}</button>)}
      </div>
      <div key={tab} tabIndex={0} role="region" aria-label={t(tab)} className={styles.scroll}>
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
    </>
  )
}

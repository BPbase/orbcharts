'use client'
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'
import { useLocale } from 'next-intl'
import { fields, homeDemoData, type DemoDataset } from '@/lib/home-demo-data'

export type Row = Record<string, string | number | null>
export type TableKey = 'entities' | 'edges' | 'treeGroups'
type Tables = Record<TableKey, Row[]>
type HomeData = {
  editorOpen: boolean
  setEditorOpen: (open: boolean) => void
  tables: Tables
  datasets: Record<DemoDataset, Row[]>
  edit: (table: TableKey, index: number, key: string, value: number | string) => void
}
const Context = createContext<HomeData | null>(null)

export function HomeDataProvider({ children }: { children: ReactNode }) {
  const locale = useLocale()
  const [editorOpen, setEditorOpen] = useState(false)
  const [tables, setTables] = useState<Tables>(() => homeDemoData(locale))
  const datasets = useMemo(() => ({
    flat: tables.entities, graph: [...tables.entities, ...tables.edges], tree: [...tables.entities, ...tables.treeGroups],
  }), [tables])
  function edit(table: TableKey, index: number, key: string, value: number | string) {
    setTables(previous => {
      const rows = previous[table].slice()
      rows[index] = { ...rows[index], [key]: value }
      const f = fields(locale)
      if (table === 'edges' && key === f.revenue) rows[index].name = value + '%'
      if (table === 'entities') {
        if (key === f.revenue || key === f.profit) rows[index][f.margin] = rows[index][f.revenue]
          ? Number((100 * Number(rows[index][f.profit]) / Number(rows[index][f.revenue])).toFixed(1)) : null
      }
      return { ...previous, [table]: rows }
    })
  }
  return <Context.Provider value={{ tables, datasets, edit, editorOpen, setEditorOpen }}>{children}</Context.Provider>
}
export function useHomeData() {
  const context = useContext(Context)
  if (!context) throw new Error('HomeDataProvider is required')
  return context
}

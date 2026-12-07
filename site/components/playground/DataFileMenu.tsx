'use client'

import { useEffect, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { FileInput, Download, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { downloadRows, readRows, type FileFormat } from '@/lib/playground/data-files'
import type { ExampleDatum } from '@/lib/examples/types'

interface Props {
  rows: ExampleDatum[]
  index: number
  onImport: (rows: ExampleDatum[]) => void
}

export function DataFileMenu({ rows, index, onImport }: Props) {
  const t = useTranslations('Playground.Data')
  const input = useRef<HTMLInputElement>(null)
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  async function save(format: FileFormat) {
    setMessage('')
    try {
      await downloadRows(rows, format, 'orbcharts-dataset-' + index)
    } catch {
      setMessage(t('downloadError'))
    }
  }
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="outline" size="icon-xs" disabled={busy} title={t('files')} aria-label={t('files')}><FileInput /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel>{t('fileScope')}</DropdownMenuLabel>
          {(['xlsx', 'csv'] as const).map(format => (
            <DropdownMenuItem key={format} onSelect={() => {
              if (!input.current) return
              input.current.accept = '.' + format
              input.current.click()
            }}><Upload />{t('upload', { format: format === 'xlsx' ? 'Excel (.xlsx)' : 'CSV' })}</DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          {(['xlsx', 'csv', 'json'] as const).map(format => (
            <DropdownMenuItem key={format} onSelect={() => void save(format)}>
              <Download />{t('download', { format: format === 'xlsx' ? 'Excel (.xlsx)' : format.toUpperCase() })}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <input ref={input} type="file" hidden onChange={async e => {
        const file = e.target.files?.[0]
        e.target.value = ''
        if (!file) return
        setBusy(true)
        try {
          const imported = await readRows(file, rows)
          if (!mounted.current) return
          onImport(imported)
          setMessage(t('imported', { count: imported.length }))
        } catch {
          setMessage(t('importError'))
        } finally {
          setBusy(false)
        }
      }} />
      {message && <span role="status" className="basis-full text-xs text-muted-foreground">{message}</span>}
    </>
  )
}

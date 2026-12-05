'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { ChevronDown } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ExampleCard } from '@/components/examples/ExampleCard'
import { groupExamplesByPlugin } from '@/lib/examples/registry'

interface Props {
  currentId: string
  /** 已翻譯的當前範例標題（按鈕顯示用） */
  currentTitle: string
}

/**
 * 範例切換選單 — Header 按鈕開啟 DropdownMenu，
 * 內容為依 Plugin 分組的緊湊卡片（與展示頁共用 ExampleCard）。
 */
export function ExampleSwitcher({ currentId, currentTitle }: Props) {
  const t = useTranslations('Playground')
  const tDemo = useTranslations('Demo')
  const [open, setOpen] = useState(false)
  const groups = groupExamplesByPlugin()

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger
        className="inline-flex min-w-0 items-center gap-2 rounded-md border bg-background px-3 py-1.5 text-sm font-semibold hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        aria-label={t('selectExample')}
      >
        <span className="truncate">{currentTitle}</span>
        <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="flex max-h-[min(80dvh,var(--radix-dropdown-menu-content-available-height))] w-[min(70rem,94vw)] flex-col gap-0 p-0">
        <header className="border-b px-5 py-4">
          <h2>{t('selectExampleTitle')}</h2>
        </header>
        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-5">
          {groups.map(({ plugin, examples, dataFormats }) => (
            <section key={plugin} aria-label={plugin}>
              <div className="mb-2 flex items-baseline gap-2">
                <h3 className="text-sm font-bold">{plugin}</h3>
                <span className="font-mono text-xs text-muted-foreground">
                  {dataFormats.join(' / ')}
                </span>
              </div>
              {/* 點擊卡片（Link 導航）後關閉 DropdownMenu */}
              <div
                className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3"
                onClick={() => setOpen(false)}
              >
                {examples.map((spec) => {
                  const title = tDemo(`Examples.${spec.titleKey}`)
                  return (
                    <ExampleCard
                      key={spec.id}
                      spec={spec}
                      title={title}
                      openLabel={tDemo('openInPlayground', { title })}
                      variant="compact"
                      selected={spec.id === currentId}
                    />
                  )
                })}
              </div>
            </section>
          ))}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

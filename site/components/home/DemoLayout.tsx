import { cn } from '@/lib/utils'
import type { ReactNode, Ref } from 'react'

export function DemoLayout({ rootRef, labels, groupLabel, viewIndex, select, chart, caption, children }: {
  rootRef?: Ref<HTMLDivElement>
  labels: string[]
  groupLabel: string
  viewIndex: number
  select: (index: number) => void
  caption?: string
  chart: ReactNode
  children: ReactNode
}) {
  return (
    <div ref={rootRef} className="grid grid-cols-1 items-start gap-6 lg:grid-cols-5">
      {/* 圖表卡片（毛玻璃容器） */}
      <div className="rounded-xl border bg-background/60 p-4 backdrop-blur-sm sm:p-6 lg:col-span-3">
        <div
          role="group"
          aria-label={groupLabel}
          className="flex flex-wrap justify-center gap-2"
        >
          {labels.map((label, i) => (
            <button
              key={label}
              type="button"
              aria-pressed={i === viewIndex}
              onClick={() => select(i)}
              className={cn(
                'rounded-full border px-4 py-1.5 text-sm font-medium transition-colors',
                'focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
                i === viewIndex
                  ? 'border-brand bg-brand text-brand-foreground'
                  : 'bg-background text-muted-foreground hover:text-foreground'
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <div
          role="img"
          aria-label={labels[viewIndex]}
          className="mt-4 aspect-[4/3] w-full sm:aspect-[16/10]"
        >
          {chart}
        </div>
        {caption && <p className="mt-2 text-center text-sm text-muted-foreground">{caption}</p>}
      </div>

      {/* 資料 / 程式碼面板 */}
      <div className="flex min-w-0 flex-col gap-4 lg:col-span-2">
        {children}
      </div>
    </div>
  )
}

export function DemoPanel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <div className="border-b bg-muted/50 px-4 py-2 text-xs font-medium text-muted-foreground">
        {title}
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed">{children}</pre>
    </div>
  )
}

import styles from './DemoLayout.module.css'
import { useId } from 'react'
import { Code2, ChevronDown } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { cn } from '@/lib/utils'
import type { ReactNode, Ref } from 'react'

export function DemoLayout({ rootRef, labels, groupLabel, viewIndex, select, chart, caption, codeOpen, setCodeOpen, children }: {
  rootRef?: Ref<HTMLDivElement>
  labels: string[]
  groupLabel: string
  viewIndex: number
  select: (index: number) => void
  caption?: string
  codeOpen: boolean
  setCodeOpen: (open: boolean) => void
  chart: ReactNode
  children: ReactNode
}) {
  const id = useId()
  const t = useTranslations('Home.companyTable')
  return (
    <div data-demo-card ref={rootRef} className="min-w-0">
      {/* 圖表卡片（毛玻璃容器） */}
      <div className="relative flex flex-col rounded-xl border bg-background/60 p-4 backdrop-blur-sm sm:p-6 max-lg:pr-[26px]">
        <div
          role="group"
          aria-label={groupLabel}
          className="flex flex-wrap justify-center gap-2 min-[1440px]:pr-32"
        >
          {labels.map((label, i) => (
            <button
              key={label}
              type="button"
              aria-pressed={i === viewIndex}
              onClick={() => select(i)}
              className={cn(
                'rounded-full border px-3 lg:px-4 max-[356px]:px-2 py-1.5 text-sm max-[356px]:text-[13px] font-medium transition-colors',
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
        <div className="order-2 mt-2 flex justify-end min-[1440px]:absolute min-[1440px]:right-6 min-[1440px]:top-4">
          <button type="button" aria-expanded={codeOpen} aria-controls={id} onClick={() => setCodeOpen(!codeOpen)}
            className="inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-medium hover:bg-muted">
            <Code2 size={15} />{t(codeOpen ? 'hide' : 'show')}
            <ChevronDown size={14} className={cn('motion-safe:transition-transform', codeOpen && 'rotate-180')} />
          </button>
        </div>
        <div className={styles.content} data-open={codeOpen}>
          <div className="order-1 min-w-0">
        <div
          role="img"
          aria-label={labels[viewIndex]}
          className={cn(styles.chart, 'mt-4 aspect-[4/3] w-full sm:aspect-[16/10]')}
        >
          {chart}
        </div>
        {caption && <p className="mt-2 text-center text-sm text-muted-foreground">{caption}</p>}
          </div>
        <div id={id} inert={!codeOpen} className={cn('order-3 grid min-w-0 min-[1440px]:grid-rows-[1fr] motion-safe:transition-[grid-template-rows] motion-safe:duration-300',
          codeOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}>
          <div className="min-h-0 min-w-0 overflow-hidden">
            <pre tabIndex={0} className="mt-3 min-[1440px]:ml-3 max-h-[min(22rem,50svh)] overflow-auto rounded-lg border bg-muted/30 p-4 font-mono text-xs leading-relaxed">{children}</pre>
          </div>
        </div>
        </div>
      </div>
    </div>
  )
}

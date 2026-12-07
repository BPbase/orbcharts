'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { CircleHelp, ExternalLink } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { Link } from '@/lib/i18n/navigation'
import type { ParamHint } from '@/lib/playground/param-hints'

const POPOVER_WIDTH = 320
const CLOSE_DELAY = 120

/**
 * 參數名稱旁的「?」：滑鼠移過或鍵盤聚焦時顯示型別、說明與文件連結。
 * 以 position: fixed 顯示，避免被編輯器的捲動容器裁切；滑鼠可移入提示框點選連結。
 */
export function ParamHintButton({ name, hint, docsHref }: {
  name: string
  hint: ParamHint
  docsHref: string | null
}) {
  const t = useTranslations('Playground.Editor')
  const locale = useLocale()
  const popoverId = useId()
  const buttonRef = useRef<HTMLButtonElement | null>(null)
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null)

  const cancelClose = () => {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current)
      closeTimer.current = null
    }
  }
  const open = () => {
    cancelClose()
    const rect = buttonRef.current?.getBoundingClientRect()
    if (!rect) return
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - POPOVER_WIDTH - 8))
    setPosition({ left, top: rect.bottom + 6 })
  }
  const scheduleClose = () => {
    cancelClose()
    closeTimer.current = setTimeout(() => setPosition(null), CLOSE_DELAY)
  }

  useEffect(() => cancelClose, [])

  // 說明目前以繁中撰寫：只在中文介面顯示，英文介面顯示型別與文件連結
  const showDoc = !!hint.doc && locale === 'zh'

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={t('typeOf', { name })}
        aria-describedby={position ? popoverId : undefined}
        onMouseEnter={open}
        onMouseLeave={scheduleClose}
        onFocus={open}
        onBlur={scheduleClose}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setPosition(null)
        }}
        className="inline-flex shrink-0 items-center text-muted-foreground/60 hover:text-foreground focus-visible:text-foreground"
      >
        <CircleHelp className="size-3" aria-hidden="true" />
      </button>
      {position && (
        <div
          id={popoverId}
          role="tooltip"
          onMouseEnter={cancelClose}
          onMouseLeave={scheduleClose}
          style={{ left: position.left, top: position.top, width: POPOVER_WIDTH }}
          className="fixed z-50 rounded-md border bg-popover p-2.5 font-sans text-xs text-popover-foreground shadow-md"
        >
          <div className="mb-1 text-[11px] text-muted-foreground">{t('type')}</div>
          <code className="block whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed">{hint.type}</code>
          {hint.expanded && (
            <code className="mt-1 block whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-muted-foreground">
              = {hint.expanded}
            </code>
          )}
          {showDoc && <p className="mt-2 whitespace-pre-line leading-relaxed">{hint.doc}</p>}
          {docsHref && (
            <Link
              href={docsHref}
              target="_blank"
              className="mt-2 inline-flex items-center gap-1 text-[var(--brand)] hover:underline"
            >
              {t('viewDocs')}
              <ExternalLink className="size-3" aria-hidden="true" />
            </Link>
          )}
        </div>
      )}
    </>
  )
}

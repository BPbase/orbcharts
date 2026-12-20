'use client'

import { useTranslations } from 'next-intl'
import { ChevronDown } from 'lucide-react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { isMarkedPath, type TreePath } from '@/lib/playground/object-utils'
import type { ParamHint, ParamHintLookup } from '@/lib/playground/param-hints'
import { ParamHintButton } from './ParamHintButton'

interface Props {
  value: unknown
  onEdit: (path: TreePath, value: unknown) => void
  /** 預設展開的深度 */
  defaultOpenDepth?: number
  /** 不渲染樹根的摺疊列（{n}），頂層欄位直接平鋪 */
  hideRoot?: boolean
  /** 頂層 key 的顯示格式化（如 layer 名稱加上 [] 標示）；不影響編輯路徑 */
  formatRootKey?: (key: string) => string
  /** 依編輯路徑查詢型別提示（顯示「?」與輸入建議）；未提供時不顯示 */
  hintLookup?: ParamHintLookup
  /** 提示中「查看文件」的連結 */
  docsHref?: string | null
  /** 範例設定與已編輯欄位的設定樹；提供時以底色標示，未提供時不標示 */
  marks?: unknown
  className?: string
}

/**
 * 通用物件樹編輯器 — Encoding / Theme / Plugin Params 的動態編輯介面。
 * 結構由值本身推導（零寫死），依型別決定控件：
 * - boolean → checkbox、number → 數字輸入、string/null → 文字輸入
 * - 物件 / 陣列 → 摺疊子樹（陣列項目可編輯，長度不可增減）
 * - 函式 → 唯讀（請於 Source Code 編輯）
 * 輸入值的型別規則：原值為 number 只接受數字；原值為 null 時空字串維持 null；
 * 純數字字串會轉成 number（與資料表格一致）。
 * 提供 hintLookup 時，欄位名稱旁顯示「?」（型別、說明、文件連結），文字輸入依型別中的字串常數提供輸入建議。
 */
export function ObjectTreeEditor({
  value,
  onEdit,
  defaultOpenDepth = 2,
  hideRoot = false,
  formatRootKey,
  hintLookup,
  docsHref = null,
  marks,
  className,
}: Props) {
  const hintProps = { hintLookup, docsHref, marks }
  const isRootObject = value !== null && typeof value === 'object' && !Array.isArray(value)

  return (
    <div className={cn('overflow-auto p-3 font-mono text-xs leading-relaxed', className)}>
      {hideRoot && isRootObject ? (
        Object.entries(value as Record<string, unknown>).map(([key, child]) => (
          <EditorNode
            key={key}
            name={String(key)}
            displayName={formatRootKey ? formatRootKey(key) : String(key)}
            value={child}
            path={[key]}
            depth={0}
            defaultOpenDepth={defaultOpenDepth}
            onEdit={onEdit}
            {...hintProps}
          />
        ))
      ) : (
        <EditorNode
          value={value}
          path={[]}
          depth={0}
          defaultOpenDepth={defaultOpenDepth}
          onEdit={onEdit}
          {...hintProps}
        />
      )}
    </div>
  )
}

function parseInputValue(raw: string, original: unknown): unknown {
  const trimmed = raw.trim()
  if (typeof original === 'number') {
    const num = Number(trimmed)
    return Number.isFinite(num) && trimmed !== '' ? num : original
  }
  if (original === null && trimmed === '') return null
  if (trimmed !== '' && !Number.isNaN(Number(trimmed))) return Number(trimmed)
  return raw
}

function LeafEditor({
  value,
  path,
  onEdit,
  hint,
}: {
  value: unknown
  path: TreePath
  onEdit: (path: TreePath, value: unknown) => void
  hint?: ParamHint | null
}) {
  const dataPath = path.join('.')
  const t = useTranslations('Playground.Editor')
  // 字串常數的輸入建議（例如 'auto'、'bottom-up'）；仍可自由輸入
  const options = hint?.options ?? []

  // Keep all three choices accessible after readback changes the value's type.
  const types = (hint?.expanded ?? hint?.type ?? '').split('|').map(part => part.trim())
  if (types.length === 2 && types.includes('boolean') && options.includes('auto')) {
    return (
      <select aria-label={dataPath} data-path={dataPath} value={String(value)}
        className="w-40 max-w-full rounded border bg-background px-1.5 py-0.5 font-mono text-xs"
        onChange={e => onEdit(path, e.target.value === 'auto' ? 'auto' : e.target.value === 'true')}>
        <option>auto</option>
        <option>true</option>
        <option>false</option>
      </select>
    )
  }

  if (typeof value === 'boolean') {
    return (
      <input
        type="checkbox"
        data-path={dataPath}
        checked={value}
        onChange={(e) => onEdit(path, e.target.checked)}
        className="size-3.5 accent-[var(--brand)] align-middle"
      />
    )
  }

  if (typeof value === 'function') {
    return (
      <span className="italic text-muted-foreground" title={value.toString()}>
        ƒ {value.name || '(anonymous)'}
      </span>
    )
  }

  // string / number / null：文字輸入（key 綁定值，readback 刷新後自動重新同步）
  const display = value === null || value === undefined ? '' : String(value)
  const literalsOnly = options.length > 0 && types.every(part => /^(['"]).*\1$/.test(part.trim()))
  if (literalsOnly && options.includes(display)) {
    return (
      <select aria-label={dataPath} data-path={dataPath} value={display}
        className="w-40 max-w-full rounded border bg-background px-1.5 py-0.5 font-mono text-xs"
        onChange={e => onEdit(path, e.target.value)}>
        {options.map(option => <option key={option}>{option}</option>)}
      </select>
    )
  }
  return (
    <span className="inline-flex max-w-full items-center">
    <input
      key={display}
      type="text"
      data-path={dataPath}
      aria-label={dataPath}
      defaultValue={display}
      placeholder={value === null ? 'null' : undefined}
      onBlur={(e) => {
        if (e.target.value !== display) onEdit(path, parseInputValue(e.target.value, value))
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') {
          e.currentTarget.value = display
          e.currentTarget.blur()
        }
      }}
      className={cn(
        'rounded border bg-background px-1.5 py-0.5 font-mono text-xs',
        typeof value === 'number' && !options.length ? 'w-20' : 'w-40 max-w-full'
      )}
    />
    {options.length > 0 && (
      <DropdownMenu>
        <DropdownMenuTrigger aria-label={t('options', { name: dataPath })} className="rounded border p-0.5">
          <ChevronDown className="size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuRadioGroup value={display} onValueChange={option => onEdit(path, option)}>
            {options.map(option => <DropdownMenuRadioItem key={option} value={option}>{option}</DropdownMenuRadioItem>)}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    )}
    </span>
  )
}

function EditorNode({
  value,
  name,
  displayName,
  path,
  depth,
  defaultOpenDepth,
  onEdit,
  hintLookup,
  docsHref = null,
  marks,
}: {
  value: unknown
  name?: string
  /** 顯示用名稱（預設同 name；頂層 layer key 會帶 [] 標示） */
  displayName?: string
  path: TreePath
  depth: number
  defaultOpenDepth: number
  onEdit: (path: TreePath, value: unknown) => void
  hintLookup?: ParamHintLookup
  docsHref?: string | null
  marks?: unknown
}) {
  const isObject = value !== null && typeof value === 'object'
  const shownName = displayName ?? name
  const marked = marks !== undefined && path.length > 0 && isMarkedPath(marks, path)

  if (!isObject) {
    // 葉節點：名稱旁顯示型別提示（第一版只在葉節點顯示）
    const hint = hintLookup ? hintLookup(path) : null
    return (
      <div data-marked={marked || undefined} className="-mx-1 flex items-center gap-2 rounded px-1 py-0.5 data-[marked]:bg-brand/10">
        {shownName !== undefined && (
          <span className="inline-flex shrink-0 items-center gap-1 text-muted-foreground">
            {shownName}:
            {hint && <ParamHintButton name={String(shownName)} hint={hint} docsHref={docsHref} />}
          </span>
        )}
        <LeafEditor value={value} path={path} onEdit={onEdit} hint={hint} />
      </div>
    )
  }

  const entries = Array.isArray(value)
    ? (value as unknown[]).map((v, i) => [i, v] as const)
    : Object.entries(value as Record<string, unknown>).map(
        ([k, v]) => [k, v] as const
      )
  const label = Array.isArray(value) ? `[${entries.length}]` : `{${entries.length}}`

  if (entries.length === 0) {
    return (
      <div data-marked={marked || undefined} className="-mx-1 rounded px-1 py-0.5 data-[marked]:bg-brand/10">
        {shownName !== undefined && (
          <span className="text-muted-foreground">{shownName}: </span>
        )}
        <span className="text-muted-foreground/60">{Array.isArray(value) ? '[]' : '{}'}</span>
      </div>
    )
  }

  return (
    <details open={depth < defaultOpenDepth} className="py-0.5">
      <summary className="cursor-pointer select-none rounded hover:bg-muted/50">
        {shownName !== undefined && (
          <span className="text-muted-foreground">{shownName}: </span>
        )}
        <span className="text-muted-foreground/70">{label}</span>
        {/* 收合時也看得出底下有設定的欄位 */}
        {marked && <span aria-hidden="true" className="ml-1.5 inline-block size-1.5 rounded-full bg-brand align-middle" />}
      </summary>
      <div className="ml-4 border-l border-border/60 pl-3">
        {entries.map(([key, child]) => (
          <EditorNode
            key={key}
            name={String(key)}
            value={child}
            path={[...path, key]}
            depth={depth + 1}
            defaultOpenDepth={defaultOpenDepth}
            onEdit={onEdit}
            hintLookup={hintLookup}
            docsHref={docsHref}
            marks={marks}
          />
        ))}
      </div>
    </details>
  )
}

import hintsData from './param-hints.generated.json'
import type { TreePath } from './object-utils'
import { pluginMeta, type ChartPluginKey } from '@/lib/examples/types'

/**
 * 遊樂場的參數提示：型別、可選的字串常數與說明。
 * 對照表由 scripts/generate-param-hints.mjs 從套件的型別宣告產生（請勿手動修改 JSON）。
 */
export interface ParamHint {
  /** 型別（原始碼的寫法，例如 number | 'auto'、ColorType） */
  type: string
  /** 展開別名後的型別（與 type 不同時才有） */
  expanded?: string
  /** 型別中的字串常數，作為輸入建議 */
  options?: string[]
  /** 說明（JSDoc 第一段或宣告前的註解，目前以繁中為主） */
  doc?: string
}

type HintTable = Record<string, ParamHint>

const data = hintsData as {
  plugins: Record<string, HintTable>
  encoding: HintTable
  theme: HintTable
}

/** 提示的區段：Encoding、Theme，或某個 Plugin 的參數 */
export type ParamHintSection = { kind: 'encoding' } | { kind: 'theme' } | { kind: 'plugin'; name: string }

/** 依編輯路徑查詢提示的函式；找不到時回傳 null */
export type ParamHintLookup = (path: TreePath) => ParamHint | null

/** 編輯路徑轉為對照表的 key：陣列索引以 [] 表示 */
function toHintKey(path: TreePath): string {
  return path.map((segment) => (typeof segment === 'number' ? '[]' : segment)).join('.')
}

export function getParamHintLookup(section: ParamHintSection): ParamHintLookup {
  const table: HintTable | undefined =
    section.kind === 'encoding'
      ? data.encoding
      : section.kind === 'theme'
        ? data.theme
        : data.plugins[section.name]
  if (!table) return () => null
  return (path) => table[toHintKey(path)] ?? null
}

/** 區段對應的文件頁（站內路徑，不含語系） */
export function getParamDocsHref(section: ParamHintSection): string | null {
  if (section.kind === 'encoding') return '/docs/api/encoding'
  if (section.kind === 'theme') return '/docs/api/theme'
  if (section.name === 'Legend') return '/docs/plugins/legend'
  if (section.name === 'Tooltip') return '/docs/plugins/tooltip'
  const meta = pluginMeta[section.name as ChartPluginKey]
  return meta ? `/docs/plugins/${meta.docsSlug}` : null
}

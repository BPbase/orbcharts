/** 物件樹編輯器的路徑/補丁工具 */

export type TreePath = (string | number)[]

/**
 * 由「目前的值 + 編輯路徑 + 新值」產生最小 patch 物件。
 * - 物件層級：只包含被編輯的 key（最小 patch）
 * - 陣列層級：回傳「完整陣列」副本（deepOverwrite 對陣列做元素覆寫，
 *   部分索引的物件 patch 會破壞陣列結構，因此一律給完整陣列）
 */
export function buildPatchAtPath(node: unknown, path: TreePath, newValue: unknown): unknown {
  if (path.length === 0) return newValue
  const [head, ...rest] = path
  if (Array.isArray(node)) {
    const copy = node.slice()
    copy[head as number] = buildPatchAtPath(node[head as number], rest, newValue)
    return copy
  }
  const current = (node as Record<string, unknown> | null | undefined)?.[head as string]
  return { [head]: buildPatchAtPath(current, rest, newValue) }
}

/** 深度合併兩個 patch（物件遞迴合併；陣列與原始值直接取代） */
export function deepMergePatch(
  base: Record<string, unknown>,
  patch: Record<string, unknown>
): Record<string, unknown> {
  const result: Record<string, unknown> = { ...base }
  for (const [key, value] of Object.entries(patch)) {
    const existing = result[key]
    if (
      value !== null &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      existing !== null &&
      typeof existing === 'object' &&
      !Array.isArray(existing)
    ) {
      result[key] = deepMergePatch(
        existing as Record<string, unknown>,
        value as Record<string, unknown>
      )
    } else {
      result[key] = value
    }
  }
  return result
}

/**
 * 判斷路徑是否落在「設定樹」內（範例設定與編輯 patch 合併後的結果）。
 * - 路徑完整存在：該欄位有設定，或該物件底下有欄位被設定
 * - 途中遇到陣列或非物件值：整個陣列或簡寫值被設定，底下的欄位一併視為已設定
 */
export function isMarkedPath(tree: unknown, path: TreePath): boolean {
  let node = tree
  for (const key of path) {
    if (node === null || typeof node !== 'object' || Array.isArray(node)) return true
    if (!Object.hasOwn(node, key)) return false
    node = (node as Record<string | number, unknown>)[key]
  }
  return true
}

// ForceTree（力導向樹）的資料轉換：tree 資料依收合狀態轉為節點與連線（node-link）
// 與繪製無關的純函式，svg 與 canvas 版共用

/** 樹狀資料的節點（ComputedDatumTree 需要的欄位） */
export interface ForceTreeSource {
  id: string
  visible?: boolean
  children?: ForceTreeSource[]
}

export interface ForceTreeNode<T extends ForceTreeSource> {
  id: string
  datum: T
  depth: number
  parentId: string | null
  /** 子節點數量（含收合中、隱藏的子節點，不含 visible 為 false 的） */
  childCount: number
  /** 是否收合中（有子節點但不顯示） */
  collapsed: boolean
}

export interface ForceTreeLink {
  sourceId: string
  targetId: string
}

function visibleChildren<T extends ForceTreeSource> (node: T): T[] {
  return ((node.children ?? []) as T[]).filter(child => child.visible !== false)
}

/**
 * 依收合狀態取得目前顯示的節點與連線（由根節點往下，收合中的節點不展開子節點）
 * 根節點為 visible: false 時沒有任何節點
 */
export function buildForceTreeGraph<T extends ForceTreeSource> (root: T | null | undefined, collapsedIds: Set<string>): {
  nodes: ForceTreeNode<T>[]
  links: ForceTreeLink[]
} {
  const nodes: ForceTreeNode<T>[] = []
  const links: ForceTreeLink[] = []
  if (!root || root.visible === false) {
    return { nodes, links }
  }
  const walk = (node: T, depth: number, parentId: string | null) => {
    const children = visibleChildren(node)
    const collapsed = children.length > 0 && collapsedIds.has(node.id)
    nodes.push({ id: node.id, datum: node, depth, parentId, childCount: children.length, collapsed })
    if (parentId !== null) {
      links.push({ sourceId: parentId, targetId: node.id })
    }
    if (!collapsed) {
      children.forEach(child => walk(child, depth + 1, node.id))
    }
  }
  walk(root, 0, null)
  return { nodes, links }
}

/**
 * 初始的收合狀態：expandDepth 為 'all' 時全部展開；為數字 n 時，深度 >= n 且有子節點的節點都收合
 * （0 為只顯示根節點、1 為顯示到第一層子節點；更深的父節點也收合，展開一層後仍一層一層顯示）
 */
export function initialCollapsedIds<T extends ForceTreeSource> (root: T | null | undefined, expandDepth: number | 'all'): Set<string> {
  const collapsed = new Set<string>()
  if (!root || expandDepth === 'all') {
    return collapsed
  }
  const walk = (node: T, depth: number) => {
    const children = visibleChildren(node)
    if (!children.length) return
    if (depth >= expandDepth) {
      collapsed.add(node.id)
    }
    children.forEach(child => walk(child, depth + 1))
  }
  walk(root, 0)
  return collapsed
}

/** 切換節點的收合狀態（回傳新的集合） */
export function toggleCollapsed (collapsedIds: Set<string>, id: string): Set<string> {
  const next = new Set(collapsedIds)
  if (next.has(id)) {
    next.delete(id)
  } else {
    next.add(id)
  }
  return next
}

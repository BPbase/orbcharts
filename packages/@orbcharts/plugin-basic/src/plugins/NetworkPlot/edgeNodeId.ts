// 取得 edge 起訖節點的 id（d3.forceLink 會把 source/target 由 id 改為節點物件，切換繪圖類型後可能已被改寫）
export function getEdgeNodeId (value: unknown): string {
  return value != null && typeof value === 'object' ? (value as { id: string }).id : value as string
}

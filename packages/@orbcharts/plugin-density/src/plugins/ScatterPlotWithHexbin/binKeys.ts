import type { HexCell, HexPanel } from './scene'

// A resize may move a bin to a new grid slot or split it into several bins.
// Give each old key to at most one successor, favouring the most shared observations.
export function createBinKeys() {
  let previous = new Map<HexCell, string>()
  let nextId = 0
  return (panels: HexPanel[]) => {
    const byMember = new Map<string, HexCell>()
    const bySlot = new Map<string, HexCell>()
    for (const old of previous.keys()) {
      bySlot.set(old.target.id, old)
      for (const member of old.members) byMember.set(member.id, old)
    }
    const cells = panels.flatMap(panel => panel.cells)
    const matches = cells.flatMap(cell => {
      const counts = new Map<HexCell, number>()
      for (const member of cell.members) {
        const old = byMember.get(member.id)
        if (old) counts.set(old, (counts.get(old) ?? 0) + 1)
      }
      return [...counts].map(([old, count]) => ({ cell, old, count, sameSlot: cell.target.id === old.target.id }))
    }).sort((a, b) => b.count - a.count || Number(b.sameSlot) - Number(a.sameSlot))
    const keys = new Map<HexCell, string>()
    const used = new Set<HexCell>()
    for (const { cell, old } of matches) {
      if (keys.has(cell) || used.has(old)) continue
      keys.set(cell, previous.get(old)!)
      used.add(old)
    }
    for (const cell of cells) {
      if (keys.has(cell)) continue
      const old = bySlot.get(cell.target.id)
      keys.set(cell, old && !used.has(old) ? previous.get(old)! : String(++nextId))
    }
    previous = keys
    return keys
  }
}

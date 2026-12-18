/** Move a band window in category units. Keep sub-step movement but discard
 * overscroll so reversing at an edge needs no extra travel. */
export function panCategoryDomain (
  [first, last]: [number, number], maxIndex: number, movement: number
) {
  const max = Math.max(0, maxIndex)
  const span = Math.min(max, Math.max(0, last - first))
  const position = Math.max(0, Math.min(max - span, first + movement))
  const start = Math.round(position)
  const domain: [number, number] = [start, start + span]
  return { domain, remainder: position - start }
}

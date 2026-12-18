import type { FlowLinkDatum, FlowNodeDatum } from './flowLayout'

export function flowHighlight(
  nodes: Pick<FlowNodeDatum, 'id'>[],
  links: Pick<FlowLinkDatum, 'id' | 'sourceId' | 'targetId'>[],
  nodeIds: ReadonlySet<string>, edgeIds: ReadonlySet<string>
) {
  const activeNodeIds = new Set<string>()
  const activeLinkIds = new Set<string>()
  if (nodeIds.size || edgeIds.size) {
    for (const node of nodes) if (nodeIds.has(node.id)) activeNodeIds.add(node.id)
    for (const link of links) {
      // Test only the original selection, never expand through a newly added endpoint.
      if (edgeIds.has(link.id) || nodeIds.has(link.sourceId) || nodeIds.has(link.targetId)) {
        activeLinkIds.add(link.id)
        activeNodeIds.add(link.sourceId)
        activeNodeIds.add(link.targetId)
      }
    }
  }
  return { hasHl: activeNodeIds.size > 0, activeNodeIds, activeLinkIds }
}

import * as d3 from 'd3'
import { describe, expect, it } from 'vitest'
import type { ComputedDatumGraphEdge, ComputedDatumGraphNode } from '../types/ComputedData'
import type { Layout } from '../types/PluginParams'
import {
  buildHullPath,
  computeGroupHulls,
  computeSeriesClusterCenters
} from '../plugins/NetworkPlot/hullLayout'
import { applyForceLayoutForces, seedNetworkPositions } from '../plugins/NetworkPlot/networkLayout'
import type { ForceNodeSnapshot } from '../plugins/NetworkPlot/types'

const sampleLayout: Layout = {
  left: 20,
  right: 20,
  top: 20,
  bottom: 20,
  width: 600,
  height: 400,
  rootWidth: 640,
  rootHeight: 440
}

describe('NetworkPlot GroupHull geometry & cluster forces', () => {
  it('computes well-separated cluster centers for 1, 2, and 4 series', () => {
    const one = computeSeriesClusterCenters([{ series: 'Only' }], sampleLayout)
    expect(one.get('Only')).toEqual({ x: 300, y: 200 })

    const two = computeSeriesClusterCenters([{ series: 'A' }, { series: 'B' }], sampleLayout)
    expect(two.get('A')!.x).toBeLessThan(300)
    expect(two.get('B')!.x).toBeGreaterThan(300)

    const four = computeSeriesClusterCenters(
      [{ series: 'Gateway' }, { series: 'Core' }, { series: 'Commerce' }, { series: 'Infra' }],
      sampleLayout
    )
    expect(four.size).toBe(4)
    const pts = Array.from(four.values())
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        expect(Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y)).toBeGreaterThan(100)
      }
    }
  })

  it('produces valid closed expanded hulls for 1-node, 2-node, and multi-node groups', () => {
    const nodes: ForceNodeSnapshot[] = [
      // 1-node group
      { id: 'g1', series: 'Gateway', color: '#4e79a7', x: 100, y: 100, radius: 24 },
      // 2-node group
      { id: 'c1', series: 'Core', color: '#f28e2b', x: 260, y: 120, radius: 18 },
      { id: 'c2', series: 'Core', color: '#f28e2b', x: 340, y: 120, radius: 18 },
      // 4-node group
      { id: 'm1', series: 'Commerce', color: '#e15759', x: 420, y: 260, radius: 16 },
      { id: 'm2', series: 'Commerce', color: '#e15759', x: 500, y: 250, radius: 20 },
      { id: 'm3', series: 'Commerce', color: '#e15759', x: 460, y: 330, radius: 15 },
      { id: 'm4', series: 'Commerce', color: '#e15759', x: 455, y: 280, radius: 14 }
    ]

    const hulls = computeGroupHulls(nodes, 16)
    expect(hulls).toHaveLength(3)

    for (const hull of hulls) {
      expect(hull.polygon.length).toBeGreaterThanOrEqual(6)
      expect(hull.path.startsWith('M')).toBe(true)
      expect(hull.path).toContain('C')
      const minY = Math.min(...hull.polygon.map(p => p[1]))
      expect(hull.labelY).toBeCloseTo(minY - 6, 5)
    }

    // Verify every node center lies strictly inside its series' hull polygon
    const hullBySeries = new Map(hulls.map(h => [h.series, h]))
    for (const n of nodes) {
      const h = hullBySeries.get(n.series)!
      expect(d3.polygonContains(h.polygon, [n.x, n.y])).toBe(true)
    }

    // Empty / <3 points guard on buildHullPath
    expect(buildHullPath([])).toBe('')
    expect(buildHullPath([[0, 0], [10, 10]])).toBe('')
  })

  it('seeds new nodes near their group while keeping previously placed nodes still', () => {
    const nodes = [
      { series: 'A', x: 0, y: 0 }, { series: 'B' }, { series: 'B' }
    ] as (ComputedDatumGraphNode & d3.SimulationNodeDatum)[]
    seedNetworkPositions(nodes, [], sampleLayout, 'force', null, 0.4)
    const center = computeSeriesClusterCenters(nodes, sampleLayout).get('B')!
    expect(nodes[0]).toMatchObject({ x: 0, y: 0 })
    for (const n of nodes.slice(1)) expect(Math.hypot(n.x! - center.x, n.y! - center.y)).toBeLessThan(20)
    expect(nodes[1].x).not.toBe(nodes[2].x)
  })

  it('applies clusterX / clusterY forces to separate series and restores center force when disabled', () => {
    const nodes = [
      { id: 'a1', name: 'a1', series: 'GroupA', index: 0, x: 300, y: 200 },
      { id: 'a2', name: 'a2', series: 'GroupA', index: 1, x: 305, y: 195 },
      { id: 'b1', name: 'b1', series: 'GroupB', index: 2, x: 295, y: 205 },
      { id: 'b2', name: 'b2', series: 'GroupB', index: 3, x: 300, y: 202 }
    ] as unknown as (ComputedDatumGraphNode & d3.SimulationNodeDatum)[]
    const edges: ComputedDatumGraphEdge[] = []

    const sim = d3.forceSimulation(nodes as any)
      .force('center', d3.forceCenter(300, 200))
      .force('charge', d3.forceManyBody().strength(-80))
      .stop()

    applyForceLayoutForces(sim, {
      nodes,
      edges,
      layout: sampleLayout,
      layoutMode: 'force',
      focusNode: null,
      clusterStrength: 0.4
    })

    expect(sim.force('clusterX')).toBeDefined()
    expect(sim.force('clusterY')).toBeDefined()

    for (let i = 0; i < 80; i++) sim.tick()

    const avgAX = ((nodes[0].x ?? 0) + (nodes[1].x ?? 0)) / 2
    const avgBX = ((nodes[2].x ?? 0) + (nodes[3].x ?? 0)) / 2
    expect(avgAX).toBeLessThan(260)
    expect(avgBX).toBeGreaterThan(340)

    // Turning off clusterStrength clears cluster forces and restores center
    applyForceLayoutForces(sim, {
      nodes,
      edges,
      layout: sampleLayout,
      layoutMode: 'force',
      focusNode: null,
      clusterStrength: 0
    })
    expect(sim.force('clusterX')).toBeUndefined()
    expect(sim.force('clusterY')).toBeUndefined()
    expect(sim.force('center')).toBeDefined()
  })
})

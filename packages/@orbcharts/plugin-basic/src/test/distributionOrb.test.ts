import { describe, expect, it } from 'vitest'
import type { ModelDatumMultivariate } from '@orbcharts/core'
import {
  buildRidgelinePath,
  buildViolinPath,
  createDensityThresholds,
  epanechnikovKernel,
  gaussianKernel,
  kernelDensityEstimate,
  silvermanBandwidth
} from '../plugins/DistributionPlot/kde'
import {
  buildSwarmNodes,
  resolveSwarmRadii,
  settleSwarmNodes
} from '../plugins/DistributionPlot/swarmGraphic'
import type { DistributionData, Sample } from '../plugins/DistributionPlot/types'

function makeSample (id: string, series: string, value: number, sizeVal?: number): Sample {
  const mv = sizeVal != null
    ? [{ name: 'seconds', value, index: 0 }, { name: 'weight', value: sizeVal, index: 1 }]
    : [{ name: 'seconds', value, index: 0 }]
  const datum = {
    id,
    name: id,
    series,
    seriesIndex: 0,
    color: '#4e79a7',
    multivariate: mv,
    data: {}
  } as unknown as ModelDatumMultivariate
  return { datum, value }
}

describe('DistributionPlot KDE & density paths', () => {
  it('computes symmetric Gaussian and compact-support Epanechnikov kernels', () => {
    expect(gaussianKernel(0)).toBeCloseTo(1 / Math.sqrt(2 * Math.PI), 6)
    expect(gaussianKernel(1.5)).toBeCloseTo(gaussianKernel(-1.5), 6)
    expect(epanechnikovKernel(0)).toBeCloseTo(0.75, 6)
    expect(epanechnikovKernel(0.5)).toBeCloseTo(epanechnikovKernel(-0.5), 6)
    expect(epanechnikovKernel(1.1)).toBe(0)
    expect(epanechnikovKernel(-2)).toBe(0)
  })

  it('estimates bandwidth with Silverman rule and handles constant / single-sample edge cases', () => {
    const bw = silvermanBandwidth([10, 12, 13, 14, 15, 16, 17, 18, 20])
    expect(bw).toBeGreaterThan(0)
    expect(Number.isFinite(bw)).toBe(true)

    // Constant values should not produce 0 or NaN
    const constBw = silvermanBandwidth([5, 5, 5, 5], 10)
    expect(constBw).toBeGreaterThan(0)
    expect(Number.isFinite(constBw)).toBe(true)

    // Single value fallback
    const singleBw = silvermanBandwidth([42], 20)
    expect(singleBw).toBeGreaterThan(0)
  })

  it('integrates Gaussian KDE to approximately 1 and peaks near distribution mode', () => {
    const samples = [18, 19, 19.5, 20, 20, 20, 20.5, 21, 22]
    const thresholds = createDensityThresholds([10, 30], 201)
    const pts = kernelDensityEstimate(samples, thresholds, 'auto', 'gaussian')
    expect(pts).toHaveLength(201)

    // Trapezoidal numerical integral over [10, 30]
    let area = 0
    for (let i = 1; i < pts.length; i++) {
      const dx = pts[i].x - pts[i - 1].x
      area += 0.5 * (pts[i - 1].density + pts[i].density) * dx
    }
    expect(area).toBeGreaterThan(0.97)
    expect(area).toBeLessThan(1.03)

    // Mode should be near 20
    const peak = pts.reduce((best, p) => (p.density > best.density ? p : best), pts[0])
    expect(Math.abs(peak.x - 20)).toBeLessThan(0.6)
  })

  it('detects bimodal peaks with smaller explicit bandwidth', () => {
    const bimodal = [10, 10.2, 10.5, 9.8, 10, 30, 30.2, 29.8, 30.1, 30]
    const thresholds = createDensityThresholds([0, 40], 161)
    const pts = kernelDensityEstimate(bimodal, thresholds, 1.5, 'gaussian')

    const near10 = pts.find(p => Math.abs(p.x - 10) < 0.2)!
    const near20 = pts.find(p => Math.abs(p.x - 20) < 0.2)!
    const near30 = pts.find(p => Math.abs(p.x - 30) < 0.2)!

    expect(near10.density).toBeGreaterThan(near20.density * 5)
    expect(near30.density).toBeGreaterThan(near20.density * 5)
  })

  it('builds valid closed SVG paths for Violin (symmetric) and Ridgeline (baseline at 0)', () => {
    const thresholds = createDensityThresholds([0, 10], 11)
    const pts = kernelDensityEstimate([3, 4, 5, 5, 6, 7], thresholds, 1.2)
    const maxD = Math.max(...pts.map(p => p.density))
    const xScale = (v: number) => v * 10

    const violinPath = buildViolinPath(pts, xScale, maxD, 40)
    expect(violinPath.startsWith('M')).toBe(true)
    expect(violinPath.endsWith('Z')).toBe(true)
    // Violin contains both negative (upper) and positive (lower) y coordinates
    expect(violinPath).toMatch(/,-?\d/)
    expect(violinPath).toMatch(/,\d+\.\d+/)

    const ridgePath = buildRidgelinePath(pts, xScale, maxD, 60)
    expect(ridgePath.startsWith('M0.00,0')).toBe(true)
    expect(ridgePath.endsWith('L100.00,0 Z')).toBe(true)
    // Peak reaches -60.00
    expect(ridgePath).toContain(',-60.00')
  })
})

describe('DistributionPlot SwarmBubble & Beeswarm collision layout', () => {
  it('resolves area-proportional radii when sizeDimension is auto and fixed radii when none', () => {
    const samples = [
      makeSample('a', 'G1', 10, 10),
      makeSample('b', 'G1', 20, 40),
      makeSample('c', 'G1', 30, 90)
    ]
    const autoRadii = resolveSwarmRadii(samples, [4, 16], 'auto')
    expect(autoRadii.get('a')).toBeCloseTo(4, 5)
    expect(autoRadii.get('c')).toBeCloseTo(16, 5)
    expect(autoRadii.get('b')!).toBeGreaterThan(autoRadii.get('a')!)
    expect(autoRadii.get('b')!).toBeLessThan(autoRadii.get('c')!)

    const fixedRadii = resolveSwarmRadii(samples, [4, 16], 'none')
    expect(fixedRadii.get('a')).toBe(10)
    expect(fixedRadii.get('c')).toBe(10)
  })

  it('settles overlapping samples along X axis without overlap via forceCollide', () => {
    // 6 samples at identical value 20 would overlap completely without collision avoidance
    const samples = Array.from({ length: 6 }, (_, i) => makeSample(`s-${i}`, 'Line A', 20))
    const data: DistributionData = {
      groups: [{ name: 'Line A', samples, bins: [], boxes: [] }],
      domain: [10, 30],
      maxCount: 0
    }
    const nodes = buildSwarmNodes(data, 400, 160, () => 6)
    settleSwarmNodes(nodes, 400, 1.5, 160)

    // Verify all pairs separated by approximately >= 2 * r
    for (let i = 0; i < nodes.length; i++) {
      // Stays close to targetX (200)
      expect(Math.abs(nodes[i].x - 200)).toBeLessThan(25)
      for (let j = i + 1; j < nodes.length; j++) {
        const dist = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].y - nodes[j].y)
        expect(dist).toBeGreaterThan(11.5)
      }
    }
  })
})

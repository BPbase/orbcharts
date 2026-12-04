import { describe, expect, it } from 'vitest'
import type { ComputedDatumGrid } from '../types/ComputedData'
import type { Layout } from '../types/PluginParams'
import { calcStackLayout, getStackExtent } from '../utils/stackLayout'
import {
  cartesianToPolar,
  computeCategoryAngles,
  computePolarGeometry,
  computePolarTicks,
  computePolarValueDomain,
  computeRadarLayout,
  computeRadialBarLayout,
  computeRadialStackedBarLayout,
  computeSpokeAngles,
  hitTestPolarArc,
  hitTestRadar,
  isAngleInArc,
  polarToCartesian
} from '../plugins/PolarPlot/polarLayout'

function makeGridData (rows: number[][], seriesNames?: string[], categories?: string[]): ComputedDatumGrid[][] {
  const sNames = seriesNames ?? rows.map((_, i) => `S${i + 1}`)
  const cNames = categories ?? (rows[0] ?? []).map((_, i) => `C${i + 1}`)
  return rows.map((row, sIdx) =>
    row.map((val, cIdx) => ({
      id: `${sNames[sIdx]}-${cNames[cIdx]}`,
      name: `${sNames[sIdx]} ${cNames[cIdx]}`,
      series: sNames[sIdx],
      seriesIndex: sIdx,
      category: cNames[cIdx],
      categoryIndex: cIdx,
      value: val,
      color: `#00000${sIdx}`,
      visible: true,
      data: {}
    } as ComputedDatumGrid))
  )
}

const sampleLayout: Layout = {
  left: 40,
  right: 40,
  top: 30,
  bottom: 30,
  width: 400,
  height: 300,
  rootWidth: 480,
  rootHeight: 360
}

describe('PolarPlot layout utilities', () => {
  it('converts between polar (0 at 12 oclock, clockwise) and cartesian coordinates', () => {
    const cx = 100
    const cy = 100
    const r = 50

    const top = polarToCartesian(cx, cy, r, 0)
    expect(top.x).toBeCloseTo(100, 6)
    expect(top.y).toBeCloseTo(50, 6)

    const right = polarToCartesian(cx, cy, r, Math.PI / 2)
    expect(right.x).toBeCloseTo(150, 6)
    expect(right.y).toBeCloseTo(100, 6)

    const bottom = polarToCartesian(cx, cy, r, Math.PI)
    expect(bottom.x).toBeCloseTo(100, 6)
    expect(bottom.y).toBeCloseTo(150, 6)

    const left = polarToCartesian(cx, cy, r, Math.PI * 1.5)
    expect(left.x).toBeCloseTo(50, 6)
    expect(left.y).toBeCloseTo(100, 6)

    const backRight = cartesianToPolar(cx, cy, right.x, right.y)
    expect(backRight.radius).toBeCloseTo(r, 6)
    expect(backRight.angle).toBeCloseTo(Math.PI / 2, 6)

    const backLeft = cartesianToPolar(cx, cy, left.x, left.y)
    expect(backLeft.radius).toBeCloseTo(r, 6)
    expect(backLeft.angle).toBeCloseTo(Math.PI * 1.5, 6)
  })

  it('checks arc angle inclusion across 0 / 2pi wrap-around and negative startAngle', () => {
    expect(isAngleInArc(0, -Math.PI / 4, Math.PI / 4)).toBe(true)
    expect(isAngleInArc(Math.PI * 1.9, -Math.PI / 4, Math.PI / 4)).toBe(true)
    expect(isAngleInArc(Math.PI, -Math.PI / 4, Math.PI / 4)).toBe(false)
    expect(isAngleInArc(Math.PI / 3, 0, Math.PI / 2)).toBe(true)
    expect(isAngleInArc(Math.PI * 0.75, 0, Math.PI / 2)).toBe(false)
  })

  it('computes polar geometry centered within layout and clamped inner/outer radii', () => {
    const geom = computePolarGeometry(sampleLayout, {
      startAngle: 0,
      endAngle: Math.PI * 2,
      innerRadiusRatio: 0.2,
      outerRadiusRatio: 0.8
    })
    expect(geom.cx).toBe(240)
    expect(geom.cy).toBe(180)
    // halfMin = min(400, 300) / 2 = 150
    expect(geom.outerRadius).toBeCloseTo(120, 6)
    expect(geom.innerRadius).toBeCloseTo(30, 6)
  })

  it('computes nice value domains and ticks for unstacked and normalized stacked modes', () => {
    const domain = computePolarValueDomain([12, 87], ['auto', 'auto'], { tickCount: 5 })
    expect(domain[0]).toBe(0)
    expect(domain[1]).toBeGreaterThanOrEqual(87)
    const ticks = computePolarTicks(domain, 5)
    expect(ticks.length).toBeGreaterThanOrEqual(2)
    expect(ticks[0]).toBe(0)

    const fixed = computePolarValueDomain([12, 87], [10, 100])
    expect(fixed).toEqual([10, 100])

    const norm = computePolarValueDomain([0, 1], ['auto', 'auto'], { normalized: true })
    expect(norm).toEqual([0, 1])
  })

  it('computes category angles and spoke angles for vertex vs sector alignment', () => {
    const vertexAngles = computeCategoryAngles(4, 0, Math.PI * 2, 'vertex')
    expect(vertexAngles).toEqual([0, Math.PI / 2, Math.PI, Math.PI * 1.5])

    const sectorAngles = computeCategoryAngles(4, 0, Math.PI * 2, 'sector')
    expect(sectorAngles[0]).toBeCloseTo(Math.PI / 4, 6)
    expect(sectorAngles[3]).toBeCloseTo(Math.PI * 1.75, 6)

    const sectorSpokes = computeSpokeAngles(4, 0, Math.PI * 2, 'sector')
    expect(sectorSpokes).toEqual([0, Math.PI / 2, Math.PI, Math.PI * 1.5])

    const partialSpokes = computeSpokeAngles(4, 0, Math.PI, 'sector')
    expect(partialSpokes.length).toBe(5)
    expect(partialSpokes[4]).toBeCloseTo(Math.PI, 6)
  })

  it('computes Radar vertices and hit-tests vertices and polygon interior', () => {
    const data = makeGridData([
      [100, 50, 100, 50],
      [40, 80, 40, 80]
    ])
    const geom = computePolarGeometry(sampleLayout, {
      startAngle: 0,
      endAngle: Math.PI * 2,
      innerRadiusRatio: 0,
      outerRadiusRatio: 0.8
    })
    const seriesList = computeRadarLayout(data, 4, [0, 100], geom)
    expect(seriesList).toHaveLength(2)
    expect(seriesList[0].vertices).toHaveLength(4)

    // S1-C1 at 12 o'clock with value 100 -> radius = outerRadius (120)
    const v0 = seriesList[0].vertices[0]
    expect(v0.angle).toBeCloseTo(0, 6)
    expect(v0.radius).toBeCloseTo(120, 6)
    expect(v0.x).toBeCloseTo(geom.cx, 6)
    expect(v0.y).toBeCloseTo(geom.cy - 120, 6)

    // Vertex hit test
    const hitV = hitTestRadar(seriesList, v0.x + 2, v0.y + 1, 8)
    expect(hitV?.id).toBe('S1-C1')

    // Interior hit test near center (inside S2 polygon which is top-most)
    const hitPoly = hitTestRadar(seriesList, geom.cx + 10, geom.cy - 5, 4)
    expect(hitPoly).not.toBeNull()
    expect(hitPoly?.datum.series).toBe('S2')
  })

  it('computes RadialBar grouped arcs without overlap and supports polar hit-testing', () => {
    const data = makeGridData([
      [50, 100, 75, 25],
      [100, 50, 25, 75]
    ])
    const geom = computePolarGeometry(sampleLayout, {
      startAngle: 0,
      endAngle: Math.PI * 2,
      innerRadiusRatio: 0.2,
      outerRadiusRatio: 0.8
    })
    const items = computeRadialBarLayout(data, 4, [0, 100], geom, {
      padAngle: 0.1,
      barPadding: 0.02
    })
    expect(items).toHaveLength(8)

    // Category 0 bars for S1 and S2 should not overlap angularly
    const cat0 = items.filter(i => i.categoryIndex === 0).sort((a, b) => a.startAngle - b.startAngle)
    expect(cat0).toHaveLength(2)
    expect(cat0[0].endAngle).toBeLessThan(cat0[1].startAngle)

    // Value 100 bar reaches outerRadius, value 50 bar reaches midpoint
    const s1c1 = items.find(i => i.id === 'S1-C1')!
    const s2c1 = items.find(i => i.id === 'S2-C1')!
    expect(s1c1.innerRadius).toBeCloseTo(30, 6)
    expect(s1c1.outerRadius).toBeCloseTo(75, 6)
    expect(s2c1.outerRadius).toBeCloseTo(120, 6)

    // Hit test center of s2c1 arc
    const midAngle = (s2c1.startAngle + s2c1.endAngle) / 2
    const midR = (s2c1.innerRadius + s2c1.outerRadius) / 2
    const pt = polarToCartesian(geom.cx, geom.cy, midR, midAngle)
    const hit = hitTestPolarArc(items, geom.cx, geom.cy, pt.x, pt.y)
    expect(hit?.id).toBe('S2-C1')

    // Center hole should not hit any bar
    expect(hitTestPolarArc(items, geom.cx, geom.cy, geom.cx, geom.cy)).toBeNull()
  })

  it('computes RadialStackedBar reusing calcStackLayout for both standard and 100% normalized modes', () => {
    const data = makeGridData([
      [20, 40, 30],
      [30, 60, 70]
    ])
    const geom = computePolarGeometry(sampleLayout, {
      startAngle: 0,
      endAngle: Math.PI * 2,
      innerRadiusRatio: 0.2,
      outerRadiusRatio: 0.8
    })

    // 1. Standard stacked
    const stdLayout = calcStackLayout(data, { normalize: false, offset: 'none', groups: 'all' })
    const stdExtent = getStackExtent(data, stdLayout.data)
    expect(stdExtent).toEqual([0, 100])
    const stdDomain = computePolarValueDomain(stdExtent, ['auto', 'auto'])
    const stdItems = computeRadialStackedBarLayout(data, stdLayout, 3, stdDomain, geom, {
      padAngle: 0.08,
      barPadding: 0.02
    })
    expect(stdItems).toHaveLength(6)

    // In category 1 (values 40 + 60 = 100), S1 stacks [0..40], S2 stacks [40..100]
    const s1c2 = stdItems.find(i => i.id === 'S1-C2')!
    const s2c2 = stdItems.find(i => i.id === 'S2-C2')!
    expect(s1c2.stackStart).toBe(0)
    expect(s1c2.stackEnd).toBe(40)
    expect(s2c2.stackStart).toBe(40)
    expect(s2c2.stackEnd).toBe(100)
    expect(s1c2.outerRadius).toBeCloseTo(s2c2.innerRadius, 6)
    expect(s2c2.outerRadius).toBeCloseTo(geom.outerRadius, 6)

    // 2. Normalized 100% stacked
    const normLayout = calcStackLayout(data, { normalize: true, offset: 'none', groups: 'all' })
    const normExtent = getStackExtent(data, normLayout.data)
    const normDomain = computePolarValueDomain(normExtent, ['auto', 'auto'], { normalized: true })
    expect(normDomain).toEqual([0, 1])

    const normItems = computeRadialStackedBarLayout(data, normLayout, 3, normDomain, geom, {
      padAngle: 0.08,
      barPadding: 0.02
    })
    // Every category's top stacked segment reaches exactly outerRadius (100%)
    for (let c = 0; c < 3; c++) {
      const topSeg = normItems
        .filter(i => i.categoryIndex === c)
        .reduce((best, cur) => (cur.outerRadius > best.outerRadius ? cur : best))
      expect(topSeg.stackEnd).toBeCloseTo(1, 6)
      expect(topSeg.outerRadius).toBeCloseTo(geom.outerRadius, 6)
    }
  })
})

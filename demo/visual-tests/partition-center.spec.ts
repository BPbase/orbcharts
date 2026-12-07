import { expect, test } from '@playwright/test'

for (const id of ['partition-half-donut', 'partition-gauge']) {
  test(id + ' balances visible bounds and starts at its final center', async ({ page }) => {
    await page.addInitScript(() => {
      const centers = new Set<string>()
      Object.assign(window, { measuredCenters: centers })
      function sample() {
        const g = document.querySelector('.orbcharts-PartitionPlot-Pie__series')
        if (g?.querySelector('path[d]')) centers.add(g.getAttribute('transform') ?? '')
        requestAnimationFrame(sample)
      }
      requestAnimationFrame(sample)
    })
    const positions = async (offset: string) => {
      await page.goto('/visual?case=' + id + '&renderer=svg&animatePie&centerOffset=' + offset)
      await page.waitForFunction(() => (window as any).__visualReady)
      return page.evaluate(() => {
        const root = document.querySelector('[data-visual-chart]')!.getBoundingClientRect()
        const boxes = ['Pie', 'PieLabel', 'GaugeNeedle', 'CenterText'].flatMap(layer => {
          const selector = '.orbcharts-PartitionPlot-' + layer
          const rects = Array.from(document.querySelectorAll(selector + ' path,' + selector + ' text'),
            el => el.getBoundingClientRect()).filter(r => r.width || r.height)
          return rects.length ? [{
            x: Math.min(...rects.map(r => r.left)) - root.left,
            y: Math.min(...rects.map(r => r.top)) - root.top,
            bottom: Math.max(...rects.map(r => r.bottom)) - root.top
          }] : []
        })
        const pie = document.querySelector('.orbcharts-PartitionPlot-Pie__series')!
        const centers = Array.from((window as any).measuredCenters as Set<string>)
        return { boxes, centers, settled: pie.getAttribute('transform') }
      })
    }
    const original = await positions('0,0')
    const shifted = await positions('24,-12')
    const auto = await positions('auto')
    expect(auto.boxes).toHaveLength(id === 'partition-gauge' ? 4 : 2)
    expect(auto.centers).toEqual([auto.settled])
    const mid = (boxes: typeof auto.boxes) =>
      (Math.min(...boxes.map(b => b.y)) + Math.max(...boxes.map(b => b.bottom))) / 2
    // The original panel center already includes automatic Legend padding.
    const centerY = original.boxes[0].bottom
    expect(Math.abs(mid(auto.boxes) - centerY)).toBeLessThan(1)
    original.boxes.forEach((box, i) => {
      expect(shifted.boxes[i].x - box.x).toBeCloseTo(24, 1)
      expect(shifted.boxes[i].y - box.y).toBeCloseTo(-12, 1)
      expect(auto.boxes[i].y - box.y).toBeCloseTo(auto.boxes[0].y - original.boxes[0].y, 1)
    })
  })
}

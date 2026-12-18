import { expect, test } from '@playwright/test'

for (const renderer of ['svg', 'canvas']) {
  for (const [id, layer, count, growth] of [
    ['distribution-beeswarm', 'DistributionPlot-Beeswarm', 20, 2],
    ['distribution-swarm-bubble', 'DistributionPlot-SwarmBubble', 20, 0],
    ['hierarchy-tree', 'HierarchyPlot-Tree', 11, 2],
    ['hierarchy-force-tree', 'HierarchyPlot-ForceTree', 8, 2]
  ] as const) {
    test(`${layer} keeps selection separate from point growth (${renderer})`, async ({ page }) => {
      if (renderer === 'canvas') {
        // Read the actual circles drawn in the latest frame, including local translations.
        await page.addInitScript(() => {
          const proto = CanvasRenderingContext2D.prototype
          const { clearRect, arc } = proto
          const circles = new WeakMap<HTMLCanvasElement, number[][]>()
          proto.clearRect = function (...args) {
            circles.set(this.canvas, [])
            return clearRect.apply(this, args)
          }
          proto.arc = function (...args) {
            const pos = new DOMPoint(args[0], args[1]).matrixTransform(this.getTransform())
            circles.get(this.canvas)?.push([pos.x, pos.y, args[2]])
            return arc.apply(this, args)
          }
          Reflect.set(window, '__drawnCircles', circles)
        })
      }
      await page.goto(`/visual?case=${id}&renderer=${renderer}`)
      await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
      const marks = page.locator('.orbcharts-' + layer)
      const circles = () => marks.evaluate(root => {
        const canvas = root.querySelector('canvas')
        if (canvas) {
          const { left, top } = canvas.getBoundingClientRect()
          const frames: WeakMap<HTMLCanvasElement, number[][]> = Reflect.get(window, '__drawnCircles')
          return (frames.get(canvas) ?? []).map(([x, y, r]) => ({ x: left + x, y: top + y, r }))
        }
        return Array.from(root.querySelectorAll('circle'), circle => {
          const rect = circle.getBoundingClientRect()
          return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, r: circle.r.baseVal.value }
        })
      })
      await expect.poll(async () => (await circles()).length).toBe(count)
      const before = await circles()
      const index = before.reduce((best, dot, i) => dot.x > before[best].x ? i : best, 0)
      const point = before[index]
      const radii = () => circles().then(dots => dots.map(d => d.r))
      const base = before.map(d => d.r)
      await page.mouse.move(point.x, point.y)
      await expect.poll(radii).toEqual(base.map((r, i) => i === index ? r + growth : r))
      if (layer.startsWith('DistributionPlot')) {
        await expect(page.locator('.orbcharts-Tooltip-Tooltip__content')).toContainText('Sample 10')
        // Changing the selection mode must not reheat the swarm or resize other samples.
        await page.evaluate(() => window.__visualUpdatePlot!({ styles: { highlightTarget: 'series' } }))
        await expect.poll(async () => (await circles()).map(d => [d.x, d.y])).toEqual(before.map(d => [d.x, d.y]))
      }
      await page.mouse.move(0, 0)
      await expect.poll(radii).toEqual(base)
      await page.evaluate(() => window.__visualUpdatePlot!({ styles: { highlightTarget: 'none' } }))
      await page.mouse.move(point.x, point.y)
      await expect.poll(radii).toEqual(base)
    })
  }
}

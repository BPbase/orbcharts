import { expect, test } from '@playwright/test'

for (const renderer of ['svg', 'canvas']) {
  for (const [chartCase, mark] of [['scatter-bubble', 'Bubble'], ['scatter-trend-line', 'Point']]) {
    test(`${mark} follows fractional X pans during a mouse drag (${renderer})`, async ({ page }) => {
      await page.goto(`/visual?case=${chartCase}&renderer=${renderer}`)
      await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
      const layer = page.locator(`.orbcharts-ScatterPlot-${mark}`)
      await layer.evaluate(el => {
        const ctx = el.querySelector('canvas')?.getContext('2d')
        if (ctx) {
          const clear = ctx.clearRect.bind(ctx)
          const ellipse = ctx.ellipse.bind(ctx)
          let first = true
          ctx.clearRect = (...args) => { first = true; clear(...args) }
          ctx.ellipse = (...args) => {
            if (first) el.setAttribute('data-first-x', String(args[0]))
            first = false
            ellipse(...args)
          }
        }
        window.__visualSetData!([0.45, 0, 0.5, 1].map(x => ({ id: String(x), series: 'A', x, y: 1, z: 1 })))
        window.__visualUpdatePlot!({
          xScale: { scaleDomain: [0.25, 0.75] },
          yScale: { scaleDomain: [0, 2] },
          styles: { transitionDuration: 0, viewportTransitionDuration: 1000 }
        })
      })
      const x = () => layer.evaluate(el => {
        const box = el.querySelector('circle')?.getBoundingClientRect()
        return box ? box.left + box.width / 2 : Number(el.getAttribute('data-first-x'))
      })
      await page.waitForTimeout(1200)
      const chart = await page.locator('[data-visual-chart]').boundingBox()
      const startX = chart!.x + chart!.width / 2
      const startY = chart!.y + chart!.height / 2
      await page.mouse.move(startX, startY)
      // Interpolate the rendered tick positions to read axis location even when a tick exits.
      const axis = () => page.locator('[class$="__xAxis"] .tick').evaluateAll(nodes => {
        const ticks = nodes.map(node => ({
          value: Number(node.textContent), pixel: (node as SVGGraphicsElement).getScreenCTM()!.e
        })).filter(t => Number.isFinite(t.value)).sort((a, b) => a.value - b.value)
        const first = ticks[0], last = ticks[ticks.length - 1]
        const slope = (last.pixel - first.pixel) / (last.value - first.value)
        return { slope, origin: first.pixel - first.value * slope }
      })
      const initialAxis = await axis()
      const initial = await x()
      await page.mouse.down()
      for (const dx of [4, 8, 16, 10]) {
        await page.mouse.move(startX + dx, startY)
        await expect.poll(async () => Math.abs(await x() - initial - dx), { timeout: 450, intervals: [16] }).toBeLessThan(1)
        await expect.poll(async () => Math.abs((await axis()).origin - initialAxis.origin - dx), { timeout: 450, intervals: [16] }).toBeLessThan(1)
      }
      await page.mouse.up()
      await page.waitForTimeout(1050)
      expect(await x() - initial).toBeCloseTo(10, 0)

      // A long pan reaches the left bound without shrinking the visible window.
      await page.mouse.down()
      await page.mouse.move(startX + 380, startY, { steps: 5 })
      await page.mouse.up()
      await expect.poll(async () => Math.abs((await axis()).slope - initialAxis.slope)).toBeLessThan(1)
      const edge = await axis()
      expect(edge.origin - initialAxis.origin).toBeCloseTo(0.25 * initialAxis.slope, 0)
    })
  }
}

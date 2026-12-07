import { expect, test } from '@playwright/test'

for (const renderer of ['svg', 'canvas']) {
  test(`HeatCell honors independent highlight durations (${renderer})`, async ({ page }) => {
    await page.goto(`/visual?case=matrix-heatmap&renderer=${renderer}`)
    await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
    const layer = page.locator('.orbcharts-MatrixPlot-HeatCell')
    const probe = await layer.evaluateHandle(async layer => {
      const canvas = layer.querySelector('canvas')
      let min = 1
      let first: { x: number; y: number } | undefined
      if (canvas) {
        const ctx = canvas.getContext('2d')!
        const clear = ctx.clearRect.bind(ctx)
        const fill = ctx.fillRect.bind(ctx)
        ctx.clearRect = (...args) => { min = 1; clear(...args) }
        ctx.fillRect = (x, y, width, height) => {
          min = Math.min(min, ctx.globalAlpha)
          const rect = canvas.getBoundingClientRect()
          first ??= { x: rect.left + x + width / 2, y: rect.top + y + height / 2 }
          fill(x, y, width, height)
        }
      }
      window.__visualUpdatePlot!({ styles: { transitionDuration: 0, highlightTarget: 'datum',
        highlightEnterDuration: 900, highlightLeaveDuration: 600, unhighlightedOpacity: 0.2 } })
      await new Promise(resolve => setTimeout(resolve, 100))
      if (!canvas) {
        const rect = layer.querySelector('rect')!.getBoundingClientRect()
        first = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
      }
      return { first: first!, read: () => canvas ? min :
        Math.min(...Array.from(layer.querySelectorAll('rect'), node => Number(node.getAttribute('opacity')))) }
    })
    const position = await probe.evaluate(p => p.first)
    const opacity = () => probe.evaluate(p => p.read())
    await page.mouse.move(position.x, position.y)
    await expect.poll(opacity, { intervals: [20] }).toBeLessThan(0.9)
    expect(await opacity()).toBeGreaterThan(0.21)
    await expect.poll(opacity).toBeCloseTo(0.2, 2)
    await page.mouse.move(0, 0)
    await expect.poll(opacity, { intervals: [20] }).toBeGreaterThan(0.3)
    expect(await opacity()).toBeLessThan(0.99)
    await expect.poll(opacity).toBeCloseTo(1, 2)
  })
}

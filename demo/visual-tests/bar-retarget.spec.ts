import { expect, test } from '@playwright/test'

for (const renderer of ['svg', 'canvas']) {
  test(`Bar retargets a moving rectangle across successive resizes (${renderer})`, async ({ page }) => {
    await page.addInitScript(() => {
      const original = CanvasRenderingContext2D.prototype.roundRect
      CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, radii) {
        if (this.canvas.closest('.orbcharts-GridPlot-Bar')) this.canvas.dataset.rect = JSON.stringify([w, h])
        return original.call(this, x, y, w, h, radii)
      }
    })
    await page.goto(`/visual?case=grid-bar&renderer=${renderer}`)
    await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
    await page.evaluate(() => {
      window.__visualSetData!([{ id: 'persistent', category: 'A', series: 'S', value: 80 }])
      window.__visualUpdatePlot!({ Bar: { barWidth: 20, barRadius: 1 } })
    })
    const read = () => page.locator('.orbcharts-GridPlot-Bar').evaluate(layer => {
      const canvas = layer.querySelector('canvas')
      if (canvas) return JSON.parse(canvas.dataset.rect ?? '[]') as number[]
      const rect = layer.querySelector('rect[fill]')
      return [Number(rect?.getAttribute('width')), Number(rect?.getAttribute('height'))]
    })
    await expect.poll(async () => (await read())[0]).toBe(20)
    const [, initialHeight] = await read()
    expect(initialHeight).toBeGreaterThan(50)
    const resize = (width: number, height: number, barWidth: number) => page.evaluate(({ width, height, barWidth }) => {
      const el = document.querySelector<HTMLElement>('[data-visual-chart]')!
      el.style.width = width + 'px'
      el.style.height = height + 'px'
      window.__visualUpdatePlot!({ styles: { transitionDuration: 1200 }, Bar: { barWidth, barRadius: 1 } })
    }, { width, height, barWidth })
    await resize(720, 620, 80)
    await expect.poll(async () => (await read())[0], { intervals: [16] }).toBeGreaterThan(24)
    const [midWidth] = await read()
    expect(midWidth).toBeLessThan(80)
    await resize(680, 720, 120)
    await expect.poll(async () => (await read())[0], { intervals: [16] }).toBeGreaterThan(midWidth)
    const [continuedWidth, continuedHeight] = await read()
    expect(continuedWidth).toBeLessThan(120)
    expect(continuedHeight).toBeGreaterThanOrEqual(initialHeight - 1)
    // A subsequent ResizeObserver notification alone must also preserve the in-flight bar.
    await page.locator('[data-visual-chart]').evaluate(el => { el.style.height = '680px' })
    expect((await read())[1]).toBeGreaterThanOrEqual(initialHeight - 1)
    await expect.poll(async () => (await read())[0]).toBe(120)
    expect((await read())[1]).toBeGreaterThan(initialHeight)
  })
}

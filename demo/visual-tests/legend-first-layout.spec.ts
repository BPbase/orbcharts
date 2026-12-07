import { expect, test } from '@playwright/test'

for (const [id, selector] of [
  ['flow-sankey', '.flow-node'],
  ['flow-alluvial', '.flow-node'],
  ['set-venn', '.venn-intersection']
]) {
  test(`${id} 首幀已保留左側圖例空間`, async ({ page }) => {
    await page.addInitScript(selector => {
      function sample() {
        const mark = document.querySelector<SVGGraphicsElement>(selector)
        const matrix = mark?.getCTM()
        if (mark && matrix) {
          mark.dataset.firstLeft = String(matrix.e)
          return
        }
        requestAnimationFrame(sample)
      }
      requestAnimationFrame(sample)
    }, selector)
    await page.goto(`/visual?case=${id}&renderer=svg&legend=left`)
    await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
    const { first, final } = await page.locator(selector).first().evaluate(node => {
      const mark = node as SVGGraphicsElement
      return { first: Number(mark.dataset.firstLeft), final: mark.getCTM()?.e }
    })
    expect(final).toBeGreaterThan(24)
    expect(first).toBe(final)
  })
}

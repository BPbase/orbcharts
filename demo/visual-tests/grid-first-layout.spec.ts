import { expect, test } from '@playwright/test'

const cases = [
  ['grid-bar', 'GridPlot-CategoryAxis'],
  ['range-candlestick', 'RangePlot-CategoryAxis'],
  ['scatter-bubble', 'ScatterPlot-XYAxes'],
  ['categorical-bubble', 'CategoricalPlot-CategoryAxis'],
  ['ranked-bubble', 'RankedPlot-CategoryAxis']
]

for (const [id, axis] of cases) {
  test(`${id} 首次繪製時已套用座標軸留白`, async ({ page }) => {
    await page.addInitScript(axis => {
      const fill = CanvasRenderingContext2D.prototype.fill
      CanvasRenderingContext2D.prototype.fill = function (...args: unknown[]) {
        const chart = this.canvas.closest('[data-visual-chart]')
        if (chart && !chart.hasAttribute('data-first-origin')) {
          const group = chart.querySelector('.orbcharts-' + axis)
          chart.setAttribute('data-first-origin', group?.getAttribute('transform') ?? '')
        }
        return Reflect.apply(fill, this, args)
      }
    }, axis)

    await page.goto(`/visual?case=${id}&renderer=canvas`)
    await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
    const chart = page.locator('[data-visual-chart]')
    const origin = await chart.locator('.orbcharts-' + axis).getAttribute('transform')
    expect(origin).toBeTruthy()
    await expect(chart).toHaveAttribute('data-first-origin', origin!)
  })
}

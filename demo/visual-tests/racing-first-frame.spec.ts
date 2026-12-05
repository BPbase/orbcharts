import { expect, test } from '@playwright/test'

test('RacingPlot 自動播放時首個資料幀的長條與排名標籤原點穩定', async ({ page }) => {
  await page.addInitScript(() => {
    const pending = new WeakSet<CanvasRenderingContext2D>()
    const clear = CanvasRenderingContext2D.prototype.clearRect
    CanvasRenderingContext2D.prototype.clearRect = function (...args) {
      pending.add(this)
      clear.apply(this, args)
    }
    const draw = CanvasRenderingContext2D.prototype.roundRect
    CanvasRenderingContext2D.prototype.roundRect = function (...args) {
      const chart = this.canvas.closest('.orbcharts-container')
      const counter = chart?.querySelector('.orbcharts-RacingPlot-CounterText')
      const labels = chart?.querySelector('.orbcharts-RacingPlot-SeriesLabel')
      const firstLabel = labels?.querySelector('.labels-g text')
      if (pending.delete(this) && chart && counter?.textContent === '2000/01' && firstLabel) {
        const { e, f } = this.getTransform()
        const origin = JSON.stringify([e, f, args[1].toFixed(2), Number(firstLabel.getAttribute('y')).toFixed(2),
          labels?.getAttribute('transform')])
        chart.setAttribute('data-last-origin', origin)
        if (!chart.hasAttribute('data-first-origin')) chart.setAttribute('data-first-origin', origin)
      }
      return draw.apply(this, args)
    }
  })

  await page.goto('/RacingPlot')
  const chart = page.locator('.orbcharts-container[data-first-origin]').first()
  await expect(chart).toBeAttached()
  await expect(chart.locator('.orbcharts-RacingPlot-CounterText')).not.toHaveText('2000/01')
  expect(await chart.getAttribute('data-last-origin')).toBe(await chart.getAttribute('data-first-origin'))
})

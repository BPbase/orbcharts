import { expect, test } from '@playwright/test'

const cases = [
  ['timeline-gantt', 'fillRect'],
  ['matrix-heatmap', 'fillRect'],
  ['distribution-histogram', 'fill'],
  ['polar-radar', 'moveTo']
] as const

for (const [id, operation] of cases) {
  test(`${id} 首幀資料圖形與穩定後位置一致`, async ({ page }) => {
    await page.addInitScript(operation => {
      const prototype = CanvasRenderingContext2D.prototype
      const pending = new WeakSet<CanvasRenderingContext2D>()
      const clear = prototype.clearRect
      prototype.clearRect = function (...args) {
        pending.add(this)
        clear.apply(this, args)
      }
      const draw = prototype[operation]
      prototype[operation] = function (this: CanvasRenderingContext2D, ...args: unknown[]) {
        const chart = this.canvas.closest<HTMLElement>('[data-visual-chart]')
        if (chart && pending.delete(this)) {
          const matrix = this.getTransform()
          const coords = [matrix.e, matrix.f, ...args.filter((v): v is number => typeof v === 'number')]
          const geometry = JSON.stringify(coords.map(v => Number(v.toFixed(2))))
          chart.dataset.firstGeometry ??= geometry
          chart.dataset.lastGeometry = geometry
        }
        return Reflect.apply(draw, this, args)
      }
    }, operation)
    await page.goto(`/visual?case=${id}&renderer=canvas`)
    await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
    const chart = page.locator('[data-visual-chart]')
    const first = await chart.getAttribute('data-first-geometry')
    expect(first).toBeTruthy()
    await expect(chart).toHaveAttribute('data-last-geometry', first!)
  })
}

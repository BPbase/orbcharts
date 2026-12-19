import { expect, test } from '@playwright/test'

for (const renderer of ['svg', 'canvas']) {
  test(`RacingLine ${renderer} extends, holds, resumes and replays from the origin`, async ({ page }) => {
    // Read actual painted Canvas tips using the same CSS-pixel coordinate space as SVG.
    await page.addInitScript(() => {
      const arc = CanvasRenderingContext2D.prototype.arc
      CanvasRenderingContext2D.prototype.arc = function (...args) {
        if (args[2] === 4) this.canvas.dataset.tipX = String(args[0])
        return arc.apply(this, args)
      }
    })
    await page.goto(`/visual?case=racing-line&renderer=${renderer}`)
    const chart = page.locator('[data-visual-chart]')
    const button = chart.getByRole('button')
    const tip = renderer === 'svg'
      ? chart.locator('g.series > circle').first()
      : chart.locator('canvas[data-tip-x]').first()
    const attr = renderer === 'svg' ? 'cx' : 'data-tip-x'
    await expect(tip).toHaveAttribute(attr, /\d/)
    const origin = Number(await tip.getAttribute(attr))
    const axes = chart.locator('.orbcharts-RacingPlot-RacingAxes')
    await expect(axes.locator('.x-axis .tick text').first()).toHaveAttribute('y', '20')
    await expect(axes.locator('.y-axis .tick text').first()).toHaveAttribute('x', '-20')
    await expect(axes.locator('.tick-mark, .x-axis .grid-line, .axis-line')).toHaveCount(0)
    await expect(axes.locator('.y-axis .grid-line[d]').first()).toBeAttached()
    await expect(axes.locator('.y-axis .zero-line[d]')).toHaveCount(1)
    const samples = () => tip.evaluate(async (node, attribute) => {
      const xs: number[] = []
      for (let i = 0; i < 8; i++) {
        await new Promise(requestAnimationFrame)
        xs.push(Number(node.getAttribute(attribute)))
      }
      return xs
    }, attr)
    await button.click()
    const moving = await samples()
    expect(new Set(moving).size).toBeGreaterThan(3)
    expect(moving).toEqual([...moving].sort((a, b) => a - b))
    await button.press('Space')
    const paused = Number(await tip.getAttribute(attr))
    await page.waitForTimeout(550)
    expect(Number(await tip.getAttribute(attr))).toBe(paused)
    await button.press('Enter')
    const resumed = await samples()
    expect(resumed[0]).toBeGreaterThanOrEqual(paused)
    expect(resumed.at(-1)).toBeGreaterThan(paused)
    await expect(button).toHaveAccessibleName('Play')
    const end = Number(await tip.getAttribute(attr))
    await button.click()
    expect(Number(await tip.getAttribute(attr))).toBeLessThan(origin + (end - origin) / 5)
  })
}

for (const renderer of ['svg', 'canvas']) {
  test(`RacingLine ${renderer} paused tip and historical point trigger Tooltip`, async ({ page }) => {
    await page.addInitScript(() => {
      const arc = CanvasRenderingContext2D.prototype.arc
      CanvasRenderingContext2D.prototype.arc = function (...args) {
        if (args[2] === 16) {
          this.canvas.dataset.tipX = String(args[0])
          this.canvas.dataset.tipY = String(args[1])
        }
        return arc.apply(this, args)
      }
    })
    await page.goto(`/visual?case=racing-line&renderer=${renderer}&largeTip`)
    const chart = page.locator('[data-visual-chart]')
    const point = renderer === 'svg' ? chart.locator('g.series > circle').last() : chart.locator('canvas[data-tip-x]')
    await expect(point).toBeVisible()
    const position = () => point.evaluate(el => {
      if (el instanceof SVGCircleElement) {
        const r = el.getBoundingClientRect()
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
      }
      const canvas = el as HTMLCanvasElement
      const r = canvas.getBoundingClientRect()
      return { x: r.x + Number(canvas.dataset.tipX), y: r.y + Number(canvas.dataset.tipY) }
    })
    const origin = await position()
    const button = chart.getByRole('button')
    await button.click()
    await expect.poll(async () => (await position()).x - origin.x).toBeGreaterThan(35)
    await button.press('Space')
    const tip = await position()
    const tooltip = page.locator('.orbcharts-Tooltip-Tooltip__content')
    for (const target of [{ x: tip.x + 12, y: tip.y }, origin]) {
      await page.mouse.move(0, 0)
      await expect(tooltip).toBeHidden()
      await expect(async () => {
        await page.mouse.move(target.x, target.y)
        await page.mouse.move(target.x + 1, target.y)
        await expect(tooltip).toContainText('c1', { timeout: 300 })
      }).toPass({ timeout: 5000 })
    }
  })
}

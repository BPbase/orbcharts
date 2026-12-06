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
    const categoryTick = chart.locator('g.tick:has(line[y2="6"])').first()
    await expect(categoryTick.locator('text')).toHaveAttribute('y', '20')
    const valueTick = chart.locator('g.tick:has(line[x2])').first()
    await expect(valueTick.locator('text')).toHaveAttribute('x', '-20')
    expect(Number(await valueTick.locator('line').getAttribute('x2'))).toBeGreaterThan(0)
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

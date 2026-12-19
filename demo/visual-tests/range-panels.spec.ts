import { expect, test } from '@playwright/test'

for (const renderer of ['svg', 'canvas']) {
  test('RangePlot maps tooltips, shared guides and zoom to the active panel ' + renderer, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.goto('/visual?case=range-panels&renderer=' + renderer)
    await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
    const chart = page.locator('[data-visual-chart]')
    const headings = chart.locator('.orbcharts-RangePlot-PanelLabel text')
    const axes = chart.locator('.orbcharts-RangePlot-CategoryAxis__xAxis')
    const guides = chart.locator('.orbcharts-RangePlot-CategoryGuide__auxline')
    const tooltip = chart.locator('.orbcharts-Tooltip-Tooltip__content')
    const update = (params: Record<string, unknown>) => page.evaluate(p => window.__visualUpdatePlot!(p), params)
    const ticks = (index: number) => axes.nth(index).locator('.tick')
    const january = (index: number) => ticks(index).first().evaluate(el => {
      const m = (el as SVGGElement).getScreenCTM()!
      const values = el.closest('svg')!.querySelectorAll('.orbcharts-RangePlot-ValueAxis__yAxis')
      const tick = Array.from(values[0].querySelectorAll<SVGGElement>('.tick')).find(n => Number(n.textContent) === 15)!
      return { x: m.e, y: tick.getScreenCTM()!.f }
    })
    await expect(headings).toHaveText(['Taipei', 'Taichung'])
    await expect(chart.locator('.axis-title')).toHaveCount(2)
    await expect(axes).toHaveCount(2)
    await expect(chart.locator('.orbcharts-Legend-Legend__legend-item text')).toHaveText(['Taipei', 'Taichung'])
    const left = await january(0)
    const right = await january(1)
    const hover = async (point: { x: number, y: number }, value: string) => {
      // Enter the mark and move within it so the tooltip receives both events.
      await expect(async () => {
        await page.mouse.move(point.x, point.y - 4)
        await page.mouse.move(point.x, point.y, { steps: 4 })
        await expect(tooltip).toContainText(value, { timeout: 400 })
      }).toPass({ timeout: 5000 })
    }
    await hover(right, '22')
    await expect(tooltip).not.toContainText('19')
    await expect(guides).toHaveCount(2)
    for (const [i, point] of [left, right].entries()) {
      const x = await guides.nth(i).evaluate(el => {
        const line = el as SVGLineElement
        return new DOMPoint(line.x1.baseVal.value, 0).matrixTransform(line.getScreenCTM()!).x
      })
      expect(Math.abs(x - point.x)).toBeLessThan(1)
    }
    await hover(left, '19')
    await page.mouse.move(right.x - 35, right.y)
    await expect(guides).toHaveCount(0)
    await page.evaluate(() => window.__visualUpdatePlot!({ visibleFilter: (d: { series: string }) => d.series !== 'Taipei' }))
    await expect(headings).toHaveText(['Taipei', 'Taichung'])
    if (renderer === 'svg') await expect(chart.locator('rect[cursor]')).toHaveCount(12)
    await hover(right, '22')
    await page.evaluate(() => window.__visualUpdatePlot!({ visibleFilter: () => true }))
    await page.evaluate(() => window.__visualShowPanelLabel!(false))
    await expect(headings).toHaveCount(0)
    await expect(chart.locator('.axis-title')).toHaveCount(2)
    await expect.poll(async () => (await january(0)).y).toBeLessThan(left.y - 5)
    await page.evaluate(() => window.__visualShowPanelLabel!(true))
    await expect(headings).toHaveCount(2)
    await expect.poll(async () => (await january(0)).y).toBeCloseTo(left.y, 0)
    await update({ separateBy: 'none' })
    await expect(headings).toHaveCount(0)
    await expect(axes).toHaveCount(1)
    await update({ separateBy: 'series' })
    await expect(axes).toHaveCount(2)
    await expect(headings).toHaveCount(2)
    await expect.poll(async () => (await january(1)).x).toBeCloseTo(right.x, 0)
    // On a mirrored value axis January is at the right edge of each panel.
    await update({ valueAxisPosition: 'right' })
    // Wait for the title and ticks to swap margins before anchoring the wheel.
    const box = (await chart.boundingBox())!
    const mirroredX = box.x + box.width - (left.x - box.x)
    await expect.poll(async () => (await january(1)).x).toBeCloseTo(mirroredX, 0)
    await expect(async () => {
      const mirrored = await january(1)
      expect(mirrored.x).toBeCloseTo(mirroredX, 0)
      await page.mouse.move(mirrored.x, mirrored.y)
      const xs = await guides.evaluateAll(lines => lines.map(line => line.getBoundingClientRect().x))
      expect(xs).toHaveLength(2)
      expect(Math.abs(xs[1] - mirrored.x)).toBeLessThan(1)
    }).toPass({ timeout: 5000 })
    await page.mouse.wheel(0, -400)
    await expect.poll(() => ticks(1).count()).toBeLessThan(12)
    await expect(ticks(1).first()).toHaveText(/2025/)
    await expect.poll(async () => {
      const labels = await ticks(1).allTextContents()
      return labels.length > 1 && labels.length < 12 && labels.join() === (await ticks(0).allTextContents()).join()
    }).toBe(true)
    await page.evaluate(() => window.__visualSetData!([]))
    await expect(headings).toHaveCount(0)
    expect(errors).toEqual([])
  })
}

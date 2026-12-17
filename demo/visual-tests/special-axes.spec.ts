import { expect, test, type Page } from '@playwright/test'

async function open(page: Page, id: string, renderer: string) {
  await page.goto(`/visual?case=${id}&renderer=${renderer}`)
  await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
}
function update(page: Page, patch: Record<string, unknown>) {
  return page.evaluate(params => window.__visualUpdatePlot!(params), patch)
}

for (const renderer of ['svg', 'canvas']) {
  test('histogram axes follow active layers, independent overrides and zero ' + renderer, async ({ page }) => {
    await open(page, 'distribution-box-plot', renderer)
    const root = page.locator('.orbcharts-DistributionPlot-ValueAxis')
    const x = root.locator('.value-axis')
    const count = root.locator('.frequency-axis')
    const toggle = (on: boolean) => page.evaluate(show => window.__visualShowHistogram!(show), on)
    await expect(x.locator('.grid-line[d]').first()).toBeAttached()
    await expect(x.locator('.tick-mark, .zero-line')).toHaveCount(0)
    await toggle(true)
    await expect(count.locator('.zero-line[d]')).toHaveCount(2)
    await expect(count.locator('.tick-mark, .axis-line')).toHaveCount(0)
    for (const row of await count.all()) {
      await expect(row.locator('.tick text')).toHaveText(['0', '1', '2', '3', '4'])
      await expect(row.locator('.grid-line[d]')).toHaveCount(4)
      const zero = row.locator('.zero-line[d]')
      const grid = row.locator('.grid-line[d]').first()
      await expect(grid).not.toHaveAttribute('stroke', (await zero.getAttribute('stroke'))!)
      expect(await row.locator('.grid-line').evaluateAll(lines => lines.every(line =>
        line.getAttribute('d')?.includes('H')))).toBe(true)
    }
    await expect(x.locator('.tick-mark').first()).toBeAttached()
    await expect(x.locator('.grid-line')).toHaveCount(0)
    await page.evaluate(() => window.__visualSetData!([-4, -2, 0, 2, 4].map(seconds => ({ series: 'A', seconds }))))
    await expect(count.locator('.zero-line[d]')).toHaveCount(1)
    await expect(x.locator('.zero-line[d]')).toHaveCount(1)
    for (const binCount of [4, 7]) {
      await update(page, { Histogram: { binCount } })
      await page.locator('[data-visual-chart]').evaluate((el, width) => { el.style.width = width + 'px' }, binCount === 4 ? 390 : 720)
      await expect(x.locator('.grid-line')).toHaveCount(0)
      await expect(count.locator('.tick-mark')).toHaveCount(0)
      await expect(count.locator('.grid-line[d]').first()).toBeAttached()
      await expect(count.locator('.zero-line[d]')).toHaveCount(1)
    }
    await update(page, { ValueAxis: { gridLineVisible: true, tickVisible: false } })
    await expect(x.locator('.grid-line[d]').first()).toBeAttached()
    await expect(x.locator('.tick-mark')).toHaveCount(0)
    await toggle(false)
    await expect(count.locator('.axis-segment, .tick-mark, text')).toHaveCount(0)
    await toggle(true)
    await expect(count.locator('.zero-line[d]')).toHaveCount(1)
    await expect(count.locator('.grid-line[d]').first()).toBeAttached()
    await expect(x.locator('.grid-line[d]').first()).toBeAttached()
    await expect(x.locator('.tick-mark')).toHaveCount(0)
    await update(page, { ValueAxis: { gridLineVisible: 'auto', tickVisible: 'auto' } })
    await expect(x.locator('.tick-mark').first()).toBeAttached()
    await expect(x.locator('.grid-line')).toHaveCount(0)
    await page.evaluate(() => window.__visualSetData!([]))
    await expect(count.locator('.axis-segment')).toHaveCount(0)
    await expect(x.locator('.tick-mark').first()).toBeAttached()
    await toggle(false)
    await expect(x.locator('.grid-line[d]').first()).toBeAttached()
  })

  test('matrix ticks stay centered without text ' + renderer, async ({ page }) => {
    await open(page, 'matrix-heatmap', renderer)
    const axis = page.locator('.orbcharts-MatrixPlot-CategoryAxis')
    await expect(axis.locator('text.tick').first()).toBeAttached()
    await expect(axis.locator('.tick-mark, .axis-segment')).toHaveCount(0)
    await update(page, { CategoryAxis: { tickVisible: true, gridLineVisible: true } })
    await expect(axis.locator('.grid-line[d]').first()).toBeAttached()
    const dx = await axis.evaluate(group => {
      const tick = group.querySelector<SVGGElement>('g.tick')!
      const label = group.querySelector<SVGTextElement>('text.tick')!
      return tick.getCTM()!.e - label.x.baseVal.getItem(0).value - label.getCTM()!.e
    })
    expect(Math.abs(dx)).toBeLessThan(0.01)
    await update(page, { CategoryAxis: { tickTextVisible: false } })
    await expect(axis.locator('text.tick')).toHaveCount(0)
    await expect(axis.locator('.tick-mark').first()).toBeAttached()
  })
}

test('timeline preserves task names and legacy tick styling', async ({ page }) => {
  await open(page, 'timeline-gantt', 'svg')
  const axis = page.locator('.orbcharts-TimelinePlot-TimeAxis')
  await expect(axis.locator('.grid-line[d]').first()).toBeAttached()
  await update(page, { TimeAxis: { tickLineVisible: true, tickLineDashArray: '2 2', tickTextVisible: false } })
  await expect(axis.locator('.tick-mark').first()).toHaveAttribute('stroke-dasharray', '2 2')
  await expect(axis.locator('.grid-line, tspan')).toHaveCount(0)
  await expect(axis.locator('text').filter({ hasText: /\S/ }).first()).toBeVisible()
})

test('polar legacy tick controls still affect only radial text', async ({ page }) => {
  await open(page, 'polar-radar', 'svg')
  const labels = page.locator('.orbcharts-PolarPlot-PolarAxis__ticks text')
  await expect(labels.first()).toBeVisible()
  const original = await labels.first().getAttribute('fill')
  await update(page, { PolarAxis: { tickVisible: false, tickColorType: 'secondary' } })
  await expect(labels).toHaveCount(0)
  await expect(page.locator('.orbcharts-PolarPlot-PolarAxis__grid > *').first()).toBeAttached()
  await update(page, { PolarAxis: { tickTextVisible: true } })
  await expect(labels.first()).toBeVisible()
  expect(await labels.first().getAttribute('fill')).not.toBe(original)
  await update(page, { PolarAxis: { tickTextColorType: 'primary' } })
  await expect(labels.first()).toHaveAttribute('fill', original!)
})

test('racing axes honor per-axis and shared padding independently', async ({ page }) => {
  await open(page, 'racing-line', 'svg')
  const axes = page.locator('.orbcharts-RacingPlot-RacingAxes')
  await update(page, { RacingAxes: { tickPadding: 12, xAxis: { tickPadding: 20, tickVisible: true }, yAxis: { gridLineVisible: false } } })
  await expect(axes.locator('.x-axis .tick-mark').first()).toHaveAttribute('d', 'M0,0V6')
  await expect(axes.locator('.x-axis .tick text').first()).toHaveAttribute('y', '20')
  await expect(axes.locator('.y-axis .tick text').first()).toHaveAttribute('x', '-12')
  await expect(axes.locator('.grid-line')).toHaveCount(0)
  await expect(axes.locator('.zero-line[d]')).toHaveCount(1)
})

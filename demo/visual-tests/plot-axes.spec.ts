import { expect, test, type Page } from '@playwright/test'

async function openChart(page: Page, id: string, renderer: string) {
  await page.goto(`/visual?case=${id}&renderer=${renderer}`)
  await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
}

function update(page: Page, patch: Record<string, unknown>) {
  return page.evaluate(params => window.__visualUpdatePlot!({ styles: { viewportTransitionDuration: 0 }, ...params }), patch)
}

for (const renderer of ['svg', 'canvas']) {
  test('range axes retain independent marks, grid and zero ' + renderer, async ({ page }) => {
    await openChart(page, 'range-bar', renderer)
    const category = page.locator('.orbcharts-RangePlot-CategoryAxis')
    const value = page.locator('.orbcharts-RangePlot-ValueAxis')
    await expect(category.locator('.axis-segment, .tick-mark')).toHaveCount(0)
    await expect(value.locator('.zero-line')).toHaveCount(0)
    await update(page, {
      valueAxisPosition: 'right', valueScale: { scaleDomain: [-10, 40] },
      CategoryAxis: { gridLineVisible: true, tickVisible: true, tickSize: 9, tickTextVisible: false }
    })
    await expect(value.locator('.zero-line[d]')).toHaveCount(1)
    await expect(value.locator('.grid-line[d]').first()).toBeAttached()
    await expect(category.locator('.tick text').first()).toBeHidden()
    await expect(category.locator('.tick-mark').first()).toHaveAttribute('d', 'M0,0V-9')
    await expect(category.locator('.grid-line[d]')).toHaveCount(12)
    await update(page, { ValueAxis: { tickFullLine: false } })
    await expect(value.locator('.axis-segment')).toHaveCount(0)
    await expect(value.locator('.tick-mark').first()).toBeAttached()
  })

  test('rank lines follow explicit settings across layer switches ' + renderer, async ({ page }) => {
    await openChart(page, 'ranked-bubble', renderer)
    const rank = page.locator('.orbcharts-RankPlot-RankAxis')
    const grids = rank.locator('.grid-line[d]')
    const labels = rank.locator('.labels-g text')
    await expect(grids).toHaveCount(3)
    await page.evaluate(() => window.__visualShowRankLine!(true))
    await expect(labels.first()).toHaveText('#1')
    await expect(grids).toHaveCount(3)
    await update(page, { RankAxis: { seriesLabelPadding: 12, gridLineVisible: 'auto', tickVisible: true } })
    await expect(grids).toHaveCount(0)
    await expect(labels.first()).toHaveAttribute('x', '-12')
    await expect(rank.locator('.tick-mark')).toHaveCount(3)
    await page.evaluate(() => window.__visualShowRankLine!(false))
    await expect(labels.first()).not.toHaveText('#1')
    await expect(grids).toHaveCount(0)
    await update(page, { RankAxis: { tickPadding: 20, tickTextVisible: false, gridLineVisible: true } })
    await expect(labels).toHaveCount(0)
    await expect(grids).toHaveCount(3)
  })

  test('scatter zero lines cross and the two legacy switches remain independent ' + renderer, async ({ page }) => {
    await openChart(page, 'scatter-cross-zero', renderer)
    const axes = page.locator('.orbcharts-ScatterPlot-XYAxes')
    const x = axes.locator('.x-axis'), y = axes.locator('.y-axis')
    for (const axis of [x, y]) {
      await expect(axis.locator('.zero-line[d]')).toHaveCount(1)
      await expect(axis.locator('.grid-line[d]').first()).toBeAttached()
      await expect(axis.locator('.tick-mark')).toHaveCount(0)
    }
    await update(page, { XYAxes: { xAxis: { tickFullLine: false, tickSize: 11 }, yAxis: { tickTextVisible: false } } })
    await expect(x.locator('.axis-segment')).toHaveCount(0)
    await expect(x.locator('.tick-mark').first()).toHaveAttribute('d', 'M0,0V11')
    await expect(x.locator('.tick text').first()).toHaveAttribute('y', '20')
    await expect(y.locator('.tick text').first()).toBeHidden()
    await expect(y.locator('.zero-line[d]')).toHaveCount(1)
    await update(page, { XYAxes: { xAxis: { gridLineVisible: 'auto', zeroLineVisible: true } } })
    await expect(x.locator('.grid-line[d]').first()).toBeAttached()
    await expect(x.locator('.zero-line[d]')).toHaveCount(1)
    await update(page, { xScale: { scaleDomain: [15, 45] } })
    await expect(x.locator('.zero-line')).toHaveCount(0)
    await expect(y.locator('.zero-line[d]')).toHaveCount(1)
  })
}

test('RangePlot and GridPlot share a single grid and restore it when the primary hides', async ({ page }) => {
  await openChart(page, 'fold-with-multivariate', 'canvas')
  const grids = page.locator('.orbcharts-GridPlot-ValueAxis .grid-line[d]')
  const ticks = page.locator('.orbcharts-GridPlot-ValueAxis .tick-mark')
  await expect(grids).toHaveCount(0)
  await expect(ticks.first()).toBeAttached()
  await page.evaluate(() => window.__visualShowValueAxis!(false))
  await expect(grids.first()).toBeAttached()
  await expect(ticks).toHaveCount(0)
  await page.evaluate(() => window.__visualShowValueAxis!(true))
  await expect(grids).toHaveCount(0)
  await expect(ticks.first()).toBeAttached()
})

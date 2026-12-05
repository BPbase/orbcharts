import { expect, test } from '@playwright/test'

test('PartitionPlot Bubble keeps its SVG nodes while resizing and reordering', async ({ page }) => {
  await page.goto('/PartitionPlotOrb')
  await page.locator('select').selectOption('ranked')
  const bubbles = page.locator('.orbcharts-PartitionPlot-Bubble g.bubble')
  await expect(bubbles).toHaveCount(15)
  const first = bubbles.first()
  const largest = bubbles.filter({ hasText: /App\s*開發/ })
  await expect.poll(() => largest.locator('circle').getAttribute('r')).not.toBe('0')
  // Wait for the entering radii to settle, then sample every frame during an update.
  await page.waitForTimeout(900)
  const original = await bubbles.evaluateAll(nodes => nodes.map(el => {
    el.setAttribute('data-original', 'yes')
    return Number(el.querySelector('circle')!.getAttribute('r'))
  }))
  const samples = first.evaluate(el => new Promise<number[]>(resolve => {
    const samples: number[] = []
    const start = performance.now()
    function sample () {
      samples.push(Number(el.querySelector('circle')!.getAttribute('r')))
      if (performance.now() - start < 1300) requestAnimationFrame(sample)
      else resolve(samples)
    }
    sample()
  }))
  await page.getByRole('button', { name: 'radius', exact: true }).click()
  const radii = await samples
  expect(radii[0]).toBeCloseTo(original[0])
  expect(Math.min(...radii)).toBeGreaterThan(0)
  expect(new Set(radii).size).toBeGreaterThan(3)
  const readX = () => largest.evaluate(el => (el as SVGGraphicsElement).transform.baseVal.getItem(0).matrix.e)
  const startX = await readX()
  await page.getByRole('button', { name: '由大到小' }).click()
  await expect.poll(readX).toBeLessThan(startX - 1)
  await expect.poll(readX).toBeLessThan(startX / 3)
  const position = () => first.getAttribute('transform')
  const gridPosition = await position()
  await page.locator('[data-group="series"]').click()
  await expect.poll(position).not.toBe(gridPosition)
  await expect(page.locator('g.bubble[data-original="yes"]')).toHaveCount(15)
})

test('grouped bubble grid ranks within each series and aligns the first column', async ({ page }) => {
  await page.goto('/PartitionPlotOrb')
  await page.locator('select').selectOption('grouped-ranked')
  const nodes = page.locator('g.bubble')
  await expect(nodes).toHaveCount(15)
  const rowNames = () => nodes.evaluateAll(elements => {
    const entries = elements.map(el => {
      const { e: x, f: y } = (el as SVGGraphicsElement).transform.baseVal.getItem(0).matrix
      return { x, y: Math.round(y), name: el.textContent!.replace(/\s/g, '') }
    })
    const rows = [...new Set(entries.map(d => d.y))].sort((a, b) => a - b)
    return rows.map(y => {
      const sorted = entries.filter(d => d.y === y).sort((a, b) => a.x - b.x)
      return { first: sorted[0].name, x: Math.round(sorted[0].x) }
    })
  })
  const rows = await rowNames()
  expect(rows.map(row => row.first)).toEqual(['金流串接', '展覽', '稽核'])
  expect(new Set(rows.map(row => row.x)).size).toBe(1)
  await page.getByRole('button', { name: '由大到小' }).click()
  await expect.poll(rowNames).toEqual(['App開發', '廣告投放', '設備採購'].map(first => ({ first, x: rows[0].x })))
})

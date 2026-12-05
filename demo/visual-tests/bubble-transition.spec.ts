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
  await page.getByRole('button', { name: '由小到大' }).click()
  await expect.poll(readX).toBeGreaterThan(startX + 1)
  await expect.poll(readX).toBeGreaterThan(startX * 3)
  const position = () => first.getAttribute('transform')
  const gridPosition = await position()
  await page.locator('[data-group="series"]').click()
  await expect.poll(position).not.toBe(gridPosition)
  await expect(page.locator('g.bubble[data-original="yes"]')).toHaveCount(15)
})

test('grouped bubble grid ranks whole clusters by series total', async ({ page }) => {
  await page.goto('/PartitionPlotOrb')
  await page.locator('select').selectOption('grouped-ranked')
  const bubbles = page.locator('g.bubble')
  await expect(bubbles).toHaveCount(15)
  const result = await bubbles.evaluateAll(async elements => {
    const nodes = elements as (SVGGraphicsElement & { __data__: { series: string } })[]
    const groups = new Map<string, typeof nodes>()
    for (const node of nodes) {
      const series = node.__data__.series
      const group = groups.get(series) ?? []
      group.push(node)
      groups.set(series, group)
    }
    function snapshot () {
      return Array.from(groups, ([series, members]) => {
        const positions = members.map(node => node.transform.baseVal.getItem(0).matrix)
        const x = positions.reduce((sum, m) => sum + m.e, 0) / members.length
        const offsets = positions.flatMap(m => [m.e - positions[0].e, m.f - positions[0].f])
        return { series, x, offsets }
      })
    }
    const order = (state: ReturnType<typeof snapshot>) => [...state].sort((a, b) => a.x - b.x).map(g => g.series)
    const initial = snapshot()
    const positions = new Set<number>()
    let maxDrift = 0
    const button = Array.from(document.querySelectorAll('button')).find(btn => btn.textContent === '由小到大')!
    button.click()
    const start = performance.now()
    do {
      await new Promise(requestAnimationFrame)
      snapshot().forEach(({ x, offsets }, i) => {
        if (i === 0) positions.add(Math.round(x))
        offsets.forEach((v, k) => { maxDrift = Math.max(maxDrift, Math.abs(v - initial[i].offsets[k])) })
      })
    } while (performance.now() - start < 1200)
    return { before: order(initial), after: order(snapshot()), maxDrift, frames: positions.size, reused: nodes.every(node => node.isConnected) }
  })
  // Totals: 研發 1720, 營運 960, 行銷 940. Ordering by the largest member would reverse the last two.
  expect(result.before).toEqual(['研發', '營運', '行銷'])
  expect(result.after).toEqual(['行銷', '營運', '研發'])
  expect(result.frames).toBeGreaterThan(3)
  expect(result.maxDrift).toBeLessThan(0.01)
  expect(result.reused).toBe(true)
})

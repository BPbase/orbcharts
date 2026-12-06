import { expect, test } from '@playwright/test'

test('pie slices keep their nodes and interpolate center and radius when series regroup', async ({ page }) => {
  await page.goto('/visual?case=partition-grouped-pie&animatePie')
  await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
  const paths = page.locator('.orbcharts-PartitionPlot-Pie path')
  for (const separate of [false, true]) {
    const result = await paths.evaluateAll(async (nodes, separate) => {
      const paths = nodes as SVGPathElement[]
      const centers = new Set<number>()
      const radii = new Set<string>()
      window.__visualSetSeparateBy!(separate ? 'series' : 'none')
      const start = performance.now()
      do {
        await new Promise(requestAnimationFrame)
        centers.add(paths[0].getCTM()!.e)
        radii.add(paths[0].getAttribute('d')!.match(/A([\d.]+)/)![1])
      } while (performance.now() - start < 1100)
      return {
        reused: paths.every(path => path.isConnected),
        groups: new Set(paths.map(path => path.parentElement!.getAttribute('transform'))).size,
        centers: centers.size, radii: radii.size
      }
    }, separate)
    expect(result.reused).toBe(true)
    expect(result.groups).toBe(separate ? 2 : 1)
    expect(result.centers).toBeGreaterThan(3)
    expect(result.radii).toBeGreaterThan(3)
  }
})

test('panel labels follow the grouping field for pie and waffle', async ({ page }) => {
  await page.goto('/visual?case=partition-category-pie')
  const labels = page.locator('.orbcharts-PartitionPlot-PanelLabel text')
  await expect(labels).toHaveText(['North', 'South'])
  await page.evaluate(() => window.__visualSetSeparateBy!('series'))
  await expect(labels).toHaveText(['Web', 'Store'])
  await page.evaluate(() => window.__visualShowWaffle!())
  await expect(page.locator('.orbcharts-PartitionPlot-Pie')).toHaveCount(0)
  await expect(labels).toHaveText(['Web', 'Store'])
  const cells = page.locator('.orbcharts-PartitionPlot-Waffle g[transform]')
  const filledByPanel = () => cells.evaluateAll(nodes => {
    const counts: number[] = []
    for (let start = 0; start < nodes.length; start += 100) {
      counts.push(nodes.slice(start, start + 100).filter(cell => getComputedStyle(cell).pointerEvents !== 'none').length)
    }
    return counts.sort((a, b) => a - b)
  })
  await expect(cells).toHaveCount(200)
  await expect.poll(filledByPanel).toEqual([45, 55])
  await page.evaluate(() => window.__visualSetSeparateBy!('category'))
  await expect.poll(filledByPanel).toEqual([50, 50])
  await page.evaluate(() => window.__visualSetSeparateBy!('name'))
  await expect(labels).toHaveCount(4)
  expect((await labels.allTextContents()).sort()).toEqual(['Shop A', 'Shop B', 'Site A', 'Site B'])
  await expect.poll(filledByPanel).toEqual([18, 23, 28, 33])
  await page.evaluate(() => window.__visualSetSeparateBy!('none'))
  await expect(labels).toHaveCount(0)
  await expect.poll(filledByPanel).toEqual([100])
})

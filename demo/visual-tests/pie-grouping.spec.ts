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
      window.__visualSetSeparateSeries!(separate)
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

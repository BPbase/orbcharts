import { expect, test } from '@playwright/test'

test('Pie retains its slice angle and retargets the displayed outer radius', async ({ page }) => {
  await page.goto('/visual?case=partition-pie&animatePie')
  await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
  const result = await page.locator('.orbcharts-PartitionPlot-Pie path').first().evaluate(async path => {
    const slice = path as SVGPathElement
    // The default pie is a circular sector. Its perimeter is r * (angle + 2).
    function measure() {
      const start = slice.getPointAtLength(0)
      const radius = Math.hypot(start.x, start.y)
      return { radius, angle: slice.getTotalLength() / radius - 2 }
    }
    const initial = measure()
    const samples = [initial]
    const target = (ratio: number) => window.__visualUpdatePlot!({ Pie: { outerRadius: ratio } })
    const nextFrame = async () => {
      await new Promise(requestAnimationFrame)
      const sample = measure()
      samples.push(sample)
      return sample.radius
    }
    target(0.5)
    const deadline = performance.now() + 2500
    let mid = initial.radius
    while (mid > initial.radius * 0.88 && performance.now() < deadline) mid = await nextFrame()
    target(0.95)
    const after = []
    const end = performance.now() + 1400
    while (performance.now() < end) after.push(await nextFrame())
    return { initial, mid, after, samples, connected: slice.isConnected }
  })
  const { initial, mid, after } = result
  expect(result.connected).toBe(true)
  expect(initial.angle).toBeGreaterThan(1)
  expect(mid).toBeGreaterThan(initial.radius * 0.5 / 0.85 + 1)
  expect(mid).toBeLessThan(initial.radius * 0.89)
  const final = after[after.length - 1]
  expect(final).toBeCloseTo(initial.radius * 0.95 / 0.85, 1)
  expect(Math.abs(after[0] - mid)).toBeLessThan(initial.radius * 0.1)
  expect(after.some(radius => radius > mid + 1 && radius < final - 1)).toBe(true)
  for (const { angle } of result.samples) expect(Math.abs(angle - initial.angle)).toBeLessThan(0.005)
})

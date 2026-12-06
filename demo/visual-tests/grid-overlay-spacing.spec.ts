import { expect, test } from '@playwright/test'

test('分面與未分面的 GridPlot 在左側 Legend 旁對齊', async ({ page }) => {
  await page.goto('/visual?case=grid-multiple-bar&overlayGrid&legend=left')
  await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
  const axes = page.locator('[class^="orbcharts-GridPlot"][class$="-CategoryAxis"]')
  await expect(axes).toHaveCount(2)
  const left = await axes.evaluateAll(nodes => nodes.map(node => {
    return (node as SVGGraphicsElement).getScreenCTM()!.e
  }))
  console.log('GridPlot axis left (CSS px)', left)
  expect(left[0]).toBeGreaterThan(20)
  expect(left[0]).toBeCloseTo(left[1], 3)
})

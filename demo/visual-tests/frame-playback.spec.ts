import { expect, test } from '@playwright/test'

for (const id of ['scatter-frame-player', 'racing-bar', 'racing-bubble']) {
  test(`${id} 手動模式可用鍵盤開始並暫停在目前影格`, async ({ page }) => {
    await page.goto(`/visual?case=${id}&renderer=canvas`)
    const chart = page.locator('[data-visual-chart]')
    const button = chart.getByRole('button', { name: 'Play', exact: true })
    const label = chart.locator(id === 'scatter-frame-player'
      ? '.orbcharts-ScatterPlot-FramePlayer text'
      : '.orbcharts-RacingPlot-FrameLabel text').first()
    await expect(button).toBeVisible()
    await expect(label).not.toBeEmpty()
    const first = await label.textContent()
    await button.press('Enter')
    await expect(label).not.toHaveText(first!)
    await chart.getByRole('button', { name: 'Pause', exact: true }).press('Space')
    const paused = await label.textContent()
    await expect(button).toBeVisible()
    await page.waitForTimeout(1150)
    await expect(label).toHaveText(paused!)
  })
}

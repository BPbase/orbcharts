import { expect, test } from '@playwright/test'
import { visualCases } from './cases'

for (const visualCase of visualCases) {
  for (const renderer of visualCase.renderers ?? [null]) {
    const name = renderer ? `${visualCase.id}-${renderer}` : visualCase.id
    test(name, async ({ page }) => {
      const errors: string[] = []
      page.on('pageerror', error => errors.push(error.message))
      page.on('console', message => {
        if (message.type() === 'error') errors.push(message.text())
      })

      await page.goto(`/visual?case=${visualCase.id}${renderer ? `&renderer=${renderer}` : ''}`)
      await page.waitForFunction(() => (window as any).__visualReady === true, undefined, {
        timeout: (visualCase.settleMs ?? 1500) + 30_000
      })

      expect(errors, '主控台不應有錯誤').toEqual([])
      await expect(page.locator('[data-visual-chart]')).toHaveScreenshot(`${name}.png`)
    })
  }
}

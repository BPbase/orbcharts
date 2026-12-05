import { expect, test } from '@playwright/test'
import { resolve } from 'node:path'

declare global {
  interface Window {
    orbchartsCore: typeof import('@orbcharts/core')
    orbchartsThemeBasic: typeof import('@orbcharts/theme-basic')
  }
}

test('shared themes remain isolated on creation, patch and replacement', async ({ page }) => {
  await page.setContent('<main><div></div><div></div></main>')
  await page.addScriptTag({ path: resolve('../packages/@orbcharts/core/dist/orbcharts-core.umd.js') })
  await page.addScriptTag({ path: resolve('../packages/@orbcharts/theme-basic/dist/orbcharts-theme-basic.umd.cjs') })
  const result = await page.evaluate(() => {
    const { OrbCharts } = window.orbchartsCore
    const { orionSpur, pulsar } = window.orbchartsThemeBasic
    const [a, b] = Array.from(document.querySelectorAll('main > div'))
    const first = new OrbCharts(a, { theme: orionSpur })
    const second = new OrbCharts(b, { theme: orionSpur })
    const replacement = { ...pulsar, colors: { ...pulsar.colors, light: { ...pulsar.colors.light, data: ['pink'] } } }
    try {
      first.updateTheme({ colorScheme: 'dark', colors: { light: { positive: 'coral' } } })
      const patched = first.getTheme()
      first.forceReplaceTheme(replacement)
      replacement.colors.light.data[0] = 'red'
      const isolated = second.getTheme().colorScheme === 'light'
        && second.getTheme().colors.light.positive === undefined
        && orionSpur.colors.light.positive === undefined
      return { isolated, scheme: patched.colorScheme, positive: patched.colors.light.positive, data: first.getTheme().colors.light.data }
    } finally {
      first.destroy()
      second.destroy()
    }
  })
  expect(result).toEqual({ isolated: true, scheme: 'dark', positive: 'coral', data: ['pink'] })
})

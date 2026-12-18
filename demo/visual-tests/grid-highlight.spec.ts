import { expect, test } from '@playwright/test'

for (const renderer of ['svg', 'canvas']) {
  test(`GridPlot keeps path and nearest point selections separate (${renderer})`, async ({ page }) => {
    await page.goto(`/visual?case=grid-line&renderer=${renderer}`)
    await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
    await page.evaluate(() => {
      window.__visualShowValueAxis!(false)
      window.__visualShowCategoryAxis!(false)
      window.__visualSetData!(['A', 'B'].flatMap((series, i) =>
        [1, 2, 3, 4].map(c => ({ series, category: 'c' + c, value: i ? 25 : 75 }))))
      window.__visualUpdatePlot!({
        valueScale: { scaleDomain: [0, 100], scaleRange: [0, 1] },
        styles: { highlightEnterDuration: 0, highlightLeaveDuration: 0 }
      })
    })
    const root = page.locator('[data-visual-chart]')
    const box = (await root.boundingBox())!
    // At 800 × 500 with 20 px padding, the two lines pass through y=135 and y=365.
    // Sample the middle of each circle and the top line between the first two points.
    const state = () => root.evaluate(el => {
      const points = el.querySelector('.orbcharts-GridPlot-Point')!
      const lines = el.querySelector('.orbcharts-GridPlot-Line')!
      const canvas = points.querySelector('canvas')
      if (canvas) {
        const point = canvas.getContext('2d')!
        const line = lines.querySelector('canvas')!.getContext('2d')!
        const cells = [135, 365].flatMap(y => [115, 305, 495, 685].map(x => {
          const alpha = point.getImageData(x, y, 1, 1).data[3]
          if (alpha < 160) return '-'
          return point.getImageData(x + 5, y, 1, 1).data[3] > 120 ? '+' : 'o'
        }))
        const widths = [135, 365].map(y => {
          const pixels = line.getImageData(180, y - 3, 1, 6).data
          return Math.round([3, 7, 11, 15, 19, 23].reduce((a, i) => a + pixels[i], 0) / 255)
        })
        return [cells.join(''), ...widths]
      }
      const cells = Array.from(points.querySelectorAll('circle'), p =>
        Number(getComputedStyle(p).opacity) < 0.6 ? '-' : p.r.baseVal.value > 5 ? '+' : 'o')
      const widths = Array.from(lines.querySelectorAll('path[class*="__path"]'), p =>
        Math.round(parseFloat(getComputedStyle(p).strokeWidth) * Number(getComputedStyle(p).opacity)))
      return [cells.join(''), ...widths]
    })
    // The default radius grows from 4 to 6. Only a 3 px stroke reaches
    // past 7 px from the center. The transparent hit area stays at 5 px.
    const thickStroke = () => root.locator('.orbcharts-GridPlot-Point').evaluate(el => {
      const canvas = el.querySelector('canvas')
      if (canvas) return canvas.getContext('2d')!.getImageData(122, 135, 1, 1).data[3] > 20
      const circle = el.querySelector('circle')!
      return parseFloat(getComputedStyle(circle).strokeWidth) === 3
    })
    const move = async (x: number, y = 135) => page.mouse.move(box.x + x, box.y + y)
    const target = (highlightTarget: string) => page.evaluate(value =>
      window.__visualUpdatePlot!({ styles: { highlightTarget: value } }), highlightTarget)
    await expect.poll(state).toEqual(['oooooooo', 2, 2])
    await move(160)
    await expect.poll(state).toEqual(['+-------', 3, 1])
    await expect.poll(thickStroke).toBe(true)
    await move(260)
    await expect.poll(state).toEqual(['-+------', 3, 1])
    await expect.poll(thickStroke).toBe(false)
    await target('series')
    await expect.poll(state).toEqual(['o+oo----', 3, 1])
    await move(445)
    await expect.poll(state).toEqual(['oo+o----', 3, 1])
    await target('category')
    await expect.poll(state).toEqual(['--+---o-', 3, 3])
    await target('none')
    await expect.poll(state).toEqual(['oooooooo', 2, 2])
    await move(115, 365)
    await target('datum')
    await expect.poll(state).toEqual(['----+---', 1, 3])
    await move(100, 200)
    await expect.poll(state).toEqual(['oooooooo', 2, 2])
    await page.evaluate(() => window.__visualUpdatePlot!({ Point: { onlyShowHighlighted: true } }))
    await expect.poll(state).toEqual(['--------', 2, 2])
    await move(260)
    await expect.poll(state).toEqual(['-+------', 3, 1])
    await move(100, 200)
    await expect.poll(state).toEqual(['--------', 2, 2])
    await move(115)
    await expect.poll(thickStroke).toBe(true)
    await move(115, 141)
    await expect.poll(state).toEqual(['--------', 2, 2])
    await page.evaluate(() => window.__visualUpdatePlot!({ Point: { strokeWidth: 0 } }))
    await move(115)
    await expect.poll(state).toEqual(['+-------', 3, 1])
    await expect.poll(thickStroke).toBe(false)
  })

  test(`GridPlot area increases the fill and restores it on leave (${renderer})`, async ({ page }) => {
    await page.goto(`/visual?case=grid-area&renderer=${renderer}`)
    await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
    await page.evaluate(() => {
      window.__visualShowValueAxis!(false)
      window.__visualShowCategoryAxis!(false)
      window.__visualSetData!([1, 2, 3].map(i => ({ series: 'A', category: 'c' + i, value: 80 })))
      window.__visualUpdatePlot!({
        valueScale: { scaleDomain: [0, 100], scaleRange: [0, 1] },
        Area: { linearGradientOpacity: [0.5, 0.5] },
        styles: { highlightEnterDuration: 0, highlightLeaveDuration: 0 }
      })
    })
    const root = page.locator('[data-visual-chart]')
    const box = (await root.boundingBox())!
    const opacity = () => root.locator('.orbcharts-GridPlot-Area').evaluate(el => {
      const canvas = el.querySelector('canvas')
      return canvas ? canvas.getContext('2d')!.getImageData(400, 250, 1, 1).data[3] / 255
        : Number(el.querySelector('stop')?.getAttribute('stop-opacity'))
    })
    await expect.poll(opacity).toBeCloseTo(0.5, 2)
    await page.mouse.move(box.x + 400, box.y + 250)
    await expect.poll(opacity).toBeCloseTo(0.675, 2)
    await page.mouse.move(box.x + 400, box.y + 40)
    await expect.poll(opacity).toBeCloseTo(0.5, 2)
  })
}

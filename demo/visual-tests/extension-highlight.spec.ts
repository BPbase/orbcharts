import { expect, test, type Page } from '@playwright/test'

async function chart(page: Page, id: string, renderer: string, query = '') {
  await page.goto(`/visual?case=${id}&renderer=${renderer}${query}`)
  await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
  const root = page.locator('[data-visual-chart]')
  const box = (await root.boundingBox())!
  const move = (x: number, y: number) => page.mouse.move(box.x + x, box.y + y)
  return { root, move }
}

for (const renderer of ['svg', 'canvas']) {
  for (const layer of ['Sankey', 'Alluvial']) {
    test(`${layer} caps unrelated bands and restores defaults (${renderer})`, async ({ page }) => {
      const { root, move } = await chart(page, 'flow-' + layer.toLowerCase(), renderer)
      await page.evaluate(layer => {
        window.__visualSetData!([
          ...Array.from('ABCD', id => ({ id, name: id, value: 1 })),
          { id: 'ac', source: 'A', target: 'C', value: 1 },
          { id: 'bd', source: 'B', target: 'D', value: 1 }
        ])
        window.__visualUpdatePlot!({
          [layer]: { linkOpacity: 0.45, linkHighlightOpacity: 0.8 },
          styles: { highlightDefault: 'bd', highlightLeaveDuration: 0 }
        })
      }, layer)
      // The two equal flows span the upper and lower halves of the chart.
      const bands = () => root.evaluate(el => {
        const canvas = el.querySelector('canvas')
        if (canvas) return [120, 380].map(y =>
          Math.round(canvas.getContext('2d')!.getImageData(400, y, 1, 1).data[3] / 2.55))
        return Array.from(el.querySelectorAll<SVGPathElement>('path.flow-link'))
          .sort((a, b) => a.getBBox().y - b.getBBox().y)
          .map(path => Math.round(Number(path.getAttribute('stroke-opacity')) * 100))
      })
      await expect.poll(bands).toEqual([30, 80])
      await move(400, 120)
      await expect.poll(bands).toEqual([80, 30])
      await page.mouse.down()
      await page.mouse.up()
      await page.evaluate(layer => window.__visualUpdatePlot!({ [layer]: { linkOpacity: 0.15 } }), layer)
      await expect.poll(bands).toEqual([80, 15])
      await move(10, 10)
      await expect.poll(bands).toEqual([15, 80])
      await page.evaluate(() => window.__visualUpdatePlot!({ styles: { highlightTarget: 'none' } }))
      await move(30, 120)
      await expect.poll(bands).toEqual([15, 15])
    })
  }

  test(`Venn keeps intersection members and caps the other fill (${renderer})`, async ({ page }) => {
    const { root, move } = await chart(page, 'set-venn', renderer)
    const fills = () => root.evaluate(el => {
      const canvas = el.querySelector('canvas')
      // Interior samples of Web, Mobile and Desktop away from labels and overlaps.
      if (canvas) return [[220, 320], [570, 320], [395, 85]].map(([x, y]) =>
        Math.round(canvas.getContext('2d')!.getImageData(x, y, 1, 1).data[3] / 2.55))
      return Array.from(el.querySelectorAll('circle.venn-circle'), n =>
        Math.round(Number(n.getAttribute('fill-opacity')) * 100))
    })
    await expect.poll(fills).toEqual([45, 45, 45])
    await move(410, 330)
    await expect.poll(fills).toEqual([45, 45, 30])
    if (renderer === 'svg') await expect(root.locator('.venn-intersection[stroke-opacity="0.9"]')).toHaveCount(1)
    await move(220, 320)
    await expect.poll(fills).toEqual([60, 30, 30])
    await move(5, 5)
    await expect.poll(fills).toEqual([45, 45, 45])
  })

  test(`Tooltip follows the nearest datum with highlight disabled and a visible Legend (${renderer})`, async ({ page }) => {
    const { root, move } = await chart(page, 'grid-line', renderer, '&legend=left')
    await page.evaluate(() => {
      window.__visualShowValueAxis!(false)
      window.__visualShowCategoryAxis!(false)
      window.__visualSetData!([1, 2, 3, 4].map(c => ({ series: 'A', category: 'c' + c, value: 50 })))
      window.__visualUpdatePlot!({
        valueScale: { scaleDomain: [0, 100], scaleRange: [0, 1] },
        styles: { highlightTarget: 'none' }
      })
    })
    const legend = root.locator('.orbcharts-Legend-Legend__legend-item')
    await expect(legend).toHaveCount(1)
    await expect(legend).toHaveText('A')
    const tooltip = page.locator('.orbcharts-Tooltip-Tooltip__content')
    await move(290, 250)
    await expect(tooltip).toContainText('c2')
    await move(460, 250)
    await expect(tooltip).toContainText('c3')
    const swatch = (await legend.locator('[data-symbol]').boundingBox())!
    await page.mouse.move(swatch.x + swatch.width / 2, swatch.y + swatch.height / 2)
    await expect(tooltip).toBeHidden()
  })

  test(`Words dims other glyphs without changing the layout (${renderer})`, async ({ page }) => {
    if (renderer === 'canvas') {
      await page.addInitScript(() => {
        const draw = CanvasRenderingContext2D.prototype.fillText
        const positions = new Map<string, string>()
        Reflect.set(window, '__wordPositions', positions)
        CanvasRenderingContext2D.prototype.fillText = function (...args) {
          if (this.canvas.isConnected) positions.set(args[0], this.font + this.getTransform().toString())
          return draw.apply(this, args)
        }
      })
    }
    const { root, move } = await chart(page, 'wordcloud-words', renderer)
    const read = () => root.locator('.orbcharts-WordCloudPlot-Words').evaluate(el => {
      const canvas = el.querySelector('canvas')
      if (canvas) {
        const ctx = canvas.getContext('2d')!
        // Sample the largest word and a separate word on the right.
        return [[250, 220], [520, 145]].map(([x, y]) => {
          const data = ctx.getImageData(x, y, 42, 40).data
          let peak = 0
          for (let i = 3; i < data.length; i += 4) peak = Math.max(peak, data[i])
          return Math.round(peak / 2.55)
        })
      }
      return Array.from(el.querySelectorAll('text')).slice(0, 2)
        .map(n => Math.round(Number(n.getAttribute('opacity')) * 100))
    })
    await expect.poll(read).toEqual([100, 100])
    const geometry = () => root.locator('.orbcharts-WordCloudPlot-Words').evaluate(el => {
      if (el.querySelector('canvas')) return Array.from(Reflect.get(window, '__wordPositions') as Map<string, string>)
      return Array.from(el.querySelectorAll('text'), n => [n.parentElement!.getAttribute('transform'), getComputedStyle(n).fontSize])
    })
    const before = await geometry()
    expect(before).toHaveLength(9)
    await move(330, 236)
    await expect.poll(read).toEqual([100, 30])
    await expect(page.locator('.orbcharts-Tooltip-Tooltip__content')).toContainText('Typography')
    expect(await geometry()).toEqual(before)
    await move(5, 5)
    await expect.poll(read).toEqual([100, 100])
  })
}

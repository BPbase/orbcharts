import { expect, test } from '@playwright/test'

for (const renderer of ['svg', 'canvas']) {
  test(`NetworkPlot pauses its local default during cross-dataset dimming (${renderer})`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    // The first render has only one dataset. The second is supplied later.
    await page.goto(`/visual?case=network-arc-diagram&twoNetworks&renderer=${renderer}`)
    await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
    const populate = (named: boolean) => page.evaluate(named => window.__visualSetData!(['one', 'two'].map(name => {
      const group = named ? { dataset: name } : {}
      return [
        ...['A', 'B', 'C'].map(id => ({ id, name: id, ...group, value: 1 })),
        { ...group, id: 'AC', source: 'A', target: 'C', value: 1 }
      ]
    })), named)
    const root = page.locator('[data-visual-chart]')
    const box = (await root.boundingBox())!
    const move = (x: number) => page.mouse.move(box.x + x, box.y + 464)
    const opacity = () => root.locator('[class="orbcharts-NetworkPlot[1]-ArcDiagram"]').evaluate(el => {
      const canvas = el.querySelector('canvas')
      const nodes = canvas
        ? [444, 600, 756].map(x => canvas.getContext('2d')!.getImageData(x, 464, 1, 1).data[3] / 255)
        : Array.from(el.querySelectorAll('circle:not(.hit)'), n => Number(getComputedStyle(n).opacity))
      return nodes.map(alpha => Math.round(alpha * Number(getComputedStyle(el).opacity) * 100))
    })
    // Both graphs have the same IDs. Check the A–C arc above each row of nodes.
    const arcs = () => root.locator('[class$="-ArcDiagram"]').evaluateAll(layers =>
      layers.map((layer, i) => {
        const canvas = layer.querySelector('canvas')
        if (!canvas) return layer.querySelectorAll('path').length === 1
        return canvas.getContext('2d')!.getImageData(200 + i * 400, 308, 1, 1).data[3] > 0
      }))
    await populate(true)
    await expect.poll(opacity).toEqual([100, 30, 30])
    await expect.poll(arcs).toEqual([true, true])
    await move(44)
    await expect.poll(opacity).toEqual([30, 30, 30])
    await move(200)
    await expect.poll(opacity).toEqual([30, 30, 30])
    await move(10)
    await expect.poll(opacity).toEqual([100, 30, 30])
    await page.evaluate(() => window.__visualSetData!([]))
    await expect.poll(opacity).toEqual(renderer === 'svg' ? [] : [0, 0, 0])
    await populate(false)
    await expect.poll(opacity).toEqual([100, 30, 30])
    await expect.poll(arcs).toEqual([true, true])
    expect(errors).toEqual([])
  })

  test(`NetworkPlot limits highlight to incident links and direct neighbors (${renderer})`, async ({ page }) => {
    await page.goto(`/visual?case=network-arc-diagram&renderer=${renderer}`)
    await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
    await page.evaluate(() => {
      window.__visualSetData!([
        ...Array.from('ABCDE', id => ({ id, name: id, value: 1 })),
        ...['AB', 'CA', 'BC', 'BD'].map(id => ({ id, source: id[0], target: id[1], value: 1 }))
      ])
      window.__visualUpdatePlot!({
        ArcDiagram: { sortBy: 'none', labelVisible: false, arcWidthMin: 4, arcWidthMax: 4 },
        styles: { highlightEnterDuration: 0, highlightLeaveDuration: 0 }
      })
    })
    const root = page.locator('[data-visual-chart]')
    const box = (await root.boundingBox())!
    const move = (x: number, y: number) => page.mouse.move(box.x + x, box.y + y)
    // The five centers span (44,464) to (756,464). Sample below the baseline
    // to avoid overlapping arcs, then read each arc at its apex.
    const read = () => root.evaluate(el => {
      const chart = el.querySelector('.orbcharts-NetworkPlot-ArcDiagram')!
      const canvas = chart.querySelector('canvas')
      if (canvas) {
        const ctx = canvas.getContext('2d')!
        const alpha = (x: number, y: number) => ctx.getImageData(x, y, 1, 1).data[3] / 255
        const nodes = [44, 222, 400, 578, 756].map(x =>
          alpha(x, 467) < 0.6 ? '-' : alpha(x, 471) > 0.5 ? '+' : 'o')
        const links = [[133, 375], [222, 286], [311, 375], [400, 286]].map(([x, y]) =>
          Math.round(alpha(x, y) * 100))
        return [nodes.join(''), ...links]
      }
      const nodes = Array.from(chart.querySelectorAll('circle:not(.hit)'), n =>
        Number(getComputedStyle(n).opacity) < 0.6 ? '-' : Number(n.getAttribute('r')) > 6 ? '+' : 'o')
      const links = Array.from(chart.querySelectorAll('path'), n => Math.round(Number(getComputedStyle(n).opacity) * 100))
      return [nodes.join(''), ...links]
    })
    await expect.poll(read).toEqual(['ooooo', 45, 45, 45, 45])
    await move(44, 464)
    await expect.poll(read).toEqual(['+oo--', 85, 85, 30, 30])
    await move(133, 375)
    await expect.poll(read).toEqual(['oo---', 85, 30, 30, 30])
    await page.evaluate(() => window.__visualUpdatePlot!({ styles: { highlightTarget: 'datum' } }))
    await expect.poll(read).toEqual(['-----', 85, 30, 30, 30])
    await move(44, 464)
    await expect.poll(read).toEqual(['+----', 30, 30, 30, 30])
    await page.evaluate(() => window.__visualUpdatePlot!({ styles: { highlightTarget: 'none' } }))
    await expect.poll(read).toEqual(['ooooo', 45, 45, 45, 45])
    await move(10, 10)
    await page.evaluate(() => window.__visualUpdatePlot!({ styles: { highlightTarget: 'adjacent', highlightDefault: 'A' } }))
    await expect.poll(read).toEqual(['ooo--', 85, 85, 30, 30])
    await move(756, 464)
    await expect.poll(read).toEqual(['----+', 30, 30, 30, 30])
    await move(10, 10)
    await expect.poll(read).toEqual(['ooo--', 85, 85, 30, 30])
  })
}

test('NetworkPlot emphasizes only the hovered group after the force simulation stops', async ({ page }) => {
  await page.goto('/visual?case=network-group-hull&renderer=svg')
  await page.waitForFunction(() => Reflect.get(window, '__visualReady'))
  const nodes = page.locator('.orbcharts-NetworkPlot-ForceDirectedBubble circle')
  const hulls = page.locator('.orbcharts-NetworkPlot-GroupHull path')
  const geometry = () => nodes.evaluateAll(items => items.map(n => [n.getAttribute('r'), n.parentElement?.getAttribute('transform')]))
  const strokes = () => hulls.evaluateAll(paths => paths.map(n => Number(n.getAttribute('stroke-opacity'))))
  const ids = await nodes.evaluateAll(items => items.map(n => Reflect.get(n, '__data__').id as string))
  const node = (id: string) => nodes.nth(ids.indexOf(id))
  const before = await geometry()
  // n0 in g0 connects to n1 in g1. The neighbor stays clear but its hull fades.
  await node('n0').hover()
  await expect(node('n1')).toHaveCSS('opacity', '1')
  await expect(node('n3')).toHaveCSS('opacity', '0.3')
  await expect.poll(strokes).toEqual([0.75, 0.3])
  await node('n1').hover()
  await expect.poll(strokes).toEqual([0.3, 0.75])
  await page.mouse.move(0, 0)
  await expect.poll(strokes).toEqual([0.75, 0.75])
  expect(await geometry()).toEqual(before)
})

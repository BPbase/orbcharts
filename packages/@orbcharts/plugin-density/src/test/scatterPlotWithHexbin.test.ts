import { describe, expect, it } from 'vitest'
import { ScatterPlot } from '@orbcharts/plugin-basic'
import { ScatterPlotWithHexbin } from '../index'

describe('ScatterPlot 的獨立圖層', () => {
  it('擴充版同時接受既有圖層，並保留原版的圖層清單', () => {
    const base = new ScatterPlot({ Point: {} })
    const extended = new ScatterPlotWithHexbin({ Point: {}, Hexbin: { radius: 8 } })
    try {
      expect(Object.keys(base.getParams())).not.toContain('Hexbin')
      expect(extended.getShownLayerNames()).toEqual(['Point', 'Hexbin'])
      expect(extended.getParams()).toMatchObject({ graphicRenderer: 'canvas', Hexbin: { radius: 8 } })
    } finally {
      base.destroy()
      extended.destroy()
    }
  })

  it('兩張圖的半徑與開關互相獨立', () => {
    const first = new ScatterPlotWithHexbin({ Hexbin: {} })
    const second = new ScatterPlotWithHexbin({ Hexbin: {} })
    try {
      first.updateParams({ Hexbin: { radius: 24 } })
      first.hide('Hexbin')
      expect(first.getParams()).toMatchObject({ Hexbin: { radius: 24 } })
      expect(second.getParams()).toMatchObject({ Hexbin: { radius: 12, countLabel: 'Count' } })
      expect(first.getShownLayerNames()).toEqual([])
      expect(second.getShownLayerNames()).toEqual(['Hexbin'])
    } finally {
      first.destroy()
      second.destroy()
    }
  })
})

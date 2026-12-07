import { describe, expect, it } from 'vitest'
import { firstValueFrom } from 'rxjs'
import type { ModelDatumSeries } from '@orbcharts/core'
import { layoutWords, prepareWords } from '../plugins/WordCloudPlot/wordLayout'
import { containsPoint } from '../plugins/WordCloudPlot/layers/wordRenderer'
import { DEFAULT_WORD_CLOUD_PLOT_WORDS_PARAMS as defaults } from '../plugins/WordCloudPlot/defaults'

function datum (name: string, value: number | null, series = 'Design'): ModelDatumSeries {
  return { id: name, name, value, series, category: '', color: '#abc', data: {}, modelType: 'series', index: 0, seriesIndex: 0, categoryIndex: 0 }
}

describe('文字雲', () => {
  it('用平方根映射字級並保留原始模型、重複詞與角度順序', () => {
    const rows = [datum('Layout', 1), datum('Layout', 4, 'Other'), datum('Type', 9)]
    const words = prepareWords(rows, { ...defaults, fontSizeRange: [12, 60], rotationAngles: [0, 90] })
    expect(words.map(w => w.size)).toEqual([12, 36, 60])
    expect(words.map(w => w.rotate)).toEqual([0, 90, 0])
    expect(words.map(w => w.datum)).toEqual(rows)
    expect(rows[0]).not.toHaveProperty('size')
  })
  it('相同權重取中間字級，名稱缺省使用序列，缺值與非正值略過', () => {
    const rows = [datum(' ', 3), datum(' Color ', 3), datum(' ', 9, ''), ...[null, 0, -1, NaN, Infinity].map(v => datum('invalid', v))]
    expect(prepareWords(rows, defaults).map(w => [w.text, w.size])).toEqual([['Design', 38], ['Color', 38]])
  })
  it('preserves explicit IDs across renames and distinguishes repeated anonymous words', () => {
    const explicit = datum('A', 10)
    const anonymous = { ...explicit, idGenerated: true }
    const keys = (rows: ModelDatumSeries[]) => prepareWords(rows, defaults).map(w => w.enterKey)
    const initial = keys([explicit, anonymous, anonymous])
    const after = keys([{ ...anonymous, name: 'New' }, { ...explicit, name: 'Renamed' }, anonymous, anonymous])
    expect(after.slice(1)).toEqual(initial)
    expect(new Set(after).size).toBe(4)
  })
  it('空資料與過窄的畫布直接回傳空版面', async () => {
    expect(await firstValueFrom(layoutWords([], { width: 256, height: 100 }, defaults))).toEqual([])
    expect(await firstValueFrom(layoutWords([datum('Word', 9)], { width: 31, height: 100 }, defaults))).toEqual([])
  })
  it('將畫布指標轉回文字的局部座標，支援垂直與水平命中', () => {
    const [word] = prepareWords([datum('layout', 1)], defaults)
    const box = { word: { ...word, x: 25, y: 30 }, left: -20, right: 20, top: -8, bottom: 2, sin: 0, cos: 1 }
    expect(containsPoint(box, 40, 27)).toBe(true)
    expect(containsPoint(box, 25, 20)).toBe(false)
    expect(containsPoint({ ...box, sin: 1, cos: 0 }, 32, 15)).toBe(true)
    expect(containsPoint({ ...box, sin: 1, cos: 0 }, 40, 27)).toBe(false)
  })
})

import cloud from 'd3-cloud'
import { Observable } from 'rxjs'
import type { ModelDatumSeries, Size } from '@orbcharts/core'
import type { WordCloudPlotWordsParams } from './types'

export interface CloudWord {
  datum: ModelDatumSeries
  enterKey: string
  text: string
  size: number
  rotate: number
  x: number
  y: number
}

export function prepareWords (rows: ModelDatumSeries[], params: WordCloudPlotWordsParams): CloudWord[] {
  const words: CloudWord[] = []
  const occurrences = new Map<string, number>()
  let min = Infinity
  let max = -Infinity
  for (const datum of rows) {
    const text = datum.name?.trim() || datum.series?.trim()
    if (!text || datum.value == null || !Number.isFinite(datum.value) || datum.value <= 0) continue
    const weight = Math.sqrt(datum.value)
    min = Math.min(min, weight)
    max = Math.max(max, weight)
    let enterKey = 'id:' + datum.id
    if (datum.idGenerated) {
      const group = JSON.stringify([datum.series, datum.category, text])
      const occurrence = occurrences.get(group) ?? 0
      occurrences.set(group, occurrence + 1)
      enterKey = `word:${group}:${occurrence}`
    }
    words.push({ datum, enterKey, text, size: weight, rotate: params.rotationAngles[words.length % params.rotationAngles.length], x: 0, y: 0 })
  }
  const [small, large] = params.fontSizeRange
  for (const word of words) {
    const fraction = max === min ? 0.5 : (word.size - min) / (max - min)
    word.size = Math.round(small + fraction * (large - small))
  }
  return words
}

/** 每次排版都用相同的亂數序列，讓切換繪製器時保留位置。 */
export function layoutWords (rows: ModelDatumSeries[], size: Size, params: WordCloudPlotWordsParams) {
  return new Observable<CloudWord[]>(subscriber => {
    // d3-cloud 的碰撞遮罩每 32 像素一格，最後不足一格的部分平均留在兩側。
    const width = Math.floor(size.width / 32) * 32
    const height = Math.floor(size.height)
    const words = prepareWords(rows, params)
    if (!words.length || width < 32 || height < 1) {
      subscriber.next([])
      subscriber.complete()
      return
    }
    let seed = 1
    const layout = cloud<CloudWord>()
      .size([width, height]).words(words).text(w => w.text)
      .font(params.fontFamily).fontSize(w => w.size).rotate(w => w.rotate).padding(params.wordPadding)
      .random(() => {
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
        return seed / 4294967296
      })
      .timeInterval(8)
      .on('end', (placed, bounds) => {
        if (placed.length) {
          const offsetX = (width >> 1) + (size.width - bounds[0].x - bounds[1].x) / 2
          const offsetY = (height >> 1) + (size.height - bounds[0].y - bounds[1].y) / 2
          for (const word of placed) {
            word.x += offsetX
            word.y += offsetY
          }
        }
        subscriber.next(placed)
        subscriber.complete()
      })
    layout.start()
    return () => layout.stop()
  })
}

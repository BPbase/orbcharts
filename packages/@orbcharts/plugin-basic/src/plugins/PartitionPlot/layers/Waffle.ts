import { validateObject } from '@orbcharts/core'
import { LAYER_INDEX_OF_GRAPHIC } from '../../../const/layerIndex'
import { getColor } from '../../../utils/orbchartsUtils'
import { DEFAULT_WAFFLE_PARAMS } from '../defaults'
import { partitionLayer, type Mark } from '../partitionMarks'
import { waffleCapacity, waffleCounts } from '../partitionLayout'

const dimension = { toBe: 'positive integer', test: (n: number) => Number.isSafeInteger(n) && n > 0 }

export const Waffle = partitionLayer({
  name: 'Waffle', defaultParams: DEFAULT_WAFFLE_PARAMS, initShow: false, layerIndex: LAYER_INDEX_OF_GRAPHIC,
  validator: params => validateObject(params, {
    gridColumns: dimension, gridRows: dimension,
    valueMode: { toBe: 'percentage | count', test: mode => mode === 'percentage' || mode === 'count' },
    fillDirection: { toBe: 'horizontal | vertical', test: direction => direction === 'horizontal' || direction === 'vertical' },
    iconPath: { toBeTypes: ['string'] }
  })
}, ({ data, box, params, theme, visibleTotal }) => {
  const { gridColumns, gridRows, valueMode } = params
  const vertical = params.fillDirection === 'vertical'
  const capacity = waffleCapacity(gridColumns, gridRows)
  if (!capacity) return []
  const counts = waffleCounts(data.map(d => d.value ?? 0), capacity, valueMode, visibleTotal)
  const cell = Math.min(box.width / gridColumns, box.height / gridRows)
  const path = params.iconPath === 'auto' ? 'M0,0H1V1H0Z' : params.iconPath
  const secondary = getColor('secondary', theme)
  const marks: Mark[] = []
  function addCell(datum: Mark['datum']) {
    const slot = marks.length
    const column = vertical ? Math.floor(slot / gridRows) : slot % gridColumns
    const row = vertical ? slot % gridRows : Math.floor(slot / gridColumns)
    marks.push({ key: String(slot), datum, path, scale: cell * 0.9,
      color: datum?.color ?? secondary, passive: !datum,
      x: (column - gridColumns / 2 + 0.05) * cell,
      y: (gridRows / 2 - 0.95 - row) * cell })
  }
  counts.forEach((count, i) => {
    for (let n = 0; n < count; n++) addCell(data[i])
  })
  while (marks.length < capacity) addCell(null)
  return marks
})

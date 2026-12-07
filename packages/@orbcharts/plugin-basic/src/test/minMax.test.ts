import { expect, it } from 'vitest'
import { getMinMax } from '../utils/commonUtils'

it('ignores missing measurements and preserves a measured zero', () => {
  expect(getMinMax([null, 4, 8])).toEqual([4, 8])
  expect(getMinMax([-4, null, -8])).toEqual([-8, -4])
  expect(getMinMax([4, 0, null])).toEqual([0, 4])
  expect(getMinMax([null])).toEqual([0, 0])
})

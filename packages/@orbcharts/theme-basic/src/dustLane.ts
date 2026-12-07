import { makePreset } from './makePreset.js'

/** Dust Lane · 銀塵暗帶 */
export const dustLane = /* @__PURE__ */ makePreset({
  light: {
    data: [
      '#683C52', '#D58479', '#ECC582', '#696492', '#96AFBE',
      '#A47B69', '#CA351B', '#ADBB21', '#86543A', '#51857E',
      '#BA942D', '#F16220', '#CD366C', '#E59AB9', '#524A2F',
      '#364155', '#924E8D', '#DA648F', '#502A34', '#B6A17E',
    ],
  },
  dark: {
    data: [
      '#BC7998', '#E6978A', '#F2CA8A', '#9993C9', '#A7C3CF',
      '#B39885', '#EA3A20', '#D2E021', '#B96B3F', '#61AB9B',
      '#D6A835', '#FA6F33', '#E54C7F', '#F2B0CA', '#7A7548',
      '#4E72B3', '#D098CA', '#EC769F', '#AE4D63', '#C2B697',
    ],
    background: '#251A23',
  }
})

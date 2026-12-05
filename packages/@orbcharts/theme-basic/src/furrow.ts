import { makePreset } from './makePreset.js'

/** Furrow · 犁痕 */
export const furrow = /* @__PURE__ */ makePreset({
  light: {
    data: [
      '#A44439', '#3D5858', '#D99178', '#78536D', '#B09D72',
      '#71958C', '#652137', '#806B40', '#A4B6BC', '#D04C85',
      '#303C4B', '#694E1E', '#95719F', '#A1285C', '#822D26',
      '#523B28', '#8E9548', '#DDA2B0', '#5F3D56', '#9D7B64',
    ],
  },
  dark: {
    data: [
      '#DD7963', '#7BA6A0', '#E2A088', '#AC879E', '#C7B58A',
      '#91B0A4', '#CE2951', '#A4884C', '#BCCED0', '#F086AB',
      '#537286', '#D7A221', '#C1A9C4', '#EA447F', '#DF4E35',
      '#996C39', '#B3BE59', '#E8B9C4', '#A06B8E', '#B7967F',
    ],
    background: '#251B19',
  }
})

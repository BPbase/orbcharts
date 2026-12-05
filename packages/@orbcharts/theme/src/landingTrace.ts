import { makePreset } from './makePreset.js'

/** Landing Trace · 著陸痕 */
export const landingTrace = /* @__PURE__ */ makePreset({
  light: {
    data: [
      '#365441', '#DFCA53', '#9E533F', '#829A74', '#5D788C',
      '#CA9A75', '#732523', '#91BBBB', '#4B567C', '#B3A725',
      '#7B7648', '#E57E12', '#9294AF', '#CB6E7F', '#E05516',
      '#A87F34', '#73A016', '#A33F60', '#4D3C2D', '#518B72',
    ],
  },
  dark: {
    data: [
      '#7FAD67', '#E4DE46', '#C5815B', '#9DAF7D', '#7397A7',
      '#C5A476', '#B6462E', '#A3CAC5', '#5B74A2', '#BABE20',
      '#808350', '#F09809', '#A5AABF', '#DD9194', '#EA6B0E',
      '#B29330', '#6BB111', '#C85D70', '#7D6745', '#97CB8E',
    ],
    background: '#151B12',
  }
})

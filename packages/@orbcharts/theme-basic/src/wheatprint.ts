import { makePreset } from './makePreset.js'

/** Wheatprint · 麥印 */
export const wheatprint = /* @__PURE__ */ makePreset({
  light: {
    data: [
      '#8A601B', '#E8BC52', '#627743', '#AD663E', '#91A5A1',
      '#544831', '#90292E', '#85A121', '#DBA090', '#E93C08',
      '#546369', '#B44254', '#ACB74D', '#5A2920', '#96801F',
      '#C07682', '#6D858C', '#F26B0A', '#545D1D', '#DF9D51',
    ],
  },
  dark: {
    data: [
      '#CEA348', '#F7D66B', '#94AB6C', '#D08C60', '#9EB4B2',
      '#A69573', '#D33437', '#AAE01D', '#E8B6A3', '#FC662A',
      '#657A87', '#D16876', '#C6CF97', '#A65A46', '#D7BE1B',
      '#D699A1', '#7D96A1', '#FC9232', '#7B8D35', '#F0B96A',
    ],
    background: '#241F14',
  }
})

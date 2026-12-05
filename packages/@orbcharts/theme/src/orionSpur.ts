import { makePreset } from './makePreset.js'

/** Orion Spur · 獵戶臂 */
export const orionSpur = /* @__PURE__ */ makePreset({
  light: {
    data: [
      '#2979CE', '#F1AF46', '#29A5A7', '#7768BD', '#D97D70',
      '#647F9D', '#AA2A0A', '#808421', '#2F454C', '#123BC3',
      '#ACB7CE', '#6D3C81', '#D93C65', '#207850', '#BA610D',
      '#1EC385', '#B286C7', '#A8B426', '#24CBCD', '#816124',
    ],
  },
  dark: {
    data: [
      '#559FEF', '#F3B94D', '#33BCB8', '#9B84DB', '#E69183',
      '#809EB9', '#C8370A', '#969F27', '#43737F', '#2B5BFC',
      '#C1C9E1', '#A946C2', '#E95479', '#2C9660', '#D5750E',
      '#27D78D', '#D1A0E0', '#B6C929', '#4CF0F3', '#9C782A',
    ],
    background: '#101D2C',
  }
})

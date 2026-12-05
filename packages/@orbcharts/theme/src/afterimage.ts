import { makePreset } from './makePreset.js'

/** Afterimage · 殘像 */
export const afterimage = /* @__PURE__ */ makePreset({
  light: {
    data: [
      '#623461', '#82DDB7', '#DC5691', '#8389C1', '#E6A075',
      '#43516E', '#428A48', '#AA2622', '#A915A1', '#E896E4',
      '#C0651B', '#E81A31', '#A5B3D9', '#4DD05A', '#C3AB14',
      '#449C98', '#2C2F4E', '#93115A', '#E46AE0', '#EC7676',
    ],
  },
  dark: {
    data: [
      '#BD76B5', '#9BFFD6', '#EE649F', '#9D9DCE', '#DFAD8F',
      '#7C91AA', '#4BD458', '#BD3D3A', '#EA06DC', '#F4A2EF',
      '#CD7835', '#FC2E42', '#BEC4E4', '#66FD76', '#D2BB2D',
      '#50DFD9', '#5C6898', '#D80477', '#F476EE', '#FA8280',
    ],
    background: '#241526',
  }
})

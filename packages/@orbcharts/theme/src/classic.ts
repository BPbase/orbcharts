import { makePreset } from './makePreset.js'

/** Classic · 經典 */
export const classic = /* @__PURE__ */ makePreset({
  light: {
    data: [
      '#4E79A7', '#F28E2B', '#E15759', '#76B7B2', '#59A14F',
      '#EDC948', '#B07AA1', '#FF9DA7', '#9C755F', '#BAB0AC',
      '#28744A', '#7F99EF', '#834D7E', '#9C470D', '#B79C51',
      '#5957AA', '#4999C3', '#239382', '#888500', '#C68E85',
    ],
    sequential: ['#DCE9F5', '#4E79A7', '#1E3A5F'],
    diverging: ['#E15759', '#F2F2F2', '#4E79A7'],
  },
  dark: {
    data: [
      '#7EA6E0', '#FFB86B', '#FF7A7A', '#6ED0CC', '#7ED97A',
      '#FFE06E', '#D4A5D8', '#FFB3BA', '#C89F7A', '#D3D3D3',
      '#239E60', '#7E74E1', '#C25AA5', '#CF6305', '#C1B508',
      '#A588F7', '#1892C1', '#79A394', '#8FA348', '#BE8171',
    ],
    background: '#000000',
    sequential: ['#1F2D3D', '#7EA6E0', '#D6E6FA'],
    diverging: ['#FF7A7A', '#3A3A3A', '#7EA6E0'],
    secondary: '#e0e0e0',
  }
})

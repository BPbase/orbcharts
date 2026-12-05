import { makePreset } from './makePreset.js'

/** Foxfire · 狐火 */
export const foxfire = /* @__PURE__ */ makePreset({
  light: {
    data: [
      '#006B67', '#B2D442', '#248DC1', '#75589D', '#EF9470',
      '#455A73', '#C8100A', '#04C6B4', '#509831', '#7E6113',
      '#B083BD', '#FA4C70', '#B3A33F', '#324AB9', '#76A2A8',
      '#333B47', '#4EBA1C', '#D75B1A', '#027835', '#984936',
    ],
  },
  dark: {
    data: [
      '#23B19D', '#CAEE44', '#44ABDB', '#A075BD', '#F3A080',
      '#8093B8', '#F40E08', '#38ECC8', '#5CCA27', '#BF8903',
      '#D19DD4', '#FD6183', '#D4BC40', '#546CD0', '#B8CED5',
      '#636F8F', '#57F804', '#E96D2D', '#21A14B', '#BA563F',
    ],
    background: '#0B211E',
  }
})

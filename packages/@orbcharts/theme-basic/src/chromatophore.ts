import { makePreset } from './makePreset.js'

/** Chromatophore · 擬態色胞 */
export const chromatophore = /* @__PURE__ */ makePreset({
  light: {
    data: [
      '#AF306C', '#BCDA42', '#12A7BC', '#564684', '#F18B54',
      '#758B99', '#3E6327', '#45A310', '#DD5FCF', '#621F25',
      '#9D5622', '#1267E1', '#AFAC4B', '#AAB9C4', '#302E57',
      '#641664', '#1A5764', '#04C492', '#057B78', '#F2211E',
    ],
  },
  dark: {
    data: [
      '#EF4B95', '#D0F33F', '#1ED3D8', '#A286D5', '#FF9A60',
      '#92A6B2', '#55982A', '#50D603', '#FC8CED', '#CF1C29',
      '#D16C1D', '#308BE5', '#C8C44D', '#BFCDD6', '#6B5CC6',
      '#D307CE', '#2D8D95', '#0AE799', '#0FB39F', '#FC3D37',
    ],
    background: '#231124',
  }
})

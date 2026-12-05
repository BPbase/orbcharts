import { makePreset } from './makePreset.js'

/** Iris · 鳶尾 */
export const iris = /* @__PURE__ */ makePreset({
  light: {
    data: [
      '#6953B3', '#178D95', '#DF7567', '#9E9AD9', '#CA9C43',
      '#506C91', '#972426', '#293952', '#58572A', '#0BC87B',
      '#633274', '#BB3C6F', '#DDA6A1', '#A7C135', '#9E5E4B',
      '#65ACB3', '#16774F', '#77882E', '#A05BC0', '#0E66CE',
    ],
  },
  dark: {
    data: [
      '#9F81F1', '#38B7BD', '#F18B79', '#BCB1EF', '#D6AC59',
      '#8AA4C4', '#D8211D', '#486CA1', '#86843C', '#3DD897',
      '#C537EA', '#D94E82', '#ECBDB6', '#B9D349', '#B6705B',
      '#A5D4D7', '#35A575', '#98B035', '#DB8AFA', '#468BD7',
    ],
    background: '#1C1830',
  }
})
